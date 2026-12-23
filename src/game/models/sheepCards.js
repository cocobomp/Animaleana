// Laine et poil des moutons en mèches (furCards.js), dans les gros plans des soins : longueur, sens et genre en chaque
// point de la peau, selon la race. Repère de repos du mouton : z vers le nez, y vers le haut. Relevé sur des photos :
// l'islandais porte de longues mèches ondulées qui tombent de part et d'autre du dos ; le nez noir est couvert de boucles,
// du front aux sabots ; la toison du mérinos, serrée, se dresse et gagne le front ; la face et le bas des pattes sont ras.
import * as THREE from 'three';

import { breedKey, breedRow } from '../../sim/crossBreed.js';
import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';
import { cardShears, fleeceShape, wearFleece } from './sheepFleeceCards.js';
import { wetStamp } from './wetCoat.js';

/** Mèches semées sur un mouton. */
const COUNT = 11000;
/** Largeur d'une mèche (m) : bornes. */
const WIDTH = { min: 0.006, max: 0.03 };
/** Attributs lus par le programme de sommets des mèches (sheepCoat.js, WOOL_CARDS). */
const KEEP = ['woolMove'];
/**
 * Toison de chaque race (m, mouton de taille 1) : body le dos et les flancs, low le bas des flancs, neck l'encolure, cap le
 * front, cheek les joues, leg les pattes (0 : poil ras) ; lift : elle se dresse ; droop : elle retombe ; spread : désordre
 * (rad) ; ratio : largeur d'une mèche sur sa longueur ; curl : longueur d'un tour de boucle (m) ; wavy : part des mèches
 * ondulées plutôt que frisées.
 */
const FLEECE = {
  merinos: { body: 0.034, low: 0.036, neck: 0.042, cap: 0.034, cheek: 0.028, leg: 0.028, lift: 1.5, droop: 0.25, spread: 1.4, ratio: 0.7, curl: 0.017, wavy: 0 },
  merinos_australien: { body: 0.036, low: 0.038, neck: 0.046, cap: 0.034, cheek: 0.028, leg: 0.03, lift: 1.5, droop: 0.25, spread: 1.4, ratio: 0.7, curl: 0.017, wavy: 0 },
  suffolk: { body: 0.03, low: 0.032, neck: 0.034, cap: 0, cheek: 0, leg: 0, lift: 1.3, droop: 0.25, spread: 1.2, ratio: 0.7, curl: 0.017, wavy: 0 },
  cheviot: { body: 0.032, low: 0.034, neck: 0.044, cap: 0, cheek: 0, leg: 0, lift: 1.3, droop: 0.25, spread: 1.2, ratio: 0.7, curl: 0.018, wavy: 0 },
  ouessant: { body: 0.07, low: 0.085, neck: 0.075, cap: 0, cheek: 0, leg: 0, lift: 0.8, droop: 0.4, spread: 0.5, ratio: 0.28, curl: 0.034, wavy: 0.5 },
  nez_noir: { body: 0.08, low: 0.095, neck: 0.085, cap: 0.06, cheek: 0.06, leg: 0.06, lift: 0.8, droop: 0.4, spread: 0.5, ratio: 0.27, curl: 0.027, wavy: 0 },
  islandais_mouton: { body: 0.13, low: 0.17, neck: 0.12, cap: 0, cheek: 0, leg: 0, lift: 0.5, droop: 0.5, spread: 0.35, ratio: 0.17, curl: 0.042, wavy: 0.35 },
};
/** Agneau : laine courte et frisée (part de la longueur de l'adulte, au plus m) ; le jeune est à mi-chemin. */
const LAMB = { share: 0.55, max: 0.029, lift: 1.1 };
/** Poil ras de la face, des oreilles et des pattes (m). */
const HAIR = { face: 0.013, ear: 0.015, leg: 0.017 };
/** Mèches en plus sur la laine de la tête et des pattes, en moins sur le poil ras (part de la surface couverte). */
const DENSE = { head: 1.8, leg: 1.4, short: 0.5 };
/** Pattes d'un croisé : laineuses à partir de cette longueur (m). */
const WOOLLY_LEG = 0.02;
/** Épaisseur de la laine en mèches au-dessus de la peau (part de sa longueur, dressée tout droit). */
const THICK = 0.45;
/** Pas de poil à moins de tant de rayons du centre de l'œil, ni dans les derniers centimètres du nez. */
const BARE = { eye: 2.1, nose: 0.02 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Laine du front et des joues d'un croisé : celle du parent dont il a la tête ; pattes : laineuses ou rases, pas à demi. */
function settleWool(plan, { cross: { mix: races, genes } }) {
  const head = FLEECE[races[genes.head >= 0.5 ? 1 : 0]] ?? FLEECE.merinos;
  Object.assign(plan, { cap: head.cap, cheek: head.cheek, leg: plan.leg < WOOLLY_LEG ? 0 : plan.leg });
}

/** Longueurs de la laine (m) d'un gabarit (sheepBuild). */
export function sheepCardPlan(B) {
  const plan = { ...breedRow(FLEECE, B, { rest: FLEECE.merinos }) };
  if (B.cross) settleWool(plan, B);
  if (B.stage === 'adult') return plan;
  const k = B.stage === 'baby' ? 1 : 0.5;
  for (const zone of ['body', 'low', 'neck', 'cap', 'cheek', 'leg']) plan[zone] = mix(plan[zone], Math.min(LAMB.max, plan[zone] * LAMB.share), k);
  plan.lift = mix(plan.lift, LAMB.lift, k);
  return plan;
}

/** Hasard fixe d'un point de la peau (0 à 1). */
const chance = (x, y, z) => {
  const s = Math.sin(x * 1271.7 + y * 3111.3 + z * 743.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Laine du tronc et de l'encolure : elle tombe de part et d'autre du dos. */
function fleeceHair(hair, plan, land, { y, z, out }) {
  const high = (y - land.bellyY) / (land.topY - land.bellyY);
  const neck = smooth(z, land.shZ - 0.02, land.shZ + 0.1);
  hair.dir.set(out * 0.35, -1, -0.22);
  hair.len = mix(mix(plan.low, plan.body, smooth(high, 0.05, 0.6)), plan.neck, neck);
}

/** Tête : laine du front et des joues, sinon poil ras. false : nu (œil, nez). */
function headHair(hair, plan, land, p) {
  const { x, y, z, out, ear } = p;
  const eyeAway = Math.hypot(Math.abs(x) - land.eyeX, y - land.eyeY, z - land.eyeZ) / land.eyeR;
  if (z > land.noseZ - BARE.nose || (ear < 0.3 && eyeAway < BARE.eye)) return false;
  if (ear > 0.3) {
    hair.dir.set(out, -0.25, -0.1);
    shortHair(hair, HAIR.ear);
    return true;
  }
  const wool = Math.min(headWool(plan, land, p, eyeAway), overEye(land, p));
  hair.dir.set(out * 0.4, -1, z > land.eyeZ - 0.06 ? 0.6 : -0.3);
  if (wool > 0.012) Object.assign(hair, { len: wool, dense: DENSE.head });
  else shortHair(hair, HAIR.face);
  return true;
}

/** La laine du front s'arrête au-dessus de l'œil (m). */
function overEye(land, { x, y, z }) {
  const isAbove = Math.abs(x) > 0.02 && y > land.eyeY && z > land.eyeZ - 0.05;
  return isAbove ? Math.max(0.014, y - land.eyeY - 0.006) : Infinity;
}

/** Longueur de la laine (m) en un point de la tête (mêmes limites que sa couleur : sheepCoat.js, COLOR_F). */
function headWool(plan, land, { x, y, z }, eyeAway) {
  const [back, under] = [land.eyeZ - z, land.eyeY - y];
  // (nuque ; gorge, un peu plus courte)
  const nape = Math.max(smooth(back + 0.35 * under, 0.06, 0.08), 0.65 * smooth(0.75 * back + under - 0.063, 0.01, 0.03)) * plan.neck;
  if (land.isBlackKneed) {
    const isBlack = 0.25 * under - back - Math.max(0, under - 0.1) > 0.035 || eyeAway < 2.7;
    return isBlack ? 0 : Math.max(nape, y > land.eyeY ? plan.cap : plan.cheek);
  }
  const top = smooth(y, land.eyeY + 0.01, land.eyeY + 0.03) * (1 - smooth(z, land.eyeZ + 0.01, land.eyeZ + 0.045)) * (1 - 0.3 * smooth(Math.abs(x), 0.03, 0.06));
  const cheek = smooth(back, 0.02, 0.05);
  return Math.max(nape, top * plan.cap, cheek * plan.cheek);
}

/** Bas des pattes : poil ras, ou laine jusqu'aux sabots (nez noir), courte sur les genoux et les pieds noirs. */
function legHair(hair, plan, land, { y, z }) {
  const knee = z > land.midZ ? land.kneeY : land.hockY;
  hair.dir.set(0, -1, -0.12);
  const wool = land.isBlackKneed
    ? plan.leg * mix(0.35, 1, smooth(Math.abs(y - knee), 0.03, 0.06)) * mix(0.4, 1, smooth(y, land.footY * 0.8, land.footY * 1.4))
    : plan.leg * smooth(y, knee, knee + 0.07);
  if (wool > 0.012) Object.assign(hair, { len: wool, dense: DENSE.leg });
  else shortHair(hair, HAIR.leg);
}

function shortHair(hair, len) {
  Object.assign(hair, { len, lift: 0.14, droop: 0, spread: 0.25, dense: DENSE.short, kind: CARD_KIND.short, isShort: true });
}

/**
 * Le poil en un point de la peau (furSow.js sowCards), ou null. land : repères du gabarit (woolLand). Écrit dans l'attribut
 * woolMove du point le nombre de tours de la mèche (sheepFleeceCards.js ; 0 : poil ras).
 */
export function sheepHairAt(plan, land) {
  const hair = { dir: new THREE.Vector3() };
  return ({ position: [x, y, z], normal, sheepMask: [, head, leg, hoof], sheepEar: [ear], woolMove }) => {
    if (hoof > 0.3) return null;
    const p = { x, y, z, ear, out: x < 0 ? -1 : 1 };
    const isWavy = chance(x, y, z) < plan.wavy;
    Object.assign(hair, { lift: plan.lift, droop: plan.droop, spread: plan.spread, dense: 1, kind: isWavy ? CARD_KIND.long : CARD_KIND.wool, isShort: false });
    if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else if (leg > 0.5) legHair(hair, plan, land, p);
    else fleeceHair(hair, plan, land, p);
    // (sous le ventre, elle pend)
    if (!hair.isShort) hair.lift = Math.max(hair.lift, smooth(-normal[1], 0.3, 0.9));
    woolMove[3] = hair.isShort ? 0 : hair.len / plan.curl;
    hair.width = Math.min(WIDTH.max, Math.max(WIDTH.min, hair.len * (hair.isShort ? 0.45 : plan.ratio)));
    return hair;
  };
}

/** Repères du gabarit S (sheepReal.js measureSheep) dont les mèches ont besoin. */
const woolLand = ({ bellyY, topY, hipZ, shZ, eyeL, noseZ, kneeY: [kneeY, hockY, footY] }, B) => ({
  bellyY, topY, hipZ, shZ, noseZ, kneeY, hockY, footY, midZ: (hipZ + shZ) / 2, eyeX: eyeL.c.x, eyeY: eyeL.c.y, eyeZ: eyeL.c.z, eyeR: eyeL.r, isBlackKneed: !!B.knees,
});

/** La robe sans les creux peints entre ses boucles (sheepCoat.js, sTuft.z). */
const plain = (uniforms) => {
  uniforms.sTuft = { value: uniforms.sTuft.value.clone().setZ(0) };
};

/**
 * Mèches d'un mouton, ou null (appareil trop lent). prim : son GLB (realSheepBase) ; shape : son gabarit, qui les garde ;
 * uniforms : ceux de sa robe ; bare : { value } sa toison (0 pleine, 1 tondue) ; le reste : voir FurCards. shears() : la
 * tondeuse qui coupe ces mèches (cardShears) ; thick : leur épaisseur sur la peau (m).
 */
export function makeSheepCards({ B, prim, shape: S, uniforms, bare, ...rest }) {
  if (!hasFurCards()) return null;
  S.cards ??= new Map();
  const plan = sheepCardPlan(B);
  const at = sheepHairAt(plan, woolLand(S.measure, B));
  const shape = cardShape(S.cards, `${breedKey(B)}|${B.stage}`, { geo: fleeceShape(prim, S, B), count: COUNT, seed: 23, keep: KEEP, at });
  if (!shape) return null;
  const cards = new FurCards({ shape, plain, look: [1, 0.72, 0.12, 0.7], watch: () => `${uniforms.sState.value.x.toFixed(2)}|${wetStamp(uniforms)}`, ...rest });
  cards.thick = plan.body * plan.lift * THICK;
  cards.shears = () => cardShears(cards, fleeceShape(prim, S, B).attributes.position);
  return wearFleece(cards, { bare, long: plan.body });
}
