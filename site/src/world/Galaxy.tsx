import { Html } from '@react-three/drei';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TECH, type TechPlanet } from '../content';
import { useNexusFrame } from './clock';
import { Planet } from './Planet';

export const GALAXY_LOOP = 24;
/** Where the technology galaxy floats, high above the city. */
export const GALAXY_POS: [number, number, number] = [420, 470, 820];
const TILT: [number, number, number] = [0.28, 0, -0.12];

function iconTexture(path: string, color: string) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10,14,40,0.85)');
  grad.addColorStop(0.62, 'rgba(10,14,40,0.75)');
  grad.addColorStop(0.64, color);
  grad.addColorStop(0.68, 'rgba(10,14,40,0.0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(size / 2 - 60, size / 2 - 60);
  g.scale(5, 5);
  g.fillStyle = '#ffffff';
  g.fill(new Path2D(path));
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function OrbitLine({ radius, color }: { radius: number; color: string }) {
  const geo = useMemo(() => {
    const pts = Array.from({ length: 257 }, (_, i) => {
      const a = (i / 256) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    });
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [radius]);
  return (
    // @ts-expect-error — R3F's <line> collides with the SVG intrinsic element type
    <line geometry={geo}>
      <lineBasicMaterial color={color} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
    </line>
  );
}

function TechBody({ p, core, selected, onSelect, labels }: { p: TechPlanet; core: THREE.Vector3; selected: boolean; onSelect?: (id: string) => void; labels: boolean }) {
  const pivot = useRef<THREE.Group>(null!);
  const spin = useRef<THREE.Group>(null!);
  const icon = useMemo(() => iconTexture(p.iconPath, p.color), [p]);
  useNexusFrame((t) => {
    const a = (p.phase + (p.laps * t) / GALAXY_LOOP) * Math.PI * 2;
    pivot.current.position.set(Math.cos(a) * p.orbit, Math.sin(a * 2) * p.tilt * 10, Math.sin(a) * p.orbit);
    spin.current.rotation.y = (t / GALAXY_LOOP) * Math.PI * 2;
  });
  return (
    <group ref={pivot}>
      <group ref={spin}>
        <Planet
          texture={p.texture}
          radius={p.size}
          light={core}
          pointLight
          tint={p.color}
          tintAmount={0.55}
          atmosphere={p.color}
          exposure={1.25}
          segments={48}
          ring={p.ring ? { inner: 1.4, outer: 2.3, tilt: [Math.PI / 2.3, 0, 0.2], tint: p.color } : undefined}
          onClick={onSelect ? (e) => ((e as { stopPropagation(): void }).stopPropagation(), onSelect(p.id)) : undefined}
          onPointerOver={onSelect ? () => (document.body.style.cursor = 'pointer') : undefined}
          onPointerOut={onSelect ? () => (document.body.style.cursor = '') : undefined}
        />
      </group>
      <sprite position={[0, p.size + 10, 0]} scale={[13, 13, 1]}>
        <spriteMaterial map={icon} transparent depthWrite={false} opacity={selected ? 1 : 0.92} />
      </sprite>
      {labels && (
        <Html position={[0, -p.size - 5, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`planet-label ${selected ? 'is-selected' : ''}`}>{p.label}</div>
        </Html>
      )}
    </group>
  );
}

export function Galaxy({ selected, onSelect, labels = true }: { selected?: string | null; onSelect?: (id: string) => void; labels?: boolean }) {
  const core = useMemo(() => new THREE.Vector3(...GALAXY_POS), []);
  const glow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.15, 'rgba(200,190,255,0.85)');
    grad.addColorStop(0.4, 'rgba(120,110,255,0.25)');
    grad.addColorStop(1, 'rgba(60,80,200,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group position={GALAXY_POS}>
      <mesh>
        <sphereGeometry args={[16, 48, 24]} />
        <meshBasicMaterial color={new THREE.Color('#d9d2ff').multiplyScalar(3)} toneMapped={false} fog={false} />
      </mesh>
      <sprite scale={[150, 150, 1]}>
        <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <group rotation={TILT}>
        {TECH.map((p) => (
          <OrbitLine key={p.id} radius={p.orbit} color={p.color} />
        ))}
        {TECH.map((p) => (
          <TechBody key={p.id} p={p} core={core} selected={selected === p.id} onSelect={onSelect} labels={labels} />
        ))}
      </group>
      {labels && (
        <Html position={[0, -27, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="planet-label core-label">youbinpark0408-web</div>
        </Html>
      )}
    </group>
  );
}
