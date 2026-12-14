#!/usr/bin/env node
/**
 * Developer Telemetry card — rendered from data/github.json into crisp SVGs
 * (dark + light) that match the NEXUS palette. Cheap; runs on every data refresh.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(await readFile(resolve(ROOT, 'data/github.json'), 'utf8'));

const THEMES = {
  dark: { bg0: '#070b1f', bg1: '#0e1433', line: '#b9a8ff', lineA: 0.22, ink: '#e8ecff', muted: '#98a2cc', accent: '#7fe3ff', tile: '#ffffff', tileA: 0.04, empty: '#b9a8ff', emptyA: 0.1, levels: ['#3b3f8f', '#5a5fd0', '#8c7cff', '#7fe3ff'] },
  light: { bg0: '#f7f8ff', bg1: '#eceefd', line: '#6a5be0', lineA: 0.22, ink: '#141a3a', muted: '#5a6390', accent: '#1d8fc0', tile: '#2a2f6a', tileA: 0.05, empty: '#6a5be0', emptyA: 0.1, levels: ['#c9c3ff', '#9d92f5', '#6a5be0', '#1d8fc0'] },
};
const LANG = { JavaScript: '#e8c95a', CSS: '#8c7cff', HTML: '#7fe3ff', TypeScript: '#6f9bff', GLSL: '#7fdcc0' };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (iso) => new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Consolas, 'Liberation Mono', monospace";

function card(theme) {
  const t = THEMES[theme];
  const W = 840;
  const H = 318;
  const d = data.derived;
  const own = data.repos.filter((r) => !r.fork);
  const commits = own.reduce((s, r) => s + (r.commits ?? 0), 0);
  const stats = [
    [data.totals.contributions, 'contributions · 1y'],
    [d.activeDays, 'active days'],
    [`${d.streak.longest}d`, 'longest streak'],
    [`${d.streak.current}d`, 'current streak'],
    [own.length, own.length === 1 ? 'public repo' : 'public repos'],
    [commits, 'commits'],
  ];
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">`);
  parts.push(`<title id="title">Developer telemetry for ${esc(data.user)}</title>`);
  parts.push(
    `<desc id="desc">${esc(`${data.totals.contributions} contributions in the last year across ${d.activeDays} active days; longest streak ${d.streak.longest} days; ${own.length} public repositories with ${commits} commits.`)}</desc>`,
  );
  parts.push(`<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg0}"/><stop offset="1" stop-color="${t.bg1}"/></linearGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.accent}" stop-opacity="0.8"/><stop offset="1" stop-color="${t.line}" stop-opacity="0.8"/></linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`);
  parts.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="url(#bg)" stroke="${t.line}" stroke-opacity="${t.lineA}"/>`);
  parts.push(`<rect x="24" y="1" width="120" height="2" rx="1" fill="url(#edge)"/>`);
  parts.push(`<text x="24" y="36" font-family="${MONO}" font-size="11" letter-spacing="2.6" fill="${t.accent}">DEVELOPER TELEMETRY</text>`);
  parts.push(`<text x="${W - 24}" y="36" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="${t.muted}">${esc(`${fmt(d.firstDay)} – ${fmt(d.lastDay)}`)}</text>`);

  // stat tiles
  const tw = (W - 48 - 5 * 10) / 6;
  stats.forEach(([v, k], i) => {
    const x = 24 + i * (tw + 10);
    parts.push(`<rect x="${x}" y="52" width="${tw}" height="62" rx="10" fill="${t.tile}" fill-opacity="${t.tileA}"/>`);
    parts.push(`<text x="${x + 12}" y="84" font-family="${SANS}" font-size="24" font-weight="600" fill="${t.ink}">${esc(v)}</text>`);
    parts.push(`<text x="${x + 12}" y="103" font-family="${SANS}" font-size="11" fill="${t.muted}">${esc(k)}</text>`);
  });

  // contribution heatmap (real calendar)
  const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  const cell = 11;
  const gap = 3;
  const hx = 24;
  const hy = 134;
  const weeks = Math.ceil((data.days.length + first) / 7);
  const scale = (W - 48 + gap) / (weeks * (cell + gap));
  const cs = cell * scale;
  const gs = gap * scale;
  let lastMonth = '';
  data.days.forEach((day, i) => {
    const k = i + first;
    const wx = Math.floor(k / 7);
    const dy = k % 7;
    const x = hx + wx * (cs + gs);
    const y = hy + 14 + dy * (cs + gs);
    const month = day.date.slice(0, 7);
    if (dy === 0 || i === 0) {
      if (month !== lastMonth && day.date.slice(8) <= '07') {
        parts.push(`<text x="${x.toFixed(1)}" y="${hy + 6}" font-family="${SANS}" font-size="9.5" fill="${t.muted}">${new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`);
        lastMonth = month;
      }
    }
    const lvl = day.level;
    const fill = lvl ? t.levels[lvl - 1] : t.empty;
    const op = lvl ? 1 : t.emptyA;
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cs.toFixed(1)}" height="${cs.toFixed(1)}" rx="2" fill="${fill}" fill-opacity="${op}"${lvl === 4 ? ' filter="url(#glow)"' : ''}><title>${day.count} on ${day.date}</title></rect>`,
    );
  });

  // language distribution
  const ly = hy + 14 + 7 * (cs + gs) + 22;
  let lx = 24;
  const lw = W - 48;
  const langs = d.languages.filter((l) => l.share > 0);
  langs.forEach((l, i) => {
    const w = Math.max(3, l.share * lw - (i < langs.length - 1 ? 2 : 0));
    parts.push(`<rect x="${lx.toFixed(1)}" y="${ly}" width="${w.toFixed(1)}" height="8" rx="3" fill="${LANG[l.name] || '#8a93b8'}"/>`);
    lx += l.share * lw;
  });
  let gx = 24;
  langs.forEach((l) => {
    const label = `${l.name} ${(l.share * 100).toFixed(1)}%`;
    parts.push(`<circle cx="${gx + 4}" cy="${ly + 26}" r="4" fill="${LANG[l.name] || '#8a93b8'}"/>`);
    parts.push(`<text x="${gx + 13}" y="${ly + 30}" font-family="${SANS}" font-size="11.5" fill="${t.ink}">${esc(label)}</text>`);
    gx += 26 + label.length * 6.6;
  });
  parts.push(
    `<text x="${W - 24}" y="${ly + 30}" text-anchor="end" font-family="${MONO}" font-size="10" fill="${t.muted}">updated ${esc(fmt(data.generatedAt.slice(0, 10)))} · GitHub ${data.source === 'graphql' ? 'GraphQL' : 'public'} API</text>`,
  );
  parts.push('</svg>');
  return parts.join('\n');
}

for (const dir of ['assets', 'site/public/media']) {
  await mkdir(resolve(ROOT, dir), { recursive: true });
  for (const theme of Object.keys(THEMES)) await writeFile(resolve(ROOT, dir, `telemetry-${theme}.svg`), card(theme));
}
console.log('[cards] telemetry-dark.svg, telemetry-light.svg');
