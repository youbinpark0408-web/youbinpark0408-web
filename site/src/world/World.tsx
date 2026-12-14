import { Environment, Lightformer } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GithubData, Season } from '../data';
import { Buildings } from './Buildings';
import { facadeUniforms } from './facade';
import { Galaxy } from './Galaxy';
import { Ground } from './Ground';
import { buildDistrict, buildRepoLandmarks, buildSkyline, RING, type Piece } from './layout';
import { Beacons, Fireworks, Hologram, LifeClock, Snow, Traffic } from './Life';
import { Planet } from './Planet';
import { Fleet, Station, type ShipPath } from './Ships';
import { Sky } from './Sky';

export type Quality = 'high' | 'low';
export type Selection = { kind: 'day'; index: number } | { kind: 'repo'; name: string } | { kind: 'tech'; id: string } | null;

/** Hero composition shared by the banner render and the explorer intro. */
export const HERO = {
  pos: new THREE.Vector3(330, 64, 210),
  target: new THREE.Vector3(-40, 120, -560),
};
const heroFrame = () => {
  const fwd = HERO.target.clone().sub(HERO.pos).normalize();
  const right = fwd.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(fwd).normalize();
  return { fwd, right, up };
};

export const STATION_POS: [number, number, number] = (() => {
  const { fwd, right, up } = heroFrame();
  const p = HERO.pos.clone().addScaledVector(fwd, 980).addScaledVector(right, -600).addScaledVector(up, 250);
  return [p.x, p.y, p.z];
})();

/** Place sky bodies relative to the hero camera so the banner composition is stable. */
function useSkyLayout() {
  return useMemo(() => {
    const { fwd, right, up } = heroFrame();
    const at = (d: number, r: number, u: number) => HERO.pos.clone().addScaledVector(fwd, d).addScaledVector(right, r).addScaledVector(up, u);
    const planet = at(7200, 2900, 1250);
    const moon = at(9000, -3000, 2650);
    const sunDir = right.clone().multiplyScalar(-0.85).addScaledVector(up, 0.38).addScaledVector(fwd, 0.08).normalize();
    const ships: ShipPath[] = [
      { d: 170, h: 26, w: 260, laps: 1, off: 0.1, scale: 1.6, v: 'courier' as const, bank: -0.12 },
      { d: 260, h: 58, w: 340, laps: -1, off: 0.55, scale: 1.8, v: 'courier' as const, bank: 0.1 },
      { d: 620, h: 95, w: 760, laps: 1, off: 0.35, scale: 3.2, v: 'freighter' as const, bank: 0 },
      { d: 1100, h: 210, w: 1300, laps: -1, off: 0.8, scale: 4, v: 'freighter' as const, bank: 0 },
      { d: 900, h: 280, w: 1200, laps: 1, off: 0.2, scale: 3, v: 'satellite' as const, bank: 0.4 },
      { d: 420, h: 90, w: 520, laps: 2, off: 0.7, scale: 1.4, v: 'courier' as const, bank: -0.2 },
    ].map((s) => {
      const a = at(s.d, -s.w, s.h);
      const b = at(s.d * 1.08, s.w, s.h + 12);
      const [from, to] = s.laps > 0 ? [a, b] : [b, a];
      return { from: from.toArray(), to: to.toArray(), laps: Math.abs(s.laps), offset: s.off, scale: s.scale, variant: s.v, bank: s.bank } as ShipPath;
    });
    const fireworks = [
      [620, 60, 170],
      [780, 300, 230],
      [900, 520, 150],
      [700, 160, 280],
    ].map(([d, r, u]) => at(d, r, u).toArray() as [number, number, number]);
    return { planet: planet.toArray() as [number, number, number], moon: moon.toArray() as [number, number, number], sunDir, ships, fireworks };
  }, []);
}

function Atmosphere({ night }: { night: boolean }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.fog = new THREE.FogExp2(night ? '#282a5a' : '#9fb4da', night ? 0.00085 : 0.0007);
    facadeUniforms.uNight.value = night ? 1 : 0;
    return () => {
      scene.fog = null;
    };
  }, [scene, night]);
  return null;
}

export interface WorldProps {
  data: GithubData;
  quality: Quality;
  night: boolean;
  season: Season;
  /** Interactive selection, null in render modes. */
  selection?: Selection;
  onSelect?: (s: Selection) => void;
  labels?: boolean;
  dpr: number;
  bloom?: boolean;
  /** skip AO + MSAA (used for supersampled CPU renders, where SSAA already anti-aliases) */
  lite?: boolean;
}

export function World({ data, quality, night, season, selection, onSelect, labels = false, dpr, bloom = true, lite = false }: WorldProps) {
  const sky = useSkyLayout();
  const skyline = useMemo(() => buildSkyline(quality), [quality]);
  const district = useMemo(() => buildDistrict(data), [data]);
  const repos = useMemo(() => buildRepoLandmarks(data.repos), [data]);
  const beacons = useMemo(() => [...skyline.beacons, ...district.beacons], [skyline, district]);
  const pick = onSelect ? (p: Piece) => p.ref && onSelect(p.ref) : undefined;
  const sun = useMemo(() => sky.sunDir.clone().multiplyScalar(1000), [sky]);

  return (
    <>
      <Atmosphere night={night} />
      <LifeClock dpr={dpr} />
      <Sky day={night ? 0 : 1} sunDir={sky.sunDir} hi={quality === 'high'} />
      <hemisphereLight args={[night ? '#5a5fb0' : '#cfe0ff', night ? '#0a0d1f' : '#3a4060', night ? 0.34 : 1.1]} />
      <directionalLight position={sun} intensity={night ? 1.1 : 3.2} color={night ? '#a9a6ff' : '#fff3e2'} />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={[night ? '#05071a' : '#8fa8d8']} />
        <Lightformer form="rect" intensity={night ? 0.55 : 3} color={night ? '#6c5cff' : '#ffffff'} scale={[40, 6, 1]} position={[0, 12, -30]} />
        <Lightformer form="rect" intensity={night ? 0.5 : 2} color={night ? '#3fc8ff' : '#dfeaff'} scale={[60, 3, 1]} position={[0, 2, 30]} rotation-y={Math.PI} />
        <Lightformer form="ring" intensity={night ? 1.2 : 3} color={night ? '#b9a8ff' : '#fff4dd'} scale={8} position={[-25, 18, -10]} />
        <Lightformer form="rect" intensity={night ? 0.6 : 1.5} color="#ffd9b8" scale={[20, 2, 1]} position={[30, 1, 0]} rotation-y={-Math.PI / 2} />
      </Environment>

      <Planet
        texture="8k_saturn.jpg"
        radius={1450}
        segments={192}
        position={sky.planet}
        rotation={[0.25, 0.4, -0.18]}
        light={sky.sunDir}
        tint="#b3a8ff"
        tintAmount={0.4}
        atmosphere="#8fd8ff"
        exposure={night ? 0.78 : 1.1}
        ring={{ inner: 1.25, outer: 2.25, tilt: [Math.PI / 2 - 0.32, 0.12, -0.22], tint: '#c7bbff' }}
      />
      <Planet texture="2k_neptune.jpg" radius={230} position={sky.moon} light={sky.sunDir} tint="#7fc8ff" tintAmount={0.35} atmosphere="#9fe6ff" exposure={0.95} />

      <Ground />
      <Buildings pieces={skyline.pieces} />
      <Buildings pieces={district.pieces} onPick={pick} />
      <Buildings pieces={repos.pieces} onPick={pick} />
      {repos.spots.map((s) => (
        <Hologram key={s.name} position={[s.x, s.top - 10, s.z]} radius={s.radius * 1.1} color={selection?.kind === 'repo' && selection.name === s.name ? '#ffffff' : '#7fe3ff'} />
      ))}
      <Beacons beacons={beacons} />
      <Traffic density={quality === 'high' ? 1 : 0.45} />
      <Fleet paths={sky.ships} />
      <Station position={STATION_POS} scale={1.3} onClick={onSelect ? (e) => (e.stopPropagation(), onSelect({ kind: 'repo', name: 'youbinpark0408-web' })) : undefined} />
      <Galaxy selected={selection?.kind === 'tech' ? selection.id : null} onSelect={onSelect ? (id) => onSelect({ kind: 'tech', id }) : undefined} labels={labels} />

      {season !== 'none' && (
        <>
          <Snow center={[RING.x, 0, RING.z - 120]} radius={quality === 'high' ? 520 : 320} count={quality === 'high' ? 9000 : 3000} />
          <Snow center={[HERO.pos.x - 60, 0, HERO.pos.z - 90]} radius={150} count={quality === 'high' ? 7000 : 2500} top={140} />
        </>
      )}
      {season === 'newyear' && <Fireworks spots={sky.fireworks} />}

      {bloom && (
        <EffectComposer multisampling={quality === 'high' && !lite ? 4 : 0} enableNormalPass={false}>
          {quality === 'high' && !lite ? <N8AO aoRadius={9} distanceFalloff={1.2} intensity={2.2} quality="high" halfRes={false} color="#05061a" /> : <></>}
          <Bloom mipmapBlur intensity={night ? 0.75 : 0.3} luminanceThreshold={0.7} luminanceSmoothing={0.25} radius={0.72} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.28} darkness={0.62} />
        </EffectComposer>
      )}
    </>
  );
}
