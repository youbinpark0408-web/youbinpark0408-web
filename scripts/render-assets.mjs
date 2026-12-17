#!/usr/bin/env node
/**
 * Cinematic README renders.
 *
 *   node scripts/render-assets.mjs [banner metropolis galaxy portals] [--fast] [--keep]
 *
 * Pipeline (each step chosen from measurements, see docs/quality/REPORT.md):
 *  1. Build the site, serve dist/ locally.
 *  2. Drive the deterministic render page (?render=…&lite) frame by frame with
 *     Playwright at deviceScaleFactor 2 → every frame is rendered at 2× the
 *     output size (SSAA). `lite` skips AO + MSAA: measured 41 dB vs the full
 *     chain (visually identical) and 2.5× faster on CI's software renderer.
 *  3. Downsample each frame with Lanczos-3 (sharp) into a lossless PNG master.
 *  4. Encode the loop once with libwebp via sharp: high quality, sharp-YUV
 *     chroma (smartSubsample) so text and thin neon lines keep their colour.
 *     The camera is locked off, so frames after the first only carry the parts
 *     that move.
 * Expensive: runs on demand / on scene or season changes, not on every data refresh.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { launchOptions } from './browser.mjs';
import { renderKeys, renderSeason as season, saveKey, storedKeys } from './render-keys.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
// README no longer shows these loops: they land in verify-out/ for review; only the poster goes to the site
const OUT = join(ROOT, 'verify-out/cinematics');
const MEDIA = join(ROOT, 'site/public/media');
const args = process.argv.slice(2);
const FAST = args.includes('--fast');
const KEEP = args.includes('--keep');
const wanted = args.filter((a) => !a.startsWith('--'));
// galaxy is site-only now (not in the README): rendered only when asked for by name
const DEFAULT = ['banner', 'metropolis', 'portals'];
const want = (k) => (wanted.length ? wanted : DEFAULT).includes(k);
const SSAA = Number(process.env.NEXUS_SSAA || 2);
// --force renders even when the content key says the committed asset is current
const FORCE = args.includes('--force');
const KEYS = renderKeys();
const OLD = storedKeys();
const fresh = (k) => !FORCE && KEYS[k] === OLD[k];


// w/h are output pixels; frames are rendered at w*SSAA × h*SSAA.
const JOBS = [
  { key: 'banner', mode: 'banner', w: 1920, h: 672, loop: 12, fps: FAST ? 4 : 12, q: 95 },
  { key: 'metropolis', mode: 'metropolis', w: 1600, h: 800, loop: 12, fps: FAST ? 4 : 12, q: 86 },
  { key: 'galaxy', mode: 'galaxy', w: 1600, h: 800, loop: 24, fps: FAST ? 3 : 8, q: 84 },
];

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

const mb = (f) => `${(statSync(f).size / 1e6).toFixed(2)} MB`;

async function openStage(browser, base, mode, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SSAA });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`[${mode}] ${e.message}`));
  await page.goto(`${base}?render=${mode}&season=${season()}&lite`);
  await page.waitForFunction(() => window.__nexus?.ready, null, { timeout: 300000 });
  return { ctx, page };
}

async function main() {
  console.log(`[render] season=${season()} ssaa=${SSAA} fast=${FAST}`);
  const vite = spawnSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--config', join(ROOT, 'site/vite.config.ts'), '--logLevel', 'warn'], { stdio: 'inherit' });
  if (vite.status !== 0) throw new Error('vite build failed');
  const server = await serve(DIST);
  const base = `http://127.0.0.1:${server.address().port}/`;
  await mkdir(OUT, { recursive: true });
  await mkdir(MEDIA, { recursive: true });
  const browser = await chromium.launch(launchOptions());
  try {
    for (const job of JOBS.filter((j) => want(j.key))) {
      if (fresh(job.key)) {
        console.log(`[${job.key}] up to date (key ${KEYS[job.key]}), skipped`);
        continue;
      }
      const frames = join(tmpdir(), `nexus-${job.key}`);
      await rm(frames, { recursive: true, force: true });
      await mkdir(frames, { recursive: true });
      const { ctx, page } = await openStage(browser, base, job.mode, job.w, job.h);
      const n = Math.round(job.loop * job.fps);
      const files = [];
      const t0 = Date.now();
      const tJob = Date.now();
      for (let i = 0; i < n; i++) {
        await page.evaluate((t) => window.__nexus.frame(t), (i / n) * job.loop);
        // SwiftShader at 3200+ px wide needs well over Playwright's 30 s default per frame
        const shot = await page.screenshot({ type: 'png', timeout: 300000 });
        const file = join(frames, `f${String(i).padStart(4, '0')}.png`);
        await sharp(shot).resize(job.w, job.h, { kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toFile(file);
        files.push(file);
        if (i % 24 === 0) console.log(`[${job.key}] frame ${i + 1}/${n} (${((Date.now() - t0) / (i + 1)).toFixed(0)} ms/frame)`);
      }
      await ctx.close();
      if (job.key === 'banner') {
        for (const dir of [OUT, MEDIA]) await sharp(files[0]).jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(join(dir, 'banner-poster.jpg'));
      }
      const webp = join(OUT, `${job.key}.webp`);
      await sharp(files, { join: { animated: true } })
        .webp({ quality: job.q, smartSubsample: true, effort: 6, loop: 0, delay: Array(n).fill(Math.round(1000 / job.fps)) })
        .toFile(webp);
      console.log(`[${job.key}] ${job.w}x${job.h} (rendered ${job.w * SSAA}x${job.h * SSAA}) ${n} frames -> ${webp} ${mb(webp)} in ${((Date.now() - tJob) / 60000).toFixed(1)} min`);
      await saveKey(job.key, KEYS[job.key]);
      if (!KEEP) await rm(frames, { recursive: true, force: true });
      else console.log(`[${job.key}] lossless masters kept in ${frames}`);
    }
    if (want('portals') && fresh('portals')) console.log(`[portals] up to date (key ${KEYS.portals}), skipped`);
    else if (want('portals')) {
      const data = JSON.parse(await (await fetch(`${base}data/github.json`)).text());
      const names = data.repos.filter((r) => !r.fork).map((r) => r.name);
      if (!names.includes('youbinpark0408-web')) names.push('youbinpark0408-web');
      for (const name of names) {
        const { ctx, page } = await openStage(browser, base, `portal-${encodeURIComponent(name)}`, 960, 540);
        await page.evaluate(() => window.__nexus.frame(2));
        const out = join(OUT, `portal-${name}.jpg`);
        await writeFile(out, await sharp(await page.screenshot({ type: 'png', timeout: 300000 })).resize(960, 540, { kernel: 'lanczos3' }).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer());
        console.log(`[portal] ${out} ${mb(out)}`);
        await ctx.close();
      }
      await saveKey('portals', KEYS.portals);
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
