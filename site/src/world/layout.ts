import type { GithubData, Repo } from '../data';
import { languageStyle } from '../content';
import { rng } from './clock';
import type { Shape } from './facade';

/** One instanced building piece. Base sits at (x, y, z); w/d footprint, h height. */
export interface Piece {
  shape: Shape;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  seed: number;
  lit: number;
  style: number;
  accent: number;
  /** Selection payload for interactive mode. */
  ref?: { kind: 'day'; index: number } | { kind: 'repo'; name: string };
}

export interface Beacon {
  x: number;
  y: number;
  z: number;
  phase: number;
  color: number; // 0 cyan, 1 lavender, 2 warm
}

export const PITCH = 34;
export const ROAD = 8;
export const CITY_R = 760;
/** Downtown core (tallest skyline). */
export const CORE = { x: 0, z: -300 };
/** The contribution ring — a circular plaza of 53 weeks × 7 days. */
export const RING = { x: 0, z: 150, inner: 62, step: 5.4, weeks: 53 };
export const RING_OUTER = RING.inner + 7 * RING.step + 10;

function heightAt(x: number, z: number, r: () => number) {
  const dc = Math.hypot(x - CORE.x, z - CORE.z);
  const core = Math.exp(-((dc / 230) ** 2));
  const ring2 = Math.exp(-(((dc - 520) / 160) ** 2)) * 0.35; // secondary towers
  const dist = Math.hypot(x, z);
  const edge = 1 - Math.min(1, Math.max(0, (dist - 560) / 220));
  const base = 10 + 26 * r();
  const tall = (core * (90 + 160 * r() ** 1.5) + ring2 * (40 + 60 * r())) * edge;
  return Math.max(6, base * (0.4 + edge * 0.6) + tall);
}

/** Ambient skyline — scenery, not data. Deterministic so renders are stable. */
export function buildSkyline(quality: 'high' | 'low') {
  const r = rng(2077);
  const pieces: Piece[] = [];
  const beacons: Beacon[] = [];
  const half = Math.ceil(CITY_R / PITCH);
  const block = PITCH - ROAD;
  for (let gx = -half; gx <= half; gx++) {
    for (let gz = -half; gz <= half; gz++) {
      const cx = gx * PITCH;
      const cz = gz * PITCH;
      const dist = Math.hypot(cx, cz);
      if (dist > CITY_R) continue;
      if (Math.hypot(cx - RING.x, cz - RING.z) < RING_OUTER + 26) continue;
      if (quality === 'low' && dist > 520 && r() < 0.5) continue;
      // subdivide block into lots
      const split = r();
      const lots: [number, number, number, number][] = [];
      if (split < 0.35) lots.push([cx, cz, block, block]);
      else if (split < 0.65) {
        const s = block / 2;
        lots.push([cx - s / 2, cz, s, block], [cx + s / 2, cz, s, block]);
      } else {
        const s = block / 2;
        for (const ox of [-1, 1]) for (const oz of [-1, 1]) lots.push([cx + (ox * s) / 2, cz + (oz * s) / 2, s, s]);
      }
      const tall: { x: number; z: number; h: number; w: number; d: number }[] = [];
      for (const [lx, lz, lw, ld] of lots) {
        if (r() < 0.08) continue; // plaza
        let h = heightAt(lx, lz, r);
        if (lw < block && h > 120) h *= 0.75;
        const margin = 1.5 + r() * 2;
        const w = lw - margin * 2;
        const d = ld - margin * 2;
        const roll = r();
        const shape: Shape = h > 70 ? (roll < 0.36 ? 'box' : roll < 0.52 ? 'cyl' : roll < 0.68 ? 'taper' : roll < 0.84 ? 'twist' : 'hex') : roll < 0.7 ? 'box' : roll < 0.85 ? 'hex' : 'cyl';
        const sr = r();
        const style = h < 40 && sr < 0.35 ? 3 : sr < 0.45 ? 0 : sr < 0.72 ? 1 : sr < 0.9 ? 2 : 3;
        const accent = r() < 0.55 ? r() * 0.3 : 0.7 + r() * 0.3;
        const lit = Math.min(0.6, 0.05 + r() * r() * 0.32 + (h > 80 ? 0.06 : 0));
        const seed = r() * 100;
        const rot = shape === 'box' || shape === 'taper' ? 0 : shape === 'twist' ? r() * 0.6 : r() * Math.PI;
        const fp = shape === 'box' ? 1 : 0.95;
        let top = 0;
        if (h > 55 && lw === block) {
          // podium
          pieces.push({ shape: 'box', x: lx, y: 0, z: lz, w: lw - 1, d: ld - 1, h: 5 + r() * 5, rot: 0, seed, lit: lit * 0.6, style: 1, accent });
        }
        if (shape === 'box' && h > 90 && r() < 0.7) {
          // setback tiers
          const h1 = h * (0.5 + r() * 0.15);
          const h2 = h * (0.78 + r() * 0.1);
          pieces.push({ shape, x: lx, y: 0, z: lz, w, d, h: h1, rot, seed, lit, style, accent });
          pieces.push({ shape, x: lx, y: h1, z: lz, w: w * 0.78, d: d * 0.78, h: h2 - h1, rot, seed: seed + 1, lit, style, accent });
          pieces.push({ shape, x: lx, y: h2, z: lz, w: w * 0.55, d: d * 0.55, h: h - h2, rot, seed: seed + 2, lit, style, accent });
          top = h;
        } else {
          pieces.push({ shape, x: lx, y: 0, z: lz, w: w * fp, d: d * fp, h, rot, seed, lit, style, accent });
          top = h;
        }
        // rooftop plant: HVAC boxes, tanks and helipads give silhouettes something to read
        if (shape === 'box' && top < 130 && w > 8) {
          const units = 1 + Math.floor(r() * 3);
          const tw = shape === 'box' && h > 90 ? 0.55 : 1;
          for (let u = 0; u < units; u++) {
            const uw = (w * tw) * (0.12 + r() * 0.2);
            const ud = (d * tw) * (0.12 + r() * 0.2);
            pieces.push({ shape: r() < 0.7 ? 'box' : 'cyl', x: lx + (r() - 0.5) * (w * tw - uw) * 0.8, y: top, z: lz + (r() - 0.5) * (d * tw - ud) * 0.8, w: uw, d: ud, h: 1.2 + r() * 3, rot: 0, seed: seed + 9 + u, lit: 0, style: 1, accent });
          }
        }
        if (shape === 'box' && h > 70 && r() < 0.35) {
          const cw = h > 90 && lw === block ? w * 0.55 : w * fp;
          const ch = 6 + r() * 14;
          pieces.push({ shape: 'crown', x: lx, y: top, z: lz, w: cw, d: cw * (d / w), h: ch, rot: 0, seed: seed + 5, lit: 0, style: 0, accent });
          top += ch;
        }
        if (h > 60) tall.push({ x: lx, z: lz, h, w, d });
        if (h > 110 && r() < 0.55) {
          const sh = 10 + r() * 28;
          pieces.push({ shape: 'cyl', x: lx, y: top, z: lz, w: 1.4, d: 1.4, h: sh, rot: 0, seed, lit: 0, style: 1, accent });
          beacons.push({ x: lx, y: top + sh + 0.8, z: lz, phase: r(), color: r() < 0.5 ? 0 : 1 });
        } else if (h > 45 && r() < 0.5) {
          beacons.push({ x: lx + w * 0.3, y: top + 0.6, z: lz + d * 0.3, phase: r(), color: r() < 0.7 ? 1 : 2 });
        }
      }
      // sky-bridges between neighbouring towers of the same block
      for (let i = 0; i + 1 < tall.length; i += 2) {
        const a = tall[i];
        const b = tall[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 6 || r() < 0.4) continue;
        const y = Math.min(a.h, b.h) * (0.45 + r() * 0.25);
        const ang = Math.atan2(b.z - a.z, b.x - a.x);
        pieces.push({ shape: 'box', x: (a.x + b.x) / 2, y, z: (a.z + b.z) / 2, w: len, d: 3.2, h: 3.4, rot: -ang, seed: r() * 100, lit: 0.6, style: 0, accent: 0.2 });
      }
    }
  }
  return { pieces, beacons };
}

// ---------------- data district ----------------

export function ringSlot(index: number) {
  const week = Math.floor(index / 7);
  const day = index % 7;
  const a = (week / RING.weeks) * Math.PI * 2 - Math.PI / 2;
  const rad = RING.inner + day * RING.step + RING.step / 2;
  return { x: RING.x + Math.cos(a) * rad, z: RING.z + Math.sin(a) * rad, a, week, day };
}

/** Contribution ring: every day of the calendar is a lot; active days rise as lit towers. */
export function buildDistrict(data: GithubData) {
  const pieces: Piece[] = [];
  const beacons: Beacon[] = [];
  // first day of the calendar may not be a Sunday — offset so rows are weekdays
  const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  data.days.forEach((day, i) => {
    const slot = ringSlot(i + first);
    const base = { x: slot.x, z: slot.z, rot: -slot.a, seed: i * 1.37, ref: { kind: 'day' as const, index: i } };
    if (day.count === 0) {
      pieces.push({ ...base, shape: 'box', y: 0, w: 3.6, d: 4.6, h: 0.6, lit: 0, style: 1, accent: 0.5 });
    } else {
      const h = 10 + 20 * Math.sqrt(day.count);
      const shapes: Shape[] = ['box', 'hex', 'taper', 'cyl'];
      pieces.push({ ...base, shape: shapes[i % 4], y: 0, w: 4.2, d: 4.6, h, lit: Math.min(0.7, 0.22 + 0.1 * day.level), style: 2, accent: 0 });
      beacons.push({ x: slot.x, y: h + 1, z: slot.z, phase: (i % 7) / 7, color: 0 });
    }
  });
  return { pieces, beacons };
}

/**
 * Repository quarter at the ring's centre. Each public repository is a landmark
 * whose stacked sections follow its real language byte shares; its height grows
 * with commit count (log scale).
 */
export function buildRepoLandmarks(repos: Repo[]) {
  const own = repos.filter((r) => !r.fork);
  const pieces: Piece[] = [];
  const spots: { name: string; x: number; z: number; top: number; radius: number }[] = [];
  const n = own.length;
  own.forEach((repo, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
    const rr = n === 1 ? 0 : Math.min(40, 16 + n * 3);
    const x = RING.x + Math.cos(a) * rr;
    const z = RING.z + Math.sin(a) * rr;
    const height = 34 + 16 * Math.log2(1 + (repo.commits ?? 1));
    const langs = Object.entries(repo.languages).sort((p, q) => q[1] - p[1]);
    const total = langs.reduce((s, [, b]) => s + b, 0) || 1;
    const fw = n === 1 ? 16 : 11;
    // plinth
    pieces.push({ shape: 'hex', x, y: 0, z, w: fw * 1.9, d: fw * 1.9, h: 3, rot: 0, seed: i, lit: 0.2, style: 1, accent: 0.5, ref: { kind: 'repo', name: repo.name } });
    let y = 3;
    let width = fw;
    const shapes: Shape[] = ['box', 'hex', 'cyl', 'taper'];
    (langs.length ? langs : [['Other', 1] as [string, number]]).forEach(([lang, bytes], k) => {
      const seg = Math.max(2.2, height * (bytes / total));
      const st = languageStyle(lang);
      pieces.push({ shape: shapes[k % shapes.length], x, y, z, w: width, d: width, h: seg, rot: k * 0.4, seed: i * 10 + k, lit: 0.55, style: st.style, accent: st.accent, ref: { kind: 'repo', name: repo.name } });
      y += seg;
      width *= 0.82;
    });
    // mast
    pieces.push({ shape: 'cyl', x, y, z, w: 1.2, d: 1.2, h: 14, rot: 0, seed: i, lit: 0, style: 1, accent: 1, ref: { kind: 'repo', name: repo.name } });
    spots.push({ name: repo.name, x, z, top: y + 14, radius: fw });
  });
  return { pieces, spots };
}
