#!/usr/bin/env node
/**
 * Small, cheap profile graphics as static SVG (runs on every data refresh, < 1 s):
 *   assets/profile/stack/<theme>/<id>.svg   tech chips, one per tool, light + dark
 *   assets/profile/activity-<theme>.svg     last-year contribution graph (real data)
 *
 *   node scripts/render-profile-svg.mjs [--chips=logo|mono|tile]
 *
 * Logos: Simple Icons (CC0; marks belong to their owners). Concepts without an
 * official logo (MCP, agents, RAG, Playwright, R3F, GLSL) get plain line glyphs.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets/profile');
const CHIPS = process.argv.find((a) => a.startsWith('--chips='))?.split('=')[1] ?? 'logo';

export const STACK = [
  ['Frontend', [['JavaScript', 'javascript'], ['TypeScript', 'typescript'], ['React', 'react'], ['HTML', 'html5'], ['CSS', 'css3'], ['Recoil', 'recoil']]],
  ['Tools & Infrastructure', [['Git', 'git'], ['GitHub', 'github'], ['Docker', 'docker'], ['Nginx', 'nginx'], ['Figma', 'figma']]],
  ['AI Development', [['Claude Code', 'claude'], ['Codex', 'openai'], ['MCP', 'g:mcp'], ['AI Agents', 'g:agents'], ['RAG', 'g:rag']]],
  ['Testing', [['Playwright', 'g:playwright'], ['Sentry', 'sentry'], ['Chrome DevTools', 'googlechrome']]],
  ['Creative Development', [['Three.js', 'threedotjs'], ['React Three Fiber', 'g:r3f'], ['GLSL', 'g:shader']]],
];
export const chipId = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const THEMES = {
  light: { chip: '#f1f0f4', ink: '#2a2a31', mute: '#6e6e78', accent: '#7468cf', faint: '#8a8a94', cell: ['#eeedf3', '#dcd7f6', '#bdb3f1', '#998de6', '#7568d4'], bg: 'none' },
  dark: { chip: '#1c1b22', ink: '#e7e6ec', mute: '#9c9ba8', accent: '#a59df0', faint: '#7d7c88', cell: ['#1b1a21', '#34305a', '#4f4790', '#776cce', '#a49cf2'], bg: 'none' },
};
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;

const stroke = (d) => `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
const GLYPHS = {
  playwright: stroke('<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M2.5 8h19"/><path d="M10 11.5v5l4.5-2.5z" fill="currentColor"/>'),
  mcp: stroke('<path d="M8 3v4M16 3v4"/><rect x="5" y="7" width="14" height="6" rx="2"/><path d="M12 13v3a3 3 0 0 1-3 3H7"/><circle cx="17" cy="19" r="2"/>'),
  agents: stroke('<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="12.5" r="1.2" fill="currentColor"/><circle cx="15" cy="12.5" r="1.2" fill="currentColor"/><path d="M9.5 16h5"/>'),
  rag: stroke('<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5"/><path d="M13 3l5 5h-5z"/><path d="M8 9h3M8 13h4"/><circle cx="16.5" cy="16" r="3"/><path d="m18.7 18.2 2.3 2.3"/>'),
  shader: stroke('<path d="M2.5 15c2.4-6 4.8-6 7.2 0s4.8 6 7.2 0 3.4-4.2 4.6-2.4"/><path d="M3 6.5h6M3 9.5h4" opacity="0.7"/>'),
  r3f: stroke('<path d="m12 2 8.5 5v10L12 22l-8.5-5V7z"/><path d="m12 12 8.5-5M12 12v10M12 12 3.5 7"/>'),
};

const luminance = (hex) => {
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Logo mark + its colour for a theme: brand colour unless it would vanish on the chip. */
function mark(logo, t, theme) {
  if (logo.startsWith('g:')) return { color: CHIPS === 'mono' ? t.ink : t.accent, svg: GLYPHS[logo.slice(2)] };
  const i = si[`si${logo[0].toUpperCase()}${logo.slice(1)}`];
  if (!i) throw new Error(`no simple-icon ${logo}`);
  const L = luminance(i.hex);
  const vanish = theme === 'dark' ? L < 0.22 : L > 0.85;
  return { color: CHIPS === 'mono' || vanish ? t.ink : `#${i.hex}`, svg: `<path d="${i.path}" fill="currentColor"/>` };
}

// Width table close to the system UI fonts GitHub renders SVG text with; textLength pins it.
const charW = (c) => (/[ijl.,:;'|!]/.test(c) ? 3.4 : /[mwMW]/.test(c) ? 10 : /[A-Z0-9]/.test(c) ? 8.2 : c === ' ' ? 3.6 : 6.9);
const textWidth = (s) => Math.round([...s].reduce((a, c) => a + charW(c), 0));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function chip(label, logo, theme) {
  const t = THEMES[theme];
  const m = mark(logo, t, theme);
  if (CHIPS === 'tile') {
    const S = 44;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>
<rect width="${S}" height="${S}" rx="11" fill="${t.chip}"/><g transform="translate(11 11) scale(0.9167)" color="${m.color}">${m.svg}</g></svg>
`;
  }
  const H = 30, tw = textWidth(label), w = 11 + 16 + 8 + tw + 13;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>
<rect width="${w}" height="${H}" rx="8" fill="${t.chip}"/>
<g transform="translate(11 7) scale(0.6667)" color="${m.color}">${m.svg}</g>
<text x="35" y="19.5" textLength="${tw}" lengthAdjust="spacingAndGlyphs" fill="${t.ink}" font-family="${FONT}" font-size="12.5" font-weight="500">${esc(label)}</text>
</svg>
`;
}

/** GitHub-style year grid in lavender; active days breathe softly (cells never start hidden). Real data only. */
function activity(data, theme) {
  const t = THEMES[theme];
  const days = data.days;
  const C = 11, G = 3, P = C + G, X0 = 34, Y0 = 26;
  const first = new Date(days[0].date + 'T00:00:00Z');
  const offset = first.getUTCDay();
  const cols = Math.ceil((days.length + offset) / 7);
  const W = X0 + cols * P + 4, H = Y0 + 7 * P + 34;
  const level = (d) => (d.count ? Math.max(1, d.level || 1) : 0);
  const cells = days.map((d, i) => {
    const k = i + offset, x = X0 + Math.floor(k / 7) * P, y = Y0 + (k % 7) * P, lv = level(d);
    const tip = `<title>${d.date}: ${d.count} contribution${d.count === 1 ? '' : 's'}</title>`;
    const halo = lv ? `<rect class="h" x="${x - 3}" y="${y - 3}" width="${C + 6}" height="${C + 6}" rx="5" fill="${t.cell[4]}"/>` : '';
    return `${halo}<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="2.5" fill="${t.cell[lv]}">${tip}</rect>`;
  });
  const months = [];
  let last = -1;
  days.forEach((d, i) => {
    const dt = new Date(d.date + 'T00:00:00Z');
    const col = Math.floor((i + offset) / 7);
    if (dt.getUTCDate() <= 7 && dt.getUTCMonth() !== last && col < cols - 1 && col > 0) {
      last = dt.getUTCMonth();
      months.push(`<text x="${X0 + col * P}" y="${Y0 - 9}">${dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`);
    }
  });
  const wd = [['Mon', 1], ['Wed', 3], ['Fri', 5]].map(([n, r]) => `<text x="0" y="${Y0 + r * P + 9}">${n}</text>`);
  const total = data.totals.contributions;
  const legend = t.cell.map((c, i) => `<rect x="${W - 4 - (5 - i) * P - 30}" y="${H - 19}" width="${C}" height="${C}" rx="2.5" fill="${c}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${total} contributions in the last year">
<title>${total} contributions in the last year</title>
<style>
text{font-family:${FONT};font-size:10.5px;fill:${t.faint}}
.h{opacity:0;animation:b 3.6s ease-in-out 1.2s infinite}
@keyframes b{0%,100%{opacity:0}50%{opacity:.28}}
@media (prefers-reduced-motion: reduce){.h{animation:none}}
</style>
${months.join('')}${wd.join('')}
${cells.join('\n')}
<text x="${X0}" y="${H - 9}" style="fill:${t.mute};font-size:11.5px">${total} contributions in the last year</text>
<text x="${W - 4 - 5 * P - 66}" y="${H - 9}">Less</text>${legend}<text x="${W - 30}" y="${H - 9}">More</text>
</svg>
`;
}

// run only as a script: build-readme imports STACK from here
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(await readFile(join(ROOT, 'data/github.json'), 'utf8'));
  await rm(join(OUT, 'stack'), { recursive: true, force: true });
  for (const theme of Object.keys(THEMES)) {
    await mkdir(join(OUT, 'stack', theme), { recursive: true });
    for (const [, items] of STACK) for (const [label, logo] of items) await writeFile(join(OUT, 'stack', theme, `${chipId(label)}.svg`), chip(label, logo, theme));
    await writeFile(join(OUT, `activity-${theme}.svg`), activity(data, theme));
  }
  console.log(`[profile-svg] ${STACK.reduce((a, [, i]) => a + i.length, 0)} chips (${CHIPS}) x 2 themes, activity graph (${data.totals.contributions} contributions)`);
}
