#!/usr/bin/env node
/**
 * Local preview of a README as the GitHub profile shows it: the Markdown goes through
 * GitHub's own renderer (POST /markdown, same sanitizer), is styled with
 * github-markdown-css and laid out in a profile-sized box, then screenshotted with
 * Playwright in light, dark and mobile.
 *
 *   node scripts/preview-readme.mjs <file.md> <outPrefix> <css-dir>
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [md, prefix, cssDir] = process.argv.slice(2);
const res = await fetch('https://api.github.com/markdown', {
  method: 'POST',
  headers: { Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'readme-preview' },
  body: JSON.stringify({ text: await readFile(md, 'utf8'), mode: 'gfm' }),
});
if (!res.ok) throw new Error(`markdown API ${res.status}`);
const html = await res.text();

const page = async (theme) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>${await readFile(join(cssDir, `gh-${theme}.css`), 'utf8')}
body{margin:0;background:${theme === 'dark' ? '#0d1117' : '#ffffff'};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif}
.wrap{max-width:1280px;margin:0 auto;padding:24px 32px;display:flex;gap:24px}
.side{width:296px;flex:none;height:600px;border-radius:6px;background:${theme === 'dark' ? '#161b22' : '#f6f8fa'}}
.box{flex:1;min-width:0;border:1px solid ${theme === 'dark' ? '#3d444d' : '#d1d9e0'};border-radius:6px;padding:24px}
@media (max-width:767px){.wrap{display:block;padding:16px}.side{display:none}.box{padding:16px}}
</style></head><body><div class="wrap"><div class="side"></div><div class="box"><article class="markdown-body">${html}</article></div></div></body></html>`;

const types = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
let current = '';
const server = http.createServer((req, r) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(current); }
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
for (const [name, theme, vp, dpr] of [['light', 'light', { width: 1280, height: 900 }, 1], ['dark', 'dark', { width: 1280, height: 900 }, 1], ['mobile', 'light', { width: 390, height: 844 }, 2]]) {
  current = await page(theme);
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, colorScheme: theme });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${prefix}-${name}.png`, fullPage: true });
  await p.screenshot({ path: `${prefix}-${name}-fold.png` });
  await ctx.close();
}
await browser.close();
server.close();
console.log(`[preview] ${prefix}-{light,dark,mobile}.png`);
