import { useMemo } from 'react';
import * as THREE from 'three';
import { LOOP, rng, useNexusFrame } from './clock';
import { facadeUniforms } from './facade';
import { CITY_R, PITCH, RING, RING_OUTER, type Beacon } from './layout';

/**
 * GPU particle systems. Every motion is a whole number of cycles per LOOP so
 * the cinematic renders loop seamlessly.
 */
const shared = {
  uTime: { value: 0 },
  uLoop: { value: LOOP },
  uPixel: { value: 1 },
};

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);

function pointsMaterial(vertex: string, fragment: string, extra: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms(), ...extra, uTime: shared.uTime, uLoop: shared.uLoop, uPixel: shared.uPixel, uNight: facadeUniforms.uNight },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
}

const POINT_FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float core = smoothstep(0.5, 0.0, d);
    float a = pow(max(core, 0.0), 2.2) * max(vAlpha, 0.0);
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      gl_FragColor *= 1.0 - fogFactor;
    #endif
  }
`;

// ---------------- traffic ----------------

const TRAFFIC_VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uLoop;
  uniform float uPixel;
  uniform float uNight;
  attribute vec4 aLane;   // axis (0: along x, 1: along z), start coord along axis, cross coord, y
  attribute vec4 aMotion; // laps, offset, length, dir
  attribute vec4 aLook;   // size, colour id, trail index, aerial
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float u = fract(aMotion.y + aMotion.w * aMotion.x * uTime / uLoop - aLook.z * (2.2 / aMotion.z) * aMotion.w);
    float s = aLane.y + u * aMotion.z;
    vec3 p = aLane.x < 0.5 ? vec3(s, aLane.w, aLane.z) : vec3(aLane.z, aLane.w, s);
    float fade = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
    float r = length(p.xz);
    float hole = smoothstep(${(RING_OUTER + 8).toFixed(1)}, ${(RING_OUTER + 20).toFixed(1)}, length(p.xz - vec2(${RING.x.toFixed(1)}, ${RING.z.toFixed(1)})));
    float inside = 1.0 - smoothstep(${(CITY_R - 60).toFixed(1)}, ${CITY_R.toFixed(1)}, r);
    vec3 cols[4];
    cols[0] = vec3(1.0, 0.92, 0.85);
    cols[1] = vec3(1.0, 0.35, 0.55);
    cols[2] = vec3(0.45, 0.85, 1.0);
    cols[3] = vec3(0.72, 0.6, 1.0);
    vColor = cols[int(aLook.y)];
    float trail = 1.0 - aLook.z * 0.3;
    vAlpha = fade * hole * inside * trail * mix(0.35, 1.0, uNight) * (aLook.w > 0.5 ? 1.2 : 0.9);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aLook.x * uPixel * (320.0 / -mv.z) * trail;
    gl_Position = projectionMatrix * mv;
    vec4 mvPosition = mv;
    #include <fog_vertex>
  }
`;

export function Traffic({ density = 1 }: { density?: number }) {
  const geometry = useMemo(() => {
    const r = rng(77);
    const lane: number[] = [];
    const motion: number[] = [];
    const look: number[] = [];
    const half = Math.floor(CITY_R / PITCH);
    const push = (axis: number, start: number, cross: number, y: number, laps: number, off: number, len: number, dir: number, size: number, col: number, aerial: number) => {
      const trails = aerial ? 3 : 1;
      for (let t = 0; t < trails; t++) {
        lane.push(axis, start, cross, y);
        motion.push(laps, off, len, dir);
        look.push(size, col, t, aerial);
      }
    };
    // ground cars on every street, in short segments that fade at their ends
    for (let k = -half; k <= half; k++) {
      const c = (k + 0.5) * PITCH;
      for (const axis of [0, 1]) {
        const segs = Math.floor((CITY_R * 2) / 170);
        for (let sg = 0; sg < segs; sg++) {
          const start = -CITY_R + sg * 170;
          const cars = Math.floor((2 + r() * 4) * density);
          for (let i = 0; i < cars; i++) {
            const dir = r() < 0.5 ? 1 : -1;
            const off = dir * 1.6;
            push(axis, start, c + off, 0.7, 1 + Math.floor(r() * 2), r(), 170, dir, 1.6, dir > 0 ? 0 : 1, 0);
          }
        }
      }
    }
    // aerial lanes above streets
    for (let i = 0; i < 520 * density; i++) {
      const axis = r() < 0.5 ? 0 : 1;
      const k = Math.floor((r() * 2 - 1) * half);
      const y = 28 + Math.floor(r() * 5) * 16 + r() * 3;
      const len = 260 + r() * 300;
      const start = (r() * 2 - 1) * (CITY_R - len / 2) - len / 2;
      push(axis, start, (k + 0.5) * PITCH + (r() - 0.5) * 3, y, 1 + Math.floor(r() * 2), r(), len, r() < 0.5 ? 1 : -1, 3.6 + r() * 1.6, r() < 0.6 ? 2 : 3, 1);
    }
    const g = new THREE.BufferGeometry();
    const n = lane.length / 4;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aLane', new THREE.BufferAttribute(new Float32Array(lane), 4));
    g.setAttribute('aMotion', new THREE.BufferAttribute(new Float32Array(motion), 4));
    g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(look), 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), CITY_R * 1.5);
    return g;
  }, [density]);
  const material = useMemo(() => pointsMaterial(TRAFFIC_VERT, POINT_FRAG), []);
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

// ---------------- beacons ----------------

const BEACON_VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uLoop;
  uniform float uPixel;
  attribute vec2 aB; // phase, colour
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float blink = pow(0.5 + 0.5 * sin(6.2831853 * (3.0 * uTime / uLoop + aB.x)), 10.0);
    vColor = aB.y < 0.5 ? vec3(0.4, 0.85, 1.0) : (aB.y < 1.5 ? vec3(0.78, 0.62, 1.0) : vec3(1.0, 0.5, 0.45));
    vAlpha = 0.25 + blink * 1.4;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uPixel * (5.0 + blink * 5.0) * (420.0 / -mv.z) ;
    gl_PointSize = clamp(gl_PointSize, 1.5 * uPixel, 40.0 * uPixel);
    gl_Position = projectionMatrix * mv;
    vec4 mvPosition = mv;
    #include <fog_vertex>
  }
`;

export function Beacons({ beacons }: { beacons: Beacon[] }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beacons.flatMap((b) => [b.x, b.y, b.z])), 3));
    g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(beacons.flatMap((b) => [b.phase, b.color])), 2));
    return g;
  }, [beacons]);
  const material = useMemo(() => pointsMaterial(BEACON_VERT, POINT_FRAG), []);
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

// ---------------- snow / fireworks (seasonal) ----------------

const SNOW_VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uLoop;
  uniform float uPixel;
  uniform float uTop;
  attribute vec3 aS; // laps, offset, size
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float u = fract(aS.y + aS.x * uTime / uLoop);
    vec3 p = position;
    p.y = uTop - u * (uTop + 10.0);
    float sw = 6.2831853 * (uTime / uLoop * 2.0 + aS.y);
    p.x += sin(sw) * 2.5;
    p.z += cos(sw) * 2.5;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vColor = vec3(0.85, 0.9, 1.0);
    vAlpha = 0.8 * smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u);
    vec4 mv = viewMatrix * wp;
    gl_PointSize = clamp(aS.z * uPixel * (420.0 / -mv.z), 1.0, 26.0 * uPixel);
    gl_Position = projectionMatrix * mv;
    vec4 mvPosition = mv;
    #include <fog_vertex>
  }
`;

export function Snow({ center = [0, 0, 0] as [number, number, number], radius = 420, count = 6000, top = 220 }) {
  const geometry = useMemo(() => {
    const r = rng(1225);
    const pos = new Float32Array(count * 3);
    const s = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * radius;
      pos.set([Math.cos(a) * d, 0, Math.sin(a) * d], i * 3);
      s.set([1 + Math.floor(r() * 2), r(), 1.2 + r() * 1.6], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 3));
    return g;
  }, [count, radius]);
  const material = useMemo(() => {
    return pointsMaterial(SNOW_VERT, POINT_FRAG, { uTop: { value: top } });
  }, [top]);
  return <points geometry={geometry} material={material} position={center} frustumCulled={false} />;
}

const FIREWORK_VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform float uLoop;
  uniform float uPixel;
  attribute vec3 aDir;
  attribute vec3 aF; // burst offset, colour, speed
  attribute float aT; // trail sample index (0 = spark head)
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float u = fract(uTime / uLoop * 2.0 + aF.x) - aT * 0.009;
    float burst = smoothstep(0.05, 0.25, u);
    vec3 p = position + aDir * aF.z * (1.0 - pow(1.0 - burst, 3.0)) * 70.0;
    p.y -= pow(max(u - 0.2, 0.0), 2.0) * 90.0;
    // rising trail before burst
    p = mix(position - vec3(0.0, 90.0 * (1.0 - u / 0.06), 0.0), p, step(0.06, u));
    vColor = aF.y < 0.5 ? vec3(0.25, 0.8, 1.0) : (aF.y < 1.5 ? vec3(0.7, 0.45, 1.0) : vec3(1.0, 0.75, 0.45));
    vAlpha = (u < 0.06 ? 0.9 * step(aT, 0.5) : (1.0 - smoothstep(0.3, 0.75, u)) * 2.4) * (1.0 - aT / 5.0) * step(0.0, u);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(uPixel * (4.5 - aT * 0.6) * (700.0 / -mv.z), 1.2, 18.0 * uPixel);
    gl_Position = projectionMatrix * mv;
    vec4 mvPosition = mv;
    #include <fog_vertex>
  }
`;

export function Fireworks({ spots }: { spots: [number, number, number][] }) {
  const geometry = useMemo(() => {
    const r = rng(2027);
    const per = 160;
    const pos: number[] = [];
    const dir: number[] = [];
    const f: number[] = [];
    const tr: number[] = [];
    spots.forEach((s, k) => {
      const off = k / spots.length;
      const col = k % 3;
      for (let i = 0; i < per; i++) {
        const th = r() * Math.PI * 2;
        const ph = Math.acos(2 * r() - 1);
        const dv = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
        const sp = 0.75 + r() * 0.25;
        for (let t = 0; t < 5; t++) {
          pos.push(...s);
          dir.push(...dv);
          f.push(off, col, sp);
          tr.push(t);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(dir), 3));
    g.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(f), 3));
    g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(tr), 1));
    return g;
  }, [spots]);
  const material = useMemo(() => pointsMaterial(FIREWORK_VERT, POINT_FRAG), []);
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

// ---------------- hologram ----------------

const HOLO_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vP;
  void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HOLO_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uLoop;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vP;
  void main() {
    float scan = 0.55 + 0.45 * sin(vP.y * 3.0 - 6.2831853 * 4.0 * uTime / uLoop);
    float edge = pow(max(1.0 - abs(vUv.y - 0.5) * 2.0, 0.0), 0.6);
    float ticks = step(0.82, fract(vUv.x * 48.0));
    float a = (0.08 + 0.4 * ticks) * edge * scan;
    gl_FragColor = vec4(uColor * a * 1.8, a);
  }
`;

/** Slowly rotating holographic data ring + light beam above a landmark. */
export function Hologram({ position, radius = 14, color = '#7fe3ff' }: { position: [number, number, number]; radius?: number; color?: string }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: shared.uTime, uLoop: shared.uLoop, uColor: { value: new THREE.Color(color) } },
        vertexShader: HOLO_VERT,
        fragmentShader: HOLO_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [color],
  );
  const group = useMemo(() => new THREE.Group(), []);
  useNexusFrame((t) => {
    group.rotation.y = (t / LOOP) * Math.PI * 2;
  });
  return (
    <group position={position}>
      <primitive object={group}>
        <mesh material={mat}>
          <cylinderGeometry args={[radius, radius, 3.2, 96, 1, true]} />
        </mesh>
        <mesh material={mat} position={[0, 7, 0]} rotation={[0.18, 0, 0.12]}>
          <cylinderGeometry args={[radius * 0.72, radius * 0.72, 1.4, 96, 1, true]} />
        </mesh>
      </primitive>
      <mesh position={[0, 40, 0]}>
        <cylinderGeometry args={[0.35, 2.2, 80, 24, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Drives shared particle uniforms; mount once per Canvas. */
export function LifeClock({ dpr }: { dpr: number }) {
  useNexusFrame((t) => {
    shared.uTime.value = t;
    shared.uPixel.value = dpr;
    facadeUniforms.uTime.value = t;
  });
  return null;
}
