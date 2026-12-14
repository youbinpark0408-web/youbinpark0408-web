#!/usr/bin/env node
/**
 * Browser verification of the deployed (or local) universe.
 *   node scripts/verify.mjs <baseUrl> <outDir>
 * Checks: no page errors, the WebGL canvas actually renders (not black),
 * every dock view, an interactive selection, mobile layout, the static
 * fallback, and that every outbound project link resolves.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';
import { launchOptions } from './browser.mjs';

const [base = 'http://localhost:5178/', out = 'verify-out'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch(launchOptions());
const problems = [];
const ok = (m) => console.log(`  ✓ ${m}`);
const fail = (m) => (problems.push(m), console.log(`  ✗ ${m}`));

async function canvasStats(page) {
  // Read back pixels via a screenshot so post-processing output is included.
  const b64 = (await page.locator('canvas').first().screenshot()).toString('base64');
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = Math.round((320 * img.height) / img.width);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let sum2 = 0;
    const n = px.length / 4;
    for (let i = 0; i < px.length; i += 4) {
      const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      sum += l;
      sum2 += l * l;
    }
    const mean = sum / n;
    return { mean, std: Math.sqrt(sum2 / n - mean * mean) };
  }, b64);
}

async function desktop() {
  console.log('desktop 1440×900');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const t0 = Date.now();
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('canvas', { timeout: 60000 });
  await page.waitForSelector('.intro.is-gone', { timeout: 60000 });
  await page.waitForTimeout(2500);
  ok(`first render in ${Date.now() - t0} ms`);
  for (const [label, file] of [
    ['City', 'city'],
    ['Metropolis', 'metropolis'],
    ['Galaxy', 'galaxy'],
    ['Station', 'station'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForTimeout(3200);
    await page.screenshot({ path: join(out, `desktop-${file}.png`) });
    const s = await canvasStats(page);
    s.std > 8 && s.mean > 4 ? ok(`${label} view renders (mean ${s.mean.toFixed(0)}, std ${s.std.toFixed(0)})`) : fail(`${label} view looks blank (mean ${s.mean.toFixed(1)}, std ${s.std.toFixed(1)})`);
  }
  // selection: open the station inspector via the canvas centre in Station view
  await page.mouse.click(720, 450);
  await page.waitForTimeout(1500);
  const inspector = await page.locator('.inspector').count();
  inspector ? ok('clicking the station opens the project inspector') : fail('station click did not open the inspector');
  await page.screenshot({ path: join(out, 'desktop-inspector.png') });
  await page.getByRole('button', { name: 'Telemetry' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, 'desktop-telemetry.png') });
  (await page.locator('.telemetry .hm').count()) > 300 ? ok('telemetry heatmap lists the calendar') : fail('telemetry heatmap missing');
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await page.waitForTimeout(3200);
  await page.screenshot({ path: join(out, 'desktop-day.png') });
  ok('day mode toggled');
  errors.length ? fail(`page errors: ${errors.slice(0, 3).join(' | ')}`) : ok('no page errors');
  await page.close();
}

async function mobile() {
  console.log('mobile (iPhone 13)');
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForSelector('.intro.is-gone', { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, 'mobile.png') });
  const dock = await page.locator('.dock').boundingBox();
  dock && dock.y + dock.height <= 844 ? ok('dock is on screen') : fail('dock off screen');
  const q = await page.locator('.dock button', { hasText: /^(HQ|LQ)$/ }).textContent();
  ok(`mobile starts in ${q} quality`);
  await ctx.close();
}

async function fallback() {
  console.log('static fallback');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + '?static');
  await page.waitForSelector('.fallback', { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'fallback.png'), fullPage: true });
  const poster = await page.locator('.fallback > img').evaluate((i) => i.complete && i.naturalWidth > 0);
  poster ? ok('fallback poster loads') : fail('fallback poster missing');
  await page.close();
}

async function links() {
  console.log('links');
  const data = await (await fetch(new URL('data/github.json', base))).json();
  const urls = new Set([`https://github.com/${data.user}`]);
  for (const r of data.repos) {
    urls.add(r.url);
    if (r.homepage) urls.add(r.homepage);
  }
  for (const u of urls) {
    const res = await fetch(u, { method: 'GET', redirect: 'follow' });
    res.ok ? ok(`${res.status} ${u}`) : fail(`${res.status} ${u}`);
  }
}

try {
  await desktop();
  await mobile();
  await fallback();
  await links();
} finally {
  await browser.close();
}
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nall checks passed');
process.exit(problems.length ? 1 : 0);
