// Neige posée sur le dessus des choses en hiver (branches, rochers, toits, clôtures) : les faces tournées vers le ciel
// blanchissent, d'autant plus qu'elles sont à plat. Se greffe sur le shader d'une MeshStandardMaterial (après son
// relief, avant l'éclairage), en gardant ce qu'un autre onBeforeCompile (vent, photo des façades…) y a déjà mis.
// Elle tient par plaques, trouées d'abord là où elle fond : jamais un voile gris uniforme sur la matière.
// La quantité suit gfx.snowTop (src/game/seasonGround.js) : la neige tombe et fond comme celle du sol.

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';

// Un toit : une couche épaisse, aux trouées larges et rondes, plus tenace au faîte et à la gouttière. Elle bombe à ses bords
// (relief tiré de son épaisseur) et mouille les tuiles juste autour ; là où elle est mince, les rangs de tuiles se devinent
// dessous (sans eux, un grand toit n'était qu'une feuille de papier bleu).
const ROOF_BLANKET = `
    float up = uRoofSpan.y > uRoofSpan.x ? clamp((wP.y - uRoofSpan.x) / (uRoofSpan.y - uRoofSpan.x), 0.0, 1.0) : 0.5;
    float hole = capNoise(wP * vec3(0.62, 0.5, 0.62)) * 0.72 + capNoise(wP * 2.1 + 7.0) * 0.23 + capNoise(wP * 7.0) * 0.05;
    float keeps = smoothstep(0.34, 0.04, up) * 0.3 + smoothstep(0.74, 0.96, up) * 0.24;
    // (le dessin des tuiles, 1 en moyenne : la neige reste dans leurs joints)
    float tone = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / max(dot(diffuse, vec3(0.3, 0.59, 0.11)), 0.001), 0.4, 1.5);
    float deep = gSnowTop * 1.2 - hole * 0.9 + keeps + (1.0 - tone) * 0.09;
    // (elle ne perce qu'en fondant pour de bon : une trouée seule au milieu d'un toit blanc avait l'air d'une tache)
    deep = max(deep, (gSnowTop - 0.4) * 1.5);
    float snowK = smoothstep(-0.03, 0.03, deep) * lies;
    diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(-0.13, -0.01, deep) * lies * (1.0 - snowK);
    // (le vent y creuse de longues vagues)
    float drift = capNoise(wP * vec3(0.9, 1.6, 0.9) + 3.0);
    float under = mix(1.0, tone, 0.34 * smoothstep(0.62, 0.05, deep));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.74 + 0.05 * smoothstep(0.0, 0.12, deep) + 0.24 * drift) * under, snowK);
    roughnessFactor = mix(roughnessFactor, 0.95, snowK);
    // (loin, l'épaisseur tient dans un pixel : son relief scintillerait)
    float near = smoothstep(45.0, 12.0, vViewPosition.z);
    float thick = 0.09 * smoothstep(0.0, 0.16, deep) + 0.24 * drift + 0.02 * capNoise(wP * 9.0);
    vec3 pX = dFdx(-vViewPosition);
    vec3 pY = dFdy(-vViewPosition);
    vec3 flatN = normalize(vNormal) * faceDirection;
    vec3 r1 = cross(pY, flatN);
    vec3 r2 = cross(flatN, pX);
    float det = dot(pX, r1);
    vec3 grad = sign(det) * (dFdx(thick) * r1 + dFdy(thick) * r2);
    normal = normalize(mix(normal, normalize(max(abs(det), 1e-9) * flatN - grad * near), snowK));`;

/**
 * Blanchit le dessus de material. opts : threshold (0 à 1 : à partir de quelle pente la neige tient ; 0 = partout
 * sauf les faces verticales), amount (0 à 1), grain (trouées par mètre), wear (0 à 1 : facilité
 * à se trouer) et most (couche au plus : en dessous de 1, il reste toujours des trouées). roof ({ value: Vector2 },
 * hauteurs de la gouttière et du faîte) : couche épaisse d'un toit, voir ROOF_BLANKET.
 */
export function snowCap(material, { threshold = 0.45, amount = 1, grain = 0.7, wear = 0.88, most = 1, roof = null } = {}) {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, renderer) => {
    before?.call(material, sh, renderer);
    sh.uniforms.gSnowTop = gfx.snowTop;
    if (roof) sh.uniforms.uRoofSpan = roof;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float gSnowTop;
${roof ? 'uniform vec2 uRoofSpan;' : ''}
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
    vec3 wN = normalize((vec4(${roof ? 'normalize(vNormal) * faceDirection' : 'normal'}, 0.0) * viewMatrix).xyz);
    vec3 wP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
    float lies = smoothstep(${threshold.toFixed(3)}, ${Math.min(1, threshold + 0.25).toFixed(3)}, wN.y);
    ${roof ? ROOF_BLANKET : `// (étirées dans la pente : la neige glisse et fond en coulées)
    vec3 hP = wP * vec3(${grain.toFixed(2)}, ${(grain * 0.5).toFixed(2)}, ${grain.toFixed(2)});
    float hole = capNoise(hP) * 0.5 + capNoise(hP * 3.7) * 0.3 + capNoise(hP * 11.0) * 0.2;
    float snowK = smoothstep(-0.035, 0.035, min(gSnowTop, ${most.toFixed(2)}) * 1.05 - hole * ${wear.toFixed(2)}) * lies * ${amount.toFixed(3)};
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.88 + 0.16 * hole), snowK);`}
  }
}`);
  };
  material.customProgramCacheKey = () => `${beforeKey.call(material)}-snow${threshold}-${amount}-${grain}-${wear}-${most}-${!!roof}`;
  return material;
}

