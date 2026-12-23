// Mèches du pelage des vaches (furCards.js) : longueur, sens et genre du poil en chaque point de la peau, selon la race.
// Repère de repos de la vache : z vers le mufle, y vers le haut, garrot à 1,40 m (le veau aussi : il est réduit ensuite,
// son poil y est donc plus long). Relevé sur des photos de Highland, de Hérens, de Hereford et de Charolaise : le poil
// part d'un épi entre les yeux (vers le mufle en dessous, vers le chignon au-dessus), file vers l'arrière et vers le bas
// sur le corps, tombe au fanon et le long des membres ; toupet qui retombe sur le front, frange aux oreilles, fouet de
// la queue. Highland : un manteau de 10 à 30 cm, partagé sur le dos, qui pend de partout, et le toupet sur les yeux.
import * as THREE from 'three';

import { breedKey, breedRow } from '../../sim/crossBreed.js';
import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND } from './furSow.js';

/** Mèches semées : poil court (elles couvrent à peine le corps), veau (plus longues), poil long. */
const COUNT = { short: 13300, calf: 9800, shaggy: 10300 };
/** Largeur d'une touffe de l'atlas rapportée à sa longueur, par genre de poil, et bornes d'une mèche (m). */
const TUFT = { [CARD_KIND.short]: 0.56, [CARD_KIND.long]: 0.24, [CARD_KIND.wool]: 0.55, [CARD_KIND.coarse]: 0.3 };
const LONG_TUFT = 0.2;
const WIDTH = { min: 0.006, max: 0.05 };
/** Poil court : plusieurs touffes fines côte à côte sur une mèche là où le corps est assez plat ; un fond peu creusé. */
const SHORT = { cells: 3, piedCells: 2, legCells: 1, deep: 0.25, tone: 0.4, bulge: 0.35 };
/** Front et chignon bouclés (0 à 1), races à viande surtout. */
const CURLS = { hereford: 1, charolaise: 0.85, angus: 0.5, wagyu: 0.35, highland: 0.2, retinta: 0.25, herens: 0.15, normande: 0.2 };
/** Œil : rayon sans poil (m, depuis son centre) ; cils au bord de la paupière du haut. */
const LID = { cow: 0.0415, bull: 0.047, lash: 0.006 };
/** Mèches du flanc tourné vers la joueuse (x < 0 : la caméra des soins est toujours de ce côté) et de l'autre. */
const NEAR = 1.55;
const FAR = 0.45;
/** Autour des trayons (m) : poil court (len) jusqu'à near, de plus en plus long, entier à partir de far. */
const UDDER = { len: 0.02, near: 0.1, far: 0.58 };
/** Épi du front : au-dessus et en avant du centre des yeux (m). */
const WHORL = { up: 0.03, front: 0.05 };

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const _to = new THREE.Vector3();

/** Longueurs du poil (m, vache au repos) d'une race et d'un âge (gabarit cowBuild). */
export function cowCardPlan(B) {
  const calf = B.calf ? 1 : B.stage === 'young' ? 0.4 : 0;
  const curl = Math.min(1, breedRow(CURLS, B, { rest: 0, gene: 'head' }) + 0.15 * calf);
  if (B.hair > 0.005) {
    const k = B.hair / 0.17;
    return {
      isShaggy: true, calf, curl, body: 0.15 * k, neck: 0.18 * k, belly: 0.19 * k, leg: 0.085, face: 0.03, cheek: 0.085,
      poll: B.fringe * 1.45, ear: 0.13 * k, tail: 0.24, count: COUNT.shaggy,
    };
  }
  const fur = 0.029 + 0.018 * calf;
  return {
    isShaggy: false, isPied: B.pattern === 'pie', calf, curl, body: fur, neck: fur * 1.18, belly: fur * 1.15, leg: fur * 0.72, face: 0.016 + 0.009 * calf, cheek: fur * 0.75,
    poll: 0.045 + 0.022 * curl + 0.014 * calf, ear: 0.05 + 0.012 * calf, tail: 0.17, count: Math.round(mix(COUNT.short, COUNT.calf, calf)),
  };
}

/** Oreille : poil ras au dos ; dedans et au bord, une longue frange qui s'ouvre en éventail et retombe. */
function earHair(hair, plan, land, { y, z, out, ny, nz }) {
  const inside = Math.max(smooth(nz, -0.1, 0.5), smooth(-ny, 0, 0.6));
  hair.dir.set(out * 0.7, (y - land.earY) * 16 - 0.35, (z - land.earZ) * 16);
  const back = plan.isShaggy ? plan.ear * 0.75 : 0.024;
  Object.assign(hair, { len: mix(back, plan.ear, inside), lift: 0.35, droop: plan.isShaggy ? 0.5 : 0.3, spread: 0.4, dense: 2 });
  if (!plan.isShaggy) hair.kind = inside > 0.3 ? CARD_KIND.long : CARD_KIND.short;
}

/** Queue : poil court le long du bâton, puis le fouet, une touffe de crins qui pend. */
function tailHair(hair, plan, along) {
  const tuft = smooth(along, 0.5, 0.75);
  hair.dir.set(0, -1, -0.12);
  Object.assign(hair, { len: mix(plan.isShaggy ? 0.09 : 0.03, plan.tail, tuft), lift: mix(0.16, 0.24, tuft), droop: 0.3 * tuft, spread: 0.22, dense: 1 + tuft });
  if (tuft > 0.3) hair.kind = CARD_KIND.long;
}

/** Toupet : du chignon vers le front ; chez la Highland, il tombe sur les yeux. Part du toupet en ce point (0 à 1). */
function forelock(hair, plan, land, { x, y, z }) {
  const reach = plan.isShaggy ? 0.02 : land.skullY - land.eyeY - 0.1;
  const k = smooth(y, land.eyeY + reach, land.eyeY + reach + 0.07) * (1 - smooth(Math.abs(x), 0.1, 0.17)) * smooth(z, land.headZ - 0.02, land.headZ + 0.05);
  if (k <= 0) return 0;
  hair.dir.normalize().lerp(_to.set(x * 1.4, -0.75, 0.8), k);
  const drop = plan.isShaggy ? Math.max(0.12, Math.min(plan.poll, (y - land.eyeY + 0.12) * 1.15)) : plan.poll;
  hair.len = mix(hair.len, drop, k);
  hair.lift = mix(hair.lift, plan.isShaggy ? 0.3 : 0.4, k);
  hair.droop = 0.22 * k;
  if (plan.isShaggy) hair.dense = mix(hair.dense, 7, k);
  return k;
}

/** Cils : une rangée au bord de la paupière du haut, vers le dehors. */
function lash(hair) {
  hair.dir.set(0, 1, 0);
  Object.assign(hair, { len: 0.018, lift: 1.6, droop: 0.12, spread: 0.15, dense: 2.5, kind: CARD_KIND.coarse });
}

/** Tête : rayonne depuis l'épi du front ; ras sur la face, plus long aux joues. false : l'œil. */
function headHair(hair, plan, land, p) {
  const { x, y, z, nx, ny, nz } = p;
  const eyeDist = Math.hypot(Math.abs(x) - land.eyeX, y - land.eyeY, z - land.eyeZ);
  if (eyeDist < land.eyeR) {
    if (eyeDist < land.eyeR - LID.lash || y < land.eyeY + 0.014) return false;
    lash(hair);
    return true;
  }
  const toNose = land.noseZ - z;
  const back = 1 - smooth(z, land.headZ, land.eyeZ + 0.02);
  const side = smooth(Math.abs(nx), 0.45, 0.85);
  hair.dir.set(x, y - land.eyeY - WHORL.up, z - land.eyeZ - WHORL.front).normalize();
  hair.dir.z -= 0.5 * side + back;
  hair.dir.y -= 0.35 * side;
  const near = Math.min(smooth(eyeDist, land.eyeR, land.eyeR + 0.05), smooth(toNose, 0.03, 0.17));
  const face = mix(plan.face, plan.cheek, Math.max(back, side * 0.45) * (1 - 0.4 * smooth(-ny, 0.3, 0.8)));
  Object.assign(hair, { len: mix(plan.face * 0.42, face, near), lift: plan.isShaggy ? 0.24 : 0.18, spread: 0.3, dense: plan.isShaggy ? 1.1 : 1.5 });
  // (front bouclé ; toute la face jusqu'au mufle chez la Hereford)
  const brow = Math.max(smooth(y, land.eyeY, land.eyeY + 0.09) * smooth(nz, -0.1, 0.4), 0.7 * smooth(plan.curl, 0.9, 1) * near);
  const k = Math.max(forelock(hair, plan, land, p), brow * plan.curl);
  if (plan.isShaggy) return true;
  if (plan.curl > 0.4 && k > 0.35) Object.assign(hair, { kind: CARD_KIND.wool, spread: 0.9, lift: 0.34, bulge: 0.8, len: Math.max(hair.len, plan.poll * 0.7 * k) });
  else if (k > 0.5) hair.kind = CARD_KIND.long;
  // (jamais une mèche en travers de l'œil)
  hair.len = Math.min(hair.len, 0.012 + (eyeDist - land.eyeR) * 0.8);
  return true;
}

/** Tronc et encolure : vers l'arrière et vers le bas ; vers le bas au fanon. Highland : tout pend, partagé sur le dos. */
function trunkHair(hair, plan, land, { y, z, out, ny, nz }) {
  const u = (z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (y - land.bellyY) / (land.topY - land.bellyY);
  const neck = smooth(u, 0.95, 1.25);
  const front = smooth(u, 0.85, 1.05) * smooth(nz, 0.25, 0.8);
  const low = 1 - smooth(h, 0.05, 0.45);
  const top = smooth(ny, 0.5, 0.9);
  // (poil jamais tout à fait peigné : de grandes ondes)
  const sway = 0.22 * Math.sin(z * 13 + y * 8) + 0.16 * Math.sin(z * 29 - y * 21 + out);
  if (plan.isShaggy) hair.dir.set(out * 0.9 * smooth(ny, 0.2, 0.9), -1, -0.35 + sway);
  else hair.dir.set(out * 0.12, mix(-0.25, -0.95, 1 - smooth(h, 0.3, 1)) + sway, -1).lerp(_to.set(0, -1.4, -0.1), front);
  hair.len = mix(mix(plan.body, plan.belly, low), plan.neck, Math.max(neck, front));
  hair.dense = mix(1 + 0.35 * neck, 0.4, smooth(-ny, 0.45, 0.85));
  if (plan.isShaggy) Object.assign(hair, { lift: 0.26, droop: mix(0.12, 0.3, top), spread: 0.34, dense: hair.dense * (1 + top) });
  else Object.assign(hair, { lift: 0.15, droop: 0.06, spread: 0.3 });
}

/** Membre : vers le bas ; ras au genou, plus long derrière et au-dessus de l'onglon. */
function legHair(hair, plan, land, { y, nz }) {
  const limb = 1 - smooth(y, land.bellyY - 0.12, land.bellyY + 0.14);
  if (limb <= 0) return;
  hair.dir.normalize().lerp(_to.set(0, -1, -0.12), limb);
  hair.len = mix(hair.len, plan.leg * (1 + 0.35 * smooth(-nz, 0.1, 0.7)), limb);
  if (y < 0.16) hair.len *= mix(0.6, 1, smooth(y, 0.09, 0.16));
  hair.droop = 0.1 * limb * (plan.isShaggy ? 2 : 1);
  if (!plan.isShaggy && limb > 0.6) hair.cells = SHORT.legCells;
}

/** Poil long, plus court autour de la mamelle : les trayons et les mains de la traite restent visibles. */
function clearUdder(hair, plan, { teat }, { y, z }) {
  if (!plan.isShaggy || !teat) return;
  hair.len = mix(Math.min(hair.len, UDDER.len), hair.len, smooth(Math.hypot(z - teat.z, y - teat.y), UDDER.near, UDDER.far));
}

/** Largeur de la mèche : une ou plusieurs touffes de l'atlas côte à côte. */
function widen(hair, plan) {
  const isShort = hair.kind === CARD_KIND.short;
  if (!isShort) hair.cells = 1;
  const tuft = plan.isShaggy && !isShort ? LONG_TUFT : TUFT[hair.kind];
  hair.width = Math.min(WIDTH.max, Math.max(WIDTH.min, hair.len * tuft * hair.cells * (hair.cells === 1 && isShort ? 1.5 : 1)));
}

/** Le poil en un point de la peau (furSow.js sowCards), ou null. land : repères du gabarit (cowLand). */
export function cowHairAt(plan, land) {
  const hair = { dir: new THREE.Vector3() };
  const { deep, tone, bulge } = SHORT;
  // (robe pie : des mèches plus étroites, chacune n'a qu'une couleur, le bord des taches reste fin)
  const base = plan.isShaggy ? { kind: CARD_KIND.long, cells: 1, deep: undefined, tone: undefined, bulge: undefined } : { kind: CARD_KIND.short, deep, tone, bulge, cells: plan.isPied ? SHORT.piedCells : SHORT.cells };
  return ({ position: [x, y, z], normal: [nx, ny, nz], cowMask: [, head, , hoof], cowPart: [horn, udder, tail], cowAux: [ear, , , along] }) => {
    if (horn > 0.2 || udder > 0.3 || hoof > 0.25) return null;
    const p = { x, y, z, nx, ny, nz, out: x < 0 ? -1 : 1 };
    Object.assign(hair, base, { droop: 0, dense: 1 });
    if (ear > 0.4) earHair(hair, plan, land, p);
    else if (tail > 0.5) tailHair(hair, plan, along);
    else if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else {
      trunkHair(hair, plan, land, p);
      legHair(hair, plan, land, p);
      clearUdder(hair, plan, land, p);
    }
    widen(hair, plan);
    hair.dense *= mix(NEAR, FAR, smooth(x, -0.05, 0.08));
    return hair;
  };
}

/** Milieu des oreilles du gabarit (y, z). */
function earCentre({ position, cowAux }) {
  let [y, z, n] = [0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    if (cowAux.getX(i) < 0.5) continue;
    y += position.getY(i);
    z += position.getZ(i);
    n++;
  }
  return { earY: y / (n || 1), earZ: z / (n || 1) };
}

/** Repères du poil, tirés du gabarit S (cowReal.js, shapeFor). */
export function cowLand({ geo, measure: M }, kind) {
  return {
    hipZ: M.hipZ, shZ: M.shZ, bellyY: M.bellyY, topY: M.topY, headZ: M.eye.z - 0.16, noseZ: M.noseZ, skullY: M.skull.y,
    eyeX: M.eyeL.c.x, eyeY: M.eyeL.c.y, eyeZ: M.eyeL.c.z, eyeR: LID[kind] ?? LID.cow, teat: kind === 'cow' ? M.teat : null, ...earCentre(geo.attributes),
  };
}

/** Mèches de la dernière vache vue de près (une seule gardée : 4 Mo). */
const store = new Map();

/** La robe seule, bord des taches sans poils peints, ombrée dans les creux du corps (cowCoat.js, cCard). */
const plainFor = (hollow) => (uniforms) => {
  uniforms.cCard = { value: new THREE.Vector4(1, 1, hollow, 0) };
};

/** Mèches d'une vache, ou null (appareil trop lent). S : son gabarit ; le reste : voir FurCards. */
export function makeCowCards({ B, S, kind, ...rest }) {
  if (!hasFurCards()) return null;
  const plan = cowCardPlan(B);
  const shape = cardShape(store, `${kind}|${breedKey(B)}|${B.stage}|${S.key}`, { geo: S.geo, count: plan.count, seed: 23, at: cowHairAt(plan, cowLand(S, kind)) });
  return shape && new FurCards({ shape, plain: plainFor(plan.isShaggy ? 0.45 : 0.75), look: plan.isShaggy ? [1, 0.5, 0.6, 0.8] : [0.55, 1, 0.35, 0.3], fray: plan.isShaggy ? 0 : 1, gloss: 0.012, ...rest });
}
