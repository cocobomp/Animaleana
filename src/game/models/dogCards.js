// Mèches du pelage des chiens (furCards.js) : longueur, sens et genre du poil en chaque point de la peau, selon la race.
// Repère de repos du chien : z vers la truffe, y vers le haut. Relevé sur des photos de golden, de colley et de husky :
// le poil part du dos vers l'arrière et vers le bas, tombe au poitrail, descend le long des membres, coule vers le bout
// de la queue et des oreilles ; court sur la face et le devant des pattes, long au poitrail, aux culottes, à la queue.
import * as THREE from 'three';

import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';

/** Poil de la race (B.fur, m) trop ras pour des mèches. */
const MIN_FUR = 0.006;
/** Mèches semées sur un chien. */
const COUNT = 12000;
/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m). */
const WIDTH = { ratio: 0.34, min: 0.006, max: 0.03 };
/** Attributs du pelage lus par son programme de sommets (dogCoat.js, PUSH_V). */
const KEEP = ['cmpRest', 'cmpPart'];

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Longueurs du poil (m) d'une race (gabarit dogBuild), chien de taille 1 ; null : poil ras ou frisé. */
export function dogCardPlan(B) {
  const fur = B.fur ?? 0;
  if (fur < MIN_FUR || B.curly || B.ringlets) return null;
  const long = smooth(fur, 0.006, 0.024);
  const feather = Math.max(0, B.feather ?? 0);
  return {
    body: mix(0.029, 0.056, long),
    ruff: mix(0.04, 0.074, long) * (1 + 0.25 * Math.max(0, B.ruff ?? 0)),
    tail: 0.045 + 0.04 * feather + (B.tail === 'plume' ? 0.022 : 0),
    fringe: 0.034 + 0.042 * feather,
    ear: 0.028 + 0.029 * feather,
    kind: feather > 0.5 || long > 0.5 ? CARD_KIND.long : CARD_KIND.short,
  };
}

const _down = new THREE.Vector3();

/** Oreille : vers le bas, le long du pavillon. */
function earHair(hair, plan, out) {
  hair.dir.set(out * 0.1, -1, -0.15);
  Object.assign(hair, { len: plan.ear, lift: 0.22, droop: 0.15 });
}

/** Queue : vers le bout ; le dessous en panache qui pend. */
function tailHair(hair, plan, ny) {
  const under = 1 - smooth(ny, -0.7, 0.2);
  hair.dir.set(0, -0.25, -1);
  Object.assign(hair, { len: mix(0.038, plan.tail, under), lift: 0.35, droop: 0.2 * under });
}

/** Tête : du nez vers la nuque, ras sur la face, plus long aux joues et derrière. Pas de poil autour de l'œil ni au nez. */
function headHair(hair, plan, land, { x, y, z, out }) {
  const eyeDist = Math.hypot(Math.abs(x - land.midX) - land.eyeX, y - land.eyeY, z - land.eyeZ);
  if (z > land.noseZ - 0.045 || eyeDist < 0.027) return false;
  const muzzle = smooth(z, land.eyeZ - 0.01, land.eyeZ + 0.05);
  const back = 1 - smooth(z, land.headZ - 0.03, land.eyeZ + 0.01);
  const low = 1 - smooth(y, land.eyeY - 0.06, land.eyeY);
  hair.dir.set(out * 0.25, mix(0.12, -0.55, low), -1);
  Object.assign(hair, { len: mix(mix(0.016, 0.011, muzzle), mix(0.024, plan.ruff * 0.62, low), back), lift: mix(0.2, 0.26, back), spread: 0.24 });
  if (back <= 0.6) hair.kind = CARD_KIND.short;
  return true;
}

/** Tronc : vers l'arrière, de plus en plus vers le bas sur les flancs ; au poitrail, vers le bas. */
function trunkHair(hair, plan, land, { y, z, out, nz }) {
  const u = (z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (y - land.bellyY) / (land.topY - land.bellyY);
  const chest = smooth(u, 0.8, 1.05);
  const front = chest * smooth(nz, 0.35, 0.9);
  const under = 1 - smooth(h, 0.02, 0.35);
  hair.dir.set(out * 0.05, mix(mix(-0.12, -0.75, 1 - smooth(h, 0.3, 0.95)), -1.6, front), -1 + front * 0.75);
  Object.assign(hair, { len: mix(mix(plan.body, plan.fringe, under * 0.8), plan.ruff, chest), lift: 0.26, droop: 0.12 * under + 0.1 * chest });
}

/** Membre : vers le bas ; ras devant et au pied, longues franges derrière. */
function legHair(hair, plan, land, { y, nz, leg }) {
  _down.set(0, -1, -0.35);
  hair.dir.normalize().lerp(_down, smooth(leg, 0.25, 0.7));
  const low = 1 - smooth(y, land.elbowY * 0.55, land.elbowY * 1.05);
  const behind = 1 - smooth(nz, -0.75, -0.1);
  const own = mix(mix(plan.body * 0.85, 0.013, low), plan.fringe * mix(1.1, 0.75, low), behind);
  hair.len = mix(hair.len, own, smooth(leg, 0.2, 0.6));
  hair.droop = 0.18 * behind;
  if (y < 0.05) hair.len = Math.min(hair.len, 0.013);
  if (hair.len < 0.017) hair.lift = 0.1;
}

/**
 * Le poil en un point de la peau (furSow.js sowCards : cmpPart = oreille, queue, tête, patte), ou null. land : repères du
 * modèle ; bare : zones de sa texture sans poil (yeux, dents) ; trim : part du poil gardée par la coupe du salon.
 */
export function dogHairAt(plan, land, { bare = [], trim = 1 } = {}) {
  const hair = { dir: new THREE.Vector3() };
  return ({ cmpRest: [x, y, z], cmpPart: [ear, tail, head, leg], cmpLow, normal, uv }) => {
    // (lèvres, gencives, coussinets)
    if (cmpLow[1] > 0.15 || y < 0.022 || bare.some((r) => uv[0] > r[0] && uv[0] < r[2] && uv[1] > r[1] && uv[1] < r[3])) return null;
    const p = { x, y, z, out: Math.sign(x - land.midX), nz: normal[2], leg };
    Object.assign(hair, { spread: 0.3, kind: plan.kind });
    if (ear > 0.5) earHair(hair, plan, p.out);
    else if (tail > 0.5) tailHair(hair, plan, normal[1]);
    else if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else {
      trunkHair(hair, plan, land, p);
      if (leg > 0.05) legHair(hair, plan, land, p);
    }
    hair.len *= trim;
    hair.width = Math.min(WIDTH.max, Math.max(WIDTH.min, hair.len * WIDTH.ratio));
    if (hair.len < 0.022) hair.kind = CARD_KIND.short;
    return hair;
  };
}

/** La robe sans ses mèches peintes (dogCoat.js, cReliefK). */
const plain = (uniforms) => {
  uniforms.cReliefK = { value: new THREE.Vector4(0, 0, 0, 0) };
};

/**
 * Mèches d'un chien, ou null (poil ras ou frisé, appareil trop lent). store : les mèches gardées avec la race ; geo : son
 * pelage ; uniforms : ceux de sa robe ; le reste : voir FurCards.
 */
export function makeDogCards({ B, store, geo, uniforms, bare, ...rest }) {
  const plan = hasFurCards() ? dogCardPlan(B) : null;
  if (!plan) return null;
  const [trunk, head, eye, misc] = ['cLand', 'cHead', 'cEye', 'cMisc'].map((k) => uniforms[k].value);
  const land = {
    hipZ: trunk.x, shZ: trunk.y, bellyY: trunk.z, topY: trunk.w, headZ: head.z, noseZ: head.w,
    eyeX: eye.x, eyeY: eye.y, eyeZ: eye.z, elbowY: eye.w, midX: misc.x,
  };
  const trim = uniforms.cShellCut.value;
  const shape = cardShape(store, trim.toFixed(2), { geo, count: COUNT, seed: 11, keep: KEEP, at: dogHairAt(plan, land, { bare, trim }) });
  return shape && new FurCards({ shape, plain, watch: () => uniforms.cWet.value.toFixed(2), ...rest });
}
