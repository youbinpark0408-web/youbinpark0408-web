#!/usr/bin/env node
/**
 * Shows an image exactly as GitHub's README column displays it (846 CSS px wide)
 * on a 2x display, and saves the full view plus a 2x zoom crop.
 *   node scripts/compare.mjs <image> <outPrefix> [cropX cropY cropW cropH (CSS px)]
 */
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const [img, out, cx = '420', cy = '20', cw = '300', ch = '150'] = process.argv.slice(2);
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif' }[extname(img)];
const b64 = (await readFile(img)).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 846, height: 600 }, deviceScaleFactor: 2 });
await page.setContent(`<body style="margin:0;background:#0d1117"><img id="i" style="display:block;width:846px" src="data:${mime};base64,${b64}"></body>`);
await page.waitForFunction(() => document.getElementById('i').complete);
const h = await page.evaluate(() => document.getElementById('i').getBoundingClientRect().height);
await page.screenshot({ path: `${out}-display.png`, clip: { x: 0, y: 0, width: 846, height: h } });
await page.screenshot({ path: `${out}-zoom.png`, clip: { x: +cx, y: +cy, width: +cw, height: +ch } });
await browser.close();
console.log(`${out}-display.png / -zoom.png`);
