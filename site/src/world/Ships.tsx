import { useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { LOOP, useNexusFrame } from './clock';

/** Procedural spacecraft, satellites and the NEXUS orbital station. */

const hull = new THREE.MeshStandardMaterial({ color: '#b4bce0', metalness: 0.8, roughness: 0.3, envMapIntensity: 2.2 });
const dark = new THREE.MeshStandardMaterial({ color: '#1c2238', metalness: 0.7, roughness: 0.4 });
const panel = new THREE.MeshStandardMaterial({ color: '#1b2758', metalness: 0.9, roughness: 0.15, emissive: '#2a3f9a', emissiveIntensity: 0.55, envMapIntensity: 2 });
const glowCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fe3ff').multiplyScalar(7), toneMapped: false });
const glowLav = new THREE.MeshBasicMaterial({ color: new THREE.Color('#b9a8ff').multiplyScalar(3.5), toneMapped: false });
const glowWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd6b0').multiplyScalar(3), toneMapped: false });

export type ShipVariant = 'courier' | 'freighter' | 'satellite';

function ShipModel({ variant }: { variant: ShipVariant }) {
  if (variant === 'satellite')
    return (
      <group>
        <mesh material={hull}>
          <boxGeometry args={[2.2, 2.2, 3.2]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={panel} position={[s * 6.2, 0, 0]}>
            <boxGeometry args={[9, 0.15, 2.8]} />
          </mesh>
        ))}
        <mesh material={dark} position={[0, 1.8, 0]} rotation={[0.4, 0, 0]}>
          <coneGeometry args={[1.4, 1, 24, 1, true]} />
        </mesh>
        <mesh material={glowLav} position={[0, 0, 1.7]}>
          <sphereGeometry args={[0.25, 8, 8]} />
        </mesh>
      </group>
    );
  if (variant === 'freighter')
    return (
      <group>
        <mesh material={hull}>
          <boxGeometry args={[5, 3.2, 22]} />
        </mesh>
        <mesh material={dark} position={[0, 0.4, -2]}>
          <boxGeometry args={[7.5, 2.2, 12]} />
        </mesh>
        <mesh material={hull} position={[0, 0.9, 11.5]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.6, 2.4, 3, 6]} />
        </mesh>
        {[-2.2, 2.2].map((x) => (
          <mesh key={x} material={glowCyan} position={[x, 0, -11.4]}>
            <sphereGeometry args={[1.05, 12, 12]} />
          </mesh>
        ))}
        {[-6, 0, 6].map((z) => (
          <mesh key={z} material={glowWarm} position={[2.55, 0.6, z]}>
            <boxGeometry args={[0.1, 0.35, 3]} />
          </mesh>
        ))}
      </group>
    );
  return (
    <group>
      <mesh material={hull} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.9, 5, 6, 16]} />
      </mesh>
      <mesh material={dark} position={[0, -0.1, -0.8]}>
        <boxGeometry args={[7.5, 0.18, 2.4]} />
      </mesh>
      <mesh material={dark} position={[0, 0.9, -2.2]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[0.15, 1.6, 1.6]} />
      </mesh>
      {[-1.6, 1.6].map((x) => (
        <group key={x} position={[x, -0.1, -1.6]}>
          <mesh material={hull} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.55, 2.6, 12]} />
          </mesh>
          <mesh material={glowCyan} position={[0, 0, -1.35]}>
            <sphereGeometry args={[0.5, 12, 12]} />
          </mesh>
        </group>
      ))}
      <mesh material={glowLav} position={[0, 0.5, 2.6]}>
        <sphereGeometry args={[0.18, 8, 8]} />
      </mesh>
    </group>
  );
}

export interface ShipPath {
  from: [number, number, number];
  to: [number, number, number];
  /** Whole traversals per LOOP. */
  laps: number;
  offset: number;
  scale: number;
  variant: ShipVariant;
  bank?: number;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

function Ship({ path }: { path: ShipPath }) {
  const ref = useRef<THREE.Group>(null!);
  const from = useMemo(() => new THREE.Vector3(...path.from), [path.from]);
  const to = useMemo(() => new THREE.Vector3(...path.to), [path.to]);
  useNexusFrame((t) => {
    const u = (((path.offset + (path.laps * t) / LOOP) % 1) + 1) % 1;
    tmpA.lerpVectors(from, to, u);
    ref.current.position.copy(tmpA);
    tmpB.copy(to);
    ref.current.lookAt(tmpB.add(tmpA).sub(from));
    ref.current.rotateZ(path.bank ?? 0);
    const fade = Math.min(1, u / 0.04, (1 - u) / 0.04);
    ref.current.scale.setScalar(path.scale * Math.max(0.0001, fade));
  });
  return (
    <group ref={ref}>
      <ShipModel variant={path.variant} />
    </group>
  );
}

export function Fleet({ paths }: { paths: ShipPath[] }) {
  return (
    <group>
      {paths.map((p, i) => (
        <Ship key={i} path={p} />
      ))}
    </group>
  );
}

/** The NEXUS orbital station — the Project Portal for this repository. */
export function Station({
  position,
  scale = 1,
  onClick,
}: {
  position: [number, number, number];
  scale?: number;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const ring = useRef<THREE.Group>(null!);
  useNexusFrame((t) => {
    ring.current.rotation.z = (t / LOOP) * (Math.PI / 2); // quarter turn per loop — ring is 4-fold symmetric, so it still loops
  });
  return (
    <group
      position={position}
      scale={scale}
      rotation={[0.35, 0.6, 0.1]}
      onClick={onClick}
      onPointerOver={() => onClick && (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh material={hull} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[4, 4, 26, 24]} />
      </mesh>
      {[-8, -3, 2, 7].map((z) => (
        <mesh key={z} material={glowWarm} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, z]}>
          <cylinderGeometry args={[4.05, 4.05, 0.5, 24, 1, true]} />
        </mesh>
      ))}
      <mesh material={dark} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 14]}>
        <cylinderGeometry args={[2, 4, 4, 24]} />
      </mesh>
      <mesh material={glowCyan} position={[0, 0, 16.4]}>
        <sphereGeometry args={[1.4, 16, 16]} />
      </mesh>
      <mesh material={hull} position={[0, 0, -15]}>
        <sphereGeometry args={[5.2, 24, 16]} />
      </mesh>
      <mesh material={glowLav} position={[0, 0, -15]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[5.3, 0.25, 8, 48]} />
      </mesh>
      <mesh material={dark} position={[0, 0, -24]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.25, 0.25, 14, 8]} />
      </mesh>
      <mesh material={glowLav} position={[0, 0, -31]}>
        <sphereGeometry args={[0.6, 8, 8]} />
      </mesh>
      <group ref={ring}>
        <mesh material={hull}>
          <torusGeometry args={[22, 2.2, 16, 96]} />
        </mesh>
        <mesh material={glowLav}>
          <torusGeometry args={[22, 0.35, 8, 128]} />
        </mesh>
        {Array.from({ length: 24 }, (_, i) => (
          <mesh key={i} material={i % 2 ? glowWarm : glowCyan} position={[Math.cos((i / 24) * Math.PI * 2) * 22, Math.sin((i / 24) * Math.PI * 2) * 22, 2.3]}>
            <boxGeometry args={[1.2, 1.2, 0.2]} />
          </mesh>
        ))}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} material={dark} rotation={[0, 0, (i * Math.PI) / 2]}>
            <boxGeometry args={[44, 0.9, 0.9]} />
          </mesh>
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * 9]}>
          <mesh material={panel} position={[34, 0, 0]}>
            <boxGeometry args={[26, 0.2, 7]} />
          </mesh>
          <mesh material={panel} position={[-34, 0, 0]}>
            <boxGeometry args={[26, 0.2, 7]} />
          </mesh>
          <mesh material={dark}>
            <boxGeometry args={[44, 0.6, 0.6]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
