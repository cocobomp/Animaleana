// Feuillus de tous les pays, sur la ramure de l'hiver (bareTree.js) : l'arbre garde la même silhouette toute l'année.
// En feuilles, des grappes tirées de l'atlas (chaque essence a la sienne : grandes ou petites feuilles, étroites,
// pendantes, fleurs) forment des masses et des trouées ; nu, des rameaux fins prolongent chaque branche et lui font la
// brume brune des arbres d'hiver. Le bambou pousse à part, en touffe de cannes.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { bareTreeGeometry } from './bareTree.js';
import { noise3 } from './shapes.js';
import { cellOf } from './treeAtlas.js';
import { TreeCards } from './treeCards.js';

const UP = new THREE.Vector3(0, 1, 0);
// Cartes d'un arbre en feuilles ou nu, et leur taille (m), par détail ; level : branches faites en volume.
// (de près, de petites grappes : à 1,5 m, une feuille faisait 20 cm de long et un rameau 7 cm d'épaisseur)
const DETAIL = {
  near: { level: 2, leaves: 330, size: 1.12, twigs: 170, twig: 1.35 },
  mid: { level: 1, leaves: 74, size: 2.35, twigs: 66, twig: 2.1 },
};
// Les rameaux pendent sous leur branche, jusqu'à DROOP m : la couronne descend autour du fût.
const DROOP = 2.5;
// Masses de feuillage : chaque grappe pousse au plus dense de MASS_TRIES places (un bruit de MASS_FREQ par m) ; les plus
// denses débordent de MASS_REACH m : des bouquets et des trouées, pas une boule.
const MASS_TRIES = 3;
const MASS_FREQ = 0.62;
const MASS_REACH = 1.6;
// Une grappe à l'écart (sa troisième voisine à plus de LONELY fois sa taille) se rapproche des autres d'autant (part).
const LONELY = 0.62;
const GATHER = 0.6;
// Ombre au cœur du feuillage (0 : noir), et relief de lumière d'une grappe à l'autre.
const CORE_SHADE = 0.42;
const RUFFLE = 0.55;
// Feuillages légers, que la lumière traverse (olivier, mimosa) : l'ombre du cœur s'y perd d'autant, le dessous voit le ciel.
const AIRY = { narrow: 0.45, mimosa: 0.35 };
// Ce qu'un rameau nu prend de la lumière du côté où il est, à côté de celle du ciel.
const TWIG_SIDE = 0.35;
// Bois peint dans l'atlas : clarté.
const WOOD_SHADE = 0.8;

const cache = new Map();

/** Garde une géométrie d'un décor à l'autre. */
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** La ramure (bareTree.js), habillée de l'écorce cell de l'atlas, ajoutée aux cartes. */
function addWood(cards, geo, cell) {
  const { position: p, normal: n } = geo.attributes;
  const c = cellOf(cell);
  const base = cards.pos.length / 3;
  const at = new THREE.Vector3();
  const nor = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    nor.fromBufferAttribute(n, i);
    const u = Math.abs(Math.atan2(nor.z, nor.x)) / Math.PI;
    const high = Math.min(1, at.y / 8);
    cards.vertex(at, nor, c.u + u * c.w, c.v + geo.userData.run[i] * c.h, [WOOD_SHADE * (1 - 0.25 * high), Math.max(0, nor.y), 0]);
  }
  for (const i of geo.index.array) cards.idx.push(base + i);
}

/** Lumière et normales d'une couronne : éclairée comme un volume, sombre au cœur et dessous. */
function crownLight(tips, seed) {
  const box = new THREE.Box3().setFromPoints(tips);
  const center = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  center.y -= half.y * 0.5; // (les normales s'ouvrent depuis le bas de la couronne)
  const spread = (p) => new THREE.Vector3((p.x - center.x) / half.x, (p.y - center.y) / (half.y * 1.25), (p.z - center.z) / half.z);
  return {
    normalOf: (p) => spread(p).normalize(),
    shadeOf: (p) => {
      const far = Math.min(1, spread(p).length());
      const up = THREE.MathUtils.clamp((p.y - box.min.y) / (half.y * 2), 0, 1);
      const patch = 1 + (noise3(p.x * 0.9 + seed * 9, p.y * 0.9, p.z * 0.9) - 0.5) * 0.5;
      return (CORE_SHADE + (1 - CORE_SHADE) * (0.55 * far * far + 0.45 * up)) * patch;
    },
  };
}

/**
 * Où poussent les grappes : au plus dense du feuillage, aucune à l'écart. Rend [{ at, mass (0 à 1) }], du bord du houppier
 * vers le cœur : dessinées dans cet ordre, celles du dedans, cachées, ne coûtent presque rien.
 */
function leafPlaces(rng, tips, { count, size, seed, normalOf }) {
  const places = Array.from({ length: count }, (_, i) => {
    let at = null;
    let mass = -1;
    for (let k = 0; k < MASS_TRIES; k++) {
      const tip = tips[Math.floor(((i + rng()) / count) * tips.length + k * 7) % tips.length];
      const p = tip.clone().add(new THREE.Vector3((rng() - 0.5) * 1.1, 0.35 - Math.pow(rng(), 1.6) * DROOP, (rng() - 0.5) * 1.1));
      const dense = noise3(p.x * MASS_FREQ + seed * 5, p.y * MASS_FREQ, p.z * MASS_FREQ);
      if (dense > mass) [at, mass] = [p, dense];
    }
    return { at: at.addScaledVector(normalOf(at), (mass - 0.45) * MASS_REACH), mass };
  });
  for (const p of places) {
    const near = places.filter((o) => o !== p).sort((a, b) => a.at.distanceToSquared(p.at) - b.at.distanceToSquared(p.at)).slice(0, 3);
    if (near[2].at.distanceTo(p.at) < size * LONELY) continue;
    const among = near.reduce((sum, o) => sum.add(o.at), new THREE.Vector3()).divideScalar(near.length);
    p.at.lerp(among, GATHER);
  }
  const heart = places.reduce((sum, p) => sum.add(p.at), new THREE.Vector3()).divideScalar(count);
  return places.sort((a, b) => b.at.distanceToSquared(heart) - a.at.distanceToSquared(heart));
}

/** Des grappes de feuilles (case cell) sur les rameaux ; hang : des rameaux pendants, dressés dans le bon sens. */
function addLeaves(cards, tips, { cell, count, size, seed, hang }) {
  const rng = mulberry32(seed * 71 + 19);
  const { normalOf, shadeOf } = crownLight(tips, seed);
  const airy = AIRY[cell] ?? 0;
  for (const { at, mass } of leafPlaces(rng, tips, { count, size, seed, normalOf })) {
    const out = normalOf(at);
    const s = size * (0.72 + rng() * 0.56);
    // (chaque grappe regarde un peu ailleurs : le houppier accroche la lumière par masses au lieu d'être lisse)
    const tilt = new THREE.Vector3(rng() - 0.5, rng() - 0.35, rng() - 0.5).multiplyScalar(RUFFLE * 2).addScaledVector(UP, airy);
    const face = out.clone().add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.9)).normalize();
    let u = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(face).normalize();
    let v = new THREE.Vector3().crossVectors(face, u);
    if (hang) {
      u = new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.3, rng() - 0.5).normalize();
      v = UP.clone().addScaledVector(out, 0.25);
    }
    cards.card(cell, at, u.multiplyScalar(s), v.multiplyScalar(hang ? s * 1.15 : s), {
      normalOf: (p) => normalOf(p).add(tilt).normalize(),
      look: (p) => {
        const lit = THREE.MathUtils.lerp(shadeOf(p), 1, airy) * (0.86 + 0.28 * mass);
        return [lit, THREE.MathUtils.clamp(lit - 0.35, 0, 0.8), 1];
      },
    });
  }
}

/** Les rameaux nus : au bout et au milieu des branches, des brindilles photographiées qui montent vers le ciel. */
function addTwigs(cards, tips, { count, size, seed }) {
  const rng = mulberry32(seed * 53 + 7);
  const { normalOf } = crownLight(tips, seed);
  for (let i = 0; i < count; i++) {
    const foot = tips[Math.floor(((i + rng() * 0.9) / count) * tips.length) % tips.length];
    const out = normalOf(foot);
    const v = out.clone().multiplyScalar(0.8).addScaledVector(UP, 0.55).add(new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.6, rng() - 0.5)).normalize();
    const u = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(v).normalize();
    const s = size * (0.7 + rng() * 0.55);
    const lit = 0.75 + rng() * 0.45;
    // (éclairés surtout par le ciel : pas un rameau crème à côté d'un rameau noir)
    const normal = out.clone().multiplyScalar(TWIG_SIDE).add(UP).normalize();
    cards.card('twigs', foot.clone().addScaledVector(v, s * 0.45), u.multiplyScalar(s * 1.05), v.multiplyScalar(s), {
      normalOf: () => normal, look: (p) => [lit, p.y > foot.y + s * 0.2 ? 0.88 : 0.4, 0],
    });
  }
}

/**
 * Un feuillu de forme shape (0 à 2), 8 m de haut. leaves : case de l'atlas (null : nu) ; bark : écorce de l'atlas
 * (null : sans le bois, que l'arbre proche garde en volume : barkMaterial) ; full : part des grappes.
 */
export function broadGeometry(shape, detail, { leaves, bark, full = 1, hang = false }) {
  return cached(`broad-${shape}-${detail}-${leaves}-${bark}-${full}`, () => {
    const d = DETAIL[detail];
    const cards = new TreeCards();
    const isLight = detail === 'mid';
    if (bark) addWood(cards, bareTreeGeometry(shape, leaves ? d.level : 2, isLight), bark);
    // (les grappes poussent toujours aux mêmes places : l'arbre ne change pas de forme en s'approchant)
    const { tips } = bareTreeGeometry(shape, 2, isLight).userData;
    const seed = shape + 1;
    if (leaves) addLeaves(cards, tips, { cell: leaves, count: Math.round(d.leaves * full), size: d.size, seed, hang });
    else addTwigs(cards, tips, { count: d.twigs, size: d.twig, seed });
    return cards.build();
  });
}

// Bambou : cannes de la touffe, hauteur (m), feuillage par canne.
const BAMBOO = { height: 8, near: { canes: 15, leaves: 5 }, mid: { canes: 7, leaves: 3 } };

/** Une touffe de bambous : des cannes vertes qui ploient au bout, le feuillage pendant dans le tiers haut. */
export function bambooGeometry(shape, detail) {
  return cached(`bamboo-${shape}-${detail}`, () => {
    const { canes, leaves } = BAMBOO[detail];
    const near = detail === 'near';
    const rng = mulberry32(83 + shape * 11);
    const cards = new TreeCards();
    for (let i = 0; i < canes; i++) {
      const a = i * 2.4;
      const r = 0.25 + Math.sqrt(i / canes) * 1.05;
      const H = BAMBOO.height * (0.72 + rng() * 0.32);
      const foot = new THREE.Vector3(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      const lean = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.5 + rng() * 1.1);
      const at = (t) => foot.clone().addScaledVector(lean, t * t).add(new THREE.Vector3(0, H * (t - 0.06 * t * t * t), 0));
      const stops = near ? [0, 0.35, 0.7, 1] : [0, 0.6, 1];
      cards.tube('cane', stops.map(at), stops.map((t) => 0.055 * (1 - t * 0.75)), near ? 5 : 3, { shade: 0.95, snow: 0, along: 0.5 });
      for (let k = 0; k < leaves; k++) {
        const t = 0.45 + 0.55 * ((k + rng() * 0.7) / leaves);
        const s = (near ? 1.35 : 2) * (0.8 + rng() * 0.4);
        const p = at(Math.min(1, t));
        const b = rng() * Math.PI;
        const normal = new THREE.Vector3(p.x, 1.2, p.z).normalize();
        const lit = 0.45 + 0.6 * t;
        cards.card('hanging', p.addScaledVector(UP, -s * 0.18), new THREE.Vector3(Math.cos(b), (rng() - 0.5) * 0.4, Math.sin(b)).multiplyScalar(s), UP.clone().multiplyScalar(s), {
          normalOf: () => normal, look: () => [lit * (0.8 + rng() * 0.3), 0.6, 1],
        });
      }
    }
    return cards.build();
  });
}
