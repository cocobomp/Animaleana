// Vitres des bâtiments : le ciel et la cour s'y reflètent, on devine derrière des rideaux et une pièce dans la pénombre ;
// la nuit, la lampe allumée éclaire les rideaux (emissiveIntensity : World.updateSky). Tout est calculé dans la matière :
// ni réflexion rendue à part, ni texture, donc pareil sur téléphone. glassLight : les couleurs du ciel de l'instant.

import * as THREE from 'three';

/** Lumière que voient les vitres (World.updateSky) : haut et bas du ciel, sol, et la clarté du jour (0 à 1). */
export const glassLight = {
  top: { value: new THREE.Color(0.12, 0.3, 0.66) },
  low: { value: new THREE.Color(0.6, 0.76, 0.92) },
  ground: { value: new THREE.Color(0.2, 0.18, 0.14) },
  day: { value: 1 },
};

const LAMP = 0xffc06a;

const FRAGMENT_HEAD = `#include <common>
uniform vec3 gTop;
uniform vec3 gLow;
uniform vec3 gGround;
uniform float gDay;
varying vec2 vGlassUv;
varying vec3 vGlassPos;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const GLASS = `#include <emissivemap_fragment>
{
  // La pièce : sombre au fond, plus claire vers le bas ; des rideaux clairs de chaque côté, à plis.
  float side = abs(vGlassUv.x - 0.5) * 2.0;
  float curtain = smoothstep(0.5, 0.6, side + (1.0 - vGlassUv.y) * 0.12);
  float folds = 0.72 + 0.28 * sin(vGlassUv.x * 62.0);
  vec3 room = mix(vec3(0.05, 0.04, 0.032), vec3(0.1, 0.075, 0.05), 1.0 - vGlassUv.y);
  vec3 inside = mix(room, vec3(0.2, 0.18, 0.15) * folds, curtain) * gDay;
  // Le reflet : le ciel en haut, les nuages, la cour en bas (un vieux verre, à peine ondulé).
  vec3 seen = normalize(vGlassPos - cameraPosition);
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 back = reflect(seen, wN);
  float along = dot(vGlassPos.xz, vec2(-wN.z, wN.x));
  float up = back.y + 0.34 + (gNoise(vec2(along * 1.7, vGlassPos.y * 2.3)) - 0.5) * 0.16;
  vec3 sky = mix(gLow * 0.7, gTop * 0.6, smoothstep(0.05, 0.5, up));
  sky = mix(sky, gLow * 1.15, smoothstep(0.5, 0.75, gNoise(back.xz * 3.0 + along * 0.4)) * 0.6);
  vec3 mirror = mix(gGround, sky, smoothstep(-0.08, 0.12, up));
  float facing = clamp(-dot(seen, wN), 0.0, 1.0);
  float shine = 0.24 + 0.6 * pow(1.0 - facing, 3.0);
  totalEmissiveRadiance *= mix(1.0, 0.62 * folds + 0.12, curtain) * (0.75 + 0.4 * vGlassUv.y);
  totalEmissiveRadiance += mix(inside, mirror, shine);
}`;

/** Une matière de vitre (à ajouter à windowMaterials pour qu'elle s'allume la nuit). */
export function windowGlass() {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c1116, roughness: 0.12, metalness: 0, envMapIntensity: 0.5, emissive: LAMP, emissiveIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTop: glassLight.top, gLow: glassLight.low, gGround: glassLight.ground, gDay: glassLight.day });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGlassUv;\nvarying vec3 vGlassPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGlassUv = uv;\nvGlassPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAGMENT_HEAD).replace('#include <emissivemap_fragment>', GLASS);
  };
  m.customProgramCacheKey = () => 'window-glass';
  return m;
}
