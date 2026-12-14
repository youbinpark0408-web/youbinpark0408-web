import * as THREE from 'three';

/**
 * Physically lit facade material: MeshStandardMaterial extended with a
 * procedural curtain wall — mullions, spandrels, glass reflectivity and
 * per-instance lit windows (driven by aInfo.y = activity), plus a crown light.
 *
 * aInfo: x = seed, y = lit ratio (0..1), z = style (0 glass, 1 punched, 2 fins), w = accent hue (0 cyan → 1 lavender)
 */
export const facadeUniforms = {
  uNight: { value: 1 },
  uTime: { value: 0 },
};

const HASH = /* glsl */ `
  float nxHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
`;

export function createFacadeMaterial(angular: boolean) {
  const mat = new THREE.MeshStandardMaterial({ color: '#1a2140', roughness: 0.45, metalness: 0.6, envMapIntensity: 0.55 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = facadeUniforms.uNight;
    shader.uniforms.uTime = facadeUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aInfo;
        varying vec3 vFacade;
        varying vec4 vInfo;
        varying float vHeight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 nxScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 nxPm = position * nxScale;
        ${
          angular
            ? 'float nxU = atan(position.z, position.x) * 0.5 * (nxScale.x + nxScale.z) * 0.5;'
            : 'float nxU = abs(normal.x) > 0.5 ? nxPm.z : nxPm.x;'
        }
        vFacade = vec3(nxU, nxPm.y, abs(normal.y) > 0.5 ? 1.0 : 0.0);
        vInfo = aInfo;
        vHeight = nxScale.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform float uTime;
        varying vec3 vFacade;
        varying vec4 vInfo;
        varying float vHeight;
        ${HASH}
        float nxWin; float nxSharp; float nxSide; float nxDetail; vec2 nxId;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float style = vInfo.z;
          nxSide = 1.0 - vFacade.z;
          vec2 cellSize = style < 0.5 ? vec2(0.9, 0.62) : (style < 1.5 ? vec2(0.75, 0.62) : (style < 2.5 ? vec2(0.45, 0.62) : vec2(1.1, 0.62)));
          vec2 cell = vec2(vFacade.x, vFacade.y) / cellSize;
          nxId = floor(cell);
          vec2 f = fract(cell);
          float mx = style < 0.5 ? 0.06 : (style < 1.5 ? 0.24 : (style < 2.5 ? 0.42 : 0.38));
          float my = style < 0.5 ? 0.12 : (style < 2.5 ? 0.3 : 0.36);
          float sharp = step(mx, f.x) * step(f.x, 1.0 - mx * 0.35) * step(my, f.y) * step(f.y, 0.94);
          float coverage = (1.0 - mx * 1.35) * (0.94 - my);
          nxSharp = sharp;
          // band-limit the pattern: fade to its average once a cell is ~1px (kills moire/shimmer)
          float fw = max(length(fwidth(cell)), 1e-4);
          nxDetail = 1.0 - smoothstep(0.55, 1.4, fw);
          nxWin = mix(coverage, sharp, nxDetail) * nxSide;
          nxWin *= step(1.6, vFacade.y) * step(vFacade.y, vHeight - 1.0);
          vec3 frame = mix(vec3(0.035, 0.042, 0.08), vec3(0.06, 0.06, 0.11), vInfo.w);
          if (style > 2.5) frame = vec3(0.075, 0.072, 0.08) * (0.85 + 0.3 * nxHash(floor(vFacade.xy * vec2(0.5, 0.25))));
          // mechanical floors every 14 storeys: solid louvred band
          float mech = step(0.5, fract(nxId.y / 14.0 + 0.04)) * step(fract(nxId.y / 14.0 + 0.04), 0.5 + 1.0 / 14.0);
          sharp *= 1.0 - mech;
          nxSharp = sharp;
          vec3 glass = vec3(0.012, 0.018, 0.04);
          float grade = smoothstep(0.0, vHeight, vFacade.y);
          diffuseColor.rgb = mix(frame * (0.7 + 0.5 * grade), glass, nxWin);
          if (vFacade.z > 0.5) diffuseColor.rgb = vec3(0.03, 0.035, 0.06) + 0.025 * nxHash(floor(vFacade.xy * 2.0));
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(vInfo.z > 2.5 ? 0.9 : 0.6, 0.08, nxWin);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(vInfo.z > 2.5 ? 0.05 : 0.55, 0.95, nxWin);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // offices light up in floor clusters rather than salt-and-pepper
          float floorMood = nxHash(vec2(floor(nxId.y / 3.0), vInfo.x * 5.0 + floor(nxId.x / 9.0)));
          float h = nxHash(nxId + vInfo.x * 91.7);
          float litP = vInfo.y * mix(0.25, 1.9, floorMood * floorMood);
          float lit = step(h, litP);
          float h2 = nxHash(nxId * 1.7 + 3.1 + vInfo.x);
          vec3 cool = vec3(0.55, 0.80, 1.00);
          vec3 warm = vec3(1.00, 0.78, 0.56);
          vec3 lav  = vec3(0.74, 0.64, 1.00);
          // each tower has a lighting personality: a dominant tone with a few strays
          float persona = nxHash(vec2(vInfo.x * 13.1, 4.2));
          vec3 pink = vec3(1.00, 0.62, 0.86);
          vec3 dom = persona < 0.42 ? warm : (persona < 0.74 ? cool : (persona < 0.9 ? lav : pink));
          vec3 wc = h2 < 0.8 ? dom : (h2 < 0.92 ? cool : warm);
          float b3 = nxHash(nxId * 3.3 + vInfo.x * 7.0);
          float bright = 0.18 + 0.9 * b3 * b3;
          vec3 sharpE = lit * wc * bright;
          // coarse level for distance: window clusters (3x2 cells) keep a stable sparkle
          vec2 cell2 = nxId / vec2(3.0, 2.0);
          vec2 id2 = floor(cell2);
          vec2 f2 = fract(cell2 + 0.001);
          float m2 = step(0.18, f2.x) * step(f2.x, 0.82) * step(0.2, f2.y) * step(f2.y, 0.8);
          float lit2 = step(nxHash(id2 * 2.3 + vInfo.x * 3.0), litP * 0.75);
          float c2 = nxHash(id2 + 9.1 + vInfo.x);
          vec3 farE = m2 * lit2 * (c2 < 0.8 ? dom : (c2 < 0.9 ? cool : warm)) * (0.25 + 0.6 * nxHash(id2 * 5.7));
          float detail2 = 1.0 - smoothstep(0.9, 2.6, fwidth(cell2.x) + fwidth(cell2.y));
          vec3 avgE = clamp(vInfo.y, 0.0, 1.0) * 0.16 * dom;
          vec3 winE = mix(mix(avgE, farE, detail2), sharpE * nxSharp, nxDetail) * nxSide * step(1.6, vFacade.y) * step(vFacade.y, vHeight - 1.0);
          totalEmissiveRadiance += winE * 1.25 * uNight;
          // calendar lots: low slabs get a faint glowing tile top so every day reads
          if (vHeight < 1.5 && vFacade.z > 0.5) {
            totalEmissiveRadiance += vec3(0.42, 0.36, 0.85) * (0.10 + 0.14 * uNight);
          }
          // ribbon towers: glowing slab edges every few floors (band-limited)
          float ribbon = step(0.9, nxHash(vec2(vInfo.x * 7.7, 1.3))) * step(30.0, vHeight) * step(vInfo.z, 1.5);
          if (ribbon > 0.5) {
            float per = 3.0 * 0.62 * 1.0;
            float fy = fract(vFacade.y / per);
            float fwy = fwidth(vFacade.y / per);
            float band = 1.0 - smoothstep(0.0, 0.06 + fwy, abs(fy - 0.5) - 0.0);
            band = mix(band, 0.12, smoothstep(0.25, 0.6, fwy));
            totalEmissiveRadiance += mix(dom, lav, 0.25) * band * nxSide * 0.55 * uNight * step(2.0, vFacade.y) * step(vFacade.y, vHeight - 1.0);
          }
          // lit lobby at street level
          float lobby = (1.0 - smoothstep(1.4, 2.2, vFacade.y)) * step(0.4, vFacade.y) * nxSide * step(4.0, vHeight);
          totalEmissiveRadiance += warm * lobby * 0.55 * uNight * (0.5 + 0.5 * nxHash(vec2(floor(vFacade.x / 3.0), vInfo.x)));
          // crown light ring
          float top = vHeight - vFacade.y;
          float crown = (1.0 - smoothstep(0.08, 0.3, abs(top - 0.75))) * nxSide * step(14.0, vHeight);
          vec3 accent = mix(vec3(0.35, 0.85, 1.0), vec3(0.72, 0.60, 1.0), vInfo.w);
          totalEmissiveRadiance += accent * crown * (0.6 + 1.6 * uNight) * (0.4 + vInfo.y);
          // vertical light seams on fin buildings
          if (vInfo.z > 1.5) {
            float seam = 1.0 - smoothstep(0.0, 0.05, abs(fract(vFacade.x / 5.6) - 0.5));
            totalEmissiveRadiance += accent * seam * nxSide * 0.5 * uNight * smoothstep(2.0, vHeight, vFacade.y);
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `nx-facade-${angular ? 'a' : 'p'}`;
  return mat;
}

// ---------- geometries (base at y = 0, unit footprint) ----------

export type Shape = 'box' | 'cyl' | 'taper' | 'hex' | 'twist' | 'crown';

export function createShapeGeometry(shape: Shape): THREE.BufferGeometry {
  let g: THREE.BufferGeometry;
  switch (shape) {
    case 'cyl':
      g = new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1);
      break;
    case 'taper':
      g = new THREE.CylinderGeometry(0.36, 0.5 * Math.SQRT2 * 0.72, 1, 4, 1);
      g.rotateY(Math.PI / 4);
      break;
    case 'hex':
      g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1);
      break;
    case 'twist': {
      // square tower rotating 60° from base to crown, slightly tapering
      g = new THREE.BoxGeometry(1, 1, 1, 1, 24, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) + 0.5;
        const a = y * (Math.PI / 3);
        const k = 1 - y * 0.18;
        const x = pos.getX(i) * k;
        const z = pos.getZ(i) * k;
        pos.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), pos.getY(i), x * Math.sin(a) + z * Math.cos(a));
      }
      g.computeVertexNormals();
      break;
    }
    case 'crown':
      g = new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4, 1);
      g.rotateY(Math.PI / 4);
      break;
    default:
      g = new THREE.BoxGeometry(1, 1, 1);
  }
  g.translate(0, 0.5, 0);
  return g;
}

export const isAngular = (s: Shape) => s === 'cyl' || s === 'hex' || s === 'twist';
