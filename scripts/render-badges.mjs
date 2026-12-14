#!/usr/bin/env node
/**
 * Tech-stack badges, star dividers and the Explore button for the README, as
 * static SVG files committed to assets/. One visual system (navy pill, hairline
 * lavender border, brand-coloured logo) that reads on GitHub's dark and light themes.
 *
 * Logos: Simple Icons (CC0; trademarks belong to their owners). Concepts that
 * have no official logo (MCP, agents, skills, hooks, harness, Playwright) get
 * neutral line glyphs instead of an imitation.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';
import { season } from './render-keys.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets/badges');

const stroke = (d) => `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
const GLYPHS = {
  playwright: stroke('<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M2.5 8h19"/><path d="M10 11.5v5l4.5-2.5z" fill="currentColor"/>'),
  mcp: stroke('<path d="M8 3v4M16 3v4"/><rect x="5" y="7" width="14" height="6" rx="2"/><path d="M12 13v3a3 3 0 0 1-3 3H7"/><circle cx="17" cy="19" r="2"/>'),
  agents: stroke('<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="12.5" r="1.2" fill="currentColor"/><circle cx="15" cy="12.5" r="1.2" fill="currentColor"/><path d="M9.5 16h5"/>'),
  rag: stroke('<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5"/><path d="M13 3l5 5h-5z"/><path d="M8 9h3M8 13h4"/><circle cx="16.5" cy="16" r="3"/><path d="m18.7 18.2 2.3 2.3"/>'),
  skills: stroke('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  hooks: stroke('<path d="M7 3v9a5 5 0 0 0 10 0V8"/><path d="m14 10.5 3-3 3 3"/><circle cx="7" cy="3" r="1.2" fill="currentColor"/>'),
  shader: stroke('<path d="M2.5 15c2.4-6 4.8-6 7.2 0s4.8 6 7.2 0 3.4-4.2 4.6-2.4"/><path d="M3 6.5h6M3 9.5h4" opacity="0.7"/>'),
  harness: stroke('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  r3f: stroke('<path d="m12 2 8.5 5v10L12 22l-8.5-5V7z"/><path d="m12 12 8.5-5M12 12v10M12 12 3.5 7"/>'),
};

const icon = (slug) => {
  const i = si[`si${slug[0].toUpperCase()}${slug.slice(1)}`];
  if (!i) throw new Error(`no simple-icon ${slug}`);
  return i;
};

/** Brand colour, lifted when it would disappear on navy. */
function tone(hex) {
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.28 ? '#dfe3ff' : `#${hex}`;
}

// label, logo (simple-icons slug or glyph key), file id
const STACK = {
  frontend: [
    ['JavaScript', 'javascript'],
    ['TypeScript', 'typescript'],
    ['React', 'react'],
    ['HTML5', 'html5'],
    ['CSS3', 'css3'],
    ['Recoil', 'recoil'],
  ],
  infra: [
    ['Docker', 'docker'],
    ['Nginx', 'nginx'],
    ['Git', 'git'],
    ['GitHub', 'github'],
    ['GitLab', 'gitlab'],
    ['Figma', 'figma'],
  ],
  ai: [
    ['Claude Code', 'claude'],
    ['OpenAI Codex', 'openai'],
    ['MCP', 'g:mcp'],
    ['AI Agents', 'g:agents'],
    ['RAG', 'g:rag'],
    ['Skills', 'g:skills'],
    ['Hooks', 'g:hooks'],
    ['Harness Engineering', 'g:harness'],
  ],
  testing: [
    ['Playwright', 'g:playwright'],
    ['Sentry', 'sentry'],
    ['Chrome DevTools', 'googlechrome'],
  ],
  creative: [
    ['Three.js', 'threedotjs'],
    ['React Three Fiber', 'g:r3f'],
    ['GLSL', 'g:shader'],
  ],
};

// Width table (px at 13px) close to the system UI fonts GitHub renders SVG text with;
// textLength pins the final width so every platform lays the pill out identically.
const W = { narrow: 3.6, mid: 7.2, wide: 9.6, cap: 8.4 };
const charW = (c) => (/[il.,:;'|!]/.test(c) ? W.narrow : /[mwMW]/.test(c) ? W.wide : /[A-Z0-9]/.test(c) ? W.cap : c === ' ' ? 3.8 : W.mid);
const textWidth = (s) => [...s].reduce((a, c) => a + charW(c), 0);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function badge(label, logo) {
  const H = 32;
  const tw = Math.round(textWidth(label));
  const w = 12 + 18 + 9 + tw + 14;
  let mark;
  let color;
  if (logo.startsWith('g:')) {
    color = '#9fe7ff';
    mark = GLYPHS[logo.slice(2)];
  } else {
    const i = icon(logo);
    color = tone(i.hex);
    mark = `<path d="${i.path}" fill="currentColor"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#161c3d"/><stop offset="1" stop-color="#0c1029"/></linearGradient></defs>
<rect x="0.5" y="0.5" width="${w - 1}" height="${H - 1}" rx="9" fill="url(#g)" stroke="#3a3f7a"/>
<g transform="translate(12 7) scale(0.75)" color="${color}">${mark}</g>
<text x="${12 + 18 + 9}" y="20.5" textLength="${tw}" lengthAdjust="spacingAndGlyphs" fill="#e6e9ff" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif" font-size="13" font-weight="600">${esc(label)}</text>
</svg>
`;
}

/** A hairline with a soft lavender/cyan core and a few slowly twinkling stars. */
function divider(kind = season()) {
  // winter: drifting snow sparks; new year: warm firework glints; otherwise lavender stars
  const tint = kind === 'winter' ? '#dff6ff' : kind === 'newyear' ? '#ffd9a8' : '#b9b2ff';
  const extra =
    kind === 'winter'
      ? [[130, 3, 0.9, 0.4], [270, 15, 0.8, 1.6], [420, 4, 1.0, 2.4], [540, 14, 0.8, 0.9], [690, 3, 0.9, 3.1], [830, 15, 1.0, 1.1]]
      : kind === 'newyear'
        ? [[150, 5, 1.3, 0.2], [400, 3, 1.1, 1.4], [560, 15, 1.2, 2.2], [820, 4, 1.3, 0.7]]
        : [];
  const stars = [
    [70, 9, 1.1, 0],
    [190, 4, 0.8, 1.3],
    [330, 13, 1.0, 2.1],
    [612, 5, 0.9, 0.6],
    [760, 12, 1.2, 1.8],
    [880, 6, 0.8, 2.7],
    ...extra,
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="18" viewBox="0 0 960 18" role="img" aria-label="divider">
<defs>
<linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="#8a7dff" stop-opacity="0"/><stop offset="0.35" stop-color="#8a7dff" stop-opacity="0.55"/><stop offset="0.5" stop-color="#7fdcff" stop-opacity="0.9"/><stop offset="0.65" stop-color="#8a7dff" stop-opacity="0.55"/><stop offset="1" stop-color="#8a7dff" stop-opacity="0"/></linearGradient>
<radialGradient id="c"><stop offset="0" stop-color="#bff1ff"/><stop offset="1" stop-color="#7fdcff" stop-opacity="0"/></radialGradient>
<style>.s{animation:t 4.8s ease-in-out infinite}@keyframes t{0%,100%{opacity:.25}50%{opacity:1}}@media (prefers-reduced-motion: reduce){.s{animation:none}}</style>
</defs>
<rect x="0" y="8.5" width="960" height="1" fill="url(#l)"/>
<circle cx="480" cy="9" r="6" fill="url(#c)" opacity="0.7"/>
<path d="M480 4.5l1.1 3.4 3.4 1.1-3.4 1.1-1.1 3.4-1.1-3.4-3.4-1.1 3.4-1.1z" fill="#e8f8ff"/>
${stars.map(([x, y, r, d]) => `<circle class="s" style="animation-delay:-${d}s" cx="${x}" cy="${y}" r="${r}" fill="${tint}"/>`).join('\n')}
</svg>
`;
}

function exploreButton() {
  const w = 300;
  const h = 52;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Explore My Universe">
<title>Explore My Universe</title>
<defs>
<linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="#1a1f4a"/><stop offset="1" stop-color="#101536"/></linearGradient>
<linearGradient id="e" x1="0" x2="1"><stop offset="0" stop-color="#8a7dff"/><stop offset="1" stop-color="#5fd4ff"/></linearGradient>
</defs>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="26" fill="url(#b)" stroke="url(#e)" stroke-width="1.5"/>
<circle cx="34" cy="26" r="9" fill="none" stroke="#9fe7ff" stroke-width="1.6"/>
<ellipse cx="34" cy="26" rx="15" ry="4.5" fill="none" stroke="#b9b2ff" stroke-width="1.3" transform="rotate(-18 34 26)"/>
<text x="60" y="31.5" textLength="190" lengthAdjust="spacingAndGlyphs" fill="#eef0ff" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif" font-size="16" font-weight="600">Explore My Universe</text>
<path d="M262 26h16m-6-6 6 6-6 6" fill="none" stroke="#9fe7ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
}

await mkdir(OUT, { recursive: true });
const manifest = {};
for (const [group, items] of Object.entries(STACK)) {
  manifest[group] = [];
  for (const [label, logo] of items) {
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await writeFile(join(OUT, `${id}.svg`), badge(label, logo));
    manifest[group].push({ id, label });
  }
}
await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(join(ROOT, 'assets/divider.svg'), divider());
await writeFile(join(ROOT, 'assets/explore.svg'), exploreButton());
console.log(`[badges] ${Object.values(manifest).flat().length} badges, divider (${season()}), explore button`);
