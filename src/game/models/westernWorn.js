// La selle western sur le cheval : le tapis épais, le siège, les pièces de westernSaddle.js posées sur ses flancs (champ
// de distance du tronc : elles épousent les 34 races), les fenders et les étriers mis à la jambe du cavalier
// (gearModels.fitStirrup), la sangle arrière et la sangle de mohair.

import * as THREE from 'three';

import { gearColor, gearColorKey, horsePad, loop, padRim, shell, strap } from '../gearModels.js';
import { rayHit, sdfNormal } from './sdf.js';
import { SECOND_COLORS } from '../../sim/gear.js';
import { girthLine } from './classicWorn.js';
import { fenderFit } from './fenderFit.js';
import { SADDLE_STYLES, TACK_PARTS as P, bakeMeshes } from './tackModels.js';
import { carvedMat, mohairMat } from './westernLeather.js';
import {
  FENDER, STIRRUP_FLOOR, fenderEndOf, fenderGeometry, saddleFork, saddleSkirts, seatInner, seatShell, westernSeat, westernStirrup,
} from './westernSaddle.js';
import { wovenMat } from './wovenPattern.js';

const deg = (d) => (d * Math.PI) / 180;
const PAD_T = 0.022;
const FELT = 0x6f6558;
/** Haut des jupes : angle depuis l'échine (rad). */
const TOP_ANGLE = 0.24;
/** Le haut de l'étrier, où finit le fender, au-dessus de son centre (m). */
const STIRRUP_TOP = 0.06;
/** L'étrier garde sa taille de pied : sur un petit poney (mis à l'échelle), il est agrandi d'autant. */
const stirrupScale = (look) => Math.min(1.5, Math.max(1, 0.95 / (look.scale ?? 1)));

/** Tapis western : épais, tissé (ou en feutre uni sans tapis choisi), bordé d'un gros cordon. Renvoie son épaisseur. */
export function westernPad(model, gear, add) {
  const { torso } = model.sdf;
  const { L, R } = model.dims;
  const k = L / 1.5;
  const zSeat = -L * 0.05;
  const yc = model.y0 - R * 0.2;
  const [z0, z1, a0, a1] = [zSeat - 0.37 * k, zSeat + 0.33 * k, deg(180 - 10), deg(10)];
  const key = gear.pad ? gearColorKey(gear.pad) : null;
  // (de droite à gauche : dans l'autre sens, le tissu regardait le cheval, et le feutre ne se voyait pas de dehors)
  add(model.body, shell(torso, yc, z0, z1, 9, a1, a0, 18, PAD_T), key ? wovenMat(key) : P.fleeceMat(FELT));
  const rim = padRim(torso, yc, [z0, z1], [a0, a1], PAD_T - 0.007, 9, 18).map((p) => p.toArray());
  add(model.body, P.tube(rim, 0.0105, true, 6), P.fleeceMat(key ? 0xe9dfca : FELT));
  return PAD_T;
}

/** Le cadre des pièces (voir westernSaddle.js) sur ce cheval. */
function frameOn(model, st, padT) {
  const { torso } = model.sdf;
  const { L, R } = model.dims;
  const k = L / 1.5;
  const zSeat = -L * 0.05;
  const len = st.len * k;
  const yc = model.y0 - R * 0.15;
  const surf = (side, out) => (s, t) => {
    const a = TOP_ANGLE + t / R;
    const p = rayHit(torso, [0, yc, zSeat - 0.02 * k + s], [side * Math.sin(a), Math.cos(a), 0], 1.5);
    return p.addScaledVector(sdfNormal(torso, p, 0.004), padT + out).toArray();
  };
  return { k, zSeat, len, surf, z0: zSeat - len * 0.55, z1: zSeat + len * 0.45, rise: (z, h) => model.backTop(z) + 0.02 + h };
}

/** Siège de cuir et son daim ; note le dessus du siège pour le cavalier (riderFit.js). */
function seat(model, st, F, color, add) {
  const secs = westernSeat(st, P.seatSections(st, 0).map((sec) => {
    const z = F.zSeat + sec.p[2] * F.k;
    const h = (sec.p[1] - st.dip) * F.k;
    return { p: [0, F.rise(z, h), z], rx: sec.rx * F.k, ry: 0.02 * F.k, ryb: 0.03 * F.k + h };
  }), F.k);
  add.saddle = { parent: model.body, seat: secs.map((s) => ({ z: s.p[2], y: s.p[1], ry: s.ry, rx: s.rx })), stirrups: [] };
  add(model.body, seatShell(st, secs, F.k, { radial: 16, sub: 2 }), P.leatherMat(color));
  add(model.body, seatInner(st, secs, F.k, { radial: 12, sub: 2 }), P.suedeMat(st.western.seat ? SECOND_COLORS[color] ?? color : color));
}

/** Jupes, fourche, corne, rosaces : fusionnées par matière dans un seul groupe rigide. */
function tree(model, st, F, color, add) {
  const g = new THREE.Group();
  const put = (geo, material, pos = null, quat = null, scale = 1) => {
    const m = new THREE.Mesh(geo, material);
    if (pos) m.position.copy(pos);
    if (quat) m.quaternion.copy(quat);
    m.scale.setScalar(scale);
    g.add(m);
  };
  saddleSkirts(put, F, st, color);
  saddleFork(put, F, st, color);
  g.userData.dispose = bakeMeshes(g).map((m) => m.geometry);
  add.group(model.body, g);
}

/** Fender et étrier de chaque côté : le fender se refait à la longueur de la jambe, l'étrier va sous le pied. */
function stirrups(model, look, st, F, gear, color, add) {
  const w = st.western;
  const ks = stirrupScale(look);
  for (const side of [1, -1]) {
    const flen = FENDER.len * F.k;
    const fender = add(model.body, fenderGeometry(F, side, flen, w.tool), carvedMat(color, w.tool));
    const end = fenderEndOf(F, side, flen);
    const iron = westernStirrup(w.stirrup, color, ks, gear.stirrups ? gearColor(gear.stirrups) : null);
    iron.position.set(end[0], end[1] - STIRRUP_TOP * ks, end[2]);
    add.group(model.body, iron);
    add.saddle.stirrups.push({
      side, iron, leather: fender, k: F.k,
      // (le pied pose un peu vers le cheval, là où l'ouvre-pied est le plus large)
      tread: new THREE.Vector3(-side * 0.006, STIRRUP_FLOOR, 0).multiplyScalar(ks),
      fender: fenderFit(F, side, { flen, tool: w.tool, lift: STIRRUP_TOP * ks }),
    });
  }
}

/** Sangle arrière : une lanière de cuir qui pend un peu sous le ventre, derrière la jambe du cavalier. */
function backCinch(model, F, color, add) {
  const { torso } = model.sdf;
  const { R } = model.dims;
  const pts = loop(torso, [0, model.y0 - R * 0.2, F.zSeat - 0.23 * F.k], 26, 0.012, deg(16), deg(-196));
  for (const [i, p] of pts.entries()) p.y -= 0.016 * F.k * Math.max(0, Math.sin((Math.PI * i) / (pts.length - 1))) ** 3;
  const mesh = add.skin(add(model.body, strap(pts, 0.021 * F.k, 0.0035), P.leatherMat(color)));
  mesh.userData.girthBuckle = true; // (la scène où l'on selle cache les sangles du jeu : elle a la sienne)
}

/**
 * Sangle de mohair : elle part sous la jupe, là où la selle porte son anneau, et descend en biais jusqu'au passage de
 * sangle, juste derrière les coudes.
 */
function cinch(model, F, gear, add) {
  const zLow = (model.dims.zGirth ?? F.zSeat + model.dims.L * 0.13) - 0.06 * F.k; // (une main derrière le coude)
  const soft = gear.girth?.item === 'girthSheep';
  const cloth = soft ? P.fleeceMat(0xf3ece0) : mohairMat(gear.saddle.item === 'saddleBarrel' ? 'black' : 0xd8c7a2);
  add(model.body, strap(girthLine(model, { zTop: Math.min(zLow, F.zSeat + 0.17 * F.k), zLow, from: 24 }), 0.047, soft ? 0.011 : 0.006), cloth);
}

export function westernSaddleWorn(model, look, gear, add) {
  const st = SADDLE_STYLES[gear.saddle.item];
  const color = gearColorKey(gear.saddle) ?? 'tan';
  const F = frameOn(model, st, horsePad(model, gear, add, st));
  seat(model, st, F, color, add);
  tree(model, st, F, color, add);
  stirrups(model, look, st, F, gear, color, add);
  backCinch(model, F, color, add);
  cinch(model, F, gear, add); // (en dernier : la scène où l'on selle refait la dernière pièce, la sangle)
}
