// Mèches du pelage des chiens (furCards.js) : longueur, sens et genre du poil en chaque point de la peau, selon la race
// (dogCardPlan.js). Repère de repos du chien : z vers la truffe, y vers le haut. Relevé sur des photos de golden, de
// colley, de labrador et de husky : le poil part du dos vers l'arrière et vers le bas, tombe au poitrail, descend le long
// des membres, coule vers le bout de la queue et des oreilles ; il s'écarte de l'œil en soleil et part de la truffe vers la
// nuque ; court sur la face et le devant des pattes, long au poitrail, aux culottes, à la queue.
import * as THREE from 'three';

import { dogCardPlan } from './dogCardPlan.js';
import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';

/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m). */
const WIDTH = { ratio: 0.34, min: 0.005, max: 0.03 };
/** Attributs du pelage lus par son programme de sommets (dogCoat.js, PUSH_V). */
const KEEP = ['cmpRest', 'cmpPart'];
/** Peau nue autour du centre de l'œil, puis poil ras en soleil jusqu'à (m). */
const EYE = { bare: 0.0235, sun: 0.052, len: 0.006 };
/** Bord de la truffe (m au-delà de sa sphère), et poil ras autour jusqu'à. */
const NOSE = { bare: 0.001, short: 0.03, len: 0.006 };
/** Oreille qui pend, au repos : du bout à l'attache, par rapport à la hauteur de l'œil (m). */
const EAR = { tip: -0.055, root: 0.062, short: 0.4 };
/** Gorge : court sous la mâchoire, le poil s'allonge vers le poitrail (m sous l'œil ; part de sa longueur au départ). */
const THROAT = { top: 0.14, low: 0.21, part: 0.42, min: 0.022 };
/** Joue et nuque : pas plus long (m) — la mâchoire laissait voir la peau du cou entre de grandes mèches. */
const NAPE_MAX = 0.03;
/** Creux d'une oreille droite : peau rose, sans poil (cmpLow, négatif). */
const CONCH = -0.3;
/** Poil du pied (m), et mèche assez courte pour se coucher tout à fait. */
const FOOT = { top: 0.05, len: 0.011, flat: 0.017, lift: 0.1 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const _down = new THREE.Vector3();
const _away = new THREE.Vector3();

/** Oreille : vers le bas, le long du pavillon ; ras à l'attache, long au bout. */
function earHair(hair, plan, land, { y, out }) {
  const root = plan.isHanging ? smooth(y - land.eyeY, EAR.tip, EAR.root) : 0;
  // (droite : vers la pointe)
  hair.dir.set(out * 0.1, plan.isErect ? 1 : -1, -0.15);
  Object.assign(hair, { len: plan.ear * mix(1, EAR.short, root), lift: Math.min(0.2, plan.lift), droop: plan.isErect ? 0 : 0.15 });
}

/** Queue : vers le bout ; le dessous en panache qui pend. */
function tailHair(hair, plan, ny) {
  const under = 1 - smooth(ny, -0.7, 0.2);
  hair.dir.set(0, -0.25, -1);
  Object.assign(hair, { len: mix(Math.min(0.038, plan.tail), plan.tail, under), lift: Math.max(0.2, plan.lift), droop: 0.2 * under });
}

/** Tête : du nez vers la nuque, ras sur la face, plus long aux joues et derrière. Rien sur l'œil ni sur la truffe. */
function headHair(hair, plan, land, { x, y, z, out }) {
  const ex = Math.abs(x - land.midX) - land.eyeX;
  const eyeDist = Math.hypot(ex, y - land.eyeY, z - land.eyeZ);
  const noseDist = Math.hypot(x - land.nose.x, y - land.nose.y, z - land.nose.z) - land.nose.w;
  if (eyeDist < EYE.bare || noseDist < NOSE.bare) return false;
  const muzzle = smooth(z, land.eyeZ - 0.01, land.eyeZ + 0.05);
  const back = 1 - smooth(z, land.headZ - 0.03, land.eyeZ + 0.01);
  const low = 1 - smooth(y, land.eyeY - 0.06, land.eyeY);
  // (oreilles pendantes : le poil du côté du crâne coule par-dessus leur attache)
  const side = plan.isHanging ? back * smooth(Math.abs(x - land.midX), 0.03, 0.065) : 0;
  hair.dir.set(out * (0.25 + 0.6 * side), mix(mix(0.12, -0.9, side), -0.55, low), -1 + 0.4 * side);
  const sun = 1 - smooth(eyeDist, EYE.bare, EYE.sun);
  hair.dir.normalize().lerp(_away.set(ex * out, y - land.eyeY, (z - land.eyeZ) * 0.2).normalize(), sun * 0.8);
  const face = mix(plan.face, plan.face * 0.7, muzzle);
  const nape = mix(Math.min(plan.body, 0.024), Math.max(plan.face, Math.min(NAPE_MAX, plan.ruff * 0.62)), low);
  let len = mix(mix(face, Math.max(nape, plan.nape ?? 0), back), EYE.len, sun);
  if (plan.beard) len = mix(len, plan.beard, low * smooth(z, land.eyeZ - 0.02, land.eyeZ + 0.02) * (1 - sun));
  Object.assign(hair, { len: mix(NOSE.len, len, smooth(noseDist, 0, NOSE.short)), lift: mix(Math.min(0.16, plan.lift), plan.lift, back), spread: Math.max(0.2, plan.spread * 0.8) });
  if (back <= 0.6 && !plan.isCurly) hair.kind = CARD_KIND.short;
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
  if (plan.fall) hair.dir.lerp(_down.set(out * 0.35, -1.6, -0.12), plan.fall);
  const full = mix(mix(plan.body, plan.fringe, under * 0.8), plan.ruff, chest);
  const throat = smooth(y, land.eyeY - THROAT.low, land.eyeY - THROAT.top) * smooth(z, land.headZ - 0.05, land.headZ + 0.02);
  const len = Math.min(full, mix(full, Math.max(THROAT.min, full * THROAT.part), throat));
  Object.assign(hair, { len, lift: plan.lift, droop: 0.12 * under + 0.1 * chest + 0.1 * (plan.fall ?? 0) });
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
  if (y < FOOT.top) hair.len = Math.min(hair.len, FOOT.len);
  if (hair.len < FOOT.flat && !plan.isCurly) hair.lift = Math.min(hair.lift, FOOT.lift);
}

/** Pompon modelé (caniche, toupet du yorkshire) : une boule de poil dressé. */
function pomHair(hair, plan, normal) {
  hair.dir.set(normal[1], -0.6, normal[0]);
  Object.assign(hair, { len: plan.pom ?? plan.ruff * 0.6, lift: 0.5, droop: 0 });
}

/**
 * Le poil en un point de la peau (furSow.js sowCards : cmpPart = oreille, queue, tête, patte), ou null. land : repères du
 * modèle ; bare : zones de sa texture sans poil (yeux, dents) ; trim : part du poil gardée par la coupe du salon ; pom :
 * pompons montrés ; isConchBare : oreilles droites au creux rose.
 */
export function dogHairAt(plan, land, { bare = [], trim = 1, pom = 1, isConchBare = false } = {}) {
  const hair = { dir: new THREE.Vector3() };
  return ({ cmpRest: [x, y, z], cmpPart: [ear, tail, head, leg], cmpLow, cmpPom, normal, uv }) => {
    const isPom = cmpPom?.[0] > 0;
    if (isPom && !pom) return null;
    // (lèvres, gencives, bord des paupières, coussinets)
    if (!isPom && (cmpLow[1] > 0.15 || y < 0.022 || bare.some((r) => uv[0] > r[0] && uv[0] < r[2] && uv[1] > r[1] && uv[1] < r[3]))) return null;
    if (isConchBare && ear > 0.5 && cmpLow[1] < CONCH) return null;
    const p = { x, y, z, out: Math.sign(x - land.midX), nz: normal[2], leg };
    Object.assign(hair, { spread: plan.spread, kind: plan.kind });
    if (isPom) pomHair(hair, plan, normal);
    else if (ear > 0.5) earHair(hair, plan, land, p);
    else if (tail > 0.5) tailHair(hair, plan, normal[1]);
    else if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else {
      trunkHair(hair, plan, land, p);
      if (leg > 0.05) legHair(hair, plan, land, p);
    }
    // (coupe du caniche : pompons, toupet et oreilles gardent leur longueur)
    if (!isPom && !(plan.pom && pom && (ear > 0.5 || (head > 0.5 && y > land.eyeY + 0.03)))) hair.len = Math.max(hair.len * trim, plan.least ?? 0);
    const ratio = ear > 0.5 ? plan.earWide ?? plan.wide : plan.wide;
    hair.width = Math.min(WIDTH.max, Math.max(WIDTH.min, hair.len * (ratio ?? WIDTH.ratio)));
    if (hair.len < 0.022 && !plan.isCurly) hair.kind = CARD_KIND.short;
    return hair;
  };
}

/** La robe sans ses mèches peintes (dogCoat.js, cReliefK). */
const plain = (uniforms) => {
  uniforms.cReliefK = { value: new THREE.Vector4(0, 0, 0, 0) };
};

/** Le pelage et les oreilles droites des petits chiens (un maillage à part), en une seule peau à semer. */
function joinSkins(geo, ears) {
  const skin = new THREE.BufferGeometry();
  const { count } = geo.attributes.position;
  for (const [name, coat] of Object.entries(geo.attributes)) {
    const size = coat.itemSize;
    const values = new Float32Array((count + ears.attributes.position.count) * size);
    const copy = (from, first) => {
      for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) values[(first + i) * size + c] = from.getComponent(i, c);
    };
    copy(coat, 0);
    if (ears.attributes[name]) copy(ears.attributes[name], count);
    skin.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  const drawn = geo.index.array.subarray(0, geo.drawRange.count);
  skin.setIndex([...drawn, ...Array.from(ears.index.array, (i) => i + count)]);
  return skin;
}

/**
 * Mèches d'un chien (grain : part du grain peint que garde sa peau), ou null (appareil trop lent). store : les mèches
 * gardées avec la race ; geo : son pelage ; ears : ses oreilles droites, si elles sont à part ; uniforms : ceux de sa
 * robe ; le reste : voir FurCards.
 */
export function makeDogCards({ B, store, geo, ears, uniforms, bare, ...rest }) {
  if (!hasFurCards()) return null;
  const plan = dogCardPlan(B);
  const [trunk, head, eye, misc, nose] = ['cLand', 'cHead', 'cEye', 'cMisc', 'cNose'].map((k) => uniforms[k].value);
  const land = {
    hipZ: trunk.x, shZ: trunk.y, bellyY: trunk.z, topY: trunk.w, headZ: head.z, noseZ: head.w,
    eyeX: eye.x, eyeY: eye.y, eyeZ: eye.z, elbowY: eye.w, midX: misc.x, nose,
  };
  const trim = uniforms.cShellCut.value;
  const pom = uniforms.cPom.value;
  const key = `${trim.toFixed(2)}|${pom}`;
  const skin = ears && !store.has(key) ? joinSkins(geo, ears) : geo;
  const at = dogHairAt(plan, land, { bare, trim, pom, isConchBare: !!ears });
  const shape = cardShape(store, key, { geo: skin, count: plan.count, seed: 11, keep: KEEP, isFitted: true, shade: ears ? [geo, ears] : [geo], at });
  if (!shape) return null;
  const cards = new FurCards({ shape, plain, look: plan.look, watch: () => uniforms.cWet.value.toFixed(2), ...rest });
  return Object.assign(cards, { grain: plan.grain ?? 1 });
}
