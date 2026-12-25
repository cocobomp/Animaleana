// Le sol du trajet : le pré de la ferme (terrainMaterial.js : herbe, terre, neige par plaques) de part et d'autre d'une
// route ou d'un chemin tout droit. Rien ne bouge : c'est la place lue dans les photos qui glisse (shift), sans couture.
// La route : enrobé gris à gravillons, traces de roues, fissures et reprises, marquage usé, bords rongés par la terre, la
// neige qui s'y tasse et l'eau qui y brille.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { noise3 } from '../models/noise3.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { GROUND_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail } from '../textures.js';

/** Demi-largeur (m) de la chaussée et du chemin. */
export const ROAD_HALF = 3.6;
export const TRAIL_HALF = 1.15;
const REACH = { side: 460, back: 130, ahead: 460 };
// Carte des bords (en x seulement) : demi-largeur (m) et pixels.
const EDGE_MAP = { half: 12, size: 256 };
const DITCH = { at: 6.4, half: 1.3, deep: 0.5 };
const KERB = 0.4; // (m) : de l'enrobé à la terre, sans marche
const FLAT_UNTIL = 14;

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Hauteur du sol (m) à x mètres du milieu : fossé au bord de la route, puis des prés qui ondulent. */
export function roadsideHeight(x, isTrail = false) {
  const d = Math.abs(x);
  const hills = smooth(FLAT_UNTIL, 90, d) * (noise3(x * 0.016 + 4, 2.7, 1.3) - 0.25) * 12;
  if (isTrail) return hills + smooth(1.2, 3, d) * 0.12 + (d < TRAIL_HALF ? -0.02 : 0);
  if (d < ROAD_HALF) return -0.03 - smooth(ROAD_HALF, ROAD_HALF - 0.6, d) * 0.25;
  const ditch = Math.max(0, 1 - ((d - DITCH.at) / DITCH.half) ** 2) * DITCH.deep;
  return hills - 0.03 - ditch + smooth(7.4, 12, d) * 0.35;
}

/** Hauteur (m) où l'on marche quand on traverse la route : l'enrobé est posé à 0, la terre passe dessous. */
export function walkingHeight(x) {
  return roadsideHeight(x) * smooth(ROAD_HALF, ROAD_HALF + KERB, Math.abs(x));
}

/** Terre battue et gravier selon l'écart au milieu : { packed, gravel, tone }. */
function edgeAt(x, isTrail) {
  const d = Math.abs(x);
  if (isTrail) {
    const rut = 1 - smooth(0.1, 0.95, Math.abs(d - 0.5));
    const middle = (1 - smooth(0.1, 0.5, d)) * 0.42;
    return { packed: Math.max(rut, middle), gravel: 0.12, tone: 0.55 - rut * 0.25 };
  }
  return { packed: 1 - smooth(4.2, 5.2, d), gravel: 1 - smooth(4.0, 4.7, d), tone: 0.45 };
}

function edgeMask(isTrail) {
  const { half, size } = EDGE_MAP;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const { packed, gravel, tone } = edgeAt((i / (size - 1) - 0.5) * 2 * half, isTrail);
    data.set([packed * 255, gravel * 255, 255, tone * 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, 1, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  // (pareille tout le long : la place en z ne compte pas)
  return { texture, rect: new THREE.Vector4(-half, 0, 1 / (half * 2), 0) };
}

/** Colonnes du sol : serrées près de la route, larges au loin. */
function columns() {
  const right = [0];
  for (let x = 0; x < REACH.side;) {
    x += x < 9 ? 0.3 : Math.max(0.6, x * 0.09);
    right.push(Math.min(x, REACH.side));
  }
  return [...right.slice(1).reverse().map((x) => -x), ...right];
}

function groundGeometry(isTrail) {
  const xs = columns();
  const rows = 12;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= rows; j++) {
    const z = -REACH.back + ((REACH.back + REACH.ahead) * j) / rows;
    for (const x of xs) pos.push(x, roadsideHeight(x, isTrail), z);
  }
  const n = xs.length;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  const count = pos.length / 3;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  geo.setAttribute('splat', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * La nuit, les phares du véhicule éclairent le sol devant lui : deux faisceaux qui s'ouvrent (beam : { value: Vector3 :
 * x du véhicule, z de ses phares, force }). Calculés dans la matière du sol : aucune lumière de plus dans la scène.
 */
function lightAhead(sh, beam) {
  sh.uniforms.uBeam = beam;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vHere;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere = position.xz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uBeam;\nvarying vec2 vHere;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uBeam.z > 0.01) {
  float d = vHere.y - uBeam.y;
  float open = 0.45 + max(d, 0.0) * 0.2;
  float left = (vHere.x - uBeam.x - 0.65) / open;
  float right = (vHere.x - uBeam.x + 0.65) / open;
  float cone = exp(-left * left) + exp(-right * right);
  float reach = smoothstep(0.3, 5.0, d) * exp(-max(d, 0.0) / 24.0);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.92, 0.76) * cone * reach * uBeam.z;
}`);
}

/** Fait glisser la place lue par la matière du sol (shift : { value: mètres parcourus }) ; wander : le chemin serpente un peu. */
function slide(mat, { shift, beam, wander }) {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    sh.uniforms.uShift = shift;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uShift;')
      .replace('vTUv = position.xz;', 'vTUv = position.xz + vec2(0.0, uShift);');
    if (wander) {
      sh.fragmentShader = sh.fragmentShader.replace('vec2 mUv = (vTUv - maskRect.xy)', `float bend = (dC.r - 0.5) * 1.1 + (dB.g - 0.5) * 0.9;
vec2 mUv = (vTUv * vec2(1.0 + (dB.b - 0.5) * 0.7, 1.0) + vec2(bend, 0.0) - maskRect.xy)`);
    }
    lightAhead(sh, beam);
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}-slide-${wander}`;
}

const ROAD_HEAD = `#include <common>
uniform sampler2D tNoise;
uniform sampler2D tStone;
uniform float uHasStone;
uniform float gSnow;
uniform float gWet;
varying vec2 vRoad;
float rSnow;
float rWet;
float roadHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Un trait en travers de la route (centre c, demi-largeur h), lissé selon la distance.
float stripe(float x, float c, float h) {
  float w = fwidth(x) + 0.004;
  return (1.0 - smoothstep(h - w, h + w, abs(x - c))) * min(1.0, 2.0 * h / w);
}
float dashes(float z, float on, float every) {
  float w = fwidth(z);
  float m = mod(z, every);
  float d = smoothstep(0.0, w + 0.02, m) * (1.0 - smoothstep(on, on + w + 0.02, m));
  return mix(d, on / every, smoothstep(1.5, 5.0, w));
}`;

// L'enrobé : sa couleur ; ses reprises (largeur et longueur des cases, en m ; part des cases ; clarté gardée) ; la
// force de ses fissures.
const TRIP_TAR = { color: [0.105, 0.106, 0.109], patch: { wide: 1.9, long: 23, share: 0.14, tone: 0.62 }, cracks: 0.6 };
const f = (v) => v.toFixed(3);

// Le dessin des fissures. Sur la route : la crête fine d'un bruit, par endroits. Sur un parking, vue de si près, elle ferait des
// boucles : une fissure y suit en ondulant le joint entre deux bandes d'enrobé (seam : leur largeur, en m).
const RIDGE_CRACK = `float crack = (1.0 - smoothstep(0.0, 0.014, abs(texture2D(tNoise, vec2(x * 0.11, z * 0.045) + 0.11).b - 0.5))) * smoothstep(0.5, 0.62, wide.b);`;
const seamCrack = (seam) => `float band = floor(x / ${f(seam)});
  float seamAt = (band + 0.5) * ${f(seam)} + (texture2D(tNoise, vec2(band * 0.37, z * 0.06) + 0.11).b - 0.5) * 1.1 + (fine.b - 0.5) * 0.08;
  float crack = (1.0 - smoothstep(0.004, 0.012 + fwidth(x), abs(x - seamAt))) * smoothstep(0.45, 0.6, wide.b);`;

const tarColor = ({ color, patch, cracks, seam }) => `#include <color_fragment>
{
  float x = vRoad.x;
  float z = vRoad.y;
  vec4 fine = texture2D(tNoise, vRoad * 0.55);
  vec4 mid = texture2D(tNoise, vec2(x * 0.16, z * 0.075) + 0.3);
  vec4 wide = texture2D(tNoise, vec2(x * 0.05, z * 0.013) + 0.7);
  float side = abs(x);
  // Bord rongé : la terre reprend le dessus.
  float gnaw = ${ROAD_HALF.toFixed(2)} - 0.1 - side + (fine.r - 0.5) * 0.3 + (mid.g - 0.5) * 0.35;
#ifdef PLAIN_TAR
  gnaw = 2.0;
  side = 1.2;
#else
  if (gnaw < 0.0) discard;
#endif
  float stone = mix(fine.g, dot(texture2D(tStone, vRoad * 1.9).rgb, vec3(0.333)) * 1.75, uHasStone);
  // Traces de roues : plus lisses et un peu plus sombres ; huile au milieu de la voie.
  float lane = abs(side - 1.85);
  float wheels = 1.0 - smoothstep(0.08, 0.42, abs(lane - 0.76));
  float oil = (1.0 - smoothstep(0.0, 0.4, lane)) * smoothstep(0.35, 0.7, wide.r);
  vec3 col = vec3(${color.map(f).join(', ')}) * mix(0.55 + 0.9 * stone, 1.0, 0.25 + wheels * 0.25);
  col *= 1.0 + (mid.r - 0.5) * 0.5 + (wide.g - 0.5) * 0.5;
  col *= 1.0 - wheels * 0.16 - oil * 0.2;
  // Reprises d'enrobé, plus noires, et leurs joints.
  vec2 size = vec2(${f(patch.wide)}, ${f(patch.long)});
  vec2 cell = floor(vRoad / size + vec2(4.0, 0.0));
  float patchy = step(${f(1 - patch.share)}, roadHash(cell));
  vec2 inCell = fract(vRoad / size + vec2(4.0, 0.0)) * size;
  float len = size.y * (0.22 + roadHash(cell + 7.0) * 0.39);
  patchy *= step(inCell.y, len);
  float joint = patchy * (1.0 - smoothstep(0.02, 0.05, min(min(inCell.x, size.x - inCell.x), min(inCell.y, len - inCell.y))));
  col = mix(col, col * ${f(patch.tone)}, patchy);
  ${seam ? seamCrack(seam) : RIDGE_CRACK}
  col *= 1.0 - max(crack, joint) * ${f(cracks)} * (1.0 - smoothstep(15.0, 60.0, length(vViewPosition)));
  // Marquage usé : ligne du milieu (3 m, 10 m d'écart), lignes de rive.
  float paint = 0.0;
#ifndef PLAIN_TAR
  paint = max(stripe(x, 0.0, 0.06) * dashes(z, 3.0, 13.0), stripe(side, 3.12, 0.06) * dashes(z + 4.0, 3.0, 6.5));
#endif
  float worn = smoothstep(0.16, 0.5, fine.b * 0.45 + mid.b * 0.4 + stone * 0.3);
  col = mix(col, vec3(0.62, 0.61, 0.57) * (0.75 + 0.3 * stone), paint * mix(0.35, 0.92, worn));
  // Terre et gravillons ramenés par les roues, au bord.
  float dirt = (1.0 - smoothstep(0.0, 0.75, gnaw)) * (0.35 + 0.65 * mid.r);
  col = mix(col, vec3(0.2, 0.165, 0.12) * (0.6 + 0.6 * stone), dirt * 0.75);
  // Neige : repoussée au bord et entre les voies ; les roues gardent deux bandes noires et mouillées.
  float bank = (1.0 - smoothstep(0.05, 0.75, gnaw)) * 1.5 + (1.0 - smoothstep(0.0, 0.4, side)) * 0.12 + (1.0 - wheels) * 0.16;
  float lies = gSnow * 1.15 - 0.98 + bank * 0.75 - wheels * 0.75 + (mid.g - 0.5) * 1.1 + (fine.r - 0.5) * 0.16;
  rSnow = smoothstep(-0.05, 0.2, lies) * step(0.02, gSnow);
  float salt = smoothstep(0.05, 0.5, gSnow) * (0.35 + 0.5 * wide.b) * (1.0 - wheels * 0.7);
  col = mix(col, vec3(0.3, 0.31, 0.33), salt * 0.3);
  rWet = clamp(gWet + gSnow * (0.35 + wheels * 0.45) * smoothstep(0.35, 0.65, mid.a * 0.5 + wide.r * 0.5 + wheels * 0.2), 0.0, 1.0);
  col *= 1.0 - rWet * 0.42;
  vec3 slush = mix(vec3(0.42, 0.42, 0.43), ${SNOW_WHITE}, smoothstep(0.1, 0.7, lies)) * (0.85 + 0.25 * stone);
  diffuseColor.rgb = mix(col, slush, rSnow);
}`;

/**
 * L'enrobé ; marks : la route (marquage, traces de roues, bords rongés), sinon un parking uni ; look : voir TRIP_TAR ;
 * beam : les phares (null : aucun).
 */
export function tarMaterial({ shift = { value: 0 }, beam = { value: new THREE.Vector3() }, marks = true, look = TRIP_TAR } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (!marks) m.defines = { ...m.defines, PLAIN_TAR: '' };
  const stone = sharedTexture(GROUND_TEX.gravel.file);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uShift: shift, tNoise: { value: terrainDetail() }, tStone: { value: stone }, uHasStone: { value: stone ? 1 : 0 }, gSnow: gfx.snow, gWet: gfx.wet,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uShift;\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = position.xz + vec2(0.0, uShift);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ROAD_HEAD)
      .replace('#include <color_fragment>', tarColor(look))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(0.92, 0.34, rWet), 0.75, rSnow);`);
    if (beam) lightAhead(sh, beam);
  };
  m.customProgramCacheKey = () => `trip-road-${marks}`;
  return m;
}

/** Le sol : { group, shift (mètres parcourus, à écrire), beam (phares), tint(couleur du pré) }. look : { dirt, leaves, flowers }. */
export function roadGround({ isTrail, high, look }) {
  const group = new THREE.Group();
  const shift = { value: 0 };
  const beam = { value: new THREE.Vector3() };
  const mask = edgeMask(isTrail);
  const material = terrainMaterial({ high, dirt: new THREE.Color(look.dirt), look: { mask, leaves: look.leaves, flowers: look.flowers, snow: 0 } });
  slide(material, { shift, beam, wander: isTrail });
  const ground = new THREE.Mesh(groundGeometry(isTrail), material);
  ground.receiveShadow = true;
  ground.frustumCulled = false;
  ground.userData.maskTex = mask.texture;
  group.add(ground);
  if (!isTrail) {
    const length = REACH.back + REACH.ahead;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, length, 1, 12).rotateX(-Math.PI / 2).translate(0, 0, length / 2 - REACH.back), tarMaterial({ shift, beam }));
    road.receiveShadow = true;
    group.add(road);
  }
  return { group, shift, beam, tint: (c) => material.color.copy(c) };
}
