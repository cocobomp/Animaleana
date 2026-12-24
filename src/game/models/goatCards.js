// Poil des chèvres en mèches (furCards.js), dans les gros plans des soins : longueur et sens du poil en chaque point de la
// peau, selon la race. Repère de repos de la chèvre : z vers le nez, y vers le haut. Relevé sur des photos : l'alpine et
// la saanen ont le poil ras, plus long sur la ligne du dos et l'arrière des cuisses ; celui de la poitevine pend des
// flancs et des cuisses (ses « guenilles ») ; la col noir porte un manteau qui tombe de tout son corps jusqu'aux genoux.
import * as THREE from 'three';

import { breedKey, breedRow } from '../../sim/crossBreed.js';
import { FurCards, cardShape, hasFurCards } from './furCards.js';
import { CARD_KIND, CARD_VARIANTS } from './furSow.js';
import { SKIN_UNDER_HAIR } from './goatCoat.js';
import { addCardLook } from './ruminantLook.js';

/** Mèches semées sur une chèvre. */
const COUNT = 12500;
/** Largeur d'une mèche : part de sa longueur (poil ras, poil long), bornes en m. */
const WIDTH = { short: 0.5, long: 0.13, min: 0.006, max: 0.022 };
/** Poil ras : deux touffes fines côte à côte sur une mèche, peu creusées et presque du même ton : couché, il est lisse. */
const SLEEK = { cells: 2, deep: 0.25, tone: 0.4, bulge: 0.35 };
/** Poil qui pend : une touffe par mèche, creusée d'après sa longueur (furLay.js). */
const SHAGGY = { cells: 1, deep: undefined, tone: undefined, bulge: undefined };
/** Attribut lu par le programme de sommets des mèches (hangTrim). */
const KEEP = ['hairTrim'];
/**
 * Poil de chaque race (m, chèvre de taille 1) : side les flancs, low le bas des flancs, spine la ligne du dos, neck
 * l'encolure, rump l'arrière des cuisses, brow le toupet, leg le haut des pattes, beard la barbiche.
 */
const HAIR = {
  alpine: { side: 0.033, low: 0.036, spine: 0.055, neck: 0.036, rump: 0.045, brow: 0.03, leg: 0.022, beard: 0.06 },
  saanen: { side: 0.031, low: 0.034, spine: 0.044, neck: 0.034, rump: 0.04, brow: 0.028, leg: 0.021, beard: 0.055 },
  poitevine: { side: 0.085, low: 0.13, spine: 0.07, neck: 0.075, rump: 0.16, brow: 0.05, leg: 0.03, beard: 0.075 },
  col_noir: { side: 0.17, low: 0.2, spine: 0.14, neck: 0.15, rump: 0.21, brow: 0.085, leg: 0.045, beard: 0.09 },
};
/** Poil ras (m) : face, bas des pattes. */
const SHORT = { face: 0.012, leg: 0.016 };
/** Chevreau : duvet (part du poil de l'adulte, au moins et au plus, m) ; le jeune est à mi-chemin. */
const KID = { share: 0.35, min: 0.018, max: 0.045 };
/** Bouc : poil plus long à l'encolure et au toupet. */
const BUCK = 1.35;
/** Longueurs (m) entre lesquelles le poil cesse d'être couché et se met à pendre. */
const HANGS = [0.045, 0.075];
/** Épaisseur du poil au-dessus de la peau (part de sa longueur). */
const THICK = 0.15;
/** Pas de poil à moins de tant de rayons du centre de l'œil, ni dans les derniers centimètres du nez. */
const BARE = { eye: 2.0, nose: 0.02 };
/** Poil court autour de la mamelle : rayon, et longueur au bord (m). */
const UDDER = { near: 0.05, far: 0.16, len: 0.02 };
/** Poil relevé le temps d'un soin sous le ventre (traite, parage) : il s'arrête au ventre, ou à cette longueur (m). */
const TRIM = 0.03;
/** Ce qu'il reste du poil qui pend pendant qu'on pare un onglon (m) : rien, la caméra est au ras du flanc (à 1 cm, les
 * mèches coupées faisaient des petits rectangles). */
const HELD = 0;
/** Pendant un soin, le poil s'arrête au-dessus de la mamelle à moins de tant de ses bords (m), au ventre ailleurs. */
const CLEAR = 0.04;
/** Le poil né derrière la mamelle (la queue) s'arrête plus haut encore : on le voit devant elle, de plus près. */
const BEHIND = 2;
/** Lumière enveloppante du poil. */
const WRAP = 0.35;

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Longueurs du poil (m) d'un gabarit (goatBuild). */
export function goatCardPlan(B) {
  const plan = { ...breedRow(HAIR, B, { rest: HAIR.alpine }), hasBeard: B.beardSize > 0 };
  if (B.buck && B.stage === 'adult') for (const zone of ['neck', 'brow']) plan[zone] *= BUCK;
  if (B.stage === 'adult') return plan;
  const k = B.stage === 'baby' ? 1 : 0.5;
  for (const zone of ['side', 'low', 'spine', 'neck', 'rump', 'brow']) plan[zone] = mix(plan[zone], Math.min(KID.max, Math.max(KID.min, plan[zone] * KID.share)), k);
  return plan;
}

/** Tronc et encolure : couché vers l'arrière s'il est court ; long, il tombe de part et d'autre du dos. */
function bodyHair(hair, plan, land, { x, y, z, out }) {
  const high = (y - land.bellyY) / (land.topY - land.bellyY);
  const spine = (1 - smooth(Math.abs(x), 0.015, 0.05)) * smooth(high, 0.75, 0.9);
  const side = mix(plan.low, plan.side, smooth(high, 0.05, 0.5));
  const rump = smooth(land.hipZ + 0.1 - z, 0, 0.12) * (1 - smooth(high, 0.75, 1));
  const neck = smooth(z, land.shZ + 0.02, land.shZ + 0.14);
  hair.len = mix(mix(mix(side, plan.rump, rump), plan.spine, spine), plan.neck, neck);
  const hangs = smooth(hair.len, ...HANGS);
  hair.dir.set(out * mix(0.1, 0.35, hangs), mix(-0.45, -1, hangs), mix(-1, -0.2, hangs));
  const udder = Math.hypot(x, y - land.udderY, z - land.udderZ);
  hair.len = Math.min(hair.len, mix(UDDER.len, 1, smooth(udder, UDDER.near, UDDER.far) ** 2));
}

/** Tête : poil ras du front vers le nez, toupet, barbiche. false : sans mèches (œil, nez ; oreilles, dont elles débordaient en pointillé). */
function headHair(hair, plan, land, { x, y, z, out, ear }) {
  const eyeAway = Math.hypot(Math.abs(x) - land.eyeX, y - land.eyeY, z - land.eyeZ) / land.eyeR;
  if (z > land.noseZ - BARE.nose || eyeAway < BARE.eye || ear > 0.3) return false;
  const brow = smooth(y, land.eyeY + 0.035, land.eyeY + 0.075) * (1 - smooth(Math.abs(x), 0.035, 0.06));
  const nape = smooth(land.eyeZ - z + 0.3 * (land.eyeY - y), 0.08, 0.12);
  hair.len = Math.max(mix(SHORT.face, plan.brow, brow), mix(SHORT.face, plan.neck, nape));
  hair.dir.set(out * 0.25, -1, nape > 0.5 ? -0.3 : 0.45);
  return true;
}

/** Bas des pattes : poil ras ; plus long au-dessus du genou et du jarret. */
function legHair(hair, plan, land, { y, z }) {
  const isFront = z > land.midZ;
  const knee = isFront ? land.kneeY : land.hockY;
  hair.len = mix(SHORT.leg, isFront ? plan.leg : Math.max(plan.leg, plan.rump * 0.6), smooth(y, knee + 0.02, knee + 0.1));
  hair.dir.set(0, -1, -0.15);
}

/** Façon de tenir d'un poil selon sa longueur : ras, couché et serré ; long, il pend en mèches (down : sous le ventre). */
function settle(hair, down) {
  const hangs = smooth(hair.len, ...HANGS);
  const isSleek = hangs <= 0.5;
  const ratio = mix(WIDTH.short, WIDTH.long, hangs);
  Object.assign(hair, isSleek ? SLEEK : SHAGGY, {
    width: Math.min(WIDTH.max, Math.max(WIDTH.min, hair.len * ratio)),
    lift: mix(0.1, mix(0.42, 1.2, smooth(down, 0.3, 0.9)), hangs), droop: mix(0.05, 0.6, hangs), spread: mix(0.16, 0.28, hangs),
    dense: hair.len < 0.016 ? 0.55 : 1, kind: isSleek ? CARD_KIND.short : CARD_KIND.long,
  });
}

/** Hauteur où s'arrête, pendant un soin, le poil né en ce point : rien ne pend devant la mamelle. Un peu inégale. */
function trimLine(land, { x, z }) {
  const isNearUdder = Math.abs(x) < land.udderHalf + CLEAR && z < land.udderFront + CLEAR;
  const s = Math.sin(x * 1271.7 + z * 743.1) * 43758.5453;
  const line = isNearUdder ? land.udderTop + BEHIND * Math.max(0, land.udderBack - z) : land.bellyY;
  return line + 0.03 * (s - Math.floor(s));
}

/** Le poil en un point de la peau (furSow.js sowCards), ou null. land : repères du gabarit (hairLand). */
export function goatHairAt(plan, land) {
  const hair = { dir: new THREE.Vector3() };
  return ({ position: [x, y, z], normal, goatMask: [, head, leg, hoof], goatPart: [horn, udder, beard], goatEar: [ear], hairTrim }) => {
    if (hoof > 0.3 || horn > 0.2 || udder > 0.12) return null;
    const p = { x, y, z, ear, out: x < 0 ? -1 : 1 };
    if (beard > 0.3) {
      if (!plan.hasBeard) return null;
      hair.len = plan.beard;
      hair.dir.set(p.out * 0.1, -1, -0.12);
    } else if (head > 0.5) {
      if (!headHair(hair, plan, land, p)) return null;
    } else if (leg > 0.5) legHair(hair, plan, land, p);
    else bodyHair(hair, plan, land, p);
    settle(hair, -normal[1]);
    if (beard > 0.3) hair.dense = 2.5;
    hairTrim[0] = head > 0.5 ? 1 : Math.min(1, Math.max(TRIM, y - trimLine(land, p)) / hair.len);
    hairTrim[1] = head > 0.5 || hair.kind === CARD_KIND.short ? 1 : HELD / hair.len;
    return hair;
  };
}

/** Repères du gabarit S (measureSheep) dont les mèches ont besoin ; udder… : milieu et bords de la mamelle. */
function hairLand({ measure: { bellyY, topY, hipZ, shZ, eyeL, noseZ, kneeY: [kneeY, hockY] }, geo }) {
  const { position, goatPart } = geo.attributes;
  const udder = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) if (goatPart.getY(i) > 0.5) udder.expandByPoint(v.fromBufferAttribute(position, i));
  udder.getCenter(v);
  const edges = { udderHalf: udder.max.x, udderFront: udder.max.z, udderBack: udder.min.z, udderTop: udder.max.y };
  return { ...edges, bellyY, topY, hipZ, shZ, noseZ, kneeY, hockY, midZ: (hipZ + shZ) / 2, eyeX: eyeL.c.x, eyeY: eyeL.c.y, eyeZ: eyeL.c.z, eyeR: eyeL.r, udderY: v.y, udderZ: v.z };
}

/** Le pelage à semer : la peau du gabarit, et la place où ranger la part de chaque mèche gardée pendant un soin. */
function hairSkin({ geo: src }) {
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) geo.setAttribute(name, src.attributes[name]);
  geo.setAttribute('hairTrim', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
  geo.setIndex(src.index);
  return geo;
}

/** La robe sans les mèches ni la barbiche peintes sur la peau (goatCoat.js). */
const plain = (uniforms) => {
  uniforms.gStyle = { value: uniforms.gStyle.value.clone().setY(SKIN_UNDER_HAIR.card) };
};

// Chaque poil d'une mèche finit à sa longueur, net : trop fins, les derniers se rompaient en points isolés.
const ENDS_F = /* glsl */ `
float hairEnd = 0.76 + 0.2 * fract(sin(floor(vCardUv.x * ${CARD_VARIANTS * 20}.0) * 12.9898 + vCardOwn.z * 78.233) * 43758.5453);
if (vCardOwn.x > vHairKeep * hairEnd) discard;`;

/** Le modelé des ruminants, et le poil qu'on relève pendant un soin ; lifted : { value } (0 à 1 : au ventre, partout). */
function hangTrim(material, lifted) {
  const worn = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, renderer) => {
    worn(sh, renderer);
    sh.uniforms.hairLifted = lifted;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 hairTrim;\nuniform vec2 hairLifted;\nvarying float vHairKeep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 keep = mix(vec2(1.0), hairTrim, hairLifted);\nvHairKeep = min(keep.x, keep.y);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHairKeep;')
      .replace('vec4 hair = texture2D(cardAtlas, vCardUv);', `${ENDS_F}\nvec4 hair = texture2D(cardAtlas, vCardUv);`);
    addCardLook(sh, { wrap: WRAP });
  };
  material.customProgramCacheKey = () => `${key()}|goat-v3`;
}

/**
 * Mèches d'une chèvre, ou null (appareil trop lent). shape : son gabarit, qui les garde ; le reste : voir FurCards.
 * lift(on) : relève le poil qui pend sous le ventre (traite, parage : src/game/care/locks.js) ; shorten(k) : le tient
 * court partout, de 0 à 1 (parage : hoofTrim3d.js) ; thick : son épaisseur sur la peau (m).
 */
export function makeGoatCards({ B, shape: S, ...rest }) {
  if (!hasFurCards()) return null;
  S.cards ??= new Map();
  const plan = goatCardPlan(B);
  const at = goatHairAt(plan, hairLand(S));
  const shape = cardShape(S.cards, [breedKey(B), B.stage, B.buck].join('|'), { geo: hairSkin(S), count: COUNT, seed: 31, keep: KEEP, at });
  if (!shape) return null;
  // (poil ras : des racines effilochées, un relief léger)
  const isSleek = plan.side < HANGS[0];
  const cards = new FurCards({ shape, plain, look: isSleek ? [0.7, 0.85, 0.3, 0.35] : [1, 0.68, 0.3, 0.7], fray: isSleek ? 1 : 0, ...rest });
  const lifted = { value: new THREE.Vector2() };
  hangTrim(cards.material, lifted);
  cards.thick = plan.side * THICK;
  cards.lift = (on) => { lifted.value.x = on ? 1 : 0; };
  cards.shorten = (k) => { lifted.value.y = k; };
  return cards;
}
