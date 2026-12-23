// Mèches du pelage des chats (furCards.js) : longueur, sens et genre du poil en chaque point de la peau, selon la race.
// Repère de repos du chat : z vers le nez, y vers le haut. Relevé sur des photos de british et de maine coon : le poil
// part du nez vers la nuque et vers les joues, du dos vers l'arrière et un peu vers le bas, tombe au poitrail, descend le
// long des pattes, coule vers le bout de la queue. Ras sur la face et les pattes, il s'allonge aux joues et au poitrail ;
// de longs poils clairs sortent du bord intérieur des oreilles.
import * as THREE from 'three';

import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';

/** Mèches semées sur un chat à poil court ; à poil long, plus grandes, il en faut un peu moins. */
const COUNT = { short: 14000, long: 13000 };
/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m). */
const WIDTH = { ratio: 0.27, min: 0.002, max: 0.0043 };
/** Mèches qui roulent sur le côté (le poil du chat est lisse et couché : peu). */
const LOOSE = 0.08;
/** Grain des brins, clarté au fond du pelage, bande de lumière, relief (furCards.js, LOOK) : un poil fin et doux ; ras (siamois, abyssin), lisse et brillant ; en peluche (british), uni comme du velours. */
const LOOK = { soft: [0.65, 0.82, 0.45, 0.3], sleek: [0.42, 0.9, 0.75, 0.18], plush: [0.45, 0.9, 0.35, 0.2] };
/** Part de la couleur que la mèche prend à la peau où elle passe (furTint.js) : rayures fines mais finies en poils. */
const SKIN_FLOW = 0.8;
/** Attributs du pelage lus par son programme de sommets (catCoat.js, PUSH_V). */
const KEEP = ['cmpRest', 'cmpPart', 'cmpCollar'];
/** Au-delà de cette longueur (m), le poil est peint en longues mèches ondulées. */
const LONG_LOCK = 0.024;
/** Coupe du salon : part du poil gardée, au moins et au plus. */
const TRIM = { min: 0.2, max: 1.3 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

const lookOf = (plush, isSleek) => {
  if (plush > 0) return 'plush';
  return isSleek ? 'sleek' : 'soft';
};

/** Longueurs du poil (m) d'une race (gabarit catBuild), chat de taille 1 ; null : peau nue (sphynx). */
export function catCardPlan(B) {
  if (B.hairless) return null;
  const plush = B.plush ?? 0;
  const long = plush > 0 ? 0 : smooth(B.fur, 0.003, 0.012);
  const rich = long * smooth(B.fur, 0.01, 0.022);
  const isSleek = B.fur < 0;
  const body = mix(isSleek ? 0.0095 : mix(0.0165, 0.012, plush), 0.031 + 0.009 * rich, long);
  return {
    long, plush,
    body,
    chest: mix(body * 1.25, 0.036 + 0.4 * B.ruff, long),
    cheek: mix(isSleek ? 0.0075 : 0.011, 0.026 + 0.35 * B.ruff, long),
    breech: mix(body * 1.15, 0.05, long * Math.min(1, 0.4 + B.breeches)),
    tail: mix(isSleek ? 0.0105 : 0.0165, 0.048 + 0.01 * B.tailFur, long),
    leg: mix(isSleek ? 0.0075 : 0.0095, 0.014, long),
    toe: long * clamp(B.fur / 0.012, 0, 1) * 0.012,
    ear: Math.max(0.017 * (isSleek ? 0.75 : 1), 0.031 * Math.max(long, B.furnish)),
    tuft: 0.026 * B.tufts,
    lift: mix(isSleek ? 0.18 : 0.26, 0.4, long) + 0.85 * plush,
    kind: B.curly ? CARD_KIND.wool : CARD_KIND.short,
    look: LOOK[lookOf(plush, isSleek && !B.curly)],
    isFolded: B.ears === 'fold',
    isStub: !!B.stub,
  };
}

/** Repères de repos lus par le semis (catReal.js) : land du modèle, base (os) et bout de l'oreille gauche. */
export const catCardLand = (land, earBase, earTip) => ({ ...land, earY: earBase.y, tipX: Math.abs(earTip.x - land.midX), tipY: earTip.y });

/** Bord extérieur de l'oreille, et pied de son bord intérieur (en écarts du bout au milieu du crâne). */
const EAR_EDGE = { outer: 1.11, inner: 0.62 };

/** Oreille : ras et couché vers la pointe au dos ; dedans, longs poils clairs du bord intérieur ; pinceau à la pointe. */
function earHair(hair, plan, land, { x, y, out, isInner }) {
  const up = clamp((y - land.earY) / (land.tipY - land.earY), 0, 1);
  if (plan.tuft > 0.004 && up > 0.93) {
    hair.dir.set(out * 0.35, 1, -0.15);
    return Object.assign(hair, { len: plan.tuft, lift: 0.1, spread: 0.22, width: plan.tuft * 0.12 });
  }
  if (!isInner) {
    hair.dir.set(out * 0.1, plan.isFolded ? -1 : 1, plan.isFolded ? 0.5 : -0.2);
    return Object.assign(hair, { len: mix(0.0075, 0.0055, up), lift: 0.12, spread: 0.2 });
  }
  // (conque : les poils partent du bord intérieur ; nue au bord extérieur et vers la pointe)
  const edge = land.tipX * mix(EAR_EDGE.inner, 1, smooth(up, 0.3, 1));
  const across = clamp((Math.abs(x - land.midX) - edge) / (land.tipX * EAR_EDGE.outer - edge), 0, 1);
  if (across > 0.75 || up > 0.88) return null;
  hair.dir.set(out * mix(0.9, 0.2, across), mix(0.7, 1, across), 0.35);
  return Object.assign(hair, { len: plan.ear * mix(1, 0.5, up) * mix(1, 0.6, across), lift: 0.7, spread: 0.4, width: plan.ear * 0.1 });
}

/** Queue : vers le bout, en panache chez les poils longs ; pompon du bobtail : dressé tout autour. */
function tailHair(hair, plan, normal) {
  if (plan.isStub) {
    hair.dir.set(normal[0], normal[1] - 0.5, normal[2] - 0.8);
    return Object.assign(hair, { len: 0.021, lift: 1.7, spread: 1.2 });
  }
  hair.dir.set(0, -0.12, -1);
  return Object.assign(hair, { len: plan.tail, lift: mix(0.42, 0.75, plan.long), droop: 0.3 * plan.long });
}

/** Bouche (repère du nez, en demi-écarts des yeux) : la fente et la truffe restent nues. */
function isBareFace(X, Y, Z) {
  if (Math.hypot(X / 0.42, (Y + 0.04) / 0.34, (Z + 0.2) / 0.5) < 1) return true;
  if (Z < -1.05 || X > 0.72) return false;
  const lip = -0.41 - 0.17 * Math.sin(Math.min(X / 0.42, 1) * Math.PI / 2) + 0.12 * smooth(X, 0.42, 0.8);
  return Math.abs(Y - lip) < 0.075;
}

/** Tête : du nez vers la nuque et les joues, ras sur la face, plus long aux joues. Rien sur l'œil, la truffe, la bouche. */
function headHair(hair, plan, land, { x, y, z, out }) {
  const u = land.eyeX;
  const X = Math.abs(x - land.midX) / u;
  const Y = (y - land.nose.y) / u;
  const Z = (z - land.nose.z) / u;
  if (isBareFace(X, Y, Z)) return null;
  const eye = [X - 1, (y - land.eyeY) / u, (z - land.eyeZ) / u];
  const eyeDist = (Math.hypot(...eye) * u) / land.eyeR;
  if (eyeDist < 1.14) return null;
  const front = smooth(Z, -2.3, -0.7);
  const low = 1 - smooth(Y, -0.5, 0.5);
  const chin = (1 - smooth(Y, -0.95, -0.55)) * (1 - smooth(X, 0.3, 1));
  hair.dir.set(out * mix(0.35, 1, front * low), mix(0.45, -0.35, low), -1);
  hair.dir.lerp(_down, chin * 0.7);
  // (autour de l'œil, le poil s'en écarte)
  const ring = 1 - smooth(eyeDist, 1.2, 2);
  hair.dir.normalize().addScaledVector(_away.set(out * eye[0], eye[1], eye[2]).normalize(), ring * 1.2);
  const cheek = low * smooth(X, 0.9, 1.9) * (1 - front) + (1 - front) * chin * 0.6;
  const nape = 1 - smooth(Z, -4.4, -3);
  const face = mix(0.0066, 0.004, front) * (1 - 0.3 * ring);
  // (gorge : la peau s'y étire quand la tête se lève, il y faut plus de mèches)
  const throat = low * (1 - smooth(Z, -3, -1.9));
  // (poil long : tout l'arrière de la tête s'allonge et se fond dans la collerette, comme chez le persan)
  const mane = plan.long * (1 - smooth(Z, -3.4, -1.7)) * smooth(X, 0.5, 1.5);
  const side = mix(mix(face, plan.cheek * 0.55, mane), plan.cheek, clamp(cheek, 0, 1));
  // (et le bas de la joue retombe sur la collerette : il en cache les racines)
  const jowl = plan.long * (1 - smooth(Y, -1.5, -0.7)) * smooth(X, 0.4, 1.2) * (1 - throat);
  hair.dir.normalize().lerp(_down, jowl * 0.6);
  const len = mix(mix(mix(side, plan.body * 0.8, nape * (1 - low)), plan.chest * 0.6, throat), plan.cheek * 0.8, jowl);
  const lift = mix(mix(0.26, plan.lift * 0.7, clamp(cheek + nape + mane, 0, 1)), 0.2 + 0.5 * plan.plush, throat);
  return Object.assign(hair, { len, lift, spread: 0.16, dense: 1.3 + throat });
}

const _down = new THREE.Vector3(0, -1, -0.35);
const _away = new THREE.Vector3();
const _leg = new THREE.Vector3();

/** Tronc et cou : vers l'arrière, un peu vers le bas sur les flancs ; au poitrail et à la gorge, vers le bas. */
function trunkHair(hair, plan, land, { y, z, out, nz, ny }) {
  const u = (z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (y - land.bellyY) / (land.topY - land.bellyY);
  const chest = smooth(u, 0.75, 1.05) * (1 - smooth(h, 0.55, 1.05));
  const front = smooth(u, 0.7, 1) * Math.max(smooth(nz, 0.1, 0.7), smooth(-ny, 0.1, 0.7));
  const under = 1 - smooth(h, 0, 0.3);
  const rump = 1 - smooth(u, -0.35, 0.02);
  hair.dir.set(out * 0.06, mix(-0.1, -0.6, 1 - smooth(h, 0.35, 0.95)), -1);
  hair.dir.normalize().lerp(_down, clamp(Math.max(front, rump * 0.75), 0, 1));
  const len = mix(mix(plan.body, plan.breech, Math.max(under * 0.6, rump)), plan.chest, chest);
  // (sous la gorge, plus court et plus couché : dressé, il faisait une fraise de fils sous le menton du persan)
  const throat = smooth(u, 1.05, 1.25) * front;
  return Object.assign(hair, { len: len * (1 - 0.25 * throat), lift: plan.lift * (1 - 0.65 * throat * plan.long), droop: (0.12 + 0.2 * plan.long) * Math.max(under, chest), dense: 1 + 0.8 * throat });
}

/** Patte : vers le bas ; ras devant et au pied, culottes derrière la cuisse ; touffes entre les doigts des poils longs. */
function legHair(hair, plan, land, { y, z, nz, leg }) {
  // (le haut du poitrail est porté par les pattes avant : il garde son poil long)
  const bust = smooth(z, land.shZ + 0.01, land.shZ + 0.035) * smooth(y, land.elbowY, land.elbowY + 0.03);
  const share = smooth(leg, 0.2, 0.65) * (1 - bust);
  const low = 1 - smooth(y, land.elbowY * 0.45, land.elbowY * 1.15);
  const isHind = z < (land.hipZ + land.shZ) / 2;
  const behind = (1 - smooth(nz, -0.75, -0.1)) * (isHind ? 1 : 0.55);
  const own = mix(mix(plan.body * 0.85, plan.leg, low), mix(plan.breech, plan.leg * 1.35, low * (1 - 0.35 * plan.long)), behind);
  hair.dir.lerp(_leg.set(0, -1, y < 0.03 ? 0.5 : -0.25), share);
  hair.len = mix(hair.len, own, share);
  hair.lift = mix(hair.lift, mix(plan.lift * 0.8, 0.26 + plan.plush * 0.4, low), share);
  hair.droop *= 1 - share;
  if (y < 0.022) hair.len = plan.toe > 0.004 && nz > -0.2 && y < 0.011 ? plan.toe : Math.min(hair.len, 0.0068);
  return hair;
}

/** Zone de la coupe du salon où tombe un point de la peau : tronc, collerette, pattes ou queue. */
function trimAt(trim, land, { z, leg, tail, head }) {
  if (tail > 0.5) return trim.tail;
  if (leg > 0.5) return trim.leg;
  return head > 0.5 || z > land.shZ ? trim.ruff : trim.trunk;
}

const WHOLE = { trunk: 1, ruff: 1, leg: 1, tail: 1 };

/** Part du poil gardée par une coupe (catReal.js setCut : poussées du tronc, de la collerette, des pattes, de la queue). */
export function catTrim(cut, fur) {
  const [trunk, ruff, leg, tail] = cut.map((push) => clamp(1 + push / fur, TRIM.min, TRIM.max));
  return { trunk, ruff, leg, tail };
}

/**
 * Le poil en un point de la peau (furSow.js sowCards : cmpPart = oreille, queue, tête, patte ; restNormal : la normale du
 * modèle d'origine), ou null. land : catCardLand ; trim : catTrim.
 */
export function catHairAt(plan, land, { trim = WHOLE } = {}) {
  const hair = { dir: new THREE.Vector3() };
  return ({ cmpRest: [x, y, z], cmpPart: [ear, tail, head, leg], normal, restNormal }) => {
    // (coussinets)
    if (y < 0.007 && normal[1] < -0.4) return null;
    const out = Math.sign(x - land.midX) || 1;
    // (dedans de l'oreille : la conque regarde devant et dehors)
    const isInner = ear > 0.35 && restNormal[2] > 0.3 && restNormal[0] * out > 0.2;
    const p = { x, y, z, out, ny: normal[1], nz: normal[2], leg, tail, head, isInner };
    Object.assign(hair, { spread: 0.14, droop: 0, kind: plan.kind, width: 0, dense: 1, loose: LOOSE });
    let grown;
    if (ear > 0.5 || isInner) grown = earHair(hair, plan, land, p);
    else if (tail > 0.5) grown = tailHair(hair, plan, normal);
    else if (head > 0.5) grown = headHair(hair, plan, land, p);
    else {
      grown = trunkHair(hair, plan, land, p);
      if (leg > 0.05) legHair(hair, plan, land, p);
    }
    if (!grown) return null;
    hair.len *= trimAt(trim, land, p);
    hair.width = clamp(hair.width || hair.len * WIDTH.ratio, WIDTH.min, WIDTH.max);
    if (hair.kind === CARD_KIND.short && hair.len > LONG_LOCK) hair.kind = CARD_KIND.long;
    return hair;
  };
}

/** La robe sans ses poils peints (catCoat.js, cPlain) : chaque mèche prend la teinte de l'endroit. */
const plain = (uniforms) => {
  uniforms.cPlain = { value: 1 };
};

/** Le pelage à semer : celui de la race et la normale du modèle d'origine. */
function sownCoat(coatGeo, restNormal) {
  const geo = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(coatGeo.attributes)) geo.setAttribute(name, attr);
  geo.setAttribute('restNormal', new THREE.BufferAttribute(restNormal, 3));
  return geo.setIndex(coatGeo.index);
}

/**
 * Mèches d'un chat, ou null (peau nue, appareil trop lent). store : les mèches gardées avec la race ; geo : son pelage ;
 * restNormal : normales du modèle d'origine ; uniforms : ceux de sa robe ; land, trim : voir catHairAt ; le reste : voir
 * FurCards.
 */
export function makeCatCards({ B, store, geo, restNormal, uniforms, land, trim = WHOLE, ...rest }) {
  const plan = hasFurCards() ? catCardPlan(B) : null;
  if (!plan) return null;
  const key = Object.values(trim).map((x) => x.toFixed(2)).join('|');
  const count = Math.round(mix(COUNT.short, COUNT.long, plan.long));
  const shape = cardShape(store, key, { geo: sownCoat(geo, restNormal), count, seed: 23, keep: KEEP, isFitted: true, flow: SKIN_FLOW, at: catHairAt(plan, land, { trim }) });
  return shape && new FurCards({ shape, plain, look: plan.look, watch: () => uniforms.cWet.value.toFixed(2), ...rest });
}
