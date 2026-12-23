// Les lointains, au-delà du pré : un anneau de collines (campagne) ou de montagnes. En campagne, un bocage : prés et
// labours en parcelles, haies, bois sombres sur les pentes. Le plan des bois et des champs est tiré une fois dans une
// petite carte (landMap), lue par la matière et par les arbres : des centaines d'arbres très simples donnent leur
// silhouette aux bois et aux crêtes, en deux appels de dessin. La neige (gfx.snowTop) blanchit les champs, moins les bois.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { farTreeTexture } from './farTreeTextures.js';
import { keepCrownAtDistance } from './foliageAlpha.js';
import { noise3 } from './shapes.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Profondeur de l'anneau (m, devant et derrière son rayon) et mailles selon la qualité.
const RING = { before: 30, behind: 320 };
const MESH = { high: [220, 28], low: [132, 18] };
// Carte des bois et des champs : pixels par côté.
const MAP = { high: 448, low: 288 };
// Parcelles (m) et demi-largeur d'une haie (m).
const PLOT = [54, 36];
const HEDGE = 2.6;
// Arbres des bois lointains : nombre, distance (m) au-delà de laquelle la brume les efface, taille (m).
const TREES = { high: 5200, low: 2800 };
const TREES_REACH = { high: 180, low: 110 };
const TREE_SIZE = [8, 14];
const TREE_TRIES = 14;
// Bois découpés en secteurs autour de la ferme : ceux qui sont derrière la caméra ne sont pas dessinés.
const SECTORS = 6;
// Lisière : des arbres débordent du bois de quelques mètres (m), et son sol ondule d'autant (pas de bord au cordeau).
const EDGE_SPILL = 11;
// En montagne, plus d'arbres au-dessus de cette hauteur (m).
const TREE_LINE = 62;
// Part des sapins dans un bois (en montagne : presque que des sapins).
const FIR_SHARE = 0.45;
const FIR_SHARE_HIGH = 0.9;
// En montagne, la forêt couvre le bas des pentes : part de bois ajoutée au pied (relief 0), qui se perd en montant.
const FOREST_BELT = 0.16;
const FIR = 0x5f7a5a;
const LEAFY = { spring: 0x8fb257, summer: 0x618a3f, autumn: 0xd08a44, winter: 0x9a8272 };
// Sous-bois : la teinte des pentes boisées, entre les arbres.
const UNDERWOOD = { spring: 0x40552c, summer: 0x2f4524, autumn: 0x57401f, winter: 0x4f463e };
// Couleur des prés (sRGB) selon la saison ; la montagne garde les siens.
const MEADOW = { winter: 0x85845a, other: 0x5c7a48, mountain: 0x56703e, mountainWinter: 0x6e6c42 };

// Part de la couleur du pré du lieu dans celle des collines.
const LOCAL_MEADOW = 0.6;

/** Bois (0 à 1) en (x, z) : grandes masses, plus denses en hauteur (h : 0 au pied, 1 au sommet). */
function woodAt(x, z, h, seed, belt = 0) {
  const n = noise3(x * 0.013 + seed, z * 0.013, 2.2) * 0.62 + noise3(x * 0.045, z * 0.045 + seed, 6.6) * 0.28;
  return smooth(0.47, 0.52, n + h * 0.12 + belt);
}

/** Parcelle et haie en (x, z) : { plot (0 à 1 : la culture), hedge (0 à 1) }. Parcelles de travers, aux bords ondulés. */
function fieldAt(x, z, seed) {
  const qx = (0.86 * x - 0.5 * z + noise3(x * 0.02, z * 0.02, seed) * 40) / PLOT[0];
  const qz = (0.5 * x + 0.86 * z + noise3(x * 0.02, z * 0.02, seed + 9) * 40) / PLOT[1];
  const row = Math.floor(qz);
  const sx = qx + row * 0.43;
  const fx = sx - Math.floor(sx);
  const fz = qz - row;
  const plot = noise3(Math.floor(sx) * 7.31 + 0.5, row * 3.77 + 0.5, seed + 3);
  const rim = Math.min(Math.min(fx, 1 - fx) * PLOT[0], Math.min(fz, 1 - fz) * PLOT[1]);
  // (des haies trouées, absentes entre certains champs)
  const gaps = noise3(x * 0.06, z * 0.06, seed + 5) > 0.42 ? 1 : 0;
  return { plot: clamp01((plot - 0.2) / 0.6), hedge: (1 - smooth(HEDGE * 0.6, HEDGE, rim)) * gaps };
}

/** La carte du pays : R bois et haies, G culture de la parcelle, B haie. Couvre ± reach m ; vide hors de l'anneau (r0 à reach). */
function landMap(relief, { seed, fields, quality, r0, reach, heightAt, treeless }) {
  const n = MAP[quality];
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n - 0.5) * 2 * reach;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 2 * reach;
      const k = (j * n + i) * 4;
      const r = Math.hypot(x, z);
      if (r < r0 - RING.before || r > reach) continue;
      const wood = treeless ? 0 : woodAt(x, z, relief(x, z), seed, fields ? 0 : FOREST_BELT * (1 - smooth(TREE_LINE * 0.45, TREE_LINE, heightAt(x, z))));
      const { plot, hedge } = fields ? fieldAt(x, z, seed) : { plot: 0.4, hedge: 0 };
      data[k] = Math.max(wood, hedge * 0.9) * 255;
      data[k + 1] = plot * 255;
      data[k + 2] = hedge * 255;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Sol des collines : prés et labours de la carte, sous-bois sombres et mouchetés, neige. */
function dressHills(mat, { map, reach, fields, snowy, season, rock, white, base, peak }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.uniforms.tLand = { value: map };
    if (!fields) sh.uniforms.uRock = { value: rock };
    sh.uniforms.uWood = { value: new THREE.Color(UNDERWOOD[season] ?? UNDERWOOD.summer) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float gSnowTop;
uniform sampler2D tLand;
uniform vec3 uWood;
${fields ? '' : 'uniform vec3 uRock;'}
varying vec3 vHill;
float hillHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hillNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hillHash(i), hillHash(i + vec2(1.0, 0.0)), f.x), mix(hillHash(i + vec2(0.0, 1.0)), hillHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float hillVolume(vec3 p) {
  float layer = floor(p.y);
  float t = fract(p.y);
  return mix(hillNoise(p.xz + layer * 17.3), hillNoise(p.xz + (layer + 1.0) * 17.3), t * t * (3.0 - 2.0 * t));
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vHill.xz;
  // (la lisière ondule : sans cela, un bord droit monte le long de la pente)
  vec2 edge = (vec2(hillVolume(vHill * 0.09), hillVolume(vHill * 0.09 + 31.0)) - 0.5) * ${(EDGE_SPILL * 2).toFixed(1)};
  vec4 land = texture2D(tLand, p / ${(reach * 2).toFixed(1)} + 0.5);
  land.r = texture2D(tLand, (p + edge) / ${(reach * 2).toFixed(1)} + 0.5).r;
  // (un bruit de volume : pas de traînées sur les pentes raides)
  float crowns = hillVolume(vHill * 0.55) * 0.55 + hillVolume(vHill * 1.5 + 3.0) * 0.45;
  float wood = smoothstep(0.4, 0.6, land.r + (crowns - 0.5) * 0.35);
  ${fields ? '' : `// (montagne : la forêt s'arrête à la roche, clairsemée)
  wood *= 0.75 * (1.0 - smoothstep(${(TREE_LINE * 0.6).toFixed(1)}, ${TREE_LINE.toFixed(1)}, vHill.y));`}
  vec3 col = diffuseColor.rgb;
  float cliff = 0.0;
  ${fields ? '' : `// (montagne : alpage, puis roche en strates fendues de couloirs ; la neige tient en haut et sur les replats)
  vec3 slope = normalize(cross(dFdx(vHill), dFdy(vHill)));
  float flatK = abs(slope.y);
  float rel = (vHill.y - ${base.toFixed(1)}) / ${peak.toFixed(1)};
  float mass = hillVolume(vHill * 0.035);
  float grit = hillVolume(vHill * 0.16) * 0.6 + hillVolume(vHill * 0.5) * 0.4;
  float strata = hillNoise(vec2(vHill.y * 0.32 + mass * 5.0, dot(p, vec2(0.012, 0.009))));
  vec3 stoneCol = uRock * (0.5 + 0.55 * grit + 0.42 * strata);
  float bare = smoothstep(0.2, 0.42, rel + (mass - 0.5) * 0.3 + (0.72 - flatK) * 0.7);
  col = mix(col * (0.75 + 0.5 * grit), stoneCol, bare);
  float white = smoothstep(-0.06, 0.06, ${white ? '0.34' : 'rel * 1.1 - 0.62'} + (flatK - 0.62) * 1.15 + (grit - 0.5) * 0.75 + (mass - 0.5) * 0.3);
  col = mix(col, vec3(0.86, 0.89, 0.93), white);
  cliff = bare * (1.0 - white);`}
  ${fields ? `// (prés gras, prés secs, labours bruns)
  col *= mix(vec3(0.72, 0.9, 0.62), vec3(1.45, 1.3, 0.92), smoothstep(0.1, 0.75, land.g));
  col = mix(col, vec3(0.16, 0.11, 0.07), smoothstep(0.8, 0.84, land.g) * 0.75);
  col *= 0.9 + 0.2 * hillNoise(p * 0.12);` : ''}
  // (entre les arbres, au loin : des troncs serrés, pas un voile gris)
  float trunks = hillNoise(vec2(atan(p.y, p.x) * 260.0, vHill.y * 0.14)) * 0.6 + hillNoise(vec2(atan(p.y, p.x) * 90.0, vHill.y * 0.3)) * 0.4;
  vec3 trees = uWood * (0.25 + 1.3 * crowns) * (0.45 + trunks);
  ${snowy ? `// (les champs blancs, l'herbe qui perce encore ; les bois à peine poudrés)
  float lies = smoothstep(-0.08, 0.2, gSnowTop * 1.5 - 0.42 + (hillNoise(p * 0.05) - 0.5) * 0.9 + (land.g - 0.5) * 0.3) * step(0.01, gSnowTop);
  col = mix(col, ${SNOW_WHITE} * (0.88 + 0.12 * land.g), lies * 0.94 * (1.0 - cliff * 0.9));
  trees = mix(trees, vec3(0.62, 0.66, 0.72), gSnowTop * ${fields ? '0.2' : '0.3'} * crowns * trunks);` : ''}
  diffuseColor.rgb = mix(col, trees, wood);
}`);
  };
  mat.customProgramCacheKey = () => `far-hills-${fields}-${snowy}-${white}`;
}

/** Arbre lointain de 1 m : deux cartes croisées, éclairées d'en haut (sombres au pied). */
function farTree() {
  const card = () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geo = mergeGeometries([card(), card().rotateY(Math.PI / 2)]);
  const { position: p, normal: n } = geo.attributes;
  const col = [];
  for (let i = 0; i < p.count; i++) {
    n.setXYZ(i, p.getX(i) * 0.9, 0.75, p.getZ(i) * 0.9);
    const v = 0.55 + 0.55 * p.getY(i);
    col.push(v, v, v);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Sème les arbres des bois et des haies sur les pentes tournées vers la ferme. */
function farWoods(map, { r0, reach, seed, heightAt, fields, season, snowy, quality }) {
  const rng = mulberry32(Math.floor(seed * 1000) + 5);
  const { data, width: n } = map.image;
  const lists = Array.from({ length: SECTORS * 2 }, () => []);
  for (let k = 0; k < TREES[quality]; k++) {
    for (let guard = 0; guard < TREE_TRIES; guard++) {
      const a = rng() * Math.PI * 2;
      // (plus serrés au pied, où la pente monte le plus vite)
      const r = r0 + 1 + rng() ** 1.8 * TREES_REACH[quality];
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const sx = x + (rng() - 0.5) * 2 * EDGE_SPILL * rng();
      const sz = z + (rng() - 0.5) * 2 * EDGE_SPILL * rng();
      const k = (Math.floor((sz / (2 * reach) + 0.5) * n) * n + Math.floor((sx / (2 * reach) + 0.5) * n)) * 4;
      if (data[k] < 127) continue;
      const isHedge = data[k + 2] > 127;
      const y = heightAt(x, z);
      if (!fields && y > TREE_LINE) continue;
      const size = TREE_SIZE[0] + rng() * (TREE_SIZE[1] - TREE_SIZE[0]);
      const isFir = !isHedge && rng() < (fields ? FIR_SHARE : FIR_SHARE_HIGH);
      lists[Math.floor((a / (Math.PI * 2)) * SECTORS) * 2 + (isFir ? 1 : 0)].push({ x, z, y, s: isHedge ? size * 0.6 : size, r: rng() * 6.283, t: rng() });
      break;
    }
  }
  const g = new THREE.Group();
  if (typeof document === 'undefined') return g; // (tests sans page : pas d'image à peindre)
  const kinds = [season === 'winter' ? 'bare' : 'leafy', 'fir'];
  const geo = farTree();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  const mats = kinds.map((kind, isFir) => {
    const mat = new THREE.MeshStandardMaterial({ map: farTreeTexture(kind), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
    dressFarTrees(mat, snowy);
    if (isFir || season !== 'winter') keepCrownAtDistance(mat);
    return mat;
  });
  lists.forEach((list, i) => {
    if (!list.length) return;
    const isFir = i % 2;
    const mat = mats[isFir];
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      const wide = p.s * (0.85 + p.t * 0.4);
      m4.compose(new THREE.Vector3(p.x, p.y - 0.8, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(wide, p.s, wide));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, c.setHex(isFir ? FIR : LEAFY[season] ?? LEAFY.summer).multiplyScalar(0.75 + p.t * 0.55));
    });
    im.userData.noOccluder = true;
    g.add(im);
  });
  return g;
}

/** Arbres lointains : éclairés pareil des deux côtés ; neige poudrée (snowy) sur leurs branches claires, l'ombre reste. */
function dressFarTrees(mat, snowy) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
    if (!snowy) return;
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float gSnowTop;')
      .replace('#include <map_fragment>', `#include <map_fragment>
float lit = sampledDiffuseColor.g;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.76, 0.82), gSnowTop * 0.6 * smoothstep(0.25, 0.6, lit));`);
  };
}

/** Hauteur (m) du relief, 0 à 1 environ : crêtes en montagne, collines rondes avec combes et bosses en campagne. */
function reliefOf(isMountain, seed) {
  if (!isMountain) {
    return (x, z) => (noise3(x * 0.0055 + seed, z * 0.0055, 3.1) * 0.66 + noise3(x * 0.014 + seed, z * 0.014, 8.4) * 0.28
      + (1 - Math.abs(noise3(x * 0.022, z * 0.022 + seed, 5.3) * 2 - 1)) * 0.13) * 1.35;
  }
  return (x, z) => {
    let h = 0;
    let amp = 1;
    let f = 0.006;
    for (let o = 0; o < 4; o++) {
      const n = 1 - Math.abs(noise3(x * f + seed, z * f, o * 7.3) * 2 - 1);
      h += n * n * amp;
      amp *= 0.5;
      f *= 2.1;
    }
    return h;
  };
}

/**
 * L'anneau des lointains, de rayon radius (m). isMountain : crêtes rocheuses enneigées en haut ; sinon collines et
 * bocage. rockColor : la roche. look : { snowable (la neige peut y tenir), snow (enneigé d'office), season, winter
 * (hiver sans neige d'office : prés jaunis), meadow (couleur du pré du lieu, sRGB), treeless (aucun bois : l'Islande) }.
 */
export function mountainRing(radius, isMountain, rockColor, rng, look = {}) {
  const quality = gfx.quality === 'high' ? 'high' : 'low';
  const seed = rng() * 100;
  const [segA, segR] = MESH[quality];
  const r0 = radius - RING.before;
  const reach = radius + RING.behind;
  const relief = reliefOf(isMountain, seed);
  const base = isMountain ? 18 : -4;
  const peak = isMountain ? 95 : 62;
  const heightAt = (x, z) => {
    const t = Math.sqrt(clamp01((Math.hypot(x, z) - r0) / (reach - r0)));
    const env = Math.min(1, t * 2.2) * (1 - Math.max(0, t - 0.75) * 2.5);
    return base + relief(x, z) * peak * env * (0.55 + noise3(x * 0.004, z * 0.004, seed) * 0.8);
  };
  const rock = new THREE.Color(rockColor);
  let meadow = isMountain ? MEADOW.mountain : MEADOW.other;
  if (look.winter) meadow = isMountain ? MEADOW.mountainWinter : MEADOW.winter;
  const grass = new THREE.Color(meadow);
  // (en campagne, les prés du lieu : dorés en Andalousie, rouges dans l'outback)
  if (!isMountain && !look.winter && look.meadow) grass.lerp(new THREE.Color(look.meadow), LOCAL_MEADOW);
  const c = new THREE.Color();
  const pos = [];
  for (let j = 0; j <= segR; j++) {
    const t = j / segR;
    const r = r0 + (reach - r0) * t * t;
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      pos.push(x, heightAt(x, z), z);
    }
  }
  const idx = [];
  const row = segA + 1;
  for (let j = 0; j < segR; j++) {
    for (let i = 0; i < segA; i++) {
      const a = j * row + i;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Couleur : le pré, blanchi dans un lieu enneigé (la roche et la neige des montagnes : dressHills).
  const snow = new THREE.Color(0xf4f7fa);
  const col = [];
  for (let i = 0; i < pos.length / 3; i++) {
    const steep = 1 - geo.attributes.normal.getY(i);
    c.copy(grass);
    if (look.snow) c.lerp(snow, Math.max(0, 0.9 - steep * 1.4));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const opts = { seed, relief, heightAt, r0, reach, quality, fields: !isMountain, snowy: !!look.snowable, season: look.season, rock, white: !!look.snow, base, peak, treeless: !!look.treeless };
  const map = landMap(relief, opts);
  dressHills(mat, { map, ...opts });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.maskTex = map; // (libérée avec le lieu : World.build)
  mesh.add(farWoods(map, opts));
  return mesh;
}
