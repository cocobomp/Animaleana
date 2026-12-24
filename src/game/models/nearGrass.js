// L'herbe au ras des pieds : un tapis serré de brins fins qui suit la caméra. Les touffes sont semées une fois dans un
// carré ; le shader les replace autour de la caméra (le carré se répète), à la hauteur et à la couleur du pré en ce
// point, lues dans une carte du pré (meadowMap). Rien sur les chemins, dans la cour, les bâtiments, le sable ou l'eau.
// Un seul appel de dessin ; setDetail() règle le nombre de touffes pour garder le jeu fluide (sceneryDetail.js).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { snowMap, SNOW_FIELD } from '../groundSnow.js';
import { MEADOW_TINT, meadowUniforms } from '../meadowPatches.js';
import { terrainDetail } from '../textures.js';
import { TREAD_GLSL, tread } from './treadGrass.js';

// Côté du tapis (m), touffes et brins par touffe, selon la qualité.
// (sur téléphone : moins de touffes, mais fournies ; un brin y est un seul triangle, trois fois plus de brins pour le
// même prix — larges et rares, on aurait dit des éclats de plastique plantés dans le pré)
const CARPET = {
  high: { size: 25, tufts: 17000, blades: 6, wide: 1.25, tall: 1.1, spread: 0.3 },
  low: { size: 14, tufts: 2500, blades: 13, wide: 1.45, tall: 1.4, spread: 0.24, isPlain: true },
};
const SEED = 90210;
// Carte du pré : côté (m) et pixels par côté.
// (toute la vallée : on y galope aussi dans l'herbe)
const MAP_SPAN = 300;
const MAP_SIZE = { high: 512, low: 288 };
// Au-dessus de cette hauteur (m) de la caméra, les brins ne se voient plus : rien à dessiner.
const MAX_CAMERA_HEIGHT = 12;
// Hauteur des brins dans l'herbe broutée et dans les hautes herbes (meadowPatches.js) ; clarté du pied et de la pointe.
const GROWTH = { grazed: 0.6, tall: 1.6 };
const BLADE_LIGHT = { root: 0.5, tip: 1.42 };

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

/**
 * La carte du pré, centrée sur la ferme : couleur de l'herbe (RGB, linéaire) et part d'herbe (A), et hauteur du sol.
 * world : heightAt, meadowColor(x, z, couleur), grassShare(x, z) (0 à 1, ce qui ne change pas) et builtBoxes()
 * (rectangles { x, z, hw, hd } de ce qui est posé au sol).
 */
class MeadowMap {
  constructor(world, quality) {
    const n = MAP_SIZE[quality] ?? MAP_SIZE.low;
    this.world = world;
    this.n = n;
    this.share = new Float32Array(n * n);
    this.look = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat);
    this.height = new THREE.DataTexture(new Uint16Array(n * n), n, n, THREE.RedFormat, THREE.HalfFloatType);
    const c = new THREE.Color();
    this.each((x, z, k) => {
      world.meadowColor(x, z, c);
      this.look.image.data.set([c.r * 255, c.g * 255, c.b * 255], k * 4);
      this.height.image.data[k] = THREE.DataUtils.toHalfFloat(world.heightAt(x, z));
      this.share[k] = world.grassShare(x, z);
    });
    for (const t of [this.look, this.height]) {
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    }
    this.refresh();
  }

  each(visit) {
    const { n } = this;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) visit(((i + 0.5) / n - 0.5) * MAP_SPAN, ((j + 0.5) / n - 0.5) * MAP_SPAN, j * n + i);
    }
  }

  /** Relit ce qui est construit (un enclos déplacé, un poulailler ajouté) : pas d'herbe dessous. */
  refresh() {
    const { data } = this.look.image;
    for (let k = 0; k < this.share.length; k++) data[k * 4 + 3] = this.share[k] * 255;
    const pixel = (v) => ((v / MAP_SPAN) + 0.5) * this.n - 0.5;
    const from = (v) => Math.max(0, Math.ceil(pixel(v)));
    const to = (v) => Math.min(this.n - 1, Math.floor(pixel(v)));
    for (const b of this.world.builtBoxes()) {
      for (let j = from(b.z - b.hd); j <= to(b.z + b.hd); j++) {
        for (let i = from(b.x - b.hw); i <= to(b.x + b.hw); i++) data[(j * this.n + i) * 4 + 3] = 0;
      }
    }
    this.look.needsUpdate = true;
  }

  dispose() {
    this.look.dispose();
    this.height.dispose();
  }
}

const CARPET_HEAD = `#include <common>
uniform float gTime;
uniform float gWind;
uniform float gSnow;
uniform vec2 uCenter;
uniform float uFade;
uniform sampler2D tMeadow;
uniform sampler2D tGroundY;
uniform sampler2D terrainDetail;
${SNOW_FIELD}
${MEADOW_TINT}
${TREAD_GLSL}
varying vec3 vBlade;`;

/** Une touffe du tapis (GLSL) : sa place autour de la joueuse, sa hauteur, le vent, les pas, la neige et sa couleur ; size : côté (m) du tapis. */
const plantBlade = (size) => `#include <begin_vertex>
{
  vec2 seat = instanceMatrix[3].xz;
  vec2 at = seat + ${size.toFixed(1)} * floor((uCenter - seat) / ${size.toFixed(1)} + 0.5);
  vec2 mUv = at / ${MAP_SPAN.toFixed(1)} + 0.5;
  vec4 meadow = textureLod(tMeadow, mUv, 0.0);
  float inside = step(0.0, mUv.x) * step(mUv.x, 1.0) * step(0.0, mUv.y) * step(mUv.y, 1.0);
  // (le tapis s'amincit vers son bord : pas de limite visible ; près d'un chemin, l'herbe est plus rase)
  float edge = 1.0 - smoothstep(${(size * 0.3).toFixed(2)}, ${(size * 0.5).toFixed(2)}, distance(at, uCenter));
  float own = fract(sin(dot(seat, vec2(12.9898, 78.233))) * 43758.5453);
  // (en lisière d'un chemin, quelques touffes hautes que personne ne piétine)
  float verge = smoothstep(0.2, 0.55, meadow.a) * (1.0 - smoothstep(0.75, 1.0, meadow.a)) * step(0.45, own);
  // Les mêmes cartes que le sol : la neige, la hauteur de l'herbe, sa teinte.
  vec4 mid = textureLod(terrainDetail, snowDetailUv(at), 0.0);
  vec4 wide = textureLod(terrainDetail, at * 0.019 + 0.61, 0.0);
  vec4 place = textureLod(tSnowMap, snowMapUv(at), 0.0);
  // (sous une plaque de neige, seules les plus hautes touffes percent)
  float buried = gSnow > 0.02 ? smoothstep(-0.12, 0.1, snowField(gSnow, mid, wide, place)) : 0.0;
  float grow = smoothstep(0.25, 0.8, meadow.a) * inside * edge * uFade * (1.0 + verge * 0.45) * mix(1.0, step(0.72, own) * 0.8, buried) * (1.0 - buried * gSnow * gSnow);
  // (rase là où l'on broute et le long des sentes, haute ailleurs)
  grow *= mix(${GROWTH.grazed.toFixed(2)}, ${GROWTH.tall.toFixed(2)}, place.b) * (1.0 - 0.55 * place.g);
  float tip = clamp(position.y / 0.16, 0.0, 1.2);
  transformed *= grow;
  float ph = gTime * 1.9 + at.x * 0.35 + at.y * 0.28;
  float sway = (sin(ph) * 0.6 + sin(ph * 2.3 + at.y) * 0.4) * tip * tip * 0.035 * gWind * grow;
  // (sous les pas, elle s'écarte et se couche : treadGrass.js)
  vec3 trod = treadPush(at);
  transformed.y *= 1.0 - 0.7 * min(1.0, trod.z);
  // (instanceMatrix déplace déjà la touffe de seat : on n'ajoute que le reste)
  mat2 turn = mat2(instanceMatrix[0].xz, instanceMatrix[2].xz);
  vec2 moved = (at - seat + vec2(sway, sway * 0.4) + trod.xy * tip * grow) * turn / max(dot(instanceMatrix[0].xz, instanceMatrix[0].xz), 1e-4);
  transformed.xz += moved;
  transformed.y += textureLod(tGroundY, mUv, 0.0).r / length(instanceMatrix[1].xyz) - 0.01;
  // (la couleur du sol en ce point : le tapis ne se découpe pas sur le pré)
  vec3 turf = meadowTint(meadow.rgb, mid, wide, place);
  vec3 dry = vec3(dot(turf, vec3(0.4, 0.5, 0.1))) * vec3(1.5, 1.24, 0.62);
  vBlade = mix(turf, dry, max(max(step(0.9, own) * 0.7, buried * 0.85), min(gSnow * 1.3, 0.6))) * mix(${BLADE_LIGHT.root.toFixed(2)}, ${BLADE_LIGHT.tip.toFixed(2)}, tip) * (0.84 + 0.32 * fract(own * 7.3));
  // (givre au bout des brins)
  vBlade = mix(vBlade, vec3(0.7, 0.73, 0.78), smoothstep(0.45, 1.1, tip) * min(gSnow * 1.1, 0.6));
}`;

/** Branche le placement, le vent, la neige et la couleur du pré sur une MeshStandardMaterial. */
function carpetShader(sh, { map, size, center, fade, season }) {
  Object.assign(sh.uniforms, meadowUniforms(season), {
    uTread: tread, gTime: gfx.time, gWind: gfx.wind, gSnow: gfx.snow, uCenter: center, uFade: fade, tMeadow: { value: map.look }, tGroundY: { value: map.height }, terrainDetail: { value: terrainDetail() }, tSnowMap: { value: snowMap() },
  });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', CARPET_HEAD)
    .replace('#include <begin_vertex>', plantBlade(size));
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBlade;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vBlade;')
    // (éclairée comme le sol, des deux côtés)
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
}

/** Le tapis d'herbe du lieu (world, voir MeadowMap). Renvoie { mesh, setDetail(0 à 1), refresh(), dispose() }. */
export function nearGrass(world, quality) {
  const { size, tufts, ...shape } = CARPET[quality] ?? CARPET.low;
  const map = new MeadowMap(world, quality);
  const center = { value: new THREE.Vector2() };
  const fade = { value: 1 };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  mat.onBeforeCompile = (sh) => carpetShader(sh, { map, size, center, fade, season: world.season });
  mat.customProgramCacheKey = () => `near-grass-${size}`;
  const mesh = new THREE.InstancedMesh(bladeTuft(shape), mat, tufts);
  const rng = mulberry32(SEED + 1);
  const m4 = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < tufts; i++) {
    const s = 0.8 + rng() * 0.65;
    m4.compose(new THREE.Vector3(rng() * size, 0, rng() * size), turn.setFromAxisAngle(up, rng() * 6.283), new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m4);
  }
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const ahead = new THREE.Vector3();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    // (le tapis est devant la caméra : rien de gaspillé dans son dos)
    camera.getWorldDirection(ahead);
    ahead.y = 0;
    ahead.normalize().multiplyScalar(size * 0.34);
    center.value.set(camera.position.x + ahead.x, camera.position.z + ahead.z);
    // (vue d'en haut : les brins ne se voient plus, aucun n'est dessiné)
    const isHigh = camera.position.y - world.heightAt(camera.position.x, camera.position.z) > MAX_CAMERA_HEIGHT;
    fade.value = isHigh ? 0 : 1;
  };
  return {
    mesh,
    setDetail(k) {
      mesh.count = Math.round(tufts * k);
    },
    refresh: () => map.refresh(),
    dispose: () => map.dispose(),
  };
}
