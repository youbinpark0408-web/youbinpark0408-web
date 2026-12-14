#!/usr/bin/env node
/**
 * Cinematic README renders.
 *
 *   node scripts/render-assets.mjs [banner metropolis galaxy portals] [--fast]
 *
 * Builds the site, serves dist/ locally, drives the deterministic render page
 * (?render=…) frame by frame with Playwright, then encodes seamless loops with
 * FFmpeg: animated WebP (GitHub renders it, and it is several times smaller than
 * GIF at this quality — a GIF can still be produced by setting gifW) plus a JPEG poster.
 * Expensive: run on demand / on season changes, not on every data refresh.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import ffmpeg from 'ffmpeg-static';
import { chromium } from 'playwright';
import { launchOptions } from './browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'assets');
const MEDIA = join(ROOT, 'site/public/media');
const args = process.argv.slice(2);
const FAST = args.includes('--fast');
const wanted = args.filter((a) => !a.startsWith('--'));
const want = (k) => !wanted.length || wanted.includes(k);

function season(now = new Date()) {
  if (process.env.NEXUS_SEASON) return process.env.NEXUS_SEASON;
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (m === 11 && d >= 15) return 'winter';
  if (m === 0 && d <= 7) return 'newyear';
  return 'none';
}

const JOBS = [
  { key: 'banner', mode: 'banner', w: 1600, h: 560, loop: 12, fps: FAST ? 6 : 10, out: 'banner', webpW: 1000, gifW: 0, q: 55 },
  { key: 'metropolis', mode: 'metropolis', w: 1280, h: 600, loop: 24, fps: FAST ? 4 : 8, out: 'metropolis', webpW: 800, gifW: 0, q: 48 },
  { key: 'galaxy', mode: 'galaxy', w: 1280, h: 640, loop: 24, fps: FAST ? 4 : 10, out: 'galaxy', webpW: 860, gifW: 0, q: 60 },
];

function run(cmd, argv) {
  const r = spawnSync(cmd, argv, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.slice(0, 4).join(' ')}… exited ${r.status}`);
}

function serve(dir) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dir, path);
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html');
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const kb = (f) => `${(statSync(f).size / 1024).toFixed(0)} KB`;

async function main() {
  console.log(`[render] season=${season()} fast=${FAST}`);
  run(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--config', join(ROOT, 'site/vite.config.ts'), '--logLevel', 'warn']);
  const server = await serve(DIST);
  const base = `http://127.0.0.1:${server.address().port}/`;
  await mkdir(OUT, { recursive: true });
  await mkdir(MEDIA, { recursive: true });
  const browser = await chromium.launch(launchOptions());
  try {
    for (const job of JOBS.filter((j) => want(j.key))) {
      const frames = join(tmpdir(), `nexus-${job.key}-${Date.now()}`);
      await mkdir(frames, { recursive: true });
      const page = await browser.newPage({ viewport: { width: job.w, height: job.h } });
      page.on('pageerror', (e) => console.error(`[${job.key}] ${e.message}`));
      await page.goto(`${base}?render=${job.mode}&season=${season()}`);
      await page.waitForFunction(() => window.__nexus?.ready, null, { timeout: 300000 });
      const n = Math.round(job.loop * job.fps);
      const t0 = Date.now();
      for (let i = 0; i < n; i++) {
        await page.evaluate((t) => window.__nexus.frame(t), (i / n) * job.loop);
        await page.screenshot({ path: join(frames, `f${String(i).padStart(4, '0')}.png`) });
        if (i % 30 === 0) console.log(`[${job.key}] frame ${i + 1}/${n} (${((Date.now() - t0) / (i + 1)).toFixed(0)} ms/frame)`);
      }
      // poster from frame 0 at full resolution
      if (job.key === 'banner') {
        run(ffmpeg, ['-y', '-loglevel', 'error', '-i', join(frames, 'f0000.png'), '-q:v', '3', join(OUT, 'banner-poster.jpg')]);
        await copyFile(join(OUT, 'banner-poster.jpg'), join(MEDIA, 'banner-poster.jpg'));
      }
      const input = ['-y', '-loglevel', 'error', '-framerate', String(job.fps), '-i', join(frames, 'f%04d.png')];
      const webp = join(OUT, `${job.out}.webp`);
      run(ffmpeg, [...input, '-vf', `scale=${job.webpW}:-2:flags=lanczos`, '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', String(job.q), '-compression_level', '6', '-preset', 'picture', '-loop', '0', '-an', webp]);
      console.log(`[${job.key}] ${webp} ${kb(webp)}`);
      if (job.gifW) {
        const gif = join(OUT, `${job.out}.gif`);
        run(ffmpeg, [...input, '-vf', `fps=${job.gifFps},scale=${job.gifW}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a`, '-loop', '0', gif]);
        console.log(`[${job.key}] ${gif} ${kb(gif)}`);
      }
      await page.close();
      await rm(frames, { recursive: true, force: true });
    }
    if (want('portals')) {
      const data = JSON.parse(await (await fetch(`${base}data/github.json`)).text());
      const names = data.repos.filter((r) => !r.fork).map((r) => r.name);
      if (!names.includes('youbinpark0408-web')) names.push('youbinpark0408-web');
      for (const name of names) {
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
        await page.goto(`${base}?render=portal-${encodeURIComponent(name)}&season=${season()}`);
        await page.waitForFunction(() => window.__nexus?.ready, null, { timeout: 300000 });
        await page.evaluate(() => window.__nexus.frame(2));
        const png = join(tmpdir(), `nexus-portal-${name}.png`);
        await page.screenshot({ path: png });
        const out = join(OUT, `portal-${name}.jpg`);
        run(ffmpeg, ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=640:-2:flags=lanczos', '-q:v', '3', out]);
        console.log(`[portal] ${out} ${kb(out)}`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
