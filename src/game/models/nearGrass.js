// L'herbe au ras des pieds : de vrais brins serrés, plantés par le shader sur les seuls carrés de pré que la caméra voit
// (sodTiles.js), à la hauteur et à la couleur du pré en ce point (meadowMap.js). Deux tapis qui se fondent l'un dans
// l'autre : dru près d'elle, plus clair et aux brins plus larges au-delà ; puis la photo du sol, faite des mêmes brins
// (tools/decor/herbe.py), prend le relais. Rien dans les bâtiments, le sable ou l'eau ; au bord des chemins, l'herbe suit
// la même lisière que le sol (groundEdge.js) et y monte plus haut. Deux appels de dessin ; setDetail() règle le nombre de
// brins (sceneryDetail.js).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { carpetReach, GROUND_EDGE, NO_CARPET } from '../groundEdge.js';
import { snowMap, SNOW_FIELD } from '../groundSnow.js';
import { MEADOW_TINT, meadowUniforms } from '../meadowPatches.js';
import { terrainDetail } from '../textures.js';
import { MAP_SPAN, MeadowMap } from './meadowMap.js';
import { sodPatch } from './sodPatch.js';
import { halfWidth, MAX_TILES, SodTiles } from './sodTiles.js';
import { TREAD_GLSL, tread } from './treadGrass.js';

// Les deux tapis : côté (m) d'une motte, brins par mètre carré à la part 1 du décor (les tampons en ont le double), largeur
// des brins ; split, reach : où le premier s'arrête et où le second finit (m de la caméra) ; most : brins vus au plus (un
// écran large voit plus de pré : il y est plus clair).
const CARPET = {
  high: { near: { side: 1, perM2: 900, wide: 1 }, far: { side: 2, perM2: 300, wide: 1.5, isPlain: true }, split: 9, reach: 19, most: 150000 },
  low: { near: { side: 1, perM2: 1400, wide: 1.15, isPlain: true }, far: { side: 1.5, perM2: 380, wide: 1.8, isPlain: true }, split: 7, reach: 13, most: 44000 },
};
const RICHEST = 2; // (la plus grande part du décor : sceneryDetail.js)
const BLEND = 2.2; // (m : là où un tapis relaie l'autre)
// Peu de détail : le tapis rétrécit plus qu'il ne s'éclaircit (part de la portée, part des brins, à la part 0).
const LEAN_DETAIL = { reach: 0.62, blades: 0.65 };
const SEED = 90210;
// Au-dessus de cette hauteur (m) de la caméra, les brins ne se voient plus : rien à dessiner.
const MAX_CAMERA_HEIGHT = 12;
// Hauteur des brins dans l'herbe broutée et dans les hautes herbes (meadowPatches.js), dans la cour (fauchée par les pas).
const GROWTH = { grazed: 0.62, tall: 1.75, yard: 0.85 };
// Clarté du pied et de la pointe d'un brin (celle du pré : 1), entre les brins, le sol est plus sombre (terrainMaterial.js) ;
// hauteur (m) où un brin plie sous le vent et prend le givre.
const BLADE_LIGHT = { root: 0.36, tip: 1.95, full: 0.095 };
// Clarté d'un brin à l'autre : le plus sombre, et ce que le plus clair a en plus.
const BLADE_VARIES = [0.6, 0.8];
// De loin, les brins prennent la clarté du pré (part, distances en parts de la portée) : le tapis s'y fond sans bord.
const MELT = { most: 0.8, from: 0.45, to: 1.0 };
// Part des brins secs ; élargissement d'un brin par mètre de recul (un brin de 7 mm ferait moins d'un pixel).
const DRY_SHARE = 0.07;
const WIDEN = 0.12;
// L'herbe mouillée perd autant de sa clarté (comme dans terrainMaterial.js).
const WET_SHADE = 0.32;
// Lumière en plus à contre-jour (le soleil traverse les pointes).
const GLOW = 0.7;

/** Une touffe : des brins effilés et penchés, sur spread m de large ; isPlain : un triangle par brin, sinon trois, courbés. */
export function bladeTuft({ blades, wide, tall, spread = 0.3, isPlain = false }) {
  const rng = mulberry32(SEED);
  const pos = [];
  const idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rng() * Math.PI * 2;
    const x = (rng() - 0.5) * spread;
    const z = (rng() - 0.5) * spread;
    const h = (0.06 + rng() * rng() * 0.15) * tall;
    const w = (0.006 + rng() * 0.005) * wide;
    const lean = h * (0.25 + rng() * 0.6);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const base = pos.length / 3;
    pos.push(x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w);
    if (isPlain) {
      pos.push(x + dx * lean, h, z + dz * lean);
      idx.push(base, base + 1, base + 2);
      continue;
    }
    pos.push(x + dx * lean * 0.35 - dz * w * 0.75, h * 0.6, z + dz * lean * 0.35 + dx * w * 0.75);
    pos.push(x + dx * lean * 0.35 + dz * w * 0.75, h * 0.6, z + dz * lean * 0.35 - dx * w * 0.75);
    pos.push(x + dx * lean, h, z + dz * lean);
    idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  return geo;
}

const f2 = (v) => v.toFixed(2);

const CARPET_HEAD = `#include <common>
attribute vec2 blade;
attribute vec2 seat;
attribute vec3 own;
uniform vec4 uTiles[${MAX_TILES / 2}];
uniform float uSide;
uniform vec2 uEye;
uniform vec4 uRing;
uniform vec2 uCarpet;
uniform vec4 maskRect;
uniform float gTime;
uniform float gWind;
uniform float gSnow;
uniform float gWet;
uniform sampler2D tMask;
uniform sampler2D tMeadow;
uniform sampler2D tGroundY;
uniform sampler2D terrainDetail;
${SNOW_FIELD}
${MEADOW_TINT}
${GROUND_EDGE}
${TREAD_GLSL}
varying vec4 vBlade;`;

/** La motte de cette copie : son milieu et son quart de tour, toujours le même à la même place (la normale tourne avec elle). */
const TURN_SOD = `vec4 sods = uTiles[gl_InstanceID >> 1];
vec2 sod = (gl_InstanceID & 1) == 0 ? sods.xy : sods.zw;
ivec2 cell = ivec2(floor(sod / uSide));
int quarter = (cell.x * 7 + cell.y * 13 + cell.x * cell.y) & 3;
vec2 facing = vec2(float((1 - (quarter & 1)) * (1 - (quarter & 2))), float((quarter & 1) * (2 - quarter)));
mat2 turn = mat2(facing.x, facing.y, -facing.y, facing.x);
vec2 lean = turn * normal.xz;
vec3 objectNormal = normalize(vec3(lean.x, normal.y, lean.y));`;

/** Un brin (GLSL) : sa place, sa hauteur, le vent, les pas, la neige et sa couleur. */
const PLANT_BLADE = `vec3 transformed;
{
  vec2 at = sod + turn * seat;
  vec2 mUv = at / ${MAP_SPAN.toFixed(1)} + 0.5;
  vec4 meadow = textureLod(tMeadow, mUv, 0.0);
  float inside = step(0.0, mUv.x) * step(mUv.x, 1.0) * step(0.0, mUv.y) * step(mUv.y, 1.0);
  // Les mêmes cartes que le sol : la lisière des chemins, la neige, la hauteur de l'herbe, sa teinte.
  vec4 fine = textureLod(terrainDetail, at * 0.2, 0.0);
  vec4 mid = textureLod(terrainDetail, snowDetailUv(at), 0.0);
  vec4 wide = textureLod(terrainDetail, at * 0.019 + 0.61, 0.0);
  vec4 place = textureLod(tSnowMap, snowMapUv(at), 0.0);
  vec2 kUv = (at - maskRect.xy) * maskRect.zw;
  float inMask = step(0.0, kUv.x) * step(kUv.x, 1.0) * step(0.0, kUv.y) * step(kUv.y, 1.0);
  vec4 mk = textureLod(tMask, clamp(kUv, 0.0, 1.0), 0.0);
  float edgeAt = groundEdge(mk.r, fine, mid) * inMask;
  float mine = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
  float reach = distance(at, uEye);
  // (un tapis relaie l'autre, puis s'amincit : ni cercle, ni brin qui surgit)
  float ring = smoothstep(uRing.x, uRing.y, reach) * (1.0 - smoothstep(uRing.z, uRing.w, reach + mine * 1.6 - 0.8));
  // (des touffes entières débordent sur la terre)
  float grass = smoothstep(0.35, 0.75, meadow.a) * inside * (1.0 - smoothstep(0.44, 0.6, edgeAt + (mine - 0.5) * 0.16 - smoothstep(0.5, 0.85, own.x) * 0.2));
  // (au bord d'un chemin et au pied d'un mur, ni les pas ni la faux ne passent : l'herbe y monte)
  float spared = max(smoothstep(0.08, 0.34, edgeAt) * 0.55, smoothstep(0.97, 0.72, mk.b) * inMask) * step(0.35, mine);
  // (sous une plaque de neige, seuls les plus hauts brins percent)
  float buried = gSnow > 0.02 ? smoothstep(-0.12, 0.1, snowField(gSnow, mid, wide, place)) : 0.0;
  float grow = grass * ring * (0.7 + 0.6 * own.y) * (1.0 + spared) * mix(1.0, step(0.72, mine) * 0.8, buried) * (1.0 - buried * gSnow * gSnow);
  // (rase là où l'on broute, dans la cour et le long des sentes, haute ailleurs)
  grow *= mix(${f2(GROWTH.grazed)}, ${f2(GROWTH.tall)}, place.b) * (1.0 - 0.55 * place.g) * mix(${f2(GROWTH.yard)}, 1.0, smoothstep(9.0, 24.0, length(at)));
  float up = position.y * grow;
  float tip = clamp(up / ${f2(BLADE_LIGHT.full)}, 0.0, 1.3);
  float ph = gTime * 1.9 + at.x * 0.35 + at.y * 0.28;
  float sway = (sin(ph) * 0.6 + sin(ph * 2.3 + at.y) * 0.4) * tip * tip * 0.02 * gWind;
  // (sous les pas, elle s'écarte et se couche : treadGrass.js)
  vec3 trod = treadPush(at);
  up *= 1.0 - 0.7 * min(1.0, trod.z);
  vec2 lateral = turn * (position.xz * grow + blade * min(1.0, grow * 2.5) * (1.0 + ${WIDEN} * max(0.0, reach - 4.0)));
  lateral += vec2(sway, sway * 0.4) + trod.xy * tip;
  transformed = vec3(at.x + lateral.x, textureLod(tGroundY, mUv, 0.0).r + up - 0.012, at.y + lateral.y);
  // (la couleur du sol en ce point : le tapis ne se découpe pas sur le pré ; puis chaque touffe et chaque brin a son vert)
  vec3 turf = meadowTint(meadow.rgb, fine, mid, wide, place);
  float melt = ${f2(MELT.most)} * smoothstep(${f2(MELT.from)}, ${f2(MELT.to)}, reach / uCarpet.y);
  turf *= mix(mix(vec3(0.82, 0.96, 0.95), vec3(1.26, 1.06, 0.8), own.x) * (${f2(BLADE_VARIES[0])} + ${f2(BLADE_VARIES[1])} * mine), vec3(1.0), melt);
  vec3 dry = vec3(dot(turf, vec3(0.4, 0.5, 0.1))) * vec3(1.7, 1.34, 0.66);
  float isDry = step(${f2(1 - DRY_SHARE)}, fract(mine * 7.3));
  vBlade.rgb = mix(turf, dry, max(max(isDry * 0.85, buried * 0.85), min(gSnow * 1.3, 0.6))) * mix(mix(${f2(BLADE_LIGHT.root)}, ${f2(BLADE_LIGHT.tip)}, own.z), 1.0, melt);
  // (givre au bout des brins)
  vBlade.rgb = mix(vBlade.rgb, vec3(0.7, 0.73, 0.78), smoothstep(0.45, 1.1, tip) * min(gSnow * 1.1, 0.6));
  // (mouillée, elle fonce comme le sol)
  vBlade.rgb *= 1.0 - gWet * ${f2(WET_SHADE)};
  vBlade.a = tip * (1.0 - buried);
}`;

const BLADE_ARGS = 'const in vec3 at, const in vec3 up, const in vec3 toEye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight light';

/**
 * La lumière sur un brin (GLSL) : diffuse seulement, sans reflet du ciel ni du soleil (des milliers de brins plus fins
 * qu'un pixel : chaque calcul compte) ; à contre-jour, le soleil traverse les pointes.
 */
const BLADE_LIGHTS = `#include <lights_physical_pars_fragment>
void bladeSun(const in IncidentLight sun, ${BLADE_ARGS}) {
  float through = max(0.0, dot(-toEye, sun.direction));
  vec3 glow = mix(vec3(1.0), vec3(${f2(1 + GLOW)}, ${f2(1 + GLOW)}, 1.2), through * through * vBlade.a);
  light.directDiffuse += saturate(dot(up, sun.direction)) * sun.color * glow * BRDF_Lambert(material.diffuseColor);
}
void bladeSky(const in vec3 sky, const in vec3 around, const in vec3 coatSky, ${BLADE_ARGS}) {
  light.indirectDiffuse += around * BRDF_Lambert(material.diffuseColor);
}
#undef RE_Direct
#define RE_Direct bladeSun
#undef RE_IndirectSpecular
#define RE_IndirectSpecular bladeSky`;

/** Branche le placement, le vent, la neige et la couleur du pré sur une MeshStandardMaterial. */
function carpetShader(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', CARPET_HEAD)
    .replace('#include <beginnormal_vertex>', TURN_SOD)
    .replace('#include <begin_vertex>', PLANT_BLADE);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vBlade;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vBlade.rgb;')
    .replace('#include <lights_physical_pars_fragment>', BLADE_LIGHTS)
    .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getIBLRadiance\([^;]*;/, ''))
    // (éclairée comme le sol, des deux côtés)
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
}

/** La carte fine du sol (groundMask.js), ou une carte vide : aucun chemin. */
function maskOf(world) {
  const mask = world.ground?.look?.mask;
  if (mask) return mask;
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 255, 128]), 1, 1);
  none.needsUpdate = true;
  return { texture: none, rect: new THREE.Vector4(0, 0, 0, 0) };
}

/** Un des deux tapis : ses brins, sa matière, ses mottes. shared : les cartes communes. */
class Sward {
  constructor({ side, perM2, wide, isPlain }, map, shared) {
    this.tiles = new SodTiles({ side, heightAt: (x, z) => map.heightNear(x, z) });
    this.blades = perM2 * side * side;
    this.ring = { value: new THREE.Vector4() };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.9 });
    mat.onBeforeCompile = (sh) => carpetShader(sh, { ...shared, uTiles: { value: this.tiles.data }, uSide: { value: side }, uRing: this.ring });
    mat.customProgramCacheKey = () => 'near-grass';
    this.mesh = new THREE.Mesh(sodPatch({ blades: this.blades * RICHEST, side, wide, isPlain }), mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.userData.noOccluder = true;
    this.mesh.raycast = () => {};
  }

  /** Plante de from à to mètres de la caméra, en fondu aux deux bouts ; kept : part des brins de chaque motte. */
  plant(camera, { from, to, blend, kept }) {
    const { geometry } = this.mesh;
    this.tiles.aim(camera, Math.max(0, from), to);
    this.ring.value.set(from, from + blend, to - blend, to);
    geometry.instanceCount = this.tiles.count;
    geometry.setDrawRange(0, Math.round(this.blades * Math.min(RICHEST, kept)) * geometry.userData.perBlade);
  }
}

/** Le tapis d'herbe du lieu (world, voir MeadowMap). Renvoie { mesh, setDetail(0 à 2), refresh(), dispose() }. */
export function nearGrass(world, quality) {
  const { near, far, split, reach, most } = CARPET[quality] ?? CARPET.low;
  const mask = maskOf(world);
  const map = new MeadowMap(world, quality, world.ground?.look?.mask?.rect);
  const eye = { value: new THREE.Vector2() };
  const shared = {
    ...meadowUniforms(world.season), uTread: tread, gTime: gfx.time, gWind: gfx.wind, gSnow: gfx.snow, gWet: gfx.wet, uEye: eye, uCarpet: carpetReach, maskRect: { value: mask.rect }, tMask: { value: mask.texture },
    tMeadow: { value: map.look }, tGroundY: { value: map.height }, terrainDetail: { value: terrainDetail() }, tSnowMap: { value: snowMap() },
  };
  const swards = [new Sward(near, map, shared), new Sward(far, map, shared)];
  const mesh = new THREE.Group();
  mesh.add(...swards.map((s) => s.mesh));
  let share = 1;
  const seen = new THREE.Matrix4();
  const lens = new THREE.Matrix4();
  const aim = (_renderer, _scene, camera) => {
    if (seen.equals(camera.matrixWorld) && lens.equals(camera.projectionMatrix)) return; // (le second tapis de la même image)
    seen.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    const [x, y, z] = camera.matrixWorld.elements.slice(12, 15);
    eye.value.set(x, z);
    // (vue d'en haut : les brins ne se voient plus, aucun n'est dessiné)
    const isHigh = y - map.heightNear(x, z) > MAX_CAMERA_HEIGHT;
    const lean = Math.min(1, share);
    const span = isHigh ? 0 : LEAN_DETAIL.reach + (1 - LEAN_DETAIL.reach) * lean;
    const [a, b] = [split * span, reach * span];
    if (isHigh) carpetReach.value.set(...NO_CARPET);
    else carpetReach.value.set(b - 2 * BLEND, b);
    const asked = halfWidth(camera) * (a * a * near.perM2 + (b * b - a * a) * far.perM2);
    const kept = Math.min(1, most / Math.max(1, asked)) * (share > 1 ? share : LEAN_DETAIL.blades + (1 - LEAN_DETAIL.blades) * lean);
    swards[0].plant(camera, { from: -2 * BLEND, to: a, blend: BLEND, kept });
    swards[1].plant(camera, { from: a - BLEND, to: b, blend: BLEND, kept });
  };
  for (const s of swards) s.mesh.onBeforeRender = aim;
  return {
    mesh,
    setDetail(k) {
      share = k;
      mesh.visible = k > 0;
      seen.elements.fill(0);
      carpetReach.value.set(...NO_CARPET);
    },
    refresh: () => map.refresh(),
    dispose() {
      map.dispose();
      carpetReach.value.set(...NO_CARPET);
    },
  };
}
