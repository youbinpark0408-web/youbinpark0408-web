#!/usr/bin/env node
/**
 * Content keys for the expensive renders. A job is re-rendered only when the
 * inputs that actually shape its pixels change:
 *   - scene code, render page, textures and the render script (all jobs)
 *   - active contribution days + public repos (metropolis, portals); the
 *     calendar window sliding by a day with no new activity does NOT count
 * README renders always use the regular sky. Seasonal effects (snow, fireworks) run
 * live on the Pages site by date, and the README picks them up through the cheap
 * seasonal divider (scripts/render-badges.mjs). No 3D re-render per season.
 *
 *   node scripts/render-keys.mjs [jobs...]   → prints the stale jobs, space separated
 * Keys of finished renders are stored in assets/render-keys.json.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STORE = join(ROOT, 'assets/render-keys.json');
const SCENE = ['site/src/world', 'site/src/RenderStage.tsx', 'site/src/content.ts', 'site/src/styles.css', 'site/public/textures', 'scripts/render-assets.mjs'];

function files(p) {
  const abs = join(ROOT, p);
  if (!existsSync(abs)) return [];
  if (statSync(abs).isFile()) return [abs];
  return readdirSync(abs).flatMap((f) => files(relative(ROOT, join(abs, f))));
}

function sceneHash() {
  const h = createHash('sha256');
  for (const f of SCENE.flatMap(files).sort()) {
    h.update(relative(ROOT, f).replace(/\\/g, '/'));
    // normalise line endings so Windows and Linux checkouts agree
    const buf = readFileSync(f);
    h.update(/\.(tsx?|mjs|css|json)$/.test(f) ? buf.toString('utf8').replace(/\r\n/g, '\n') : buf);
  }
  return h.digest('hex').slice(0, 16);
}

/** Season for README renders: the regular sky unless explicitly overridden. */
export const renderSeason = () => process.env.NEXUS_SEASON || 'none';

/** Calendar season (used by the cheap README divider). */
export function season(now = new Date()) {
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (m === 11 && d >= 15) return 'winter';
  if (m === 0 && d <= 7) return 'newyear';
  return 'none';
}

export function renderKeys() {
  const data = JSON.parse(readFileSync(join(ROOT, 'data/github.json'), 'utf8'));
  const city = JSON.stringify({
    active: data.days.filter((d) => d.count > 0).map((d) => [d.date, d.count]),
    // landmark height = 34 + 16·log2(1 + commits): bucket it to ~4 units so daily bot
    // commits don't trigger a render for a sub-pixel change; languages to whole %
    repos: data.repos
      .filter((r) => !r.fork)
      .map((r) => {
        const total = Object.values(r.languages ?? {}).reduce((a, b) => a + b, 0) || 1;
        const mix = Object.entries(r.languages ?? {}).map(([k, v]) => [k, Math.round((v / total) * 100)]);
        return [r.name, Math.round((16 * Math.log2(1 + (r.commits ?? 0))) / 4), mix];
      }),
  });
  const scene = sceneHash();
  const hash = (...parts) => createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);
  return {
    banner: hash(scene, renderSeason()),
    metropolis: hash(scene, city),
    portals: hash(scene, city),
    galaxy: hash(scene),
  };
}

export const storedKeys = () => (existsSync(STORE) ? JSON.parse(readFileSync(STORE, 'utf8')) : {});
export async function saveKey(job, key) {
  const all = storedKeys();
  all[job] = key;
  await writeFile(STORE, JSON.stringify(all, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const jobs = process.argv.slice(2).length ? process.argv.slice(2) : ['banner', 'metropolis', 'portals'];
  const now = renderKeys();
  const old = storedKeys();
  console.log(jobs.filter((j) => now[j] !== old[j]).join(' '));
}
