// Les lointains, au-delà du pré : un anneau de collines en bocage (prés et labours en parcelles, haies, bois sombres sur
// les pentes), ou de montagnes (mountains.js). Le plan des bois et des champs est tiré une fois dans une petite carte
// (landMap), lue par la matière et par les arbres du pays (farWoods.js). La neige (gfx.snowTop) blanchit les champs, moins les bois.

import * as THREE from 'three';

import { SEA_LEVEL, shoreX } from '../../sim/shore.js';
import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { EDGE_SPILL, farWoods } from './farWoods.js';
import { clearHaze, HILL_NOISE } from './hillNoise.js';
import { mountains } from './mountains.js';
import { noise3 } from './shapes.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Profondeur de l'anneau (m, devant et derrière son rayon) et mailles selon la qualité.
const RING = { before: 30, behind: 320 };
const MESH = { high: [220, 29], low: [132, 19] };
// Carte des bois et des champs : pixels par côté.
const MAP = { high: 448, low: 288 };
// Collines : hauteur du pied et des sommets (m).
const HILLS = { base: -4, peak: 62 };
// Au premier rang, une jupe descend d'autant (m) sous le pied des collines : pas de bande de ciel au bout du terrain.
const SKIRT = 14;
// Rayon (m) pour lequel les montagnes sont dessinées à leur taille ; plus loin (la route), elles grandissent d'autant.
const PEAKS_RADIUS = 230;
// Part de brume gardée sur les collines par beau temps.
const HAZE_SHARE = '0.66';
// Parcelles (m) et demi-largeur d'une haie (m).
const PLOT = [54, 36];
const HEDGE = 2.6;
// Sous-bois : la teinte des pentes boisées, entre les arbres.
const UNDERWOOD = { spring: 0x424d28, summer: 0x35401f, autumn: 0x4a371e, winter: 0x4a423a };
// Culture des parcelles de céréales : blé en herbe, blé mûr, chaume, terre d'hiver.
const CROP = { spring: 0x7f9a45, summer: 0xb9a262, autumn: 0x9c8a62, winter: 0x6f6350 };
// Couleur des prés (sRGB) selon la saison.
const MEADOW = { winter: 0x85845a, other: 0x5c7a48 };

// Part de la couleur du pré du lieu dans celle des collines.
const LOCAL_MEADOW = 0.6;
/** Ce qui change d'un pays à l'autre (places.js : far) : hauteur des collines, part des bois, haies, oliveraies, terre nue. */
const PLAIN = { height: 1, woods: 0, hedges: true, groves: false, earth: null };
// Oliveraie : un arbre tous les tant de mètres, et le rayon (m) de sa couronne.
const GROVE = { step: 6.4, crown: 2 };
// Au bord de la mer, les collines descendent vers la côte sur cette distance (m), et finissent sous l'eau (m).
const COAST = { from: -90, to: 14, under: 9 };

/** Une couleur (sRGB) écrite pour le shader. */
const vec3Of = (hex) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4)).join(', ')})`;

/** Bois (0 à 1) en (x, z) : grandes masses, plus denses en hauteur (h : 0 au pied, 1 au sommet) ; more : part en plus. */
function woodAt(x, z, h, seed, more) {
  const n = noise3(x * 0.013 + seed, z * 0.013, 2.2) * 0.62 + noise3(x * 0.045, z * 0.045 + seed, 6.6) * 0.28;
  return smooth(0.47, 0.52, n + h * 0.12 + more);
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

/** La carte du pays : R bois, G culture de la parcelle, B haie. Couvre ± reach m ; vide hors de l'anneau (r0 à reach). */
function landMap(relief, { seed, quality, r0, reach, far }) {
  const n = MAP[quality];
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n - 0.5) * 2 * reach;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 2 * reach;
      const k = (j * n + i) * 4;
      const r = Math.hypot(x, z);
      if (r < r0 - RING.before || r > reach) continue;
      const wood = woodAt(x, z, relief(x, z), seed, far.woods);
      const { plot, hedge: rim } = fieldAt(x, z, seed);
      const hedge = far.hedges ? rim : 0;
      data[k] = wood * 255;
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

/** La couleur des collines (GLSL) : prés et labours de la carte, terre nue, oliveraies, sous-bois mouchetés, neige. */
const hillColour = ({ reach, snowy, far }) => `#include <color_fragment>
{
  vec2 p = vHill.xz;
  // (la lisière ondule : sans cela, un bord droit monte le long de la pente)
  vec2 edge = (vec2(hillVolume(vHill * 0.09), hillVolume(vHill * 0.09 + 31.0)) - 0.5) * ${(EDGE_SPILL * 2).toFixed(1)};
  vec4 land = texture2D(tLand, p / ${(reach * 2).toFixed(1)} + 0.5);
  land.r = texture2D(tLand, (p + edge) / ${(reach * 2).toFixed(1)} + 0.5).r;
  // (un bruit de volume : pas de traînées sur les pentes raides)
  float crowns = hillVolume(vHill * 0.55) * 0.55 + hillVolume(vHill * 1.5 + 3.0) * 0.45;
  // (la haie, elle, reste exactement sous ses arbres)
  float wood = max(smoothstep(0.4, 0.6, land.r + (crowns - 0.5) * 0.35), smoothstep(0.25, 0.7, land.b) * 0.85);
  vec3 col = diffuseColor.rgb;
  vec3 trees = uWood;
  // (chaque point n'est guère que champ ou bois : on ne calcule que celui qu'on voit)
  if (wood < 0.99) {
    // (de la pâture sombre au pré fauché, puis la culture de la saison et les labours : chaque parcelle a la sienne)
    vec3 lawn = col * vec3(1.0, 0.9, 0.6);
    col = lawn * mix(vec3(0.52, 0.58, 0.5), vec3(0.74, 0.8, 0.66), smoothstep(0.3, 0.34, land.g));
    col = mix(col, lawn, smoothstep(0.47, 0.5, land.g));
    col = mix(col, uCrop, smoothstep(0.63, 0.66, land.g) * 0.85);
    col = mix(col, vec3(0.15, 0.105, 0.065), smoothstep(0.8, 0.84, land.g) * 0.8);
    ${far.earth === null ? '' : earthOf(far)}
    col *= 0.8 + 0.26 * hillNoise(p * 0.12) + 0.14 * hillNoise(p * 0.6);
    ${snowy ? `// (les champs blancs, l'herbe qui perce encore ; dessous, elle a l'hiver : sans ça, un liseré vert de printemps les borde)
    float lies = smoothstep(-0.08, 0.2, gSnowTop * 1.5 - 0.42 + (hillNoise(p * 0.05) - 0.5) * 0.9 + (land.g - 0.5) * 0.3) * step(0.01, gSnowTop);
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(1.15, 1.06, 0.74), min(1.0, gSnowTop * 3.0) * 0.8);
    col = mix(col, ${SNOW_WHITE} * (0.88 + 0.12 * land.g), lies * 0.94);` : ''}
  }
  if (wood > 0.01) {
    // (entre les arbres, au loin : des troncs serrés, pas un voile gris ; à peine poudrés l'hiver)
    float turn = atan(p.y, p.x);
    float trunks = hillNoise(vec2(turn * 260.0, vHill.y * 0.14)) * 0.6 + hillNoise(vec2(turn * 90.0, vHill.y * 0.3)) * 0.4;
    trees *= (0.25 + 1.3 * crowns) * (0.45 + trunks);
    ${snowy ? 'trees = mix(trees, vec3(0.62, 0.66, 0.72), gSnowTop * 0.2 * crowns * trunks);' : ''}
  }
  diffuseColor.rgb = mix(col, trees, wood);
}`;

/** Pays secs (GLSL) : la terre nue entre les touffes ; groves : des rangs de couronnes gris-vert sur la terre claire. */
const earthOf = ({ earth, groves }) => `
  float bareAt = smoothstep(0.42, 0.62, hillNoise(p * 0.035) * 0.65 + hillNoise(p * 0.16) * 0.35);
  col = mix(col, ${vec3Of(earth)}, bareAt * 0.75);
  ${groves ? `vec2 row = mat2(0.86, 0.5, -0.5, 0.86) * p / ${GROVE.step.toFixed(1)};
  vec2 tree = (fract(row) - 0.5 + (vec2(hillNoise(floor(row) * 1.7), hillNoise(floor(row) * 2.3 + 9.0)) - 0.5) * 0.55) * ${GROVE.step.toFixed(1)};
  float planted = smoothstep(0.34, 0.42, land.g) * smoothstep(0.8, 0.74, land.g);
  col = mix(col, ${vec3Of(earth)} * 1.25, planted * 0.7);
  col = mix(col, vec3(0.075, 0.095, 0.045) * (0.7 + 0.8 * crowns), planted * 0.85 * smoothstep(${(GROVE.crown * 1.25).toFixed(2)}, ${(GROVE.crown * 0.35).toFixed(2)}, length(tree)));` : ''}`;

/** Habille les collines : leur carte, leur sous-bois et leur brume. */
function dressHills(mat, { map, reach, snowy, season, far }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gSnowTop: gfx.snowTop, tLand: { value: map }, uWood: { value: new THREE.Color(UNDERWOOD[season] ?? UNDERWOOD.summer) }, uCrop: { value: new THREE.Color(CROP[season] ?? CROP.summer) } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float gSnowTop;\nuniform sampler2D tLand;\nuniform vec3 uWood;\nuniform vec3 uCrop;\nvarying vec3 vHill;\n${HILL_NOISE}`)
      .replace('#include <color_fragment>', hillColour({ reach, snowy, far }))
      .replace('#include <fog_fragment>', clearHaze(HAZE_SHARE));
  };
  mat.customProgramCacheKey = () => `far-hills-${snowy}-${far.earth}-${far.groves}`;
}

/** Hauteur du relief, 0 à 1 environ : des collines rondes, avec combes et bosses. */
const reliefOf = (seed) => (x, z) => (noise3(x * 0.0055 + seed, z * 0.0055, 3.1) * 0.66 + noise3(x * 0.014 + seed, z * 0.014, 8.4) * 0.28
  + (1 - Math.abs(noise3(x * 0.022, z * 0.022 + seed, 5.3) * 2 - 1)) * 0.13) * 1.35;

/** Hauteur (m) des collines ; sea : elles descendent vers la côte. */
function hillHeight({ relief, seed, r0, reach, sea, far }) {
  return (x, z) => {
    const t = Math.sqrt(clamp01((Math.hypot(x, z) - r0) / (reach - r0)));
    const env = Math.min(1, t * 2.2) * (1 - Math.max(0, t - 0.75) * 2.5);
    const h = HILLS.base + relief(x, z) * HILLS.peak * far.height * env * (0.55 + noise3(x * 0.004, z * 0.004, seed) * 0.8);
    if (!sea) return h;
    return h + (SEA_LEVEL - COAST.under - h) * smooth(COAST.from, COAST.to, x - shoreX(z));
  };
}

/** Le maillage des collines, couleur du pré (grass) ; white : un lieu enneigé d'office. */
function hillGeometry([segA, segR], { r0, reach, heightAt, grass, white }) {
  const [pos, idx, col] = [[], [], []];
  const row = segA + 1;
  for (let j = 0; j <= segR; j++) {
    const r = r0 + (reach - r0) * (Math.max(0, j - 1) / (segR - 1)) ** 2;
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      pos.push(x, heightAt(x, z) - (j ? 0 : SKIRT), z);
      if (j === segR || i === segA) continue;
      const k = j * row + i;
      idx.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const c = new THREE.Color();
  const snow = new THREE.Color(0xf4f7fa);
  for (let i = 0; i < pos.length / 3; i++) {
    c.copy(grass);
    if (white) c.lerp(snow, Math.max(0, 0.9 - (1 - geo.attributes.normal.getY(i)) * 1.4));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Les collines d'un lieu de campagne. */
function hills(r0, reach, seed, look) {
  const quality = gfx.quality === 'high' ? 'high' : 'low';
  const relief = reliefOf(seed);
  const opts = { seed, relief, r0, reach, quality, snowy: !!look.snowable, season: look.season, sea: !!look.sea, rim: look.rim, woods: look.woods, far: { ...PLAIN, ...look.far } };
  opts.heightAt = hillHeight(opts);
  const grass = new THREE.Color(look.winter ? MEADOW.winter : MEADOW.other);
  // (les prés du lieu : dorés en Andalousie, rouges dans l'outback)
  if (!look.winter && look.meadow) grass.lerp(new THREE.Color(look.meadow), LOCAL_MEADOW);
  const map = landMap(relief, opts);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  dressHills(mat, { map, ...opts });
  const mesh = new THREE.Mesh(hillGeometry(MESH[quality], { ...opts, grass, white: !!look.snow }), mat);
  mesh.userData.maskTex = map; // (libérée avec le lieu : World.build)
  const { data, width: n } = map.image;
  const landAt = (x, z) => {
    const k = (Math.floor((z / (2 * reach) + 0.5) * n) * n + Math.floor((x / (2 * reach) + 0.5) * n)) * 4;
    return { wood: data[k] >= 127, hedge: data[k + 2] > 127 && data[k] < 127 };
  };
  mesh.add(farWoods(landAt, { ...opts, fields: true, hedges: opts.far.hedges }));
  return mesh;
}

/**
 * L'anneau des lointains, de rayon radius (m). isMountain : la chaîne look.range (mountains.js) ; sinon collines et bocage.
 * rockColor : la roche. look : { snowable (la neige peut y tenir), snow (enneigé d'office), season, winter (hiver sans
 * neige d'office : prés jaunis), meadow (couleur du pré du lieu, sRGB), woods (les bois du pays : essences.js), treeless
 * (aucun bois : l'Islande), range (nom de la chaîne), far (PLAIN : hauteur, bois, haies, oliveraies, terre nue), rim(x, z) (hauteur du terrain où l'anneau commence), sea (la mer à l'est : les collines descendent vers la côte) }.
 */
export function mountainRing(radius, isMountain, rockColor, rng, look = {}) {
  const seed = rng() * 100;
  const [r0, reach] = [radius - RING.before, radius + RING.behind];
  if (!isMountain) return hills(r0, reach, seed, look);
  return mountains(look.range ?? 'alps', { r0, reach, rock: rockColor, seed, size: radius / PEAKS_RADIUS, look });
}
