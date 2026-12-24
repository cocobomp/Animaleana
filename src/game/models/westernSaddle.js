// La selle western, pièce par pièce : jupes bordées de laine, petites jupes du siège, fourche bombée, corne, bourrelet
// du troussequin, rosaces et lacets, étrivières larges (fenders) et étriers. Les mêmes pièces servent à la selle posée
// (tackModels.js : porte-selle, boutique, sellerie) et à la selle portée (westernWorn.js) : seule change la surface où
// elles se posent, donnée par le cadre F :
//   k : échelle ; surf(side, out) → (s, t) → [x, y, z] (s vers l'avant, t le long du flanc, out au-dessus du tapis) ;
//   rise(z, h) : hauteur du dessus du siège à h au-dessus de son creux ; z0, z1 : bout du troussequin, bout du pommeau.

import * as THREE from 'three';

import { paintedMetal } from './classicWorn.js';
import { loft, solid } from './shapes.js';
import { TACK_PARTS as P, isLite } from './tackModels.js';
import { carvedMat, conchoGeometry, silverMat, tileUv } from './westernLeather.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const q = (full, lite) => (isLite() ? lite : full);

/** Où pend le fender (m, avant l'échelle) et sa longueur au repos. */
export const FENDER = { s: 0.02, len: 0.52 };
/** Étrier (m) : demi-ouverture, hauteur du dessus du plancher sous son centre, haut de l'arche. */
const STIRRUP = { half: 0.062, floor: 0.046, top: 0.062 };

/** De combien le troussequin s'abaisse sur ses côtés (m) : son bord est un arc. */
const CANTLE_ARC = 0.052;

/** Le siège western : troussequin large, l'avant resserré et bas sous la fourche (secs : seatSections). */
export function westernSeat(st, secs, k = 1) {
  const width = [0.95, 0.97, 1, 1, 0.95, 0.84, 0.72, 0.6];
  secs.forEach((s, i) => { s.rx = st.seatW * k * width[i]; });
  for (const [i, share] of [[6, 0.3], [7, 0.55]]) {
    secs[i].p[1] -= st.pommel * share * k;
    secs[i].ryb -= Math.min(secs[i].ryb - 0.02 * k, st.pommel * share * k);
  }
  return secs;
}

/** Courbe le troussequin : ses côtés descendent, son milieu reste haut. */
function arcCantle(geo, st, secs, k) {
  const pos = geo.attributes.position;
  const z0 = secs[0].p[2];
  const w = st.seatW * k;
  for (let i = 0; i < pos.count; i++) {
    const f = Math.min(1, Math.max(0, 1 - (pos.getZ(i) - z0) / (0.2 * k)));
    pos.setY(i, pos.getY(i) - CANTLE_ARC * k * f * f * (3 - 2 * f) * (pos.getX(i) / w) ** 2);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Le siège de cuir, et le daim posé dessus (6 mm au-dessus : plus près, les deux surfaces se mêlaient). Le dos du
 * troussequin est coupé net (un bout arrondi de quelques mm retournait le tube) : le bourrelet couvre son bord.
 */
export const seatShell = (st, secs, k, o) => arcCantle(solid(loft(secs, { ...o, exp: 2.5, round: [0, 0.4] })), st, secs, k);
export const seatInner = (st, secs, k, o) => arcCantle(solid(loft(secs.slice(1, 7).map((s) => ({
  ...s, p: [0, s.p[1] + 0.016 * k, s.p[2]], rx: s.rx * 0.8, ry: 0.01 * k, ryb: 0.01 * k,
})), { ...o, round: [0.3, 0.3] })), st, secs, k);

/** Contour d'une jupe : [longueur, bord arrière, bord avant, arrondi (0 : carrée, 1 : ronde)] × k. */
function skirtOutline([len, back, front, round], k) {
  const c = 0.24 + 0.5 * round; // (part de la hauteur prise par l'arrondi du bas)
  const rs = len * (0.24 + 0.42 * round);
  return (v) => {
    const e = v > 1 - c ? rs * (1 - Math.sqrt(Math.max(0, 1 - ((v - (1 - c)) / c) ** 2))) : 0;
    return [(back + e) * k, (front - e * 0.9) * k];
  };
}

/** Plaque de cuir repoussé et sa tranche cousue. add(géo, matière). */
function panel(add, { outline, len, surf, out, color, tool, side, nu = 8, nv = 7, stitch = true }) {
  const [a, b] = outline(0.4);
  add(tileUv(P.plate(outline, len, surf(side, out), nu, nv), tool, b - a, len), carvedMat(color, tool));
  add(P.tube(P.plateEdge(outline, len, surf(side, out)), 0.0042, true, 4), P.edgeMat(color));
  if (stitch && !isLite()) {
    add(P.stitchGeometry(P.plateStitchPath(outline, len, surf(side, out + 0.0016), 0.013)), P.stitchMat(color));
  }
}

/** Rosace argentée posée en (s, t) sur la surface, avec ses deux lacets si strings. */
function concho(add, F, side, [s, t, r], { out, color, strings }) {
  const at = F.surf(side, out);
  const p = V(...at(s, t));
  const ds = V(...at(s + 0.01, t)).sub(p);
  const dt = V(...at(s, t + 0.01)).sub(p);
  const n = ds.cross(dt).normalize();
  if (n.x * side < 0) n.negate();
  const quat = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n);
  add(P.shared('concho2', () => conchoGeometry(isLite())), silverMat(), p, quat, r);
  if (!strings) return;
  for (const d of [-0.005, 0.005]) {
    const len = 0.13 * F.k * (d > 0 ? 1 : 0.86);
    add(P.plate(() => [s + d - 0.0026, s + d + 0.0026], len, (x, y) => F.surf(side, out + 0.002)(x + d * 1.6 * (y / len), t + y), 1, 4), P.leatherDS(color));
  }
}

/** Coin argenté au bas d'une jupe : un triangle aux bords creusés. */
function cornerPlate(add, F, side, outline, len, back) {
  const h = 0.085 * F.k;
  const map = F.surf(side, 0.015);
  const v0 = 1 - h / len;
  const shape = (v) => {
    const [a, b] = outline(v0 + (1 - v0) * v);
    const w = 0.085 * F.k * v ** 1.35 + 0.002;
    return back ? [a + 0.004, Math.min(b, a + 0.004 + w)] : [Math.max(a, b - 0.004 - w), b - 0.004];
  };
  const geo = P.plate(shape, h * 0.97, (s, t) => map(s, len - h + t), 4, 5);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 4 + uv.getY(i) * 2);
  add(geo, silverMat());
}

/** Jupes, laine dessous, petites jupes du siège, rosaces : ce qui est couché sur le flanc. */
export function saddleSkirts(add, F, st, color) {
  const w = st.western;
  const { k } = F;
  const outline = skirtOutline(w.skirt, k);
  const len = w.skirt[0] * k;
  for (const side of [1, -1]) {
    // (la doublure de mouton dépasse tout autour, sous le cuir)
    add(P.tube(P.plateEdge(outline, len, F.surf(side, 0.003)), 0.0085, true, 5), P.fleeceMat(0xeadfc8));
    panel(add, { outline, len, surf: F.surf, out: 0.011, color, tool: w.tool, side });
    // Petites jupes du siège : derrière la cuisse, et devant sous la fourche.
    const rear = skirtOutline([0.21, w.skirt[1] + 0.05, -0.05, 0.8], k);
    panel(add, { outline: rear, len: 0.21 * k, surf: F.surf, out: 0.019, color, tool: w.tool, side, nu: 6, nv: 5 });
    const front = skirtOutline([0.18, 0.11, w.skirt[2] - 0.03, 0.7], k);
    panel(add, { outline: front, len: 0.18 * k, surf: F.surf, out: 0.019, color, tool: w.tool, side, nu: 5, nv: 5 });
    for (const [s, t, r, strings] of w.conchos) concho(add, F, side, [s * k, t * k, r], { out: t < 0.2 ? 0.022 : 0.0135, color, strings });
    if (w.silver) for (const back of [true, false]) cornerPlate(add, F, side, outline, len, back);
  }
}

/** Un arc plein de cuir en travers du cheval : arch = [x, y, rayon] de gauche à droite, × k. flat : aplati (y ÷ z). */
const crossArc = (arch, k, flat, bow = () => 0) => solid(loft(arch.map(([x, y, r]) => ({ p: [x * k, y * k, bow(x) * k], rx: r * k, ry: r * flat * k })), {
  radial: q(12, 7), sub: q(3, 2), side: [0, 0, 1], exp: 2.3, round: [0.5, 0.5],
}));

/** Fourche (l'arche bombée de l'avant), corne et bourrelet du troussequin : ce qui se dresse. */
export function saddleFork(add, F, st, color) {
  const w = st.western;
  const { k } = F;
  const leather = P.leatherMat(color);
  const [sw, sh] = w.swell;
  const zF = F.z1 - 0.04 * k;
  const yF = F.rise(zF, st.pommel * 0.6 * k);
  const half = [[sw * 0.34, sh, 0.04], [sw * 0.76, sh * 0.6, 0.046], [sw, -0.024, 0.05], [sw * 0.98, -0.066, 0.046], [sw * 0.92, -0.112, 0.036]];
  const arch = [...half.map(([x, y, r]) => [-x, y, r]).reverse(), ...half];
  add(P.shared(`fork:${sw}:${sh}:${k.toFixed(3)}`, () => crossArc(arch, k, 0.7)), leather, V(0, yF, zF));
  // Corne : un col gainé de daim clair, un chapeau penché vers l'avant (argenté sur la selle de spectacle).
  const [hh, hr, hn] = w.horn;
  const tilt = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.24);
  const top = V(0, yF + (sh + 0.016) * k, zF + 0.004 * k);
  const up = V(0, 1, 0).applyQuaternion(tilt);
  add(P.shared(`horn:${hh}:${hn}`, () => new THREE.CylinderGeometry(hn, hn * 1.55, hh, q(14, 8)).translate(0, hh / 2, 0)), w.wrap ? P.suedeMat(0xcbb891) : leather, top, tilt, k);
  const cap = P.shared(`hornCap:${hr}`, () => new THREE.LatheGeometry([[0, 0.013], [hr * 0.55, 0.0125], [hr * 0.9, 0.009], [hr, 0.002], [hr * 0.94, -0.006], [hr * 0.5, -0.011], [0, -0.012]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), q(22, 12)));
  add(cap, P.edgeMat(color), top.clone().addScaledVector(up, hh * k), tilt, k);
  if (w.silver) add(P.shared('concho2', () => conchoGeometry(isLite())), silverMat(), top.clone().addScaledVector(up, (hh + 0.0115) * k), tilt, hr * 0.78 * k);
  cantleRoll(add, F, st, color);
}

/** Bourrelet du troussequin : un arc rond qui suit son bord, et la rosace au dos. */
function cantleRoll(add, F, st, color) {
  const { k } = F;
  const cw = st.seatW * 0.95;
  const zC = F.z0 + 0.004 * k;
  const yC = F.rise(zC, st.cantle * k) + 0.016 * k;
  const arch = [-1, -0.9, -0.62, -0.25, 0.25, 0.62, 0.9, 1].map((f) => [f * cw, -CANTLE_ARC * f * f - (Math.abs(f) === 1 ? 0.03 : 0), 0.013 + 0.007 * (1 - f * f)]);
  add(P.shared(`roll:${cw}:${k.toFixed(3)}`, () => crossArc(arch, k, 0.8, (x) => 0.03 * (x / cw) ** 2)), P.edgeMat(color), V(0, yC, zC));
  // Rosace au milieu du dos du troussequin, qui penche vers l'arrière (perpendiculaire au profil du siège).
  const [a, b] = P.seatSections(st, 0);
  const slope = V(0, b.p[1] - a.p[1], b.p[2] - a.p[2]).normalize();
  const r = st.western.silver ? 0.03 : 0.02;
  const at = V(0, yC - 0.014 * k, F.z0).add(V(0, -slope.z, slope.y).multiplyScalar(0.05 * k)).addScaledVector(slope, -0.006 * k);
  const back = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), slope.clone().negate());
  add(P.shared('concho2', () => conchoGeometry(isLite())), silverMat(), at, back, r * k);
}

/** Largeur du fender : étroit en haut, large sur le mollet, étroit au-dessus de l'étrier. */
export const fenderOutline = (k) => (v) => {
  const h = (0.045 + 0.043 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95)) ** 1.4 - 0.012 * v) * k;
  return [FENDER.s * k - h, FENDER.s * k + h];
};

/** Le bas du fender de longueur len (m) : là où pend l'étrier. */
export const fenderEndOf = (F, side, len) => F.surf(side, 0.027)(FENDER.s * F.k, len);
/** Le fender de longueur len (m), le long du flanc. */
export const fenderGeometry = (F, side, len, tool) => tileUv(P.plate(fenderOutline(F.k), len, F.surf(side, 0.027), 5, 9), tool, 0.15 * F.k, len);

/**
 * Étrier western, l'ouverture vers l'avant (le pied y entre droit) : deux bras cintrés, un plancher large, la barre du
 * haut et la bride de cuir. Origine : le milieu de l'ouverture. Renvoie un groupe (deux ou trois matières).
 */
export function westernStirrup(kind, color, scale = 1, paint = null) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); // (la taille à l'intérieur : riderFit.js lit l'étrier sans échelle)
  inner.scale.setScalar(scale);
  g.add(inner);
  const { half, floor, top } = STIRRUP;
  const metal = kind === 'light';
  // (étriers de couleur, stirrupsColor : le même étrier, peint)
  const body = paint === null ? { wood: P.woodMat(), light: P.steelMat(), leather: carvedMat(color, 'basket') }[kind] : paintedMetal(paint);
  const put = (geo, m, pos = null, rot = null) => {
    const x = new THREE.Mesh(geo, m);
    if (pos) x.position.set(...pos);
    if (rot) x.rotation.set(...rot);
    x.castShadow = true;
    inner.add(x);
  };
  const path = [[-0.014, top, 0.011], [-half * 0.72, top * 0.6, 0.013], [-half, 0, 0.017], [-half * 0.93, -floor * 0.72, 0.024], [-half * 0.55, -floor - 0.006, 0.03], [half * 0.55, -floor - 0.006, 0.03], [half * 0.93, -floor * 0.72, 0.024], [half, 0, 0.017], [half * 0.72, top * 0.6, 0.013], [0.014, top, 0.011]];
  const th = metal ? 0.0045 : 0.0065;
  put(P.shared(`wstirrup:${th}`, () => solid(loft(path.map(([x, y, r]) => ({ p: [x, y, 0], rx: r, ry: th })), { radial: q(8, 6), sub: q(3, 1), side: [0, 0, 1], exp: 3.4 }))), body);
  put(P.shared('wstirrupBar', () => new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 8)), P.steelMat(), [0, top, 0], [0, 0, Math.PI / 2]);
  put(P.shared('wstirrupHobble', () => new THREE.BoxGeometry(0.03, 0.034, 0.032)), P.edgeMat(color), [0, top + 0.012, 0]);
  // (plancher gainé : cuir foncé, ou caoutchouc sur l'étrier léger)
  put(P.shared('wstirrupPad', () => new THREE.BoxGeometry(half * 1.2, 0.003, 0.054)), metal ? P.rubberMat(0x1c1c1c) : P.edgeMat(color), [0, -floor + 0.0005, 0]);
  return g;
}

/** Hauteur du plancher de l'étrier (repère de l'étrier) : là où pose la semelle. */
export const STIRRUP_FLOOR = -STIRRUP.floor + 0.002;
