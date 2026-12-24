// Mèches du contour des chiens à poil mi-long et long vus à la ferme (furLocks.js) : où elles sont plantées, leur longueur et leur
// port. D'après des photos de golden, de terre-neuve et de border collie prises de profil et de dos : la queue tombe en
// drapeau, les culottes et l'arrière des pattes en franges, le poitrail en tablier, le ventre en rideau court ; le dos et la
// croupe sont à peine hérissés ; la face et les pieds restent ras.
import * as THREE from 'three';

import { dogHairAt } from './dogCards.js';
import { dogCardPlan } from './dogCardPlan.js';
import { growLocks, lockPlan, lockShare, withLocks } from './furLocks.js';
import { ROLL, legFringe, trunkFringe } from './lockFringe.js';

/** Mèches plantées sur un modèle de chien : 720 triangles au plus près. */
export const DOG_LOCKS = 360;
/** Poil (B.fur, m) ou franges (B.feather) à partir desquels une race a des mèches. */
const LONG_FUR = 0.0075;
const FEATHERED = 0.5;
/** Part du poil gardée par une coupe du salon (cShellCut) en dessous de laquelle il n'y a plus de franges. */
const SHORN = 0.7;
/** Mèche de référence pour le semis : sa taille (m) ne dépend que de l'endroit, pas de la race. */
const SOWN = { len: 0.06, width: 0.02 };
/** Bout de la queue où les mèches se rejoignent (m). */
const TAIL_BRUSH = 0.07;
/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m). */
const WIDTH = { ratio: 0.36, min: 0.01, max: 0.03 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** La race a-t-elle des mèches ? (Frisée : son contour est déjà bosselé par les bouclettes.) */
export const hasDogLocks = (B) => !B.curly && !B.ringlets && !B.puppy && (B.fur >= LONG_FUR || B.feather >= FEATHERED);

/** Part des mèches montrées à d mètres (chien de taille 1) : aucune sous un manteau, qu'elles perceraient, ni après une tonte. */
export const dogLockShare = (d, quality, { isCovered, kept }) => (isCovered || kept < SHORN ? 0 : lockShare(d, quality));

/** Repères du corps au repos (uniformes de la robe), comme pour les mèches des gros plans (dogCards.js). */
export function landOf(uniforms) {
  const [trunk, head, eye, misc, nose] = ['cLand', 'cHead', 'cEye', 'cMisc', 'cNose'].map((k) => uniforms[k]?.value);
  return {
    hipZ: trunk.x, shZ: trunk.y, bellyY: trunk.z, topY: trunk.w, headZ: head.z, noseZ: head.w,
    eyeX: eye.x, eyeY: eye.y, eyeZ: eye.z, elbowY: eye.w, midX: misc.x, tailTipZ: misc.y, nose: nose ?? { x: 0, y: 0, z: 9, w: 0 },
  };
}

/** Densité, relevé, longueur (×), retombée et roulis des mèches en un point de la peau au repos ; null : rien ici. */
export function fringeAt(land, { cmpRest: [, y, z], cmpPart: [ear, tail, head, leg], cmpLow, normal: [nx, ny, nz] }) {
  if (cmpLow[1] > 0.15 || y < land.elbowY * 0.22) return null;
  if (ear > 0.5) {
    const low = 1 - smooth(y, land.eyeY - 0.05, land.eyeY + 0.05);
    return low > 0.1 ? { dense: 0.5 * low, lift: 0.22, long: 0.8, droop: 0.15, roll: 0.5 } : null;
  }
  if (tail > 0.5) {
    // (drapeau sous la queue ; tout au bout, les mèches se rejoignent en pinceau)
    const under = (1 - smooth(ny, -0.6, 0.35)) * smooth(z, land.tailTipZ, land.tailTipZ + TAIL_BRUSH);
    return { dense: 0.7 + 6 * under, lift: mix(0.14, 0.62, under), long: mix(0.42, 1.05, under), droop: 0.08, roll: mix(ROLL.flat, ROLL.fringe, under) };
  }
  if (head > 0.5) {
    const back = 1 - smooth(z, land.headZ - 0.01, land.headZ + 0.04);
    return back > 0.2 ? { dense: 0.9 * back, lift: 0.3, long: 0.9, droop: 0.1, roll: ROLL.flat } : null;
  }
  const trunk = trunkFringe(land, { y, z, nx, ny, nz });
  if (leg < 0.4) return trunk;
  return legFringe(land, { y, ny, nz });
}

/** Le poil d'une race là où une mèche est plantée. */
function breedHairAt(B, land) {
  const plan = dogCardPlan(B);
  const hairAt = dogHairAt(plan, land);
  return (root) => {
    const fringe = fringeAt(land, root);
    const hair = fringe && hairAt(root);
    if (!hair?.len) return null;
    const len = hair.len * fringe.long;
    return { ...fringe, dir: hair.dir, len, width: THREE.MathUtils.clamp(len * WIDTH.ratio, WIDTH.min, WIDTH.max) };
  };
}

/** (le lambeau de l'oreille compte tout entier pour l'oreille chez la race qui le garde : partOfBreed, dogReal.js) */
const earKey = (base, geo) => (geo.attributes.cmpPart === base.attrs.cmpPart ? 'own' : 'flap');

/** Plan des mèches d'un modèle (base), une fois pour ses races aux oreilles d'origine et une fois pour celles aux oreilles modelées. */
function planFor(base, geo, isParted) {
  const key = isParted ? 'parted' : earKey(base, geo);
  base.locks ??= {};
  if (!base.locks[key]) {
    const land = landOf(base.landUniforms);
    const { position, normal, cmpPom, ...shared } = geo.attributes;
    const dir = new THREE.Vector3(0, -0.35, -1).normalize();
    const at = (root) => {
      const fringe = fringeAt(land, root);
      return fringe && { ...SOWN, dir, dense: fringe.dense };
    };
    base.locks[key] = { plan: lockPlan({ attributes: shared, index: geo.index.array, at, count: DOG_LOCKS }), store: new Map() };
  }
  return base.locks[key];
}

/**
 * Mèches d'une race sur son pelage geo (dogReal.js shapeFor), ou null (poil ras, frisé, chiot). isParted : pelage aux pièces
 * modelées. Renvoie { geo : le pelage allongé des sommets des mèches, sans leurs triangles ; wear(geo) : le même avec elles }.
 */
export function dogLocks(base, geo, { B, isParted }) {
  if (!hasDogLocks(B)) return null;
  const { plan, store } = planFor(base, geo, isParted);
  return { geo: growLocks(geo, plan, breedHairAt(B, landOf(base.landUniforms))), wear: (coat) => withLocks(coat, plan, store) };
}
