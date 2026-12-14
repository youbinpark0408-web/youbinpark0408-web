#!/usr/bin/env node
/**
 * Quick visual check: node scripts/shot.mjs <url> <out.png> [width] [height] [t]
 * For ?render= pages it waits for window.__nexus and renders frame t.
 */
import { chromium } from 'playwright';
import { launchOptions } from './browser.mjs';

const [url, out, w = '1600', h = '560', t = '0'] = process.argv.slice(2);
const browser = await chromium.launch(launchOptions());
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR || 1) });
const logs = [];
page.on('console', (m) => (process.env.VERBOSE || m.type() === 'error' || m.type() === 'warning') && logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load' });
if (url.includes('render=')) {
  await page.waitForFunction(() => window.__nexus?.ready, null, { timeout: 180000 });
  await page.evaluate((tt) => window.__nexus.frame(tt), +t);
} else {
  await page.waitForTimeout(+t * 1000 || 6000);
}
await page.screenshot({ path: out });
console.log(`shot ${out} in ${Date.now() - t0}ms`);
if (logs.length) console.log(logs.slice(0, 20).join('\n'));
await browser.close();
