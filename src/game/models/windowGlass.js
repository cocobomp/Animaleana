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

// Rideaux et fond de la pièce sont en retrait : ils glissent derrière la croisée quand on passe devant (m : distance à la
// vitre ; pane : largeur et hauteur d'une fenêtre, à peu près).
const DEPTH = { curtain: 0.13, room: 1.6, pane: [0.95, 1.05] };

const GLASS = `#include <emissivemap_fragment>
{
  vec3 seen = normalize(vGlassPos - cameraPosition);
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  float facing = clamp(-dot(seen, wN), 0.0, 1.0);
  vec2 slide = vec2(dot(seen, vec3(wN.z, 0.0, -wN.x)), seen.y) / max(facing, 0.25) / vec2(${DEPTH.pane.map((v) => v.toFixed(2)).join(', ')});
  vec2 drape = vGlassUv + slide * ${DEPTH.curtain.toFixed(2)};
  vec2 far = vGlassUv + slide * ${DEPTH.room.toFixed(2)};
  // La pièce : sombre au fond, plus claire vers le bas ; des rideaux clairs de chaque côté, à plis, dans l'ombre du linteau.
  float side = abs(drape.x - 0.5) * 2.0;
  float curtain = smoothstep(0.5, 0.58, side + (1.0 - drape.y) * 0.14);
  float folds = 0.66 + 0.34 * sin(drape.x * 62.0 + sin(drape.y * 5.0) * 0.6);
  float lintel = 0.35 + 0.65 * smoothstep(1.0, 0.68, drape.y);
  vec3 room = mix(vec3(0.03, 0.025, 0.02), vec3(0.1, 0.075, 0.05), smoothstep(0.9, 0.0, far.y));
  vec3 inside = mix(room, vec3(0.24, 0.215, 0.175) * folds * lintel, curtain) * gDay;
  // Le reflet : le ciel et ses nuages, la cime des arbres d'en face, la cour en bas. Chaque carreau est posé un peu de
  // travers dans son mastic : le reflet se casse de l'un à l'autre.
  vec3 back = reflect(seen, wN);
  float along = dot(vGlassPos.xz, vec2(-wN.z, wN.x));
  vec2 pane = floor(vGlassUv * vec2(2.0, 3.0));
  float tilt = gHash(pane + floor(along * 0.4) * 3.0) - 0.5;
  float up = back.y + 0.27 + tilt * 0.16 + (gNoise(vec2(along * 1.7, vGlassPos.y * 2.3)) - 0.5) * 0.1;
  float crown = 0.2 + 0.16 * gNoise(vec2(along * 1.9 + tilt * 5.0, 2.0)) + 0.06 * gNoise(vec2(along * 9.0, 7.0));
  vec3 sky = mix(gLow * 0.9, gTop * 0.7, smoothstep(0.1, 0.6, up));
  sky = mix(sky, gLow * 1.25, smoothstep(0.45, 0.7, gNoise(back.xz * 3.0 + along * 0.5 + tilt)) * 0.7);
  vec3 trees = mix(gGround, gTop * 0.3, 0.35);
  vec3 mirror = mix(mix(gGround, trees, smoothstep(0.0, 0.1, up)), sky, smoothstep(crown - 0.03, crown + 0.03, up));
  float shine = 0.3 + 0.55 * pow(1.0 - facing, 3.0);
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
