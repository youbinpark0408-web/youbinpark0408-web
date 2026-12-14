import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LOOP, useNexusFrame } from './clock';

/**
 * Procedural sky dome: navy gradient, lavender/cyan nebula (fbm), twinkling
 * star field and a day-time blend. Follows the camera so it never parallaxes.
 */
const vert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const frag = /* glsl */ `
  uniform float uPhase;
  uniform float uDay;
  uniform vec3 uSunDir;
  uniform sampler2D uStars;
  varying vec3 vDir;

  float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z);
  }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++){ s += a*noise(p); p = p*2.03 + 1.7; a *= 0.5; } return s; }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    // night gradient
    vec3 zenith = vec3(0.008, 0.012, 0.035);
    vec3 mid = vec3(0.025, 0.035, 0.10);
    vec3 horizon = vec3(0.021, 0.022, 0.085); // == fog colour #282a5a in linear
    vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
    col = mix(col, zenith, smoothstep(0.18, 0.75, h));

    // city glow: warm-lavender light pollution hugging the horizon
    float above = smoothstep(0.0, 0.05, h);
    col += (vec3(0.20, 0.16, 0.42) * exp(-max(h, 0.0) * 16.0) * 0.5 + vec3(0.10, 0.22, 0.38) * exp(-max(h, 0.0) * 40.0) * 0.25) * above;

    // nebula — slow circular drift in noise space keeps the loop seamless
    float a = uPhase * 6.2831853;
    vec3 drift = vec3(cos(a), sin(a), 0.0) * 0.06;
    vec3 q = d * 2.4 + drift;
    float n = fbm(q + fbm(q * 1.7 + 3.0) * 0.9);
    float band = smoothstep(0.85, 0.0, abs(dot(d, normalize(vec3(-0.35, 0.9, 0.25))) - 0.15));
    float neb = smoothstep(0.42, 0.95, n) * band * smoothstep(-0.05, 0.25, h);
    vec3 lav = vec3(0.42, 0.30, 0.95);
    vec3 cyan = vec3(0.20, 0.62, 1.0);
    vec3 nebCol = mix(lav, cyan, smoothstep(0.45, 0.8, fbm(q * 3.1 + 7.0)));
    col += nebCol * neb * 0.30;
    col += lav * pow(neb, 3.0) * 0.25;
    // dark dust lanes
    col *= 1.0 - 0.45 * smoothstep(0.55, 0.8, fbm(q * 4.0 + 11.0)) * band;

    // real Milky Way panorama (Solar System Scope, CC BY 4.0). textureGrad with
    // wrapped derivatives avoids the mip seam at the equirectangular wrap.
    vec2 suv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
    vec2 sdx = dFdx(suv); vec2 sdy = dFdy(suv);
    sdx.x -= floor(sdx.x + 0.5); sdy.x -= floor(sdy.x + 0.5);
    vec3 mw = textureGrad(uStars, suv, sdx, sdy).rgb;
    float mwl = dot(mw, vec3(0.299, 0.587, 0.114));
    vec3 mwGraded = mix(vec3(0.55, 0.6, 1.0), vec3(0.85, 0.75, 1.0), smoothstep(0.1, 0.6, mwl)) * mwl;
    col += mwGraded * 1.35 * smoothstep(-0.02, 0.15, h);
    // a sparse layer of bright twinkling stars on top (whole cycles per loop)
    float tfw = fwidth(d.x * 260.0) + fwidth(d.y * 260.0);
    {
      float scale = 260.0;
      vec3 c = floor(d * scale);
      float r = hash(c);
      if (r > 0.9985) {
        vec3 f = fract(d * scale) - 0.5;
        float m = smoothstep(0.22 + tfw, 0.0, length(f));
        float tw = 0.6 + 0.4 * sin(6.2831853 * (floor(r * 4.0 + 1.0) * uPhase + r * 37.0));
        col += vec3(0.85, 0.88, 1.0) * m * tw * 1.4 * smoothstep(0.0, 0.12, h);
      }
    }

    // sun glow
    float sd = max(dot(d, normalize(uSunDir)), 0.0);
    col += vec3(0.55, 0.6, 1.0) * pow(sd, 64.0) * 0.6 + vec3(0.4, 0.35, 0.9) * pow(sd, 6.0) * 0.08;

    // day sky
    vec3 dayZen = vec3(0.16, 0.32, 0.66);
    vec3 dayHor = vec3(0.70, 0.78, 0.95);
    vec3 day = mix(dayHor, dayZen, smoothstep(-0.02, 0.6, h)) + vec3(1.0, 0.95, 0.85) * pow(sd, 200.0) * 4.0 + vec3(1.0, 0.9, 0.8) * pow(sd, 8.0) * 0.25;
    col = mix(col, day, uDay);

    // below horizon fades into city haze
    col = mix(col, mix(horizon, dayHor * 0.85, uDay), smoothstep(0.0, -0.08, h));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function Sky({ day = 0, sunDir, hi = true }: { day?: number; sunDir: THREE.Vector3; hi?: boolean }) {
  const stars = useTexture(import.meta.env.BASE_URL + `textures/${hi ? '8k' : '2k'}_stars_milky_way.jpg`);
  stars.colorSpace = THREE.SRGBColorSpace;
  stars.anisotropy = 8;
  stars.wrapS = THREE.RepeatWrapping;
  const ref = useRef<THREE.Mesh>(null!);
  const camera = useThree((s) => s.camera);
  const uniforms = useMemo(
    () => ({ uPhase: { value: 0 }, uDay: { value: day }, uSunDir: { value: sunDir.clone() }, uStars: { value: stars } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stars],
  );
  useNexusFrame((t) => {
    uniforms.uPhase.value = (t / LOOP) % 1;
    uniforms.uDay.value += (day - uniforms.uDay.value) * 0.08;
    if (Math.abs(day - uniforms.uDay.value) < 0.002) uniforms.uDay.value = day;
    uniforms.uSunDir.value.copy(sunDir);
    ref.current.position.copy(camera.position);
  });
  return (
    <mesh ref={ref} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[9000, 64, 32]} />
      <shaderMaterial vertexShader={vert} fragmentShader={frag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}
