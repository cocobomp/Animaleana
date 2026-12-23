// Mèches du pelage des lapins (furCards.js) : longueur, sens et genre du poil en chaque point de la peau, selon la race.
// Repère de repos du lapin : z vers le nez, y vers le haut. Relevé sur des photos (nain, bélier, tête de lion, angora) :
// le poil part du nez, passe entre les oreilles, file le long du dos et retombe sur les flancs jusqu'au sol ; ras sur le
// nez et les pattes, gonflé aux joues et au fanon ; les oreilles sont un velours couché de la base vers le bout.
import * as THREE from 'three';

import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';
import { fbm } from './petReal.js';
import { PLAIN, rabbitLockCoat } from './rabbitCoat.js';
import { lopEarFlow } from './rabbitEars.js';

/** Mèches semées sur un lapin. */
const COUNT = 14000;
/** Largeurs extrêmes d'une mèche (m). */
const WIDTH = { min: 0.0021, max: 0.01 };
/**
 * Poil ordinaire (furSow.js ; ratio : largeur de la mèche rapportée à sa longueur) : un seul brin de touffe par mèche,
 * presque toutes de la même clarté et bien à plat. Fines, un poil de lapin se voit brin à brin.
 */
const FINE = { kind: CARD_KIND.short, slice: 0.34, tone: 0.45, roll: 0.6, ratio: 0.19, base: 1, deep: null };
/** Poil long (laine, crinière) : une touffe souple de brins fins par mèche. */
const WISP = { kind: CARD_KIND.long, slice: 0.45, tone: 0.4, ratio: 0.11, base: 0.3 };
/** Laine de l'angora : la même, sans une mèche plus claire que l'autre ni ombre au pied : un nuage. */
const WOOL = { ...WISP, tone: 0.12, ratio: 0.13, deep: 0.2 };
/** Velours du rex : ras, dressé et serré. */
const PLUSH = { ...FINE, slice: 0.5, tone: 0.2, ratio: 0.3, deep: 0.1 };
/** Finesse des ondulations du poil (par mètre) : des touffes de deux à trois centimètres. */
const WAVE = 42;
/** Poil au pied d'une oreille tombante (m). */
const LOP_CROWN = 0.015;
/** Attributs du pelage lus par son programme de sommets (rabbitCoat.js, PUSH_V). */
const KEEP = ['cmpRest', 'cmpPart'];
/** Grain des brins, clarté au fond du pelage, bande de lumière, relief : un poil doux, et une laine en nuage. */
const LOOK = { hair: [0.7, 0.72, 0.26, 0.4], soft: [0.5, 0.75, 0.1, 0.2] };
/** Distances à l'œil (en rayons du globe) : peau nue en deçà de la première, poil de la face au-delà de la seconde. */
const EYE = { bare: 1.2, full: 2.6 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
/** 1 en deçà de a, 0 au-delà de b, en douceur. */
const fall = (x, a, b) => 1 - smooth(x, a, b);

/** Longueurs du poil (m) d'une race (gabarit rabbitBuild), lapin de taille 1. */
export function rabbitCardPlan(B) {
  const wool = smooth(B.fur ?? 0, 0.008, 0.024);
  const mane = smooth(B.mane ?? 0, 0.004, 0.022);
  const plan = {
    body: mix(0.0175, 0.043, wool), chest: mix(0.022, 0.046, wool), cheek: mix(0.016, 0.04, wool), crown: mix(0.012, 0.032, wool),
    face: 0.0072, ear: 0.0075, rim: mix(0.0085, 0.013, wool), tip: 0.034 * (B.tassels ?? 0), tail: mix(0.022, 0.05, wool),
    leg: mix(0.0145, 0.036, wool), foot: mix(0.0085, 0.013, wool), belly: mix(0.032, 0.042, wool), mane: 0.052 * mane, skirt: 0.036 * mane,
    lift: mix(0.24, 0.9, wool), spread: mix(0.18, 0.4, wool), wave: mix(0.25, 1, wool), wool, style: FINE,
  };
  if (wool > 0.5) plan.style = WOOL;
  if (B.velvet > 0) Object.assign(plan, { velvet: true, body: 0.0076, chest: 0.0082, cheek: 0.0072, crown: 0.007, leg: 0.0072, foot: 0.006, belly: 0.014, ear: 0.006, lift: 0.9, spread: 0.5, style: PLUSH });
  if (B.kit) for (const k of ['body', 'chest', 'cheek', 'crown', 'leg', 'tail', 'belly']) plan[k] *= 0.85;
  return plan;
}

/** Oreille : un velours couché de la base vers le bout ; une frange au bord, un duvet ras dans le creux rosé. */
function earHair(hair, plan, land, p) {
  const t = land.earAt(p);
  const facing = p.nx * land.earIn.x * p.out + p.ny * land.earIn.y + p.nz * land.earIn.z;
  const rim = smooth(facing, -0.3, 0.1);
  const inside = smooth(facing, 0.3, 0.7);
  if (land.isLop) lopEarFlow(t, p.out, hair.dir);
  else hair.dir.copy(p.out > 0 ? land.earAxisL : land.earAxisR);
  Object.assign(hair, { len: mix(mix(plan.ear, plan.rim, rim), 0.0058, inside), lift: mix(mix(0.16, 0.38, rim), 0.12, inside), spread: 0.2 }, plan.velvet ? PLUSH : FINE, { deep: 0.1, tone: 0.3 });
  if (plan.tip > 0) hair.len = mix(hair.len, plan.tip, smooth(t, 0.55, 0.95));
  // (bélier : la couronne de poil au pied de l'oreille en cache le pli)
  if (land.isLop) hair.len = mix(LOP_CROWN, hair.len, smooth(t, 0.08, 0.3));
}

/** Crinière (tête de lion) : une collerette de longs poils fins qui rayonnent autour de la face, un toupet entre les oreilles. */
function maneHair(hair, plan, land, p, amount) {
  if (!(plan.mane > 0) || amount < 0.15) return;
  const dx = p.x - land.midX;
  const dy = p.y - land.eyeY + 0.008;
  const l = Math.hypot(dx, dy) || 1;
  hair.dir.normalize().multiplyScalar(0.6);
  hair.dir.x += (dx / l) * amount;
  hair.dir.y += (dy / l) * amount * 0.8;
  hair.dir.z -= amount * 0.35;
  Object.assign(hair, { len: mix(hair.len, plan.mane, amount), lift: mix(hair.lift, 0.7, amount), droop: 0.22 * amount, spread: mix(hair.spread, 0.35, amount), wave: 0.6 });
  if (amount > 0.4) Object.assign(hair, WISP);
}

/** Tête : du nez vers la nuque, en contournant l'œil ; ras sur la face, gonflé aux joues et sous le menton. */
function headHair(hair, plan, land, p) {
  const ex = Math.abs(p.x - land.midX) - land.eyeX;
  const ey = p.y - land.eyeY;
  const ez = p.z - land.eyeZ;
  const eye = Math.hypot(ex, ey, ez) / land.eyeR;
  const nose = Math.hypot(p.x - land.nose.x, p.y - land.nose.y, p.z - land.nose.z) / land.headLen;
  if (eye < EYE.bare || nose < 0.2) return false;
  const back = fall(p.z, land.eyeZ - 0.035, land.eyeZ + 0.004);
  const low = fall(p.y, land.eyeY - 0.03, land.eyeY - 0.006);
  const near = fall(eye, EYE.bare, EYE.full);
  hair.dir.set(p.out * 0.3 * low, mix(0.25, -0.6, low), -1);
  // (autour de l'œil, le poil s'en écarte : couché vers l'arrière, celui de devant passait sur le globe)
  hair.dir.normalize();
  hair.dir.x += p.out * ex / land.eyeR * near * 0.5;
  hair.dir.y += ey / land.eyeR * near * 0.9;
  hair.dir.z += ez / land.eyeR * near * 0.9;
  const cheek = low * smooth(nose, 0.9, 1.7);
  const len = mix(plan.face, mix(plan.crown, plan.cheek, low), Math.max(back, cheek));
  Object.assign(hair, { len: mix(len, 0.0055, near) * mix(0.62, 1, smooth(nose, 0.3, 1.1)), lift: mix(0.24, mix(0.36, 0.8, plan.wool), Math.max(back, cheek)), spread: 0.22 });
  if (back < 0.6 && !plan.velvet) Object.assign(hair, FINE);
  maneHair(hair, plan, land, p, Math.max(back, cheek * fall(p.z, land.eyeZ - 0.004, land.eyeZ + 0.02)) * (1 - near));
  return true;
}

/** Tronc : du cou vers la croupe, de plus en plus vers le sol sur les flancs ; au poitrail, vers le bas. */
function trunkHair(hair, plan, land, p) {
  const u = (p.z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (p.y - land.bellyY) / (land.topY - land.bellyY);
  const chest = smooth(u, 0.82, 1.08);
  const front = chest * smooth(p.nz, 0.2, 0.8);
  const under = fall(h, 0.05, 0.5);
  hair.dir.set(p.out * 0.06, mix(-0.12, -0.95, fall(h, 0.25, 0.95)) - front * 1.2, -1 + front * 0.8);
  Object.assign(hair, { len: mix(mix(plan.body, Math.max(plan.belly, plan.skirt), under), plan.chest, chest), lift: plan.lift, droop: 0.15 * under, spread: plan.spread });
  // (dessous du ventre : le poil pend et ferme le jour au ras du sol)
  hair.lift = mix(hair.lift, 1.2, smooth(-p.ny, 0.2, 0.8) * under);
  maneHair(hair, plan, land, p, chest);
}

/** Patte : vers le bas, ras au pied. */
function legHair(hair, plan, land, p) {
  const k = smooth(p.leg, 0.3, 0.8);
  const foot = fall(p.y, 0.012, land.elbowY * 0.5);
  hair.dir.normalize();
  hair.dir.x *= 1 - k;
  hair.dir.y = mix(hair.dir.y, -1, k);
  hair.dir.z = mix(hair.dir.z, foot * 0.8 - 0.25, k);
  hair.len = mix(hair.len, mix(plan.leg, plan.foot, foot), k);
  hair.lift = mix(hair.lift, mix(0.22, 0.8, plan.wool * (1 - foot)), k);
  if (foot > 0.5 && !plan.velvet) Object.assign(hair, FINE);
}

/** Le poil en un point de la peau (furSow.js sowCards), ou null. land : rabbitLand ; trim : part gardée par la coupe. */
export function rabbitHairAt(plan, land, { trim = 1 } = {}) {
  const hair = { dir: new THREE.Vector3() };
  const skin = new THREE.Vector3();
  return ({ cmpRest: [x, y, z], cmpPart: [ear, tail, head, leg], normal: [nx, ny, nz] }) => {
    // (plante des pieds, dessous du ventre au ras du sol)
    if (y < 0.012 && ny < -0.55) return null;
    const p = { x, y, z, nx, ny, nz, leg, out: Math.sign(x - land.midX) || 1 };
    Object.assign(hair, { droop: 0, wave: plan.wave, base: 1, deep: null }, plan.style);
    if (ear > 0.5) earHair(hair, plan, land, p);
    else if (tail > 0.5) {
      hair.dir.set(0, 0.5, -1);
      Object.assign(hair, { len: plan.tail, lift: 0.6, spread: 0.9 });
    } else if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else {
      trunkHair(hair, plan, land, p);
      if (leg > 0.05) legHair(hair, plan, land, p);
    }
    // (le poil ondule par touffes : voisines, les mèches se suivent au lieu de se croiser)
    const wave = fbm(x * WAVE, y * WAVE, z * WAVE) - 0.5;
    hair.dir.applyAxisAngle(skin.set(nx, ny, nz), wave * 2 * hair.wave);
    hair.len *= trim * (1 + 0.6 * wave * hair.wave);
    hair.width = THREE.MathUtils.clamp(hair.len * hair.ratio, WIDTH.min, WIDTH.max);
    hair.deep ??= Math.min(0.5, hair.len / 0.035);
    return hair;
  };
}

/** Repères du lapin (uniforms : ceux de sa robe ; ears : axes des oreilles, voir rabbitReal.js). */
export function rabbitLand(uniforms, ears) {
  const [trunk, eye, misc, nose] = ['cLand', 'cEye', 'cMisc', 'cNose'].map((k) => uniforms[k].value);
  return {
    hipZ: trunk.x, shZ: trunk.y, bellyY: trunk.z, topY: trunk.w, eyeX: eye.x, eyeY: eye.y, eyeZ: eye.z, elbowY: eye.w,
    midX: misc.x, eyeR: uniforms.cEyeR.value, nose: { x: nose.x, y: nose.y, z: nose.z }, headLen: nose.w, ...ears,
  };
}

/** La robe sans ses poils peints (rabbitCoat.js, cPlain) : la mèche prend la teinte de l'endroit. */
const plain = (uniforms) => {
  uniforms.cPlain = { value: PLAIN.lock };
};

/**
 * Mèches d'un lapin, ou null (appareil trop lent). store : les mèches gardées avec la race ; geo : son pelage ; uniforms :
 * ceux de sa robe ; ears : axes des oreilles ; le reste : voir FurCards.
 */
export function makeRabbitCards({ B, store, geo, uniforms, ears, coat, ...rest }) {
  if (!hasFurCards()) return null;
  const plan = rabbitCardPlan(B);
  const trim = uniforms.cShellCut.value;
  const shape = cardShape(store, trim.toFixed(2), { geo, count: COUNT, seed: 5, keep: KEEP, pose: 'cmpRest', at: rabbitHairAt(plan, rabbitLand(uniforms, ears), { trim }) });
  return shape && new FurCards({ shape, plain, look: plan.velvet || plan.wool > 0.5 ? LOOK.soft : LOOK.hair, coat: rabbitLockCoat(coat), watch: () => uniforms.cWet.value.toFixed(2), ...rest });
}
