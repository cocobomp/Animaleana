// Mèches du pelage des chevaux (furCards.js), seulement là où leur poil est long : robe d'hiver des poneys du Nord et des
// poulains (avec leur barbe), fanons. Ailleurs, le poil ras reste au shader (horseCoat.js, horseGrain.js) : quelques
// mèches sur un poil ras se lisaient en écailles. Repère de repos : z vers le nez, y vers le haut. Relevé sur des photos
// de shetlands et d'islandais en hiver : le poil part du dos vers l'arrière et vers le bas, tombe à l'encolure et au
// poitrail, pend sous le ventre et aux ganaches, reste ras au bout du nez et autour des yeux.
import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { FurCards, cardShape, freeCardShapes, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';
import { PART } from './horseCoat.js';
import { wetStamp } from './wetCoat.js';

/** Races au pelage épais l'hiver ; true : jusque sur la face et les oreilles (ailleurs, elles restent au poil ras). */
const SHAGGY = { shetland: true, mini_shetland: true, exmoor: true, islandais: false, falabella: false, fjord: false };
/**
 * Poil d'hiver (m, sur un cheval de la taille du modèle) d'un poney, d'un poulain. Il doit couvrir la peau : plus court,
 * seules des pointes dépassaient de la robe, en mouchetures sombres (d'où aucune mèche l'été, au poil ras).
 */
const FUR = { pony: 0.065, foal: 0.06 };
/** Poil d'hiver d'un croisé dont un seul parent en a un (part de celui de ce parent). */
const HALF_SHAGGY = 0.85;
/** Taille d'un poulain rapportée à celle de l'adulte. */
const FOAL_SIZE = 0.6;
/** Poil d'hiver à partir de cette saison (gfx.winterCoat). */
const WINTER = 0.5;
/** Poils du dedans des oreilles, et du dehors (part de la robe) ; barbe des ganaches (idem) ; fanons d'une race très fournie (m). */
const TUFT = { ear: 0.013, earBack: 0.13, beard: 1.35, feather: 0.085 };
/** Mèches semées : robe épaisse avec ou sans la face (moins de 60 000 triangles), fanons (peu, beaucoup). */
const COUNT = { face: 12200, body: 10400, feather: [2500, 7000] };
/** Grain des brins, clarté au fond du pelage, bande de lumière, relief (FurCards) : plus doux que sur un chien. */
const LOOK = [0.8, 0.88, 0.34, 0.6];
/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m). */
const WIDTH = { ratio: 0.44, min: 0.006, max: 0.026 };
/** Fanons (horseBuild) trop légers pour des mèches. */
const MIN_FEATHER = 0.05;
/** En dessous (m), un brin court de l'atlas. */
const SHORT = 0.022;

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/**
 * Longueurs du poil (dans le repère du modèle : longueur voulue ÷ taille de la race), nombre de mèches d'un cheval, et s'il
 * en a sur la face. breed : sa race (mix : les deux races d'un croisé) ; build : son gabarit (horseBuild) ; scale : sa
 * taille ; winter : poil d'hiver (0 à 1). null : poil ras.
 */
export function horseCardPlan({ breed, mix: races = [breed], build, scale = 1, winter = 0 }) {
  const size = scale * (build.foal ? FOAL_SIZE : 1);
  const ponies = races.filter((id) => id in SHAGGY).length;
  const isPony = ponies > 0;
  const isShaggy = winter >= WINTER && (isPony || !!build.foal);
  const feather = build.feathers ?? 0;
  if (!isShaggy && feather <= MIN_FEATHER) return null;
  const body = isShaggy ? FUR[isPony ? 'pony' : 'foal'] * (isPony && ponies < races.length ? HALF_SHAGGY : 1) : 0;
  const face = isShaggy && races.every((id) => SHAGGY[id] === true);
  let count = Math.round(mix(...COUNT.feather, feather));
  if (isShaggy) count = face ? COUNT.face : COUNT.body;
  return {
    size, count, body, face, ear: TUFT.ear / size, beard: body * TUFT.beard,
    feather: feather > MIN_FEATHER ? (TUFT.feather * Math.sqrt(feather)) / size : 0,
  };
}

/** Oreille : dedans, des poils qui montent vers le bord ; dehors, un poil ras et couché. */
function earHair(hair, plan, { inside, across, out }) {
  const isIn = inside > 0.5;
  hair.dir.set(out * 0.1 + (isIn ? across * 0.35 : 0), 1, 0.1);
  Object.assign(hair, { len: isIn ? plan.ear : plan.body * TUFT.earBack, lift: isIn ? 0.3 : 0.05, spread: 0.2 });
  return true;
}

/** Tête : vers le bout du nez et vers le bas, ras ; barbe des ganaches et du menton. Rien autour de l'œil ni au nez. */
function headHair(hair, plan, land, { hl: [x, y, z], out }) {
  const eyeDist = Math.hypot(Math.abs(x) - land.eye[0], y - land.eye[1], z - land.eye[2]) / land.eye[3];
  const chin = smooth(z, 0.74, 0.8);
  const low = (1 - smooth(y, mix(-0.15, -0.1, chin), mix(-0.07, -0.06, chin))) * (1 - smooth(z, 0.88, 0.95));
  if (eyeDist < 1.35 || (low < 0.3 && (chin > 0.3 || !plan.face))) return false;
  hair.dir.set(out * 0.12, mix(-0.62, -1, low), mix(0.6, 0.05, low));
  const face = plan.body * mix(0.26, 0.42, 1 - smooth(z, 0, 0.35)) * mix(0.45, 1, smooth(eyeDist, 1.35, 2.6));
  Object.assign(hair, { len: mix(face, plan.beard * mix(1, 0.6, chin), low), lift: mix(0.16, 0.3, low), droop: 0.3 * low });
  return true;
}

/** Tronc et encolure : vers l'arrière et de plus en plus vers le bas ; il pend sous le ventre et sous la gorge. */
function trunkHair(hair, plan, land, { z, ny, nz, out }) {
  const under = 1 - smooth(ny, -0.75, 0);
  const neck = smooth(z, land.withersZ - 0.05, land.withersZ + 0.2);
  const chest = neck * smooth(nz, 0.3, 0.8);
  const fall = mix(mix(-0.35, -1, 1 - smooth(ny, -0.1, 0.8)), -1, Math.max(neck * 0.8, chest));
  hair.dir.set(out * 0.05, fall, mix(-0.9, mix(-0.5, -0.05, chest), neck));
  Object.assign(hair, { len: plan.body * (1 + 0.35 * under + 0.15 * neck), lift: 0.24, droop: 0.22 * under });
}

const _down = new THREE.Vector3(0, -1, -0.12);

/** Membre : vers le bas ; ras devant, plus long derrière ; fanons du genou au sabot, qu'ils recouvrent. */
function legHair(hair, plan, land, { y, h, nz, leg, normal }) {
  if (y < land.hoofY * 1.02) return false;
  const behind = 1 - smooth(nz, -0.6, 0.1);
  const low = 1 - smooth(h, 0.24, 0.5);
  const coat = plan.body * mix(0.85, mix(0.3, 0.8, behind), low);
  const feather = plan.feather * low * mix(0.5, 1, behind);
  hair.dir.normalize().lerp(_down, smooth(leg, 0.2, 0.6));
  hair.dir.addScaledVector(normal, 0.2);
  hair.len = mix(hair.len ?? 0, Math.max(coat, feather), smooth(leg, 0.2, 0.6));
  Object.assign(hair, { lift: feather > coat ? 0.36 : 0.16, droop: feather > coat ? 0.3 : 0.1 * behind });
  return hair.len * plan.size > 0.004;
}

/** Numéro de partie et repère propres au point : interpolés entre deux parties, ils n'auraient pas de sens (robe fausse). */
function settlePart(root, land) {
  const [part] = root.hPart;
  const [x, y, z, h] = root.hHL;
  if (part > PART.ear - 1e-3) root.hPart[0] = PART.ear;
  else if (root.hHead[0] > 0.5) {
    root.hPart[0] = PART.head;
    root.hInfo.splice(0, 3, x, y, z);
  } else if (Math.abs(part - Math.round(part)) < 1e-3 && part > PART.head + 0.5) root.hPart[0] = Math.round(part);
  else {
    root.hPart[0] = PART.body;
    root.hInfo.splice(0, 3, h, (root.position[2] > land.middleZ ? 0 : 2) + (root.position[0] >= 0 ? 0 : 1), 0);
  }
  return root.hPart[0];
}

/** Le poil en un point de la peau (furSow.js sowCards), ou null (poil ras). land : repères du modèle. */
export function horseHairAt(plan, land) {
  const hair = { dir: new THREE.Vector3() };
  const normal = new THREE.Vector3();
  return (root) => {
    const [x, y, z] = root.position;
    const part = settlePart(root, land);
    normal.fromArray(root.normal);
    const p = { y, z, out: Math.sign(x), ny: normal.y, nz: normal.z, h: root.hHL[3], leg: root.hLeg[0], hl: root.hHL, normal };
    Object.assign(hair, { len: 0, droop: 0, spread: 0.3 });
    let isHairy = true;
    if (p.leg <= 0.05 && !(plan.body > 0)) return null;
    if (part === PART.ear) isHairy = plan.face && earHair(hair, plan, { inside: root.hInfo[2], across: root.hInfo[1] * Math.sign(x), out: p.out });
    else if (part === PART.head) isHairy = headHair(hair, plan, land, p);
    else {
      trunkHair(hair, plan, land, p);
      if (p.leg > 0.05) isHairy = legHair(hair, plan, land, p);
    }
    if (!isHairy || !(hair.len > 0)) return null;
    const real = hair.len * plan.size;
    hair.width = Math.min(WIDTH.max, Math.max(WIDTH.min, real * WIDTH.ratio)) / plan.size;
    hair.kind = real < SHORT ? CARD_KIND.short : CARD_KIND.long;
    return hair;
  };
}

/** La robe telle qu'elle est à la pointe des mèches : sans l'ombre du fond. */
const plain = (uniforms) => {
  uniforms.hUnder = { value: 0 };
};

/** Repères du modèle tirés de sa forme (horseReal.js, shapeFor). */
const landmarks = (S, withersZ) => ({ eye: S.eyeHL, hoofY: S.hoofY, withersZ, middleZ: (S.hooves[0][1] + S.hooves[2][1]) / 2 });

/**
 * Mèches d'un cheval, ou null (appareil trop lent). S : sa forme (horseReal.js), où les mèches restent gardées ; B : son
 * gabarit ; breed (mix : ses deux races), scale : sa race et sa taille ; withersZ : place du garrot ; le reste : voir FurCards.
 */
export function makeHorseCards({ B, S, breed, mix: races, scale, withersZ, coat, ...rest }) {
  if (!hasFurCards()) return null;
  const winter = gfx.winterCoat.value;
  const plan = horseCardPlan({ breed, mix: races, build: B, scale, winter });
  if (!plan) return null;
  S.cards ??= new Map();
  const shape = cardShape(S.cards, `${races ?? breed}|${winter}`, { geo: S.coatGeo, count: plan.count, seed: 23, at: horseHairAt(plan, landmarks(S, withersZ)) });
  const u = coat.userData.horseUniforms;
  const state = () => `${[u.hDirt, u.hLegMud, u.hLegWet, u.hSweat].map((x) => x.value.toFixed(2)).join('|')}|${wetStamp(u)}`;
  const cards = shape && new FurCards({ shape, coat, look: LOOK, plain, watch: state, ...rest });
  // (robe épaisse : le fond du pelage passe à l'ombre des mèches)
  u.hUnder.value = cards && plan.body > 0 ? 1 : 0;
  return cards;
}

/** Libère les mèches gardées d'une forme. */
export const freeHorseCards = (S) => freeCardShapes(S.cards);
