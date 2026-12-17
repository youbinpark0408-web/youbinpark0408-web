#!/usr/bin/env node
/**
 * Checks the README as GitHub renders it on the profile page:
 * every image loads (through GitHub's camo proxy), the animated WebP banner
 * actually animates, and the right banner / graph variant is picked per colour scheme and width.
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
const check = (ok, msg) => {
  console.log(`  ${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) bad++;
};
for (const [scheme, vp] of [['dark', { width: 1280, height: 900 }], ['light', { width: 1280, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp, colorScheme: scheme === 'light' ? 'light' : 'dark', ...(scheme === 'mobile' ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}) });
  await page.goto(`https://github.com/${USER}`, { waitUntil: 'networkidle' });
  const readme = page.locator('article.markdown-body').first();
  await readme.scrollIntoViewIfNeeded();
  // force lazy images to load
  for (let y = 0; y < 9000; y += 600) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(2500);
  const imgs = await readme.locator('img').evaluateAll((list) =>
    list.map((i) => ({ src: decodeURIComponent(i.currentSrc || i.getAttribute('data-canonical-src') || i.src).split('?')[0].split('/').pop(), ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, shown: i.getBoundingClientRect().width })),
  );
  console.log(`${scheme}:`);
  for (const i of imgs) {
    if (!i.shown) continue;
    console.log(`  ${i.ok ? '✓' : '✗'} ${i.src} (${i.w}px natural, ${Math.round(i.shown)}px shown)`);
    if (!i.ok) bad++;
  }
  // content checks: sections, Korean copy, removed items, no private details
  const text = await readme.innerText();
  const heads = await readme.locator('h3').allInnerTexts();
  const order = ['Hello, world!', 'Tech Stack', 'Things I Explore', 'Projects', 'GitHub Activity'];
  check(order.every((h, i) => heads[i]?.includes(h)), `section order: ${heads.join(' → ')}`);
  check(text.includes('새로운 기술을 탐구하고, 작은 아이디어를 실제 서비스로 만들어갑니다.') && text.includes('Frontend · AI · Creative Development'), 'intro (Korean) shown');
  check(!/NEXUS 2077 —|Metropolis|Technology Galaxy|PSNR|before-after|Kubernetes|Always curious/i.test(text + imgs.map((i) => i.src).join(' ')), 'old universe banner / city / galaxy / report removed');
  check(text.includes('NEXUS 2077') && text.includes('Creative Experiment'), 'NEXUS 2077 kept as a project');
  check(!/연차|years of experience|고객사|@[a-z0-9.-]+\.(com|net|kr)/i.test(text), 'no company / career / contact details');
  const chips = imgs.filter((i) => /^[a-z0-9-]+\.svg$/.test(i.src) && !/activity/.test(i.src));
  check(chips.length === 22 && chips.every((b) => b.ok), `${chips.length} tech chips loaded`);
  const want = scheme === 'mobile' ? 'banner-compact-dark' : `banner-wide-${scheme}`;
  check(imgs.some((i) => i.src.includes(want) && i.ok), `banner variant ${want}`);
  check(imgs.some((i) => i.src.includes(`activity-${scheme === 'light' ? 'light' : 'dark'}`) && i.ok), 'contribution graph matches theme');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, `no horizontal overflow (${overflow}px)`);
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
