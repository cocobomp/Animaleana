// Une vraie fenêtre de ferme, dans l'épaisseur du mur : tour en pierre, embrasure, croisée à petits bois et vitre en
// retrait, appui, volets ouverts et jardinière fleurie. Le mur est percé derrière elle (hole, wallShade.js).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { add } from './interiorKit.js';
import { MeshBatch } from './shapes.js';
import { snowLedge } from './snowEdges.js';
import { yardKit } from './yardKit.js';

// (m) wood : le dormant autour des vitres ; stone : le tour en pierre, sur la façade ; glass : la vitre, sous la façade.
const FRAME = { wood: 0.06, stone: 0.13, lintel: 0.17, glass: -0.115, reveal: 0.12 };
const SHUTTER = { gap: 0.02, extra: 0.02, thick: 0.045 };
const SILL = { over: 0.17, thick: 0.07, out: 0.15 };

const shutterWidth = (w) => w / 2 + SHUTTER.extra + FRAME.wood;

/** L'ouverture d'une fenêtre, pour l'ombre et le trou du mur (wallShade.js). Mêmes réglages que deepWindow. */
export function windowOpening({ at, dir = 1, alongX = true, w = 0.95, h = 1.05, shutters = true }) {
  const u = alongX ? at[0] : at[2];
  const half = { u: w / 2 + FRAME.wood, y: h / 2 + FRAME.wood };
  const side = half.u + FRAME.stone + (shutters ? SHUTTER.gap + shutterWidth(w) : 0);
  const sill = w / 2 + SILL.over;
  return {
    axis: alongX ? 2 : 0, sign: dir, out: 0.05,
    u0: u - side, u1: u + side, y0: at[1] - half.y - SILL.thick, y1: at[1] + half.y + (shutters ? 0 : FRAME.lintel),
    sill: { u0: u - sill, u1: u + sill, out: SILL.out },
    hole: { u0: u - half.u, u1: u + half.u, y0: at[1] - half.y, y1: at[1] + half.y },
  };
}

/** Le tour : jambages et linteau en pierre, appui, et l'embrasure enduite jusqu'à la croisée. */
function surround(g, K, { w, h }) {
  const [ow, oh] = [w + FRAME.wood * 2, h + FRAME.wood * 2];
  const jamb = ow / 2 + FRAME.stone / 2;
  for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(FRAME.stone, oh, 0.05), K.sill, [s * jamb, 0, -0.005]);
  add(g, new THREE.BoxGeometry(ow + FRAME.stone * 2 + 0.08, FRAME.lintel, 0.07), K.sill, [0, oh / 2 + FRAME.lintel / 2, 0.005]);
  add(g, new THREE.BoxGeometry(w + SILL.over * 2, SILL.thick, SILL.out + FRAME.reveal), K.sill, [0, -oh / 2 - SILL.thick / 2, (SILL.out - FRAME.reveal) / 2]);
  const deep = [FRAME.reveal, -FRAME.reveal / 2 - 0.01];
  for (const s of [-1, 1]) add(g, new THREE.PlaneGeometry(deep[0], oh), K.wall, [s * (ow / 2), 0, deep[1]], [0, -s * Math.PI / 2, 0], false);
  add(g, new THREE.PlaneGeometry(ow, deep[0]), K.wall, [0, oh / 2, deep[1]], [Math.PI / 2, 0, 0], false);
}

/** La croisée : dormant, deux battants, deux petits bois par battant, et la vitre derrière. */
function casement(g, K, { w, h }) {
  const [z, t] = [FRAME.glass + 0.03, FRAME.wood];
  for (const s of [-1, 1]) {
    add(g, new THREE.BoxGeometry(w + t * 2, t, 0.05), K.trim, [0, s * (h + t) / 2, z], null, false);
    add(g, new THREE.BoxGeometry(t, h, 0.05), K.trim, [s * (w + t) / 2, 0, z], null, false);
    add(g, new THREE.BoxGeometry(w, 0.03, 0.03), K.trim, [0, s * h / 6, z], null, false);
  }
  add(g, new THREE.BoxGeometry(0.075, h, 0.055), K.trim, [0, 0, z], null, false);
  add(g, new THREE.BoxGeometry(w, h, 0.02), K.glass, [0, 0, FRAME.glass], null, false);
}

/** Deux volets ouverts contre le mur : barres et écharpe en Z (volets normands), gonds. */
function shutterPair(g, K, { w, h }) {
  const [sw, sh] = [shutterWidth(w), h + FRAME.wood * 2];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + FRAME.wood + FRAME.stone + SHUTTER.gap + sw / 2);
    add(g, new THREE.BoxGeometry(sw, sh, SHUTTER.thick), K.shutter, [x, 0, 0.035]);
    for (const k of [-0.34, 0.34]) add(g, new THREE.BoxGeometry(sw - 0.06, 0.08, 0.036), K.shutter, [x, k * h, 0.075], null, false);
    add(g, new THREE.BoxGeometry(0.075, h * 0.72, 0.034), K.shutter, [x, 0, 0.075], [0, 0, s * 0.6], false);
    for (const k of [-0.34, 0.34]) add(g, new THREE.BoxGeometry(0.2, 0.03, 0.02), K.iron, [x - s * (sw / 2 - 0.08), k * h, 0.1], null, false);
  }
}

/** Jardinière sous la fenêtre : terre, gazanias et fougères (sans les vrais modèles : des boules de fleurs). */
function flowerBox(g, K, { w, h }) {
  const y = -h / 2 - FRAME.wood - 0.22;
  add(g, new THREE.BoxGeometry(w + 0.2, 0.22, 0.24), K.shutter, [0, y, 0.2]);
  add(g, new THREE.BoxGeometry(w + 0.12, 0.04, 0.18), K.soil, [0, y + 0.1, 0.2], null, false);
  const b = new MeshBatch();
  const put = yardKit(b, (K.yard ??= {}));
  if (put) {
    const tufts = gfx.quality === 'high' ? 5 : 2;
    for (let i = 0; i < tufts; i++) {
      const fx = (i / (tufts - 1) - 0.5) * w * (tufts > 2 ? 0.86 : 0.5);
      put('gazania', [fx, y + 0.11, 0.17], [0.5, i * 2.3, 0], 2.9); // (penchés vers la cour : on voit les fleurs)
      if (i % 2 && tufts > 2) put('fern', [fx - w * 0.14, y + 0.08, 0.22], i, [0.62, 0.7, 0.45]);
    }
    b.build(g, { shadow: false });
    return;
  }
  for (let i = 0; i < 7; i++) {
    const [fx, fy] = [(i / 6 - 0.5) * (w + 0.02), y + 0.17 + (i % 2) * 0.04];
    add(g, new THREE.IcosahedronGeometry(0.1, 0), K.leaf, [fx, fy, 0.2 + (i % 2 ? 0.05 : -0.03)], [i, i * 2, 0], false);
    add(g, new THREE.IcosahedronGeometry(0.055, 1), i % 3 === 1 ? K.bloom2 : K.bloom, [fx + 0.03, fy + 0.09, 0.23], null, false);
  }
}

/**
 * Fenêtre complète. at : [x, y, z] du centre des vitres, 1 cm devant la face extérieure du mur ; dir : +1 / -1, côté du
 * mur vers lequel elle regarde ; alongX : le mur suit l'axe X (sinon Z). K : facadeKit.
 */
export function deepWindow(parent, K, { at, dir = 1, alongX = true, w = 0.95, h = 1.05, shutters = true, flowers = false }) {
  const g = new THREE.Group();
  g.position.set(...at);
  // (repère local : x le long du mur, z vers l'extérieur)
  const turned = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  const straight = dir > 0 ? 0 : Math.PI;
  g.rotation.y = alongX ? straight : turned;
  parent.add(g);
  surround(g, K, { w, h });
  casement(g, K, { w, h });
  if (shutters) shutterPair(g, K, { w, h });
  if (flowers) flowerBox(g, K, { w, h });
  // L'hiver, la neige coiffe l'appui et le linteau.
  const [edge, sillY, topY] = [w / 2 + SILL.over, -h / 2 - FRAME.wood + 0.02, h / 2 + FRAME.wood + FRAME.lintel];
  const ledges = [snowLedge([-edge, sillY, 0.1], [edge, sillY, 0.1], 0.05, at[0] + at[2]), snowLedge([-edge, topY, 0.03], [edge, topY, 0.03], 0.04, at[0] - at[2])];
  add(g, mergeGeometries(ledges), K.snow, [0, 0, 0], null, false);
  return g;
}
