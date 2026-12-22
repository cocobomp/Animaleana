// Neige posée sur le dessus des choses en hiver (branches, rochers, toits, clôtures) : les faces tournées vers le ciel
// blanchissent, d'autant plus qu'elles sont à plat. Se greffe sur le shader d'une MeshStandardMaterial (après son
// relief, avant l'éclairage), en gardant ce qu'un autre onBeforeCompile (vent, photo des façades…) y a déjà mis.
// Elle tient par plaques, trouées d'abord là où elle fond : jamais un voile gris uniforme sur la matière.
// La quantité suit gfx.snowTop (src/game/seasonGround.js) : la neige tombe et fond comme celle du sol.

import { gfx } from '../gfx.js';

const SNOW_RGB = [0.8, 0.83, 0.88]; // (linéaire : un blanc un peu bleuté, qui ne brûle pas au soleil)

/**
 * Blanchit le dessus de material. opts : threshold (0 à 1 : à partir de quelle pente la neige tient ; 0 = partout
 * sauf les faces verticales), amount (0 à 1) grain (trouées par mètre) et wear (0 à 1 : facilité
 * à se trouer) et most (couche au plus : en dessous de 1, il reste toujours des trouées).
 */
export function snowCap(material, { threshold = 0.45, amount = 1, grain = 0.7, wear = 0.88, most = 1 } = {}) {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, renderer) => {
    before?.call(material, sh, renderer);
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float gSnowTop;
float capHash(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float capNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(capHash(i), capHash(i + vec3(1.0, 0.0, 0.0)), capHash(i + vec3(0.0, 1.0, 0.0)), capHash(i + vec3(1.0, 1.0, 0.0)));
  vec4 b = vec4(capHash(i + vec3(0.0, 0.0, 1.0)), capHash(i + vec3(1.0, 0.0, 1.0)), capHash(i + vec3(0.0, 1.0, 1.0)), capHash(i + vec3(1.0)));
  vec4 m = mix(a, b, f.z);
  return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
}`);
    // (après le relief, quel qu'il soit, et avant l'éclairage)
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // (normale et place dans le monde : la vue est une rotation, sa transposée la défait)
  if (gSnowTop > 0.01) {
    vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    vec3 wP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
    // (étirées dans la pente : la neige glisse et fond en coulées)
    vec3 hP = wP * vec3(${grain.toFixed(2)}, ${(grain * 0.5).toFixed(2)}, ${grain.toFixed(2)});
    float hole = capNoise(hP) * 0.5 + capNoise(hP * 3.7) * 0.3 + capNoise(hP * 11.0) * 0.2;
    float lies = smoothstep(${threshold.toFixed(3)}, ${Math.min(1, threshold + 0.25).toFixed(3)}, wN.y);
    float snowK = smoothstep(-0.035, 0.035, min(gSnowTop, ${most.toFixed(2)}) * 1.05 - hole * ${wear.toFixed(2)}) * lies * ${amount.toFixed(3)};
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SNOW_RGB.join(', ')}) * (0.88 + 0.16 * hole), snowK);
  }
}`);
  };
  material.customProgramCacheKey = () => `${beforeKey.call(material)}-snow${threshold}-${amount}-${grain}-${wear}-${most}`;
  return material;
}

