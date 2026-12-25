// Conifères : épicéa (étages de branches qui retombent puis se relèvent au bout, rameaux pendants), pin (fût nu, bouquets
// d'aiguilles en coussins au bout de grosses branches) et cyprès (colonne serrée). Aucun n'est symétrique : un côté plus
// fourni, des branches qui manquent, la cime qui penche. Trois détails : near, mid, et l'image à plat (treeFar.js).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { noise3 } from './noise3.js';
import { TreeCards } from './treeCards.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Épicéa de 9 m : pied des branches (m), rayon (m), étages et branches par étage ; keep : une branche sur combien au milieu.
const SPRUCE = {
  height: 9,
  near: { whorls: 23, arms: 6, bend: 2, core: 9 },
  mid: { whorls: 14, arms: 5, bend: 1, core: 8 },
};
// Formes : large et fourni, élancé, très fin (les forêts du Canada).
const SPRUCE_SHAPES = [
  { seed: 5, radius: 2.15, foot: 0.75, lean: 0.12, droop: 1 },
  { seed: 23, radius: 1.75, foot: 1.15, lean: -0.2, droop: 1.15 },
  { seed: 41, radius: 1.12, foot: 0.9, lean: 0.16, droop: 1.5 },
];
// Neige possible (mesure G) : sur la palme, au bord haut du rideau (plus vers la cime, qu'on voit d'en bas), au cœur.
const SNOW = { top: 1, curtain: 1.75, crest: 0.5, core: 1.3 };
// Où l'on accroche une boule de Noël : un peu avant le bout de la branche (part de son dernier morceau).
const HOOK = 0.2;

const cache = new Map();

/** Garde une géométrie d'un décor à l'autre. */
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Une branche d'épicéa : la palme (vue de dessus) et le rideau de rameaux qui pend dessous (vu de côté). */
function spruceArm(cards, rng, { root, a, len, rise, sag, tier, bend, axis, tips }) {
  const tone = 0.82 + rng() * 0.36;
  const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const side = new THREE.Vector3(-Math.sin(a), (rng() - 0.5) * 0.9, Math.cos(a)).normalize();
  const wide = len * (0.3 + rng() * 0.12) + 0.12;
  const deep = Math.min(1.25, len * (0.55 + rng() * 0.3)) * (1.1 - tier * 0.4);
  const top = [];
  const curtain = [];
  for (let i = 0; i <= bend; i++) {
    const t = i / bend;
    // (elle monte ou descend, ploie sous son poids, et se relève au bout)
    const y = len * (rise * t - sag * t * t * 1.25 + sag * t * t * t * 0.75);
    const at = root.clone().addScaledVector(out, len * t).addScaledVector(UP, y);
    // (cœur sombre, pointes claires ; le bas de l'arbre un peu plus à l'ombre)
    const lit = (0.22 + 0.8 * Math.pow(t, 0.9)) * (0.74 + 0.3 * tier) * tone;
    const normal = out.clone().multiplyScalar(0.35 + 0.35 * t).add(UP).normalize();
    top.push({ at, side: side.clone().multiplyScalar(wide), t, normal, look: [lit, SNOW.top, 1] });
    const down = out.clone().multiplyScalar(0.85).addScaledVector(UP, 0.35).addScaledVector(axis, 0.3).normalize();
    curtain.push({
      at: at.clone().addScaledVector(UP, deep * -0.36), side: UP.clone().multiplyScalar(deep / 2), t, normal: down,
      look: [[lit * 0.58, 0, 1], [lit * 0.92, SNOW.curtain * (1 + SNOW.crest * tier), 1]],
    });
  }
  cards.strip('spruceTop', top, 'v');
  cards.strip('spruceSide', curtain, 'u');
  tips.push(top[bend].at.clone().lerp(top[bend - 1].at, HOOK));
}

/** Le cœur : un manchon de rameaux sombres autour du fût, qu'on devine entre les branches (le tronc ne fait plus un mât). */
function spruceCore(cards, rng, { spine, radius, foot, rows }) {
  const span = SPRUCE.height - foot - 1.2;
  const deep = (span / rows) * 1.9;
  for (let j = 0; j < rows; j++) {
    const t = (j + 0.5) / rows;
    const reach = radius * Math.pow(1 - t, 0.82) + 0.2;
    for (let k = 0; k < 3; k++) {
      const a = ((k + rng() * 0.5) / 3) * Math.PI * 2 + j * 1.1;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const along = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(rng() < 0.5 ? 1 : -1);
      const heart = spine(foot + 0.35 + span * t).addScaledVector(out, reach * (0.14 + 0.14 * rng()));
      const normal = out.clone().addScaledVector(UP, 0.5).normalize();
      cards.strip('spruceSide', [0, 1].map((s) => ({
        at: heart.clone().addScaledVector(along, reach * (s * 0.95 - 0.3)).addScaledVector(UP, 0.1 - 0.24 * s),
        side: UP.clone().multiplyScalar(deep / 2), t: s, normal, look: [[0.16 + 0.12 * s, 0, 1], [0.24 + 0.16 * s, SNOW.core, 1]],
      })), 'u');
    }
  }
}

/** La flèche : trois rameaux croisés, dressés dans le bout du fût. */
function spruceTip(cards, spine) {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.26);
    const normal = new THREE.Vector3(Math.sin(a) * 0.5, 0.85, Math.cos(a) * 0.5);
    cards.strip('spruceTop', [0, 1].map((t) => ({ at: spine(SPRUCE.height - 1.05 + t * 1.15), side, t: 0.25 + t * 0.75, normal, look: [0.75 + 0.3 * t, 1, 1] })), 'v');
  }
}

/** Épicéa de forme shape (0 à 2), 9 m de haut ; userData : tips (le bout de ses branches) et top (sa cime). */
export function spruceGeometry(shape, detail) {
  return cached(`spruce-${shape}-${detail}`, () => {
    const { seed, radius, foot, lean, droop } = SPRUCE_SHAPES[shape % SPRUCE_SHAPES.length];
    const { whorls, arms, bend, core } = SPRUCE[detail];
    const H = SPRUCE.height;
    const rng = mulberry32(seed);
    const cards = new TreeCards();
    const spine = (y) => new THREE.Vector3(lean * (y / H) ** 2 + 0.05 * Math.sin(y * 0.9 + seed), y, 0.6 * lean * (y / H) ** 3);
    const heavy = rng() * Math.PI * 2; // (le côté du soleil, plus fourni)
    const near = detail === 'near';
    const tips = [];
    // (dans la ramure, le fût est à l'ombre)
    const stops = near ? [-0.15, 0.35, foot + 0.5, 4, 6.5, H - 0.25] : [-0.15, foot + 0.5, H - 0.25];
    const shade = stops.map((y) => (y < foot ? 0.62 : 0.2));
    cards.tube('bark', stops.map(spine), stops.map((y) => 0.02 + 0.17 * (1 - clamp01(y / H)) + (y < 0 ? 0.09 : 0)), near ? 7 : 4, { shade, along: 0.8 });
    for (let j = 0; j < whorls; j++) {
      const t = (j + rng() * 0.5) / whorls;
      const y = foot + (H - foot - 0.75) * Math.pow(t, 0.9);
      const tier = (y - foot) / (H - foot);
      // (contour : un cône un peu ventru, bosselé d'un étage à l'autre)
      const reach = (radius * Math.pow(1 - tier, 0.82) + 0.24) * (0.82 + 0.36 * noise3(j * 0.7, seed, 2.2));
      const n = Math.max(3, Math.round(arms * (1 - tier * 0.35)));
      const turn = rng() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        if (tier < 0.85 && rng() < 0.07) continue; // (une branche cassée, une trouée)
        const a = turn + ((k + (rng() - 0.5) * 0.5) / n) * Math.PI * 2;
        const len = reach * (0.62 + rng() * 0.58) * (1 + 0.16 * Math.cos(a - heavy)) * (near ? 1 : 1.06);
        spruceArm(cards, rng, {
          root: spine(y + (rng() - 0.5) * 0.4), a, len, tier, bend, tips,
          rise: THREE.MathUtils.lerp(-0.16 * droop, 0.85, Math.pow(tier, 1.9)) + (rng() - 0.5) * 0.3,
          sag: THREE.MathUtils.lerp(0.34, 0.06, tier) * droop, axis: new THREE.Vector3(Math.cos(heavy), 0, Math.sin(heavy)),
        });
      }
    }
    spruceCore(cards, rng, { spine, radius, foot, rows: core });
    spruceTip(cards, spine);
    return Object.assign(cards.build(), { userData: { tips, top: spine(H + 0.1) } });
  });
}

// Pins de 9 m : sylvestre (cime irrégulière, en étages lâches) et maritime (long fût penché par le vent, cime en parasol).
const PINE = { height: 9, near: { pads: 4, limbs: 15 }, mid: { pads: 2, limbs: 12 } };
const PINE_SHAPES = [
  { seed: 7, lean: 0.5, crown: 0.42, reach: 2.1, flat: 0.5, wind: 0 },
  { seed: 19, lean: -0.4, crown: 0.5, reach: 1.9, flat: 0.62, wind: 0 },
  { seed: 31, lean: 2.3, crown: 0.68, reach: 2.5, flat: 0.34, wind: 0.75 },
];

/** Pin de forme shape (0, 1 : sylvestres ; 2 : maritime penché). */
export function pineGeometry(shape, detail) {
  return cached(`pine-${shape}-${detail}`, () => {
    const o = PINE_SHAPES[shape % PINE_SHAPES.length];
    const { pads, limbs } = PINE[detail];
    const H = PINE.height;
    const near = detail === 'near';
    const rng = mulberry32(o.seed);
    const cards = new TreeCards();
    const spine = (y) => new THREE.Vector3(o.lean * Math.pow(clamp01(y / H), 1.4) + 0.12 * Math.sin(y * 0.8 + o.seed), y, 0.1 * Math.sin(y * 1.1));
    const stops = near ? [-0.15, 0.4, 2.2, 4.4, 6.6, H - 0.7] : [-0.15, 3.4, H - 0.7];
    cards.tube('bark', stops.map(spine), stops.map((y) => 0.04 + 0.19 * (1 - clamp01(y / H)) + (y < 0 ? 0.08 : 0)), near ? 7 : 4, { shade: 0.95, along: 0.75 });
    const mid = spine(H * (o.crown + 1) * 0.5);
    for (let j = 0; j < limbs; j++) {
      const t = (j + 0.4) / limbs;
      const y = H * (o.crown + (0.96 - o.crown) * t);
      const a = j * 2.4 + rng() * 0.7;
      const len = o.reach * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78))) * (0.7 + rng() * 0.45) * (1 + o.wind * 0.5 * Math.cos(a));
      const root = spine(y - len * 0.3);
      const dir = new THREE.Vector3(Math.cos(a) + o.wind * 0.3, 0.42 + t * 0.5, Math.sin(a)).normalize();
      const tip = root.clone().addScaledVector(dir, len);
      if (near) cards.tube('bark', [root, root.clone().lerp(tip, 0.55).addScaledVector(UP, -0.07 * len), tip], [0.06, 0.04, 0.015], 3, { shade: 0.6, along: 0.6 });
      for (let k = 0; k < pads; k++) {
        const f = 1 - (k / pads) * 0.5;
        const at = root.clone().lerp(tip, f).add(new THREE.Vector3((rng() - 0.5) * 0.9, (rng() - 0.3) * 0.5, (rng() - 0.5) * 0.9));
        pinePad(cards, rng, { at, size: (near ? 0.98 : 1.3) * (0.72 + rng() * 0.5), flat: o.flat, mid, near });
      }
    }
    for (let k = 0; k < 2; k++) pinePad(cards, rng, { at: spine(H - 0.75 + k * 0.25), size: 1.1, flat: 0.8, mid, near });
    return cards.build();
  });
}

/** Un coussin d'aiguilles : deux ou trois éventails croisés, dressés, le dessus au soleil. */
function pinePad(cards, rng, { at, size, flat, mid, near }) {
  const normalOf = (p) => p.clone().sub(mid).multiplyScalar(0.35).add(new THREE.Vector3(0, 0.75, 0)).normalize();
  const n = near ? 3 : 2;
  const a0 = rng() * Math.PI;
  const lift = clamp01((at.y - mid.y) * 0.22 + 0.6);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * Math.PI;
    const u = new THREE.Vector3(Math.cos(a), (rng() - 0.5) * 0.7, Math.sin(a)).multiplyScalar(size * 1.15);
    const v = new THREE.Vector3((rng() - 0.5) * 1.1, 1, (rng() - 0.5) * 1.1).normalize().multiplyScalar(size * (0.55 + flat * 0.5));
    cards.card('pine', at, u, v, { normalOf, look: (p) => [(p.y > at.y ? 1.02 : 0.42) * (0.68 + 0.4 * lift), p.y > at.y ? 1.35 : 0.1, 1] });
  }
  // (un éventail presque à plat : le coussin existe aussi vu d'en haut)
  const u = new THREE.Vector3(Math.cos(a0), 0.12, Math.sin(a0)).multiplyScalar(size * 1.2);
  const v = new THREE.Vector3(-Math.sin(a0), 0.3, Math.cos(a0)).multiplyScalar(size * 1.05);
  cards.card('pine', at.clone().addScaledVector(UP, size * 0.12), u, v, { normalOf, look: () => [0.82 * (0.7 + 0.4 * lift), 1.2, 1] });
}

// Cyprès de 9 m : une colonne de rameaux dressés, serrés contre le fût.
const CYPRESS = { height: 9, near: { rows: 17, arms: 5 }, mid: { rows: 9, arms: 4 } };

/** Cyprès de Provence et d'Andalousie (deux formes : fine, plus épaisse). */
export function cypressGeometry(shape, detail) {
  return cached(`cypress-${shape}-${detail}`, () => {
    const { rows, arms } = CYPRESS[detail];
    const H = CYPRESS.height;
    const R = shape % 2 ? 0.82 : 0.62;
    const rng = mulberry32(61 + shape);
    const cards = new TreeCards();
    cards.tube('bark', [new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 1.2, 0)], [0.17, 0.13], 5, { shade: 0.7 });
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const y = 0.55 + t * (H - 1.9);
      const r = R * (0.5 + 0.62 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.74))) * (0.88 + rng() * 0.24);
      for (let k = 0; k < arms; k++) {
        const a = ((k + rng() * 0.6) / arms) * Math.PI * 2 + j * 0.9;
        const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * (0.72 + rng() * 0.25));
        const long = 1.5 + rng() * 0.7;
        const rowsOf = [0, 1].map((s) => ({
          at: out.clone().multiplyScalar(r * (s ? 0.42 : 0.86)).add(new THREE.Vector3(0, y + s * long, 0)), side, t: 0.06 + s * 0.94,
          normal: out.clone().addScaledVector(UP, 0.35).normalize(), look: [(s ? 1.02 : 0.5) * (0.7 + 0.3 * t), s * 0.4, 1],
        }));
        cards.strip('spruceTop', rowsOf, 'v');
      }
    }
    return cards.build();
  });
}
