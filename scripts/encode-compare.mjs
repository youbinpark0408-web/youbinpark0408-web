#!/usr/bin/env node
/**
 * Compares animated formats on the same lossless master frames.
 *   node scripts/encode-compare.mjs <framesDir> <fps> <outDir>
 * Reports file size and PSNR (vs the lossless master) for two sample frames.
 */
import { readdirSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import ffmpeg from 'ffmpeg-static';

const [dir, fps = '12', out = 'encode-compare'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort().map((f) => join(dir, f));
const n = files.length;
const delay = Array(n).fill(Math.round(1000 / +fps));
const probe = [0, Math.floor(n / 2)];

async function psnr(encoded, page) {
  const a = await sharp(files[page]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(encoded, { page, animated: false }).removeAlpha().resize(a.info.width, a.info.height).raw().toBuffer();
  let se = 0;
  for (let i = 0; i < a.data.length; i++) se += (a.data[i] - b[i]) ** 2;
  const mse = se / a.data.length;
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
}

const variants = [
  ['webp-lossy-q55-420 (old)', (o) => sharp(files, { join: { animated: true } }).webp({ quality: 55, effort: 6, loop: 0, delay }).toFile(o), 'webp'],
  ['webp-lossy-q88-sharpyuv', (o) => sharp(files, { join: { animated: true } }).webp({ quality: 88, smartSubsample: true, effort: 6, loop: 0, delay }).toFile(o), 'webp'],
  ['webp-lossy-q95-sharpyuv', (o) => sharp(files, { join: { animated: true } }).webp({ quality: 95, smartSubsample: true, effort: 6, loop: 0, delay }).toFile(o), 'webp'],
  ['webp-near-lossless-60', (o) => sharp(files, { join: { animated: true } }).webp({ nearLossless: true, quality: 60, effort: 6, loop: 0, delay }).toFile(o), 'webp'],
  ['webp-lossless', (o) => sharp(files, { join: { animated: true } }).webp({ lossless: true, effort: 6, loop: 0, delay }).toFile(o), 'webp'],
  ['gif-256-palette-dither', (o) => sharp(files, { join: { animated: true } }).gif({ colours: 256, dither: 1, effort: 10, loop: 0, delay }).toFile(o), 'gif'],
  [
    'apng (ffmpeg)',
    (o) => {
      const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', fps, '-i', join(dir, 'f%04d.png'), '-plays', '0', '-f', 'apng', o]);
      if (r.status) throw new Error('apng failed');
    },
    'png',
  ],
];

console.log(`| Format | Size | PSNR f0 | PSNR f${probe[1]} |\n| --- | --- | --- | --- |`);
for (const [name, enc, ext] of variants) {
  const o = join(out, `${name.replace(/[^a-z0-9]+/gi, '-')}.${ext}`);
  try {
    await enc(o);
    const size = (statSync(o).size / 1e6).toFixed(2);
    let p = ['n/a', 'n/a'];
    if (ext !== 'png') p = await Promise.all(probe.map((i) => psnr(o, i).then((v) => (v === Infinity ? '∞ (exact)' : `${v.toFixed(1)} dB`))));
    console.log(`| ${name} | ${size} MB | ${p[0]} | ${p[1]} |`);
  } catch (e) {
    console.log(`| ${name} | failed: ${e.message} | | |`);
  }
}
