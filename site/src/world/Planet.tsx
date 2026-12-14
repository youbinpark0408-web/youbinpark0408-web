import { useTexture } from '@react-three/drei';
import { forwardRef, useMemo } from 'react';
import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL + 'textures/';

/**
 * Textured planet with soft terminator, colour grading toward the NEXUS
 * palette, Rayleigh-like rim scattering and an additive atmosphere halo.
 * Light comes either from a direction (sunDir) or from a point (lightPos, world).
 */
const planetVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const planetFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uTintAmt;
  uniform vec3 uAtmo;
  uniform vec3 uLight;
  uniform float uPointLight;
  uniform float uExposure;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec3 N = normalize(vN);
    vec3 L = uPointLight > 0.5 ? normalize(uLight - vW) : normalize(uLight);
    vec3 V = normalize(cameraPosition - vW);
    vec3 tex = texture2D(uMap, vUv).rgb;
    float lum = dot(tex, vec3(0.299, 0.587, 0.114));
    vec3 graded = mix(tex, uTint * (0.35 + lum * 1.25), uTintAmt);
    float ndl = dot(N, L);
    float diff = smoothstep(-0.06, 0.42, ndl);
    diff *= 0.92 + 0.08 * smoothstep(0.42, 1.0, ndl);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 col = graded * diff * uExposure;
    // scattering on the lit limb + faint night-side airglow
    col += uAtmo * fres * (smoothstep(-0.35, 0.4, ndl) * 1.6 + 0.12);
    col += graded * 0.025;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const haloFrag = /* glsl */ `
  uniform vec3 uAtmo;
  uniform vec3 uLight;
  uniform float uPointLight;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    vec3 L = uPointLight > 0.5 ? normalize(uLight - vW) : normalize(uLight);
    float rim = pow(clamp(dot(-N, V) / 0.34, 0.0, 1.0), 2.5);
    float lit = smoothstep(-0.5, 0.5, dot(N, L));
    gl_FragColor = vec4(uAtmo * rim * (0.25 + lit * 1.4), 1.0);
  }
`;

const ringVert = /* glsl */ `
  uniform float uInner;
  uniform float uOuter;
  varying float vR;
  varying vec3 vW;
  varying vec3 vC;
  void main() {
    vR = (length(position.xy) - uInner) / (uOuter - uInner);
    vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const ringFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform vec3 uLight;
  uniform float uPointLight;
  uniform float uRadius;
  uniform float uExposure;
  varying float vR;
  varying vec3 vW;
  varying vec3 vC;
  void main() {
    vec4 t = texture2D(uMap, vec2(vR, 0.5));
    vec3 L = uPointLight > 0.5 ? normalize(uLight - vW) : normalize(uLight);
    // analytic planet shadow: does the ray toward the light hit the sphere?
    vec3 oc = vW - vC;
    float b = dot(oc, L);
    float c = dot(oc, oc) - uRadius * uRadius;
    float h = b * b - c;
    float shadow = (h > 0.0 && b < 0.0) ? 0.08 : 1.0;
    vec3 V = normalize(cameraPosition - vW);
    float fwd = pow(max(dot(-V, L), 0.0), 6.0);
    vec3 col = mix(t.rgb, uTint * (0.35 + dot(t.rgb, vec3(0.33)) * 1.25), 0.4) * shadow * uExposure * (0.85 + fwd * 0.8);
    gl_FragColor = vec4(col, t.a * 0.92);
    #include <colorspace_fragment>
  }
`;

export interface PlanetProps {
  texture: string;
  radius: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  tint?: string;
  tintAmount?: number;
  atmosphere?: string;
  light: THREE.Vector3;
  pointLight?: boolean;
  ring?: { inner: number; outer: number; tilt: [number, number, number]; tint?: string };
  exposure?: number;
  segments?: number;
  onClick?: (e: unknown) => void;
  onPointerOver?: () => void;
  onPointerOut?: () => void;
}

export const Planet = forwardRef<THREE.Group, PlanetProps>(function Planet(
  { texture, radius, position, rotation, tint = '#9d8cff', tintAmount = 0.35, atmosphere = '#7fc8ff', light, pointLight = false, ring, exposure = 1, segments = 96, onClick, onPointerOver, onPointerOut },
  ref,
) {
  const map = useTexture(BASE + texture);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const ringMap = useTexture(BASE + '8k_saturn_ring_alpha.png');
  ringMap.anisotropy = 16;
  ringMap.colorSpace = THREE.SRGBColorSpace;

  const planetU = useMemo(
    () => ({
      uMap: { value: map },
      uTint: { value: new THREE.Color(tint) },
      uTintAmt: { value: tintAmount },
      uAtmo: { value: new THREE.Color(atmosphere) },
      uLight: { value: light },
      uPointLight: { value: pointLight ? 1 : 0 },
      uExposure: { value: exposure },
    }),
    [map, tint, tintAmount, atmosphere, light, pointLight, exposure],
  );
  const ringU = useMemo(
    () =>
      ring && {
        uMap: { value: ringMap },
        uTint: { value: new THREE.Color(ring.tint ?? tint) },
        uLight: { value: light },
        uPointLight: { value: pointLight ? 1 : 0 },
        uRadius: { value: radius },
        uInner: { value: ring.inner * radius },
        uOuter: { value: ring.outer * radius },
        uExposure: { value: exposure },
      },
    [ring, ringMap, tint, light, pointLight, radius, exposure],
  );

  return (
    <group ref={ref} position={position}>
      <mesh rotation={rotation} onClick={onClick} onPointerOver={onPointerOver} onPointerOut={onPointerOut}>
        <sphereGeometry args={[radius, segments, segments / 2]} />
        <shaderMaterial vertexShader={planetVert} fragmentShader={planetFrag} uniforms={planetU} fog={false} />
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[radius, 64, 32]} />
        <shaderMaterial
          vertexShader={planetVert}
          fragmentShader={haloFrag}
          uniforms={planetU}
          side={THREE.BackSide}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
        />
      </mesh>
      {ring && ringU && (
        <mesh rotation={ring.tilt}>
          <ringGeometry args={[ring.inner * radius, ring.outer * radius, 256, 1]} />
          <shaderMaterial vertexShader={ringVert} fragmentShader={ringFrag} uniforms={ringU} side={THREE.DoubleSide} transparent depthWrite={false} fog={false} />
        </mesh>
      )}
    </group>
  );
});

useTexture.preload(BASE + '8k_saturn_ring_alpha.png');
