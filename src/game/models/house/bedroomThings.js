// La chambre de la maison : le lit et sa couette, le cheval en peluche, la table de nuit, le coffre, l'étagère des
// coupes et des flots gagnés, la guirlande. Repère de la maison (houseInterior.js).

import * as THREE from 'three';

import { tendril } from '../../care/objects/tendril.js';
import { patchworkTexture } from './patchworkTexture.js';
import { TintBatch, pillow, roundBox, turned } from '../tintKit.js';

const FLOOR = 0.14;
const BED = { x: -3.4, z: -2.22, w: 1.6, len: 2.2 };
export const CHEST = { x: -3.4, z: -0.84 };
const WALL = -3.4;
const WOOD = 0x8a6440;
const BRASS = 0xb08d4c;

/** Le haut cintré de la tête de lit, du poteau de droite à celui de gauche (repère de la tête de lit). */
const ARCH = Array.from({ length: 13 }, (_, i) => [BED.w * (0.5 - i / 12), 0.36 + 0.15 * Math.sin((i / 12) * Math.PI)]);

function bedFrame(b) {
  const { x, z, w, len } = BED;
  const [head, foot] = [z - len / 2, z + len / 2];
  for (const s of [-1, 1]) {
    b.tint('matte', WOOD, roundBox(0.05, 0.2, len, 0.012), { at: [x + s * (w / 2 - 0.01), 0.42, z] });
    for (const [pz, h] of [[head, 0.98], [foot, 0.68]]) {
      b.tint('matte', WOOD, turned([[0, 0], [0.034, 0], [0.042, 0.1], [0.032, 0.2], [0.036, h - 0.12], [0.028, h - 0.06], [0.042, h - 0.02], [0.03, h + 0.02], [0, h + 0.035]], 14), { at: [x + s * w * 0.5, FLOOR, pz] });
    }
  }
  // (la tête de lit cintrée, à lames)
  const arch = new THREE.Shape([[-w / 2, 0], [w / 2, 0], ...ARCH].map(([px, py]) => new THREE.Vector2(px, py)));
  b.tint('matte', 0x94704a, new THREE.ExtrudeGeometry(arch, { depth: 0.035, bevelEnabled: false }), { at: [x, 0.62, head - 0.018], shade: (p, c) => { if (Math.abs((((p.x + 10) % 0.2) / 0.2) - 0.5) > 0.47) c.multiplyScalar(0.6); } });
  b.tint('matte', 0x94704a, roundBox(w, 0.3, 0.036, 0.01), { at: [x, 0.52, foot] });
  b.tint('cloth', 0xe9e4d8, roundBox(w - 0.08, 0.24, len - 0.06, 0.06, 4), { at: [x, 0.56, z] });
}

/** La couette, dans son propre groupe (le lit défait la déplace) : elle retombe des deux côtés. */
export function quilt() {
  const [half, len] = [BED.w / 2 + 0.01, 1.55];
  const spread = half + 0.26;
  const geo = new THREE.PlaneGeometry(spread * 2, len, 48, 34).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, z] = [p.getX(i), p.getZ(i)];
    const over = Math.max(0, Math.abs(u) - half);
    const puff = 0.022 * Math.abs(Math.sin(u * 8.4)) ** 0.6 * Math.abs(Math.sin((z + 0.02) * 8.1)) ** 0.6;
    const wave = 0.012 * Math.sin(u * 3.1 + z * 4.3) + (over > 0 ? 0.012 * Math.sin(z * 15) : 0);
    p.setXYZ(i, over > 0 ? Math.sign(u) * (half + 0.012 + wave) : u, puff + wave - over, z);
  }
  geo.computeVertexNormals();
  const cover = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: patchworkTexture(), roughness: 0.97, side: THREE.DoubleSide }));
  cover.castShadow = true;
  cover.receiveShadow = true;
  const b = new TintBatch();
  b.tint('cloth', 0xe9e2d2, roundBox(BED.w + 0.04, 0.05, 0.2, 0.024, 3), { at: [0, 0.045, -len / 2 + 0.1] });
  const g = new THREE.Group();
  g.add(cover);
  b.build(g, { shadow: true });
  return g;
}

/** Le cheval en peluche, assis contre l'oreiller. */
function plush(b) {
  const at = [-3.02, 0.74, -2.68];
  const rot = [0, 0.35, 0];
  const put = (color, geo, [x, y, z], scale = null) => {
    const turn = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(...rot));
    b.tint('cloth', color, geo, { at: [at[0] + turn.x, at[1] + turn.y, at[2] + turn.z], rot, scale });
  };
  const [fur, cream, mane] = [0x9a6a44, 0xe6d8bc, 0x4a3022];
  put(fur, new THREE.SphereGeometry(0.085, 16, 12), [0, 0.085, 0], [1, 1.12, 0.92]);
  put(fur, new THREE.SphereGeometry(0.062, 16, 12), [0, 0.215, 0.02]);
  put(cream, new THREE.SphereGeometry(0.043, 14, 10), [0, 0.196, 0.074], [1, 0.85, 1.05]);
  for (const s of [-1, 1]) {
    put(fur, new THREE.ConeGeometry(0.018, 0.045, 8), [s * 0.036, 0.283, 0.012]);
    put(0x15100d, new THREE.SphereGeometry(0.0075, 8, 6), [s * 0.036, 0.232, 0.068]);
    put(fur, tendril([[s * 0.05, 0.05, 0.04], [s * 0.075, 0.03, 0.12], [s * 0.08, 0.03, 0.17]], () => 0.027, { segs: 8, sides: 10 }), [0, 0, 0]);
    put(cream, new THREE.SphereGeometry(0.03, 10, 8), [s * 0.08, 0.03, 0.175]);
    put(fur, tendril([[s * 0.07, 0.13, 0.03], [s * 0.1, 0.09, 0.07], [s * 0.095, 0.05, 0.1]], () => 0.021, { segs: 8, sides: 10 }), [0, 0, 0]);
  }
  for (let i = 0; i < 6; i++) put(mane, new THREE.SphereGeometry(0.02, 8, 6), [0, 0.285 - i * 0.026, -0.022 - i * 0.011]);
}

/** La table de nuit : le pied de lampe (l'abat-jour est à part, il éclaire), un réveil, un livre. */
function bedside(b) {
  const [x, y, z] = [-4.5, 0.735, -3.05];
  b.tint('glossy', 0x6f8f8c, turned([[0, 0], [0.05, 0], [0.055, 0.01], [0.035, 0.03], [0.062, 0.085], [0.045, 0.14], [0.014, 0.165], [0.012, 0.2]], 22), { at: [x, y, z] });
  b.tint('matte', 0x7a3a30, new THREE.BoxGeometry(0.13, 0.028, 0.19), { at: [x + 0.15, y + 0.014, z + 0.08], rot: [0, 0.35, 0] });
  b.tint('matte', 0x33485a, new THREE.BoxGeometry(0.12, 0.022, 0.18), { at: [x + 0.15, y + 0.039, z + 0.08], rot: [0, 0.1, 0] });
  b.tint('metal', BRASS, new THREE.CylinderGeometry(0.036, 0.036, 0.03, 22).rotateX(Math.PI / 2), { at: [x - 0.13, y + 0.045, z + 0.1], rot: [0, 0.25, 0] });
  b.tint('matte', 0xf4efe0, new THREE.CircleGeometry(0.031, 22), { at: [x - 0.1262, y + 0.045, z + 0.1152], rot: [0, 0.25, 0] });
  for (const s of [-1, 1]) b.tint('metal', BRASS, new THREE.SphereGeometry(0.014, 10, 8), { at: [x - 0.13 + s * 0.02, y + 0.088, z + 0.1] });
}

/** Le coffre au pied du lit, ses ferrures, un plaid plié dessus. */
function chest(b) {
  const { x, z } = CHEST;
  b.tint('matte', 0x7d5a38, roundBox(1.12, 0.36, 0.4, 0.012), { at: [x, FLOOR + 0.2, z], shade: (p, c) => { if (Math.abs((((p.y + 2) % 0.12) / 0.12) - 0.5) > 0.44) c.multiplyScalar(0.6); } });
  b.tint('matte', 0x86623e, roundBox(1.16, 0.06, 0.44, 0.02, 3), { at: [x, FLOOR + 0.41, z] });
  for (const s of [-1, 1]) b.tint('matte', 0x2d2c2b, new THREE.BoxGeometry(0.045, 0.465, 0.452), { at: [x + s * 0.38, FLOOR + 0.2145, z] });
  b.tint('metal', BRASS, roundBox(0.07, 0.09, 0.02, 0.006), { at: [x, FLOOR + 0.33, z + 0.205] });
  for (let i = 0; i < 2; i++) b.tint('cloth', 0xb9a27a, roundBox(0.46 - i * 0.02, 0.042, 0.32, 0.018, 3), { at: [x - 0.2, FLOOR + 0.465 + i * 0.043, z], rot: [0, 0.06 * i, 0] });
}

/** Une coupe gagnée. */
function trophy(b, at, k) {
  const color = k > 1 ? BRASS : 0xaeb3b5;
  b.tint('matte', 0x2f2a27, roundBox(0.08, 0.04, 0.08, 0.004), { at: [at[0], at[1] + 0.02, at[2]] });
  b.tint('metal', color, turned([[0, 0.04], [0.03, 0.042], [0.009, 0.062], [0.009, 0.09], [0.034, 0.112], [0.046, 0.19], [0.042, 0.19], [0.026, 0.112]], 22), { at, scale: [k, k, k] });
  for (const s of [-1, 1]) b.tint('metal', color, new THREE.TorusGeometry(0.024 * k, 0.0035 * k, 6, 14), { at: [at[0] + s * 0.054 * k, at[1] + 0.155 * k, at[2]] });
}

/** Un flot de concours : la cocarde plissée et ses deux rubans. */
function rosette(b, [x, y, z], color) {
  const frill = turned([[0.02, 0], [0.05, 0.006], [0.058, 0]], 40).rotateX(Math.PI / 2);
  b.tint('cloth', color, frill, { at: [x, y, z + 0.008], shade: (p, c) => c.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(Math.atan2(p.y, p.x) * 11))) });
  b.tint('matte', 0xd2ab52, new THREE.CylinderGeometry(0.024, 0.024, 0.012, 22).rotateX(Math.PI / 2), { at: [x, y, z + 0.014] });
  for (const s of [-1, 1]) {
    const ribbon = new THREE.Shape([[-0.014, 0], [0.014, 0], [0.014, -0.17], [0, -0.155], [-0.014, -0.17]].map((p) => new THREE.Vector2(...p)));
    b.tint('cloth', s > 0 ? color : 0xf2ead8, new THREE.ShapeGeometry(ribbon), { at: [x + s * 0.016, y - 0.03, z + 0.004 + (s > 0 ? 0.002 : 0)], rot: [0, 0, s * 0.12] });
  }
}

/** Au mur, près de la fenêtre : l'étagère des coupes, et les flots qui pendent dessous. */
function prizes(b) {
  const [x0, x1, y] = [-2.42, -1.66, 1.98];
  b.tint('matte', WOOD, roundBox(x1 - x0, 0.03, 0.17, 0.006), { at: [(x0 + x1) / 2, y, WALL + 0.09] });
  [[0.15, 0.9], [0.38, 1.15], [0.61, 0.85]].forEach(([dx, k]) => trophy(b, [x0 + dx, y + 0.015, WALL + 0.09], k));
  [0xa8322a, 0x2f5a86, 0xc79a34, 0x4c7a4a].forEach((color, i) => rosette(b, [x0 + 0.1 + i * 0.187, y - 0.13 - (i % 2) * 0.03, WALL + 0.012], color));
}

/** La guirlande enroulée sur la tête de lit : son fil (peint) et ses ampoules (lampMat). */
function fairyLights(b, lampMat) {
  const dip = (i) => (i % 2 ? 0.035 : -0.02);
  const points = ARCH.map(([x, y], i) => [BED.x + x, 0.62 + y + dip(i), BED.z - BED.len / 2 + 0.035]);
  b.tint('matte', 0x3a4236, tendril(points, () => 0.003, { segs: 60, sides: 5 }));
  const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 8, 6), lampMat, 22);
  const [m, at] = [new THREE.Matrix4(), new THREE.Vector3()];
  for (let i = 0; i < bulbs.count; i++) {
    line.getPointAt((i + 0.5) / bulbs.count, at);
    bulbs.setMatrixAt(i, m.makeTranslation(at.x, at.y - 0.014, at.z + 0.006));
  }
  return bulbs;
}

export function bedroomThings(lampMat) {
  const b = new TintBatch();
  [bedFrame, plush, bedside, chest, prizes].forEach((build) => build(b));
  for (const [x, turn] of [[-3.78, 0.05], [-3.03, -0.07]]) b.tint('cloth', 0xf3efe5, pillow(0.66, 0.44, 0.19), { at: [x, 0.77, -2.94], rot: [0.34, turn, 0] });
  const group = new THREE.Group();
  group.add(fairyLights(b, lampMat));
  b.build(group, { shadow: true });
  return group;
}
