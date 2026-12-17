#!/usr/bin/env node
/**
 * Profile banner renderer (local, on demand — the banner holds no data, so CI never renders it).
 *
 *   node scripts/render-profile.mjs [--still] [--v=silk] [--frames=120] [--fps=15]
 *
 * Drives profile/banner.html frame by frame with Playwright at deviceScaleFactor 2
 * (every frame rendered at 2x), Lanczos-3 downsamples each frame, and encodes one
 * seamless loop per GitHub colour mode / layout as an animated WebP (every frame whole).
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import http from 'node:http';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { launchOptions } from './browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const STILL = process.argv.includes('--still');
const V = arg('v', 'silk');
const FRAMES = Number(arg('frames', 150)); // 10 s loop at 15 fps
const FPS = Number(arg('fps', 15));
const Q = Number(arg('q', 82));
const OUT = resolve(ROOT, arg('out', STILL ? 'verify-out/drafts' : 'assets/profile'));
const LAYOUTS = { wide: [1920, 480], compact: [1200, 600] };
const want = arg('layouts', 'wide,compact').split(',');
const themes = arg('themes', 'light,dark').split(',');

function serve(dir) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
  const server = http.createServer((req, res) => {
    const file = join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const RADIUS = 26;
const PAGE = { light: '#ffffff', dark: '#0d1117' }; // GitHub page background per theme
const mask = (w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${RADIUS}"/></svg>`);

await mkdir(OUT, { recursive: true });
const server = await serve(ROOT);
const base = `http://127.0.0.1:${server.address().port}/profile/banner.html`;
const browser = await chromium.launch(launchOptions());
try {
  for (const layout of want) {
    const [w, h] = LAYOUTS[layout];
    for (const theme of themes) {
      const t0 = Date.now();
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.error(`[${V}] ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && console.error(`[${V}] ${m.text()}`));
      await page.goto(`${base}?v=${V}&theme=${theme}&layout=${layout}`);
      await page.waitForFunction(() => window.__banner?.ready, null, { timeout: 120000 });
      const n = STILL ? 1 : FRAMES;
      const frames = [];
      for (let i = 0; i < n; i++) {
        await page.evaluate((t) => window.__banner.frame(t), STILL ? 0.15 : i / n);
        const small = await sharp(await page.screenshot({ type: 'png' })).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
        // rounded card, corners baked onto GitHub's own page colour: frames stay opaque, because
        // libwebp's transparent-pixel frame diffing left stair-step blocks on moving edges
        const card = await sharp(small).ensureAlpha().composite([{ input: mask(w, h), blend: 'dest-in' }]).png().toBuffer();
        frames.push(await sharp(card).flatten({ background: PAGE[theme] }).png().toBuffer());
      }
      const name = `banner-${STILL ? V + '-' : ''}${layout}-${theme}`;
      if (STILL) await sharp(frames[0]).toFile(join(OUT, `${name}.png`));
      else {
        const dir = join(ROOT, 'verify-out/frames', name);
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        await Promise.all(frames.map((f, i) => writeFile(join(dir, `${String(i).padStart(3, '0')}.png`), f)));
        // Every frame is encoded whole (ffmpeg libwebp + webp muxer). libwebp's animation encoder
        // (sharp) skips blocks that changed by <= its threshold and the error piles up across
        // frames: slow silk shading turned into stair-step blocks even at q100. Measured: whole
        // frames at q82 = 44 dB, clean, 2.6 MB per 10 s loop.
        const ff = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, '%03d.png'),
          '-c:v', 'libwebp', '-quality', String(Q), '-compression_level', '6', '-preset', 'picture', '-pix_fmt', 'yuv420p', '-loop', '0', join(OUT, `${name}.webp`)], { stdio: 'inherit' });
        if (ff.status !== 0) throw new Error('ffmpeg failed');
      }
      const f = join(OUT, `${name}.${STILL ? 'png' : 'webp'}`);
      console.log(`[banner] ${name} ${w}x${h} (rendered ${w * 2}x${h * 2}) ${n} frames ${(statSync(f).size / 1e6).toFixed(2)} MB ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
