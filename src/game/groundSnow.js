// ❄️ La neige au sol, la même règle pour tout ce qui la porte (terrain, sable des carrières, brins d'herbe) : des
// plaques aux bords nets qui s'étendent avec gfx.snow. À 0,3 il ne reste que de vieilles plaques ; vers 0,55 le pré est
// blanc avec l'herbe qui perce ; à 1 tout est couvert. Les passages (cour, chemins, ornières) se dégagent d'abord.

import * as THREE from 'three';

/** Blanc de la neige (linéaire), neutre : la lumière du ciel la bleuit déjà bien assez à l'ombre. */
export const SNOW_RGB = [0.79, 0.785, 0.78];
export const SNOW_WHITE = `vec3(${SNOW_RGB.join(', ')})`;

// Carte de la neige : côté (m, au-delà elle se répète en miroir) et pixels par côté.
const MAP_SPAN = 320;
const MAP_SIZE = 512;
// Pistes des bêtes : demi-largeur, en écart du bruit à sa ligne de crête (bord net, bord perdu).
const TRAIL = [0.008, 0.022];

const mix = (a, b, t) => a + (b - a) * t;
const fract = (v) => v - Math.floor(v);

function hash(x, z) {
  let a = fract(x * 0.1031);
  let b = fract(z * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

/** Bruit de valeur (0 à 1), lissé. */
function valueNoise(x, z) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = (x - i) ** 2 * (3 - 2 * (x - i));
  const v = (z - j) ** 2 * (3 - 2 * (z - j));
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

/**
 * Ce que la place (x, z) change à la neige : more (plus ou moins épaisse : un bruit de 3 à 80 m, sans répétition, fait
 * des coins bien blancs et d'autres presque dégagés) et trail (0 à 1 : une piste qui serpente, où passent les bêtes).
 */
export function snowPlace(x, z) {
  const region = valueNoise(x * 0.031 + 3, z * 0.031 + 3) * 0.6 + valueNoise(x * 0.0125 + 11, z * 0.0125 + 11) * 0.4 - 0.5;
  const patchy = valueNoise(x * 0.12 + 5, z * 0.12 + 5) * 0.6 + valueNoise(x * 0.31, z * 0.31) * 0.4 - 0.5;
  const line = Math.abs(valueNoise(x * 0.045 + 7, z * 0.045 + 7) * 0.8 + valueNoise(x * 0.13, z * 0.13) * 0.2 - 0.5);
  const t = Math.min(1, Math.max(0, (line - TRAIL[0]) / (TRAIL[1] - TRAIL[0])));
  return { more: patchy * 0.8 + region * 0.55, trail: 1 - t * t * (3 - 2 * t) };
}

let map = null;

/** La carte de la neige (R : more, de -0,7 à 0,7 ; G : trail), tirée une fois pour tous les lieux. */
export function snowMap() {
  if (map) return map;
  const data = new Uint8Array(MAP_SIZE * MAP_SIZE * 4);
  for (let j = 0; j < MAP_SIZE; j++) {
    for (let i = 0; i < MAP_SIZE; i++) {
      const { more, trail } = snowPlace(((i + 0.5) / MAP_SIZE - 0.5) * MAP_SPAN, ((j + 0.5) / MAP_SIZE - 0.5) * MAP_SPAN);
      data.set([(more / 1.4 + 0.5) * 255, trail * 255, 0, 255], (j * MAP_SIZE + i) * 4);
    }
  }
  map = new THREE.DataTexture(data, MAP_SIZE, MAP_SIZE, THREE.RGBAFormat);
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.MirroredRepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  map.userData.shared = true;
  return map;
}

/**
 * GLSL : snowField(couverture, détail 14 m, détail 53 m, carte) dit de combien la neige dépasse le sol nu (négatif : pas
 * de neige). Les deux premières lectures sont celles de terrainDetail (snowDetailUv) ; la carte est tSnowMap, lue à
 * snowMapUv(place), dont .g donne la piste des bêtes.
 */
export const SNOW_FIELD = `
uniform sampler2D tSnowMap;
vec2 snowDetailUv(vec2 p) { return vec2(p.x * 0.866 - p.y * 0.5, p.x * 0.5 + p.y * 0.866) * 0.071 + 0.37; }
vec2 snowMapUv(vec2 p) { return p / ${MAP_SPAN.toFixed(1)} + 0.5; }
float snowField(float cover, vec4 mid, vec4 wide, vec4 place) {
  return cover * 1.6 - 0.86 + (mid.r - 0.5) * 0.65 + (wide.g - 0.5) * 0.45 + (place.r - 0.5) * 1.4;
}`;
