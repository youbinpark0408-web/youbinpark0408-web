import { Html } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { IDENTITY } from './content';
import { currentSeason, fmtDate, type GithubData } from './data';
import { nexusClock, TAU, useNexusFrame } from './world/clock';
import { GALAXY_POS } from './world/Galaxy';
import { ringSlot, RING, buildRepoLandmarks } from './world/layout';
import { HERO, STATION_POS, World } from './world/World';

/**
 * Deterministic render target for scripts/render-assets.mjs.
 * ?render=banner|metropolis|galaxy|portal-<repo>  — the page exposes
 * window.__nexus.frame(t) which steps the world to time t and renders once.
 */
export type RenderMode = string;

export const RENDER_LOOPS: Record<string, number> = { banner: 12, metropolis: 24, galaxy: 24 };

declare global {
  interface Window {
    __nexus?: { ready: boolean; loop: number; frame: (t: number) => Promise<void> };
  }
}

function Driver({ loop }: { loop: number }) {
  const advance = useThree((s) => s.advance);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    nexusClock.manual = true;
    const frame = async (t: number) => {
      nexusClock.t = t;
      advance(performance.now());
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    };
    let alive = true;
    (async () => {
      // warm-up: compile shaders, bake environment, settle Html labels
      for (let i = 0; i < 6 && alive; i++) await frame(0);
      gl.getContext().finish();
      if (alive) window.__nexus = { ready: true, loop, frame };
    })();
    return () => {
      alive = false;
    };
  }, [advance, gl, loop]);
  return null;
}

function Rig({ mode, data }: { mode: string; data: GithubData }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const repoSpots = useMemo(() => buildRepoLandmarks(data.repos).spots, [data]);
  useNexusFrame((t) => {
    if (mode === 'banner') {
      const p = (t / RENDER_LOOPS.banner) * TAU;
      const fwd = HERO.target.clone().sub(HERO.pos).normalize();
      const right = fwd.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
      camera.position.copy(HERO.pos).addScaledVector(right, Math.sin(p) * 16).addScaledVector(fwd, Math.cos(p) * 10 - 10);
      camera.position.y += Math.sin(p * 2) * 2.5;
      camera.lookAt(HERO.target.clone().addScaledVector(right, Math.sin(p) * 40));
      camera.fov = 38;
    } else if (mode === 'metropolis') {
      const a = (t / RENDER_LOOPS.metropolis) * TAU + 0.9;
      camera.position.set(RING.x + Math.cos(a) * 225, 88, RING.z + Math.sin(a) * 225);
      camera.lookAt(RING.x, 34, RING.z);
      camera.fov = 40;
    } else if (mode === 'galaxy') {
      const a = Math.sin((t / RENDER_LOOPS.galaxy) * TAU) * 0.18;
      const g = new THREE.Vector3(...GALAXY_POS);
      camera.position.set(g.x + Math.sin(a) * 380, g.y + 95, g.z + Math.cos(a) * 380);
      camera.lookAt(g.x, g.y + 30, g.z);
      camera.fov = 42;
    } else if (mode.startsWith('portal-')) {
      const name = mode.slice(7);
      // the profile repository is portrayed by the orbital station
      const spot = name === IDENTITY.login ? undefined : repoSpots.find((s) => s.name === name);
      if (spot) {
        camera.position.set(spot.x + 58, 20, spot.z + 74);
        camera.lookAt(spot.x, spot.top * 0.55, spot.z);
        camera.fov = 60;
        camera.updateProjectionMatrix();
        return;
      } else {
        const s = new THREE.Vector3(...STATION_POS);
        camera.position.set(s.x - 70, s.y - 34, s.z + 95);
        camera.lookAt(s.x + 10, s.y + 8, s.z);
      }
      camera.fov = 40;
    }
    camera.near = 0.5;
    camera.far = 20000;
    camera.updateProjectionMatrix();
  });
  return null;
}

function MetropolisLabels({ data }: { data: GithubData }) {
  const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  const top = data.days
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => d.count > 0)
    .sort((a, b) => b.d.count - a.d.count)
    .slice(0, 3);
  return (
    <>
      {top.map(({ d, i }) => {
        const s = ringSlot(i + first);
        const h = 10 + 20 * Math.sqrt(d.count);
        return (
          <Html key={d.date} position={[s.x, h + 8, s.z]} center zIndexRange={[20, 0]}>
            <div className="callout">
              <b>{d.count}</b> contributions
              <span>{fmtDate(d.date)}</span>
            </div>
          </Html>
        );
      })}
    </>
  );
}

export function RenderStage({ mode, data }: { mode: string; data: GithubData }) {
  const loop = RENDER_LOOPS[mode] ?? 12;
  const season = currentSeason();
  const d = data.derived;
  return (
    <div className={`render-stage render-${mode.split('-')[0]}`}>
      <Canvas
        frameloop="never"
        dpr={1}
        gl={{ preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' }}
        camera={{ position: [0, 100, 300], fov: 40, near: 0.5, far: 20000 }}
      >
        <Suspense fallback={null}>
          <World data={data} quality="high" night season={season} labels={mode === 'galaxy'} dpr={1} />
          {mode === 'metropolis' && <MetropolisLabels data={data} />}
          <Rig mode={mode} data={data} />
          <Driver loop={loop} />
        </Suspense>
      </Canvas>

      {mode === 'banner' && (
        <div className="banner-copy">
          <div className="eyebrow">NEXUS 2077 · DEVELOPER UNIVERSE</div>
          <h1>{IDENTITY.login}</h1>
          <div className="role">{IDENTITY.role}</div>
          <p>{IDENTITY.motto}</p>
        </div>
      )}
      {mode === 'metropolis' && (
        <div className="stage-legend">
          <div className="eyebrow">LIVING CONTRIBUTION METROPOLIS</div>
          <div className="legend-row">
            <span>
              <b>{data.days.length}</b> days mapped
            </span>
            <span>
              <b>{data.totals.contributions}</b> contributions
            </span>
            <span>
              <b>{d.activeDays}</b> active {d.activeDays === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="legend-note">
            Each lot is one day ({fmtDate(d.firstDay!)} – {fmtDate(d.lastDay!)}). Towers rise and light up with real activity.
          </div>
        </div>
      )}
      {mode === 'galaxy' && (
        <div className="stage-legend top">
          <div className="eyebrow">TECHNOLOGY GALAXY</div>
        </div>
      )}
    </div>
  );
}
