// Mèches du contour des chats à poil long vus à la ferme (furLocks.js) : le panache de la queue, la collerette et les joues, les
// culottes, le rideau du ventre. D'après des photos de persan, de maine coon et d'angora : le dos est à peine hérissé, la face,
// les oreilles et les pieds restent ras.
import * as THREE from 'three';

import { catCardLand, catCardPlan, catHairAt } from './catCards.js';
import { growLocks, lockPlan, lockShare, withLocks } from './furLocks.js';
import { legFringe, trunkFringe } from './lockFringe.js';

/** Mèches plantées sur un modèle de chat : 600 triangles au plus près. */
export const CAT_LOCKS = 300;
/** Distance (m, chat de taille 1) jusqu'où toutes ses mèches sont dessinées, puis où il n'y en a plus. */
const RANGE = { low: [5, 11], high: [7, 15] };
/** Part de poil long (catCards.js) à partir de laquelle une race a des mèches. */
const LONG = 0.5;
/** Part du poil gardée par une coupe du salon (fur : poil de la race, m) en dessous de laquelle il n'y a plus de franges. */
const SHORN = 0.7;
/** Mèche de référence pour le semis (m), et largeur d'une mèche rapportée à sa longueur, avec ses bornes (m). */
const SOWN = { len: 0.035, width: 0.012 };
const WIDTH = { ratio: 0.5, min: 0.008, max: 0.022 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Le chat a-t-il des mèches ? (Chaton : un duvet court.) */
export const hasCatLocks = (B) => !B.kitten && !B.curly && (catCardPlan(B)?.long ?? 0) > LONG;

/** Part des mèches montrées à d mètres (chat de taille 1), cut : la coupe du salon (poussée du tronc, m), fur : le poil de la race. */
export const catLockShare = (d, quality, { cut, fur }) => (1 + cut / Math.max(1e-4, fur) < SHORN ? 0 : lockShare(d, quality, RANGE));

/** Joues et nuque : la collerette commence derrière l'œil ; rien sur la face. */
function headFringe(land, { x, z }) {
  const back = 1 - smooth(z, land.eyeZ - 0.055, land.eyeZ - 0.03);
  if (back < 0.2) return null;
  const side = smooth(Math.abs(x - land.midX), land.eyeX * 0.6, land.eyeX * 1.6);
  return { dense: back * mix(0.5, 1.6, side), lift: 0.3, long: 0.9, droop: 0.15, roll: 0.5 };
}

/** Densité, relevé, longueur (×), retombée et roulis des mèches en un point de la peau au repos ; null : rien ici. */
export function catFringeAt(land, { cmpRest: [x, y, z], cmpPart: [ear, tail, head, leg], normal: [nx, ny, nz] }) {
  if (ear > 0.2 || y < land.elbowY * 0.3) return null;
  if (tail > 0.5) return { dense: 2.4, lift: 0.2, long: 0.64, droop: 0.05, roll: 0.5 };
  if (head > 0.5) return headFringe(land, { x, z });
  return leg < 0.4 ? trunkFringe(land, { y, z, nx, ny, nz }) : legFringe(land, { y, ny, nz });
}

/** Plan des mèches d'un modèle de chat (base), une fois pour toutes ses races à queue entière. */
function planFor(base, geo, land) {
  if (!base.locks) {
    const { position, normal, cmpCollar, ...shared } = geo.attributes;
    const dir = new THREE.Vector3(0, -0.35, -1).normalize();
    const at = (root) => {
      const fringe = catFringeAt(land, root);
      return fringe && { ...SOWN, dir, dense: fringe.dense };
    };
    base.locks = { plan: lockPlan({ attributes: shared, index: geo.index.array, at, count: CAT_LOCKS }), store: new Map() };
  }
  return base.locks;
}

/**
 * Mèches d'une race sur son pelage geo (catReal.js shapeFor), ou null (poil court, chaton). Renvoie { geo : le pelage allongé
 * des sommets des mèches, sans leurs triangles ; wear(geo) : le même avec elles }.
 */
export function catLocks(base, geo, B) {
  if (!hasCatLocks(B)) return null;
  const land = catCardLand(base.land, base.heads[base.index.get('ear1L')], base.earTip[0]);
  const { plan, store } = planFor(base, geo, land);
  const hairAt = catHairAt(catCardPlan(B), land);
  const at = (root) => {
    const fringe = catFringeAt(land, root);
    const hair = fringe && hairAt({ ...root, restNormal: root.normal });
    if (!hair?.len) return null;
    const len = hair.len * fringe.long;
    return { ...fringe, dir: hair.dir, len, width: THREE.MathUtils.clamp(len * WIDTH.ratio, WIDTH.min, WIDTH.max) };
  };
  return { geo: growLocks(geo, plan, at), wear: (coat) => withLocks(coat, plan, store) };
}
