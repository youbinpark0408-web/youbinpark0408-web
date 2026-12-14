import { AdaptiveDpr, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { IDENTITY, PROJECTS, TECH, techEvidence } from './content';
import { currentSeason, fmtDate, ownRepos, type GithubData } from './data';
import { useNexusFrame } from './world/clock';
import { GALAXY_POS } from './world/Galaxy';
import { buildRepoLandmarks, ringSlot, RING } from './world/layout';
import { HERO, STATION_POS, World, type Quality, type Selection } from './world/World';

type View = 'hero' | 'district' | 'galaxy' | 'station';
interface Shot {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const G = v(...GALAXY_POS);
const S = v(...STATION_POS);
const SHOTS: Record<View, Shot> = {
  hero: { pos: HERO.pos.clone(), target: HERO.target.clone().lerp(HERO.pos, 0.75) },
  district: { pos: v(RING.x + 170, 120, RING.z + 190), target: v(RING.x, 12, RING.z) },
  galaxy: { pos: G.clone().add(v(0, 150, 360)), target: G.clone().add(v(0, -10, 0)) },
  station: { pos: S.clone().add(v(-110, 35, 120)), target: S.clone() },
};

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Smooth camera flights between shots + cinematic autopilot. */
function Director({ shot, autopilot, controls }: { shot: Shot | null; autopilot: boolean; controls: React.RefObject<OrbitControlsImpl> }) {
  const camera = useThree((s) => s.camera);
  const flight = useRef<{ from: Shot; to: Shot; t: number } | null>(null);
  const path = useMemo(() => {
    const pts = [
      HERO.pos,
      v(RING.x + 210, 90, RING.z + 160),
      v(RING.x - 150, 60, RING.z + 60),
      v(-260, 140, -120),
      v(-120, 260, -520),
      G.clone().add(v(260, 80, 320)),
      G.clone().add(v(-300, 120, 120)),
      S.clone().add(v(-160, 40, 160)),
      v(420, 160, -60),
    ];
    return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  }, []);
  const look = useMemo(() => {
    const pts = [HERO.target.clone().lerp(HERO.pos, 0.7), v(RING.x, 20, RING.z), v(RING.x, 30, RING.z - 40), v(0, 120, -300), v(-300, 300, -700), G, G, S, v(0, 80, -200)];
    return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  }, []);
  const autoT = useRef(0);

  useEffect(() => {
    if (!shot || !controls.current) return;
    flight.current = { from: { pos: camera.position.clone(), target: controls.current.target.clone() }, to: shot, t: 0 };
  }, [shot, camera, controls]);

  useNexusFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    if (autopilot) {
      autoT.current = (autoT.current + dt / 90) % 1;
      const p = path.getPointAt(autoT.current);
      camera.position.lerp(p, 0.05);
      c.target.lerp(look.getPointAt(autoT.current), 0.05);
      c.update();
      return;
    }
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + dt / 2.4);
      const k = ease(f.t);
      camera.position.lerpVectors(f.from.pos, f.to.pos, k);
      // arc upward mid-flight for long hops
      const hop = f.from.pos.distanceTo(f.to.pos);
      camera.position.y += Math.sin(k * Math.PI) * Math.min(220, hop * 0.18);
      c.target.lerpVectors(f.from.target, f.to.target, k);
      c.update();
      if (f.t >= 1) flight.current = null;
    }
  });
  return null;
}

function Heatmap({ data, onPick }: { data: GithubData; onPick: (i: number) => void }) {
  const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  const cells = [...Array(first).fill(null), ...data.days.map((d, i) => ({ ...d, i }))];
  return (
    <div className="heatmap" role="img" aria-label={`${data.totals.contributions} contributions in the last year`}>
      {cells.map((c, k) =>
        c ? (
          <button key={k} className={`hm l${c.level}`} title={`${c.count} on ${fmtDate(c.date)}`} onClick={() => onPick(c.i)} aria-label={`${c.count} contributions on ${c.date}`} />
        ) : (
          <span key={k} className="hm empty" />
        ),
      )}
    </div>
  );
}

function Telemetry({ data, onPickDay }: { data: GithubData; onPickDay: (i: number) => void }) {
  const d = data.derived;
  const own = ownRepos(data);
  const commits = own.reduce((s, r) => s + (r.commits ?? 0), 0);
  const stats: [string, string | number][] = [
    ['Contributions · 1y', data.totals.contributions],
    ['Active days', d.activeDays],
    ['Longest streak', `${d.streak.longest}d`],
    ['Current streak', `${d.streak.current}d`],
    ['Public repos', own.length],
    ['Commits (default branches)', commits],
  ];
  return (
    <section className="panel telemetry">
      <header>
        <div className="eyebrow">DEVELOPER TELEMETRY</div>
        <div className="muted">Source: GitHub {data.source === 'graphql' ? 'GraphQL' : 'public'} API · {fmtDate(data.generatedAt.slice(0, 10))}</div>
      </header>
      <div className="stat-grid">
        {stats.map(([k, val]) => (
          <div key={k} className="stat">
            <b>{val}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <Heatmap data={data} onPick={onPickDay} />
      <div className="lang-bar" aria-label="Language distribution">
        {d.languages.map((l) => (
          <i key={l.name} style={{ flexGrow: l.share }} className={`lang-${l.name.toLowerCase()}`} title={`${l.name} ${(l.share * 100).toFixed(1)}%`} />
        ))}
      </div>
      <div className="lang-legend">
        {d.languages.map((l) => (
          <span key={l.name}>
            <i className={`dot lang-${l.name.toLowerCase()}`} />
            {l.name} {(l.share * 100).toFixed(1)}%
          </span>
        ))}
      </div>
    </section>
  );
}

function Inspector({ data, selection, onClose }: { data: GithubData; selection: Selection; onClose: () => void }) {
  if (!selection) return null;
  let body: React.ReactNode = null;
  if (selection.kind === 'day') {
    const day = data.days[selection.index];
    const weekday = new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    body = (
      <>
        <div className="eyebrow">CONTRIBUTION LOT</div>
        <h2>{fmtDate(day.date)}</h2>
        <p className="muted">{weekday}</p>
        <div className="big-num">
          {day.count}
          <span>{day.count === 1 ? 'contribution' : 'contributions'}</span>
        </div>
        <p className="muted">{day.count ? 'A lit tower stands on this lot.' : 'An empty lot — waiting for the next commit.'}</p>
      </>
    );
  } else if (selection.kind === 'repo') {
    const repo = data.repos.find((r) => r.name === selection.name);
    const info = PROJECTS[selection.name];
    const total = repo ? Object.values(repo.languages).reduce((a, b) => a + b, 0) : 0;
    body = (
      <>
        <div className="eyebrow">{selection.name === IDENTITY.login ? 'ORBITAL STATION' : 'LANDMARK'} · PROJECT PORTAL</div>
        <h2>{info?.title ?? selection.name}</h2>
        {info && <p className="lead">{info.tagline}</p>}
        <p>{info?.summary ?? repo?.description ?? 'No description on GitHub yet.'}</p>
        {info && (
          <ul className="chips">
            {info.stack.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        {repo && (
          <dl className="facts">
            <div>
              <dt>Commits</dt>
              <dd>{repo.commits ?? '—'}</dd>
            </div>
            <div>
              <dt>Stars</dt>
              <dd>{repo.stars}</dd>
            </div>
            <div>
              <dt>Last push</dt>
              <dd>{fmtDate(repo.pushedAt.slice(0, 10))}</dd>
            </div>
            {total > 0 && (
              <div className="wide">
                <dt>Languages (architecture sections)</dt>
                <dd>
                  {Object.entries(repo.languages)
                    .map(([k, b]) => `${k} ${((b / total) * 100).toFixed(1)}%`)
                    .join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        )}
        <div className="links">
          <a href={repo?.url ?? `${IDENTITY.github}/${selection.name}`} target="_blank" rel="noreferrer">
            Repository ↗
          </a>
          {repo?.homepage && (
            <a href={repo.homepage} target="_blank" rel="noreferrer">
              Live site ↗
            </a>
          )}
        </div>
      </>
    );
  } else {
    const t = TECH.find((x) => x.id === selection.id)!;
    body = (
      <>
        <div className="eyebrow">TECHNOLOGY GALAXY</div>
        <h2>{t.label}</h2>
        <p>{t.blurb}</p>
        <div className="evidence">
          <span>Public evidence</span>
          {techEvidence(t.id, data)}
        </div>
      </>
    );
  }
  return (
    <aside className="panel inspector" aria-live="polite">
      <button className="close" onClick={onClose} aria-label="Close">
        ×
      </button>
      {body}
    </aside>
  );
}

export function Explorer({ data }: { data: GithubData }) {
  const controls = useRef<OrbitControlsImpl>(null!);
  const coarse = useMemo(() => matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4, []);
  const [quality, setQuality] = useState<Quality>(coarse ? 'low' : 'high');
  const [night, setNight] = useState(true);
  const [autopilot, setAutopilot] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [view, setView] = useState<View>('hero');
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<'telemetry' | null>(null);
  const [loaded, setLoaded] = useState(false);
  const season = currentSeason();
  const dpr = quality === 'high' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);
  const spots = useMemo(() => buildRepoLandmarks(data.repos).spots, [data]);

  const go = (vw: View) => {
    setAutopilot(false);
    setView(vw);
    setShot({ ...SHOTS[vw] });
  };

  const select = (s: Selection) => {
    setSelection(s);
    setAutopilot(false);
    if (!s) return;
    if (s.kind === 'repo') {
      const spot = spots.find((x) => x.name === s.name);
      if (spot) setShot({ pos: v(spot.x + 60, spot.top * 0.7 + 10, spot.z + 80), target: v(spot.x, spot.top * 0.5, spot.z) });
      else if (s.name === IDENTITY.login) setShot({ ...SHOTS.station });
    } else if (s.kind === 'day') {
      const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
      const sl = ringSlot(s.index + first);
      const out = v(sl.x - RING.x, 0, sl.z - RING.z).normalize();
      setShot({ pos: v(sl.x + out.x * 70, 55, sl.z + out.z * 70), target: v(sl.x, 4, sl.z) });
    }
  };

  useEffect(() => {
    const initial = new URLSearchParams(location.search).get('view') as View | null;
    if (initial && initial in SHOTS) setTimeout(() => go(initial), 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelection(null);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`explorer ${night ? 'is-night' : 'is-day'}`}>
      <Canvas
        dpr={dpr}
        gl={{ antialias: quality === 'low', powerPreference: 'high-performance' }}
        camera={{ position: HERO.pos.toArray(), fov: 45, near: 0.5, far: 20000 }}
        onPointerMissed={() => setSelection(null)}
        onCreated={() => setTimeout(() => setLoaded(true), 300)}
      >
        <Suspense fallback={null}>
          <World data={data} quality={quality} night={night} season={season} selection={selection} onSelect={select} labels dpr={dpr} bloom={quality === 'high'} />
          <Director shot={shot} autopilot={autopilot} controls={controls} />
        </Suspense>
        <OrbitControls
          ref={controls}
          makeDefault
          target={SHOTS.hero.target.toArray()}
          enableDamping
          dampingFactor={0.06}
          minDistance={12}
          maxDistance={2600}
          maxPolarAngle={Math.PI * 0.495}
          onStart={() => setAutopilot(false)}
        />
        <PerformanceMonitor onDecline={() => setQuality('low')} flipflops={2} />
        <AdaptiveDpr pixelated={false} />
      </Canvas>

      <div className={`intro ${loaded ? 'is-gone' : ''}`}>
        <div className="eyebrow">NEXUS 2077</div>
        <div className="loader" />
      </div>

      <header className="brand">
        <div className="eyebrow">NEXUS 2077 · DEVELOPER UNIVERSE</div>
        <h1>{IDENTITY.login}</h1>
        <p>
          {IDENTITY.role} — <em>{IDENTITY.motto}</em>
        </p>
        <p className="ko" lang="ko">
          {IDENTITY.ko}
        </p>
      </header>

      <nav className="dock" aria-label="Universe navigation">
        {(
          [
            ['hero', 'City'],
            ['district', 'Metropolis'],
            ['galaxy', 'Galaxy'],
            ['station', 'Station'],
          ] as [View, string][]
        ).map(([k, label]) => (
          <button key={k} className={view === k && !autopilot ? 'is-on' : ''} onClick={() => go(k)}>
            {label}
          </button>
        ))}
        <span className="sep" />
        <button className={panel === 'telemetry' ? 'is-on' : ''} onClick={() => setPanel(panel ? null : 'telemetry')}>
          Telemetry
        </button>
        <button className={autopilot ? 'is-on' : ''} onClick={() => setAutopilot(!autopilot)} aria-pressed={autopilot}>
          Autopilot
        </button>
        <button onClick={() => setNight(!night)} aria-pressed={!night}>
          {night ? 'Day' : 'Night'}
        </button>
        <button onClick={() => setQuality(quality === 'high' ? 'low' : 'high')} title="Graphics quality">
          {quality === 'high' ? 'HQ' : 'LQ'}
        </button>
      </nav>

      {panel === 'telemetry' && <Telemetry data={data} onPickDay={(i) => (go('district'), select({ kind: 'day', index: i }))} />}
      <Inspector data={data} selection={selection} onClose={() => setSelection(null)} />

      <footer className="hint">
        <span>Drag to orbit · Scroll / pinch to zoom · Tap buildings, planets and the station</span>
        <a href={IDENTITY.github} target="_blank" rel="noreferrer">
          GitHub ↗
        </a>
      </footer>
    </div>
  );
}
