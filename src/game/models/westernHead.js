// Les brides western sur la tête du cheval : un cuir large, des rosaces argentées, un mors à longues branches et sa
// gourmette. « À frontal » : un frontal large et une sous-gorge. « Une oreille » : ni frontal ni sous-gorge, une boucle
// de cuir autour de l'oreille gauche. Pas de muserolle. Les sangles sont posées sur la vraie peau, comme celles du filet
// (gearModels.js : têtière et montants viennent de lui).

import * as THREE from 'three';

import { pieceBatch, skinPoint, skinRing, strap } from '../gearModels.js';
import { BUCKLE, buckleGeometry, strapFrame } from './tackHardware.js';
import { TACK_PARTS as P, isLite } from './tackModels.js';
import { conchoGeometry, silverMat } from './westernLeather.js';
import { loft, solid } from './shapes.js';

const deg = (d) => (d * Math.PI) / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Demi-largeur et épaisseur du cuir (m). */
const LEATHER = { bridleWestern: 0.0125, bridleOneEar: 0.0105 };
const THICK = 0.0042;
/** Bride à une oreille : ses montants partent de cet angle (rad) sous l'horizontale, juste sous les oreilles. */
const TEMPLE = 0.4;
/** Le mors penche (rad) : le haut des branches suit les montants, le bas passe sous le menton. */
const BIT_TILT = -0.75;
/** Une branche du mors, de haut en bas : [y, z, demi-largeur], en rayons de tête (hr). */
const SHANK = [[0.44, -0.05, 0.05], [0.22, 0, 0.055], [0, 0.03, 0.085], [-0.28, 0.1, 0.055], [-0.58, 0.03, 0.042], [-0.8, -0.1, 0.04]];
/** Une rosace (axe +Y) couchée sur une sangle (repère de strapFrame : +Z vers dehors). */
const LAID = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0, 0, 1));

/** Le dessus de la têtière, d'une tempe à l'autre (la boucle entière commence sur la nuque et fait le tour). */
function overPoll(crown) {
  const n = crown.length;
  const at = (a) => Math.round(((a - Math.PI / 2) / (Math.PI * 2)) * n);
  return [...crown.slice(at(Math.PI * 2 - TEMPLE)), ...crown.slice(0, at(Math.PI + TEMPLE) + 1)];
}

/** Boucle autour de l'oreille gauche : elle quitte la têtière sur la nuque, passe devant l'oreille et y revient. */
function earLoop(model, crown) {
  const { head } = model.sdf;
  const { hr, earZ } = model.dims;
  const n = crown.length;
  const front = [74, 56, 36].map((a) => skinPoint(head, [0, hr * 0.12, earZ + hr * 0.4], [Math.cos(deg(a)), Math.sin(deg(a)), 0], 0.008, 1.2, true));
  const from = crown[Math.round((352 / 360) * n) % n];
  const to = crown[Math.round((280 / 360) * n) % n];
  const pts = new THREE.CatmullRomCurve3([from, ...front, to].map((p) => p.clone()), false, 'centripetal').getPoints(20);
  for (const p of pts) head.skin?.clear?.(p, 0.007);
  return pts;
}

/** Géométrie d'une branche du mors (partagée par taille de tête). */
const shankGeometry = (hr) => P.shared(`westShank:${hr.toFixed(3)}`, () => solid(loft(SHANK.map(([y, z, w]) => ({ p: [0, y * hr, z * hr], rx: hr * 0.032, ry: w * hr })), {
  radial: isLite() ? 6 : 8, sub: 3, side: [1, 0, 0], round: [0.8, 0.8],
})));

/** Le mors : un anneau et une longue branche de chaque côté, la gourmette sous le menton. Rend où s'attachent les rênes. */
function curbBit(model, add, leather, bits) {
  const { head } = model.sdf;
  const { hr, snoutZ } = model.dims;
  const steel = P.steelMat();
  const rings = [];
  const reins = [];
  for (const s of [1, -1]) {
    const at = skinPoint(head, [0, -hr * 0.42, snoutZ - hr * 0.8], [s, -0.1, 0], 0, hr * 3).add(V(s * hr * 0.1, 0, 0));
    rings.push(at);
    add(model.head, new THREE.TorusGeometry(hr * 0.13, hr * 0.03, 6, 14), steel, at.toArray(), [0, Math.PI / 2, 0]);
    add(model.head, shankGeometry(hr), silverMat(), at.toArray(), [BIT_TILT, 0, 0]);
    const along = ([y, z], more = 0) => V(0, (y + more) * hr, z * hr).applyAxisAngle(V(1, 0, 0), BIT_TILT).add(at);
    const low = along(SHANK[SHANK.length - 1], -0.08);
    rings[rings.length - 1].top = along(SHANK[0], -0.04);
    add(model.head, new THREE.TorusGeometry(hr * 0.085, hr * 0.024, 6, 12), steel, low.toArray(), [0, Math.PI / 2, 0]);
    bits.put(P.shared('concho2', () => conchoGeometry(isLite())).clone().scale(hr * 0.13, hr * 0.13, hr * 0.13), silverMat(), {
      pos: at.clone().add(V(s * hr * 0.05, 0, hr * 0.02)), quat: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(s, 0, 0)),
    });
    reins.push(low.clone().add(V(0, -hr * 0.05, 0)));
  }
  const chin = skinRing(head, [0, -hr * 0.2, rings[0].z - hr * 0.16], 14, 0.006, deg(-18), deg(-162));
  add(model.head, strap([rings[0].top.clone().lerp(rings[0], 0.4), ...chin, rings[1].top.clone().lerp(rings[1], 0.4)], 0.0065, 0.003), leather);
  return { rings, reins };
}

/**
 * Pose la bride id sur la tête. crown : la boucle de la têtière et de la sous-gorge ; sides : ses deux points de côté ;
 * cheek(a, b) : la ligne d'un montant sur la joue ; yc : la hauteur du milieu de la tête. Note où s'attachent les rênes.
 */
export function westernHeadstall(model, add, { id, color, crown, sides, cheek, yc }) {
  const { head } = model.sdf;
  const { hr, earZ } = model.dims;
  const leather = P.leatherMat(color);
  const w = LEATHER[id];
  const bits = pieceBatch(model.head, add);
  const outOf = (p) => V(p.x, p.y - yc, 0).normalize();
  const rosette = (line, at, r) => {
    const f = strapFrame(line, at, outOf, THICK + 0.001);
    bits.put(P.shared('concho2', () => conchoGeometry(isLite())).clone().scale(r, r, r), silverMat(), { pos: f.pos, quat: f.quat.multiply(LAID) });
  };
  let ends = sides;
  if (id === 'bridleOneEar') {
    const top = overPoll(crown);
    ends = [top[0], top[top.length - 1]];
    add(model.head, strap(top, w, THICK), leather);
    add(model.head, strap(earLoop(model, crown), w * 0.85, THICK), leather);
  } else {
    add(model.head, strap(crown, w * 0.8, THICK, true), leather);
    const brow = skinRing(head, [0, hr * 0.15, earZ + hr * 0.3], 14, 0.0065, deg(16), deg(164));
    add(model.head, strap(brow, w * 1.15, THICK), leather);
    for (const at of [0.1, 0.9]) rosette(brow, at, 0.017);
    for (const at of [0.32, 0.5, 0.68]) rosette(brow, at, 0.0085);
  }
  const { rings, reins } = curbBit(model, add, leather, bits);
  ends.forEach((from, i) => {
    const line = cheek(from, rings[i].top.clone().add(V(Math.sign(rings[i].x) * 0.004, 0, 0)));
    add(model.head, strap(line, w * 0.9, THICK, false, [0, 1, 0]), leather);
    bits.put(buckleGeometry(), P.steelMat(), strapFrame(line, 0.36, outOf, THICK + BUCKLE.wire * 0.5 + 0.0015));
    rosette(line, 0.1, id === 'bridleOneEar' ? 0.014 : 0.012);
  });
  for (const m of bits.flush()) m.userData.fitting = true; // (la scène où l'on bride laisse ces pièces de côté)
  add.reins = { parent: model.head, points: reins, color: P.leatherMat(color).color.getHex(), oneHand: true };
}
