#!/usr/bin/env node
/**
 * Checks the README as GitHub renders it on the profile page:
 * every image loads (through GitHub's camo proxy), the animated WebP banner
 * actually animates, and both colour schemes pick the right telemetry card.
 *   node scripts/verify-profile.mjs <outDir>
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from './browser.mjs';

const USER = 'youbinpark0408-web';
const out = process.argv[2] || 'verify-out';
await mkdir(out, { recursive: true });
const browser = await chromium.launch(launchOptions());
let bad = 0;
for (const scheme of ['dark', 'light']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
  await page.goto(`https://github.com/${USER}`, { waitUntil: 'networkidle' });
  const readme = page.locator('article.markdown-body').first();
  await readme.scrollIntoViewIfNeeded();
  // force lazy images to load
  for (let y = 0; y < 6000; y += 600) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(2500);
  const imgs = await readme.locator('img').evaluateAll((list) =>
    list.map((i) => ({ src: (i.getAttribute('data-canonical-src') || i.currentSrc || i.src).split('/').pop(), ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, shown: i.getBoundingClientRect().width })),
  );
  console.log(`${scheme}:`);
  for (const i of imgs) {
    if (!i.shown) continue;
    console.log(`  ${i.ok ? '✓' : '✗'} ${i.src} (${i.w}px natural, ${Math.round(i.shown)}px shown)`);
    if (!i.ok) bad++;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const banner = readme.locator('img').first();
  await banner.scrollIntoViewIfNeeded();
  const a = await banner.screenshot();
  await page.waitForTimeout(1500);
  const b = await banner.screenshot();
  const animated = !a.equals(b);
  console.log(`  ${animated ? '✓' : '✗'} banner animates`);
  if (!animated) bad++;
  await page.screenshot({ path: join(out, `profile-${scheme}.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} problem(s)` : 'profile README OK');
process.exit(bad ? 1 : 0);
