// La selle anglaise portée (mixte, dressage, obstacle, randonnée, poney, course, amazone) : elle épouse le dos et les
// flancs mesurés de chaque cheval. Siège et panneaux (saddleSeat.js), quartiers qui passent sous le siège, petits
// quartiers bombés sur les étrivières, boudins, étriers, sangle. Tout ce qui est de la même matière ne fait qu'un
// maillage (pieceBatch), sauf les étrivières et les étriers : ils se mettent à la jambe du cavalier (fitStirrup).

import * as THREE from 'three';

import { gearColor, horsePad, pieceBatch, stirrupLeather, strap } from '../gearModels.js';
import { colorStirrup, girthLine } from './classicWorn.js';
import { FLAP } from './saddlePad.js';
import { cantleArc, seatPanels, seatPieces } from './saddleSeat.js';
import { rayHit, sdfNormal } from './sdf.js';
import { loft, solid } from './shapes.js';
import { SADDLE_STYLES, TACK_PARTS as P, flapOutline, sideHorns } from './tackModels.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** De combien le haut du quartier passe sous le siège (rad), et de combien la sangle passe sous le quartier (degrés). */
const TUCK = { flap: 0.24, girth: 14 };
/** Écarts au tapis (m) : le quartier, son fil, ses boudins, l'étrivière ; le petit quartier, posé sur ses bords, bombé. */
const LIFT = { flap: 0.006, thread: 0.0072, roll: 0.018, leather: 0.022, skirt: 0.011, bulge: 0.017 };
/** Le petit quartier, en parts du quartier : son milieu, sa demi-largeur, sa longueur ; où il s'arrondit. */
const SKIRT = { at: 0.15, wide: 0.33, long: 0.27, round: 0.45 };
const GIRTH = { leather: 0x3b2110, fleece: 0xf3ece0 };

/** La selle sur ce cheval : échelle, places, et onFlank(side, out) → un point du flanc, écarté de la robe. */
function frameOn(model, st) {
  const { torso } = model.sdf;
  const { L, R } = model.dims;
  const k = L / 1.5; // (les cotes des selles sont pour un cheval de 1,5 m de corps, repère du modèle)
  const zSeat = -L * 0.05; // (là où s'assoit le cavalier : src/game/Player.js)
  const len = st.len * k;
  const zc = zSeat + len * FLAP.ahead;
  const onFlank = (side, out) => (s, t) => {
    const a = FLAP.from + t / R;
    const p = rayHit(torso, [0, model.y0 - R * 0.15, zc + s], [side * Math.sin(a), Math.cos(a), 0], 1.5);
    return p.addScaledVector(sdfNormal(torso, p, 0.004), typeof out === 'function' ? out(s) : out).toArray();
  };
  return { model, st, k, R, zSeat, len, zc, z0: zSeat - len * 0.55, z1: zSeat + len * 0.45, onFlank };
}

/** Le siège, son jonc, ses panneaux ; note le dessus du siège pour le cavalier (riderFit.js). */
function seat(F, color, add, batch) {
  const { model, st, k } = F;
  const secs = P.seatSections(st, 0).map((sec) => {
    const z = F.zSeat + (sec.p[2] / st.len) * F.len;
    const h = (sec.p[1] - st.dip) * k; // hauteur au-dessus du creux
    return { p: [0, model.backTop(z) + 0.02 + h, z], rx: sec.rx * k, ry: 0.02 * k, ryb: 0.03 * k + h };
  });
  // (coupes de centre y, de demi-largeur rx, le dessus ry au-dessus du centre, en superellipse d'exposant 2,6)
  add.saddle = { parent: model.body, seat: secs.map((sec) => ({ z: sec.p[2], y: sec.p[1], ry: sec.ry, rx: sec.rx })), stirrups: [] };
  const { shell, welt } = seatPieces(cantleArc(secs, k, st.seatW), P.tube);
  batch.put(shell, P.leatherDS(color));
  batch.put(welt, P.edgeMat(color));
  for (const panel of seatPanels(secs, k, model.backTop)) batch.put(panel, P.leatherDS(color));
  // (siège en daim posé 6 mm au-dessus du cuir : à 2 mm, les deux surfaces se mêlaient en plaques claires et foncées)
  const inner = secs.slice(1, 7).map((sec) => ({ ...sec, p: [0, sec.p[1] + 0.016, sec.p[2]], rx: sec.rx * 0.8, ry: 0.01, ryb: 0.01 }));
  batch.put(solid(loft(inner, { radial: 12, sub: 2, round: [0.3, 0.3] })), st.quilted ? P.quiltMat(0x2b2522) : P.suedeMat(color));
}

/** Contour du petit quartier (v : 0 en haut, 1 en bas) → [arrière, avant] (m) ; width : la largeur du quartier. */
export const skirtOutline = (width) => (v) => {
  const round = v > SKIRT.round ? Math.sqrt(Math.max(0.015, 1 - ((v - SKIRT.round) / (1 - SKIRT.round)) ** 2)) : 1;
  const half = SKIRT.wide * width * round;
  return [SKIRT.at * width - half, SKIRT.at * width + half];
};

/** Boudin de cuir le long de points du quartier. */
const roll = (pts, rx, ry) => loft(pts.map((p, i) => ({ p, rx, ry: ry(i / (pts.length - 1)) })), { radial: 8, sub: 2, round: [0.8, 0.8] });

/** Un quartier, son petit quartier, ses surpiqûres, son boudin et son taquet. */
function flap(F, side, color, padT, batch) {
  const { st, k, R } = F;
  const leather = P.leatherDS(color);
  const outline = flapOutline(st, k);
  const long = st.flap[0] * k;
  // (son haut passe sous le siège : plus de bande de tapis entre les deux)
  const tuck = TUCK.flap * R;
  const tucked = (out) => (s, t) => F.onFlank(side, out)(s, t - tuck);
  const sheet = (shape, length, out) => {
    const map = tucked(out);
    batch.put(P.plate(shape, length, map, 7, 11), leather);
    batch.put(P.tube(P.plateEdge(shape, length, map), 0.0035, true, 4), P.edgeMat(color));
  };
  sheet((v) => outline(Math.max(0, (v * (long + tuck) - tuck) / long)), long + tuck, padT + LIFT.flap);
  batch.put(P.stitchGeometry(P.plateStitchPath(outline, long, F.onFlank(side, padT + LIFT.thread))), P.stitchMat(color));
  if (!st.race) {
    const width = st.flap[1] * k;
    const bulge = (s) => padT + LIFT.skirt + LIFT.bulge * Math.max(0, 1 - ((s / width - SKIRT.at) / SKIRT.wide) ** 4);
    sheet(skirtOutline(width), long * SKIRT.long + tuck, bulge);
  }
  const map = F.onFlank(side, padT + LIFT.roll);
  if (st.knee) {
    // (il part de sous le petit quartier)
    const pts = [0, 1, 2, 3, 4].map((i) => SKIRT.long * 0.8 + i * 0.11 * (0.6 + st.knee * 0.4)).map((v) => map(outline(v)[1] - 0.04 * k, v * long));
    batch.put(roll(pts, (0.016 + st.knee * 0.008) * k, (f) => (0.01 + st.knee * 0.006 * Math.sin(f * Math.PI)) * k), leather);
  }
  if (st.blocks) batch.put(roll([0.05, 0.15, 0.25, 0.32].map((v) => map(outline(v)[0] + 0.045 * k, v * long)), 0.02 * k, () => 0.014 * k), leather);
}

/** Étrivière le long du quartier, puis l'étrier qui pend. */
function stirrup(F, side, { color, padT, gear, add }) {
  const { st, k, model } = F;
  const outline = flapOutline(st, k);
  const map = F.onFlank(side, padT + LIFT.leather);
  const low = st.race ? 0.6 : 0.85;
  const pts = Array.from({ length: 7 }, (_, i) => 0.04 + (i / 6) * (low - 0.04))
    .map((v) => map(outline(v)[0] * 0.3 + outline(v)[1] * 0.7 - 0.02 * k, v * st.flap[0] * k));
  const leather = add(model.body, stirrupLeather(pts, k), P.edgeMat(color));
  const end = pts.at(-1);
  const ironK = (st.race ? 0.75 : 1) * k;
  const size = Math.round(ironK * 100) / 100;
  const iron = gear.stirrups ? colorStirrup(size, gearColor(gear.stirrups)) : P.stirrupIron(size);
  iron.position.set(end[0] + side * 0.014, end[1] - 0.055 * ironK, end[2]);
  iron.rotation.z = side * 0.25;
  add.group(model.body, iron);
  add.saddle.stirrups.push({
    side, iron, leather, pts: pts.map((p) => V(...p)), k, ironK,
    // (dessus de la grille de l'étrier, repère de l'étrier ; bout de l'étrivière, depuis l'étrier)
    tread: V(0, -0.012 * ironK, 0), hang: V(-side * 0.014, 0.055 * ironK, 0),
  });
}

/** Sacoches et paquetage (randonnée). */
function bags(F, color, batch) {
  const { model, k, z0, st } = F;
  const tilted = (a) => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
  for (const s of [1, -1]) {
    const p = rayHit(model.sdf.torso, [0, model.y0, z0 - 0.02 * k], [s * 0.75, 0.66, 0], 1.2);
    batch.put(P.shared('gearBag', () => new THREE.BoxGeometry(0.05, 0.12, 0.14)), P.leatherDS(color), { pos: V(p.x + s * 0.022, p.y - 0.045, p.z), quat: tilted(s * 0.75) });
    batch.put(P.shared('gearBagLid', () => new THREE.BoxGeometry(0.056, 0.04, 0.145)), P.edgeMat(color), { pos: V(p.x + s * 0.008, p.y - 0.005, p.z), quat: tilted(s * 0.75) });
  }
  const top = V(0, model.backTop(z0) + 0.02 + (st.cantle - st.dip) * k + 0.03, z0 - 0.05 * k);
  batch.put(P.shared('gearRoll', () => new THREE.CylinderGeometry(0.045, 0.045, 0.32, 12)), P.clothMat(0x4f6b3a), { pos: top, quat: tilted(Math.PI / 2) });
}

/** Sangle sous le ventre, juste derrière les coudes : elle sort de sous le quartier (en mouton : plus large, toute douce). */
function girth(F, gear, padT, add) {
  const { model, st, k, R } = F;
  const isSoft = gear.girth?.item === 'girthSheep';
  const lowest = THREE.MathUtils.radToDeg(FLAP.from + (st.flap[0] * k) / R); // (le bas du quartier, depuis l'échine)
  const [back, front] = flapOutline(st, k)(0.9);
  const line = girthLine(model, {
    zTop: F.zc + (back + front) / 2, zLow: (model.dims.zGirth ?? F.zSeat + model.dims.L * 0.13) - (isSoft ? 0.05 * k : 0),
    from: 90 - lowest + TUCK.girth, ends: padT - 0.001,
  });
  add(model.body, strap(line, isSoft ? 0.042 : 0.03, isSoft ? 0.011 : 0.005), isSoft ? P.fleeceMat(GIRTH.fleece) : P.leatherMat(GIRTH.leather));
}

/** Pose la selle et son tapis. (Le tapis en premier, la sangle en dernier : la scène où l'on selle s'y fie.) */
export function englishSaddleWorn(model, gear, add) {
  const st = SADDLE_STYLES[gear.saddle.item] ?? SADDLE_STYLES.saddle;
  const color = gear.saddle.leather ?? gearColor(gear.saddle, 0x5a3418);
  const F = frameOn(model, st);
  const padT = horsePad(model, gear, add, st);
  const batch = pieceBatch(model.body, add);
  seat(F, color, add, batch);
  for (const side of [1, -1]) {
    flap(F, side, color, padT, batch);
    if (st.side && side < 0) continue; // (amazone : un seul étrier, à gauche)
    stirrup(F, side, { color, padT, gear, add });
  }
  if (st.side) {
    const zH = F.z1 - 0.03 * F.k;
    sideHorns(model.body, add, P.leatherMat(color), [0, model.backTop(zH) + 0.02 + (st.pommel - st.dip) * F.k, zH], F.k);
  }
  if (st.bags) bags(F, color, batch);
  batch.flush();
  girth(F, gear, padT, add);
}
