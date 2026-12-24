// Feuillus de tous les pays, sur la ramure de l'hiver (bareTree.js) : l'arbre garde la même silhouette toute l'année.
// En feuilles, des bouts de branche tirés de l'atlas (chaque essence a les siens : chêne, feuilles ovales ou petites,
// étroites, pendantes, fleurs) se posent sur l'enveloppe de la couronne (crownShape.js) ; nu, des rameaux fins prolongent
// chaque branche et lui font la brume brune des arbres d'hiver. Le bambou pousse à part, en touffe de cannes.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { bareTreeGeometry } from './bareTree.js';
import { crownOf, crownPlaces } from './crownShape.js';
import { cellOf } from './treeAtlas.js';
import { TreeCards } from './treeCards.js';

const UP = new THREE.Vector3(0, 1, 0);
// Par détail : branches faites en volume (level), cartes et leur taille (m) pour un bout de branche entier (bough), pour
// une simple grappe (clump), pour des rameaux nus (twig) ; bulge : ce que le milieu d'une carte avance (part de sa taille) ;
// holes : part des bouts de branche qui manquent (on y voit le ciel et le bois).
const DETAIL = {
  near: { level: 2, bough: [104, 1.95], clump: [230, 1.22], twig: [104, 1.9], bulge: 0.16, holes: 0.1 },
  mid: { level: 1, bough: [50, 2.7], clump: [84, 2.05], twig: [42, 2.5], bulge: 0, holes: 0 },
};
// Les cases qui montrent un bout de branche entier, éclairé d'en haut : elles restent droites, à ROLL près (rad).
const BOUGHS = new Set(['oakBough', 'ovalBough', 'smallBough']);
const ROLL = 0.55;
// Ce que la couronne suit du penchant de sa ramure.
const LEAN = 0.7;
// Part des cartes au cœur de la couronne, qui la ferment.
const INNER = 0.15;
// Une carte regarde dehors, plutôt de côté (part de la pente gardée) ; sous la couronne, vers le sol : on passe dessous,
// et une branche debout n'y serait qu'un trait. Et un peu ailleurs que sa voisine.
const LEVEL_OUT = { side: 0.5, under: 1.5 };
const ASKEW = 1.25;
// Rien ne pend plus bas (m) : les chevaux et les vaches broutent tout ce qu'ils atteignent.
const BROWSED = 2.2;
// Clarté : au plus sombre, ce que la lumière y ajoute, et l'écart d'une carte à l'autre.
const DARK = 0.24;
const LIT = 0.92;
const UNEVEN = 0.22;
// Relief de lumière d'une carte à l'autre, sur la normale de la couronne.
const RUFFLE = 0.35;
// Feuillages légers, que la lumière traverse (olivier, mimosa) : l'ombre du cœur s'y perd d'autant, le dessous voit le ciel.
const AIRY = { narrow: 0.45, mimosa: 0.35 };
// Ce qu'un rameau nu prend de la lumière du côté où il est, à côté de celle du ciel.
const TWIG_SIDE = 0.35;
// Des rameaux nus partent d'une autre branche plutôt que tous du même bout (une boule de brindilles) : ce qu'un bout déjà
// pris paraît plus loin (m).
const CROWDED = 0.7;
// Clarté des rameaux nus : gris-brun, pas plus pâles que les branches qui les portent.
const TWIG_LIT = 0.5;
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

/** Les deux côtés d'une carte de taille size qui regarde vers out : droite à ROLL près (isUpright), sinon au hasard. */
function sidesOf(rng, out, { size, isUpright, hang }) {
  if (hang) {
    const u = new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.3, rng() - 0.5).setLength(size);
    return [u, UP.clone().addScaledVector(out, 0.25).multiplyScalar(size * 1.15)];
  }
  const level = THREE.MathUtils.lerp(LEVEL_OUT.side, LEVEL_OUT.under, THREE.MathUtils.smoothstep(-out.y, 0.15, 0.6));
  const face = new THREE.Vector3(out.x, out.y * level, out.z).normalize().add(new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.6, rng() - 0.5).multiplyScalar(ASKEW)).normalize();
  const u = new THREE.Vector3().crossVectors(UP, face).normalize().applyAxisAngle(face, (rng() - 0.5) * (isUpright ? 2 * ROLL : 6.28));
  const v = new THREE.Vector3().crossVectors(face, u);
  // (une image sur deux est retournée : on ne reconnaît pas la même branche)
  return [u.multiplyScalar(isUpright && rng() < 0.5 ? -size : size), v.multiplyScalar(size)];
}

/** La couronne d'une forme, portée par sa ramure (tips : le bout de ses branches). */
function crownFor(shape, tips) {
  const lean = tips.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(LEAN / tips.length);
  return crownOf(shape, shape + 1, lean);
}

/** Le feuillage : des cartes de la case cell sur l'enveloppe de la couronne ; hang : des rameaux pendants. */
function addLeaves(cards, tips, { cell, shape, d, full, hang }) {
  const isUpright = BOUGHS.has(cell);
  const [count, wide] = isUpright ? d.bough : d.clump;
  const rng = mulberry32(shape * 71 + 90);
  const crown = crownFor(shape, tips);
  const airy = AIRY[cell] ?? 0;
  for (const { at, out } of crownPlaces(crown, rng, { count: Math.round(count * full), inner: INNER, holes: d.holes })) {
    const [u, v] = sidesOf(rng, out, { size: wide * (0.78 + rng() * 0.5), isUpright, hang });
    if (!hang) at.y = Math.max(at.y, BROWSED + (Math.abs(u.y) + Math.abs(v.y)) * 0.42);
    const tilt = new THREE.Vector3(rng() - 0.5, rng() - 0.35, rng() - 0.5).multiplyScalar(RUFFLE * 2).addScaledVector(UP, airy);
    const own = 1 + (rng() - 0.5) * UNEVEN;
    // (la lumière du bas et du haut de la carte, le reste entre les deux)
    const [low, high] = [-0.4, 0.4].map((k) => THREE.MathUtils.lerp(crown.lightAt(at.clone().addScaledVector(v, k)), 1, airy));
    cards.leafage(cell, at, u, v, {
      bulge: out.clone().multiplyScalar(wide * d.bulge),
      normalOf: (p) => crown.normalOf(p, out).add(tilt).normalize(),
      look: (p) => {
        const t = THREE.MathUtils.clamp(p.clone().sub(at).dot(v) / v.lengthSq() + 0.5, 0, 1);
        const lit = (DARK + LIT * THREE.MathUtils.lerp(low, high, t)) * own;
        return [lit, THREE.MathUtils.clamp(lit - 0.35, 0, 0.8), 1];
      },
    });
  }
}

/** Les rameaux nus : des brindilles qui vont de la branche la plus proche au bord de la couronne. */
function addTwigs(cards, tips, { shape, d }) {
  const rng = mulberry32(shape * 53 + 60);
  const crown = crownFor(shape, tips);
  const [count, size] = d.twig;
  const taken = new Map();
  for (const { at, out } of crownPlaces(crown, rng, { count, inner: 0, holes: 0 })) {
    const cost = (p) => p.distanceTo(at) + CROWDED * (taken.get(p) ?? 0);
    const foot = tips.reduce((best, p) => (cost(p) < cost(best) ? p : best));
    taken.set(foot, (taken.get(foot) ?? 0) + 1);
    const v = at.clone().sub(foot).setLength(0.8).addScaledVector(out, 0.5).addScaledVector(UP, 0.35).normalize();
    const u = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(v).normalize();
    const s = THREE.MathUtils.clamp(foot.distanceTo(at) * 1.1, size * 0.65, size * 1.25);
    const lit = TWIG_LIT * (0.75 + rng() * 0.5);
    // (éclairés surtout par le ciel : pas un rameau crème à côté d'un rameau noir)
    const normal = out.clone().multiplyScalar(TWIG_SIDE).add(UP).normalize();
    cards.card('brushwood', foot.clone().addScaledVector(v, s * 0.42), u.multiplyScalar(s), v.multiplyScalar(s), {
      normalOf: () => normal, look: (p) => [lit, p.distanceToSquared(foot) > (s * 0.4) ** 2 ? 0.88 : 0.4, 0],
    });
  }
}

/**
 * Un feuillu de forme shape (0 à 2), 8 m de haut. leaves : case de l'atlas (null : nu) ; bark : écorce de l'atlas
 * (null : sans le bois, que l'arbre proche garde en volume : barkMaterial) ; full : part du feuillage.
 */
export function broadGeometry(shape, detail, { leaves, bark, full = 1, hang = false }) {
  return cached(`broad-${shape}-${detail}-${leaves}-${bark}-${full}`, () => {
    const d = DETAIL[detail];
    const cards = new TreeCards();
    const isLight = detail === 'mid';
    // (feuilles et rameaux poussent toujours aux mêmes places : l'arbre ne change pas de forme en s'approchant)
    const { tips } = bareTreeGeometry(shape, 2).userData;
    if (bark) addWood(cards, bareTreeGeometry(shape, leaves ? d.level : 2, isLight), bark);
    if (leaves) addLeaves(cards, tips, { cell: leaves, shape, d, full, hang });
    else addTwigs(cards, tips, { shape, d });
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
