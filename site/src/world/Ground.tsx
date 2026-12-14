import { useMemo } from 'react';
import * as THREE from 'three';
import { facadeUniforms } from './facade';
import { CITY_R, PITCH, RING, ROAD } from './layout';

/** Wet-asphalt ground with emissive lane markings and the contribution-ring plaza inlay. */
export function Ground() {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#04060e', roughness: 0.5, metalness: 0.3, envMapIntensity: 0.18 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = facadeUniforms.uNight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uNight;`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float P = ${PITCH.toFixed(1)};
            float R = ${ROAD.toFixed(1)};
            vec2 g = mod(vWp.xz + P * 0.5, P) - P * 0.5; // 0 at road centre lines
            float inCity = 1.0 - smoothstep(${(CITY_R - 40).toFixed(1)}, ${(CITY_R + 60).toFixed(1)}, length(vWp.xz));
            vec2 ad = abs(g);
            // road surface slightly lighter, dashed centre line, kerb glow
            float road = max(step(ad.x, R * 0.5), step(ad.y, R * 0.5));
            float dashX = step(ad.x, 0.12) * step(0.5, fract(vWp.z / 6.0));
            float dashZ = step(ad.y, 0.12) * step(0.5, fract(vWp.x / 6.0));
            float kerb = max(1.0 - smoothstep(0.0, 0.25, abs(ad.x - R * 0.5)), 1.0 - smoothstep(0.0, 0.25, abs(ad.y - R * 0.5)));
            vec2 rc = vWp.xz - vec2(${RING.x.toFixed(1)}, ${RING.z.toFixed(1)});
            float rr = length(rc);
            float ringZone = smoothstep(${(RING.inner - 14).toFixed(1)}, ${(RING.inner - 12).toFixed(1)}, rr) * (1.0 - smoothstep(${(RING.inner + 7 * RING.step + 8).toFixed(1)}, ${(RING.inner + 7 * RING.step + 10).toFixed(1)}, rr));
            float centre = 1.0 - smoothstep(${(RING.inner - 16).toFixed(1)}, ${(RING.inner - 14).toFixed(1)}, rr);
            road *= (1.0 - ringZone) * (1.0 - centre);
            diffuseColor.rgb += vec3(0.012, 0.016, 0.03) * road * inCity;
            vec3 cyan = vec3(0.25, 0.75, 1.0);
            vec3 lav = vec3(0.65, 0.55, 1.0);
            totalEmissiveRadiance += cyan * (dashX + dashZ) * road * inCity * 0.35 * uNight;
            totalEmissiveRadiance += lav * kerb * (1.0 - ringZone) * (1.0 - centre) * inCity * 0.12 * uNight;
            // ring inlay: concentric guides + radial week spokes
            float circles = 0.0;
            for (int i = 0; i <= 7; i++) {
              float rad = ${RING.inner.toFixed(1)} + float(i) * ${RING.step.toFixed(2)};
              circles += 1.0 - smoothstep(0.05, 0.22, abs(rr - rad));
            }
            float ang = atan(rc.y, rc.x + 1e-4) / 6.2831853 * ${RING.weeks.toFixed(1)};
            float fa = fract(ang - 0.25); // slot centres sit at fract = 0.75 (start angle -PI/2)
            float spoke = 1.0 - smoothstep(0.02, 0.06, min(fa, 1.0 - fa));
            totalEmissiveRadiance += lav * (circles * 0.22 + spoke * 0.05) * ringZone * (0.35 + 0.65 * uNight);
            // central plaza rings
            float plaza = 1.0 - smoothstep(0.1, 0.35, abs(mod(rr, 6.0) - 3.0));
            totalEmissiveRadiance += cyan * plaza * centre * 0.06 * (0.4 + 0.6 * uNight);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.025, 0.05), centre + ringZone);
          }`,
        );
    };
    m.customProgramCacheKey = () => 'nx-ground';
    return m;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} material={material} receiveShadow>
      <planeGeometry args={[40000, 40000, 1, 1]} />
    </mesh>
  );
}
