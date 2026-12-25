// Le pique-nique de la balade : une couverture à carreaux étalée dans l'herbe, un panier d'osier avec son pain et ses
// pommes, une gourde et des gobelets, deux seaux d'eau pour les chevaux.

import * as THREE from 'three';

import { noise3 } from '../models/noise3.js';
import { yardKit } from '../models/yardKit.js';
import { tinted } from './tinted.js';

const CLOTH = { wide: 2, deep: 1.6, check: 0.125 }; // (m ; check : côté d'un carreau)
const REDS = [0xe8e0d0, 0xc4736a, 0x9a2f2a]; // (vichy : fil clair, croisé, plein)
const BASKET = { x: 0.52, z: -0.34, turn: 0.5, wide: 1.45, foot: 0.17, rim: 0.23, tall: 0.23, around: 26, rows: 7 };
const WICKER = [0xa9814d, 0x8a6236];
const FOOD = [[-0.42, 0.28], [-0.27, 0.4], [-0.55, 0.45]]; // (x, z des pommes sur la nappe)
const CUPS = [[-0.62, -0.28, 0x4f7f9a], [-0.38, -0.44, 0xd2a13a], [-0.1, -0.3, 0x5f8a5a]];
const PAILS = [[1.65, 0.35], [1.95, -0.25]];

const checkOf = (x, z) => REDS[(Math.floor(x / CLOTH.check) & 1) + (Math.floor(z / CLOTH.check) & 1)];

/** La couverture : elle épouse le sol, avec ses plis et un coin rabattu. */
function blanket(floor) {
  const [nx, nz] = [CLOTH.wide / CLOTH.check, Math.round(CLOTH.deep / CLOTH.check)];
  const geo = new THREE.PlaneGeometry(CLOTH.wide, CLOTH.deep, nx, nz).rotateX(-Math.PI / 2).toNonIndexed();
  const { position } = geo.attributes;
  const colors = new Float32Array(position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i += 3) {
    const middle = [0, 1, 2].reduce(([x, z], k) => [x + position.getX(i + k) / 3, z + position.getZ(i + k) / 3], [CLOTH.wide, CLOTH.deep]);
    c.set(checkOf(...middle));
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const corner = Math.max(0, x / CLOTH.wide + z / CLOTH.deep - 0.72);
    const fold = (noise3(x * 2.6 + 4, 0, z * 2.6) - 0.5) * 0.07;
    position.setXYZ(i, x - corner * 1.1, floor(x, z) + 0.035 + Math.max(-0.02, fold) + Math.sin(Math.min(1, corner * 3.6) * Math.PI) * 0.1 + corner * 0.05, z - corner * 0.8);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Le panier : l'osier tressé, un brin devant, un brin derrière ; son anse ; le pain et un torchon qui dépassent. */
function basket(add) {
  const { wide, foot, rim, tall, around, rows } = BASKET;
  const wall = new THREE.CylinderGeometry(rim, foot, tall, around, rows, true).toNonIndexed();
  const { position } = wall.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const weave = Math.round((Math.atan2(z, x) / (Math.PI * 2)) * around) + Math.round((y / tall + 0.5) * rows);
    const out = 1 + (weave % 2 ? 0.045 : -0.02);
    position.setXYZ(i, x * out * wide, y + tall / 2, z * out);
  }
  wall.computeVertexNormals();
  const twig = (x, y, z) => WICKER[(Math.round((Math.atan2(z, x / wide) / (Math.PI * 2)) * around) + Math.round((y / tall) * rows)) & 1];
  add(tinted(wall, twig));
  add(tinted(new THREE.CircleGeometry(rim * 0.96, 18).rotateX(-Math.PI / 2).scale(wide, 1, 1), 0x3d2c1a), [0, tall * 0.62, 0]);
  add(tinted(new THREE.TorusGeometry(rim, 0.02, 6, 28).rotateX(Math.PI / 2).scale(wide, 1, 1), WICKER[1]), [0, tall, 0]);
  add(tinted(new THREE.TorusGeometry(rim * 1.02, 0.017, 6, 20, Math.PI), WICKER[0]), [0, tall, 0]);
  add(tinted(new THREE.SphereGeometry(0.055, 9, 7).scale(3.3, 0.9, 1), 0xb87f3e), [0.03, tall + 0.05, 0.05], [0, 0.35, 0.28]);
  add(tinted(new THREE.SphereGeometry(0.13, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.55, 1), 0xdfe3e4), [-0.16, tall * 0.9, -0.03], [0.1, 0.4, 0.2]);
  for (const [x, z] of [[0.17, -0.1], [0.07, -0.13]]) add(tinted(new THREE.SphereGeometry(0.047, 8, 6), 0xa8322a), [x, tall + 0.01, z]);
}

function drinks(add) {
  for (const [x, z] of FOOD) add(tinted(new THREE.SphereGeometry(0.047, 9, 7).scale(1, 0.92, 1), 0xb0352b), [x, 0.09, z]);
  for (const [x, z, color] of CUPS) add(tinted(new THREE.CylinderGeometry(0.04, 0.032, 0.085, 10), color), [x, 0.09, z]);
  add(tinted(new THREE.CylinderGeometry(0.055, 0.058, 0.25, 12), 0x3f6b58), [-0.12, 0.17, -0.02]);
  add(tinted(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 10), 0xcfd3d4), [-0.12, 0.325, -0.02]);
}

/** Le pique-nique en { x, z, turn }, dans le lot batch (matière paint : couleurs des sommets) ; ground(x, z). */
export function picnic(batch, { x, z, turn }, { ground, paint }) {
  const [cos, sin, top] = [Math.cos(turn), Math.sin(turn), ground(x, z)];
  const floor = (lx, lz) => ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - top;
  const add = (geo, at = null, rot = null) => batch.add(geo, paint, at, rot);
  batch.local([x, top, z], turn, () => {
    add(blanket(floor));
    drinks(add);
    batch.local([BASKET.x, floor(BASKET.x, BASKET.z) + 0.05, BASKET.z], BASKET.turn, () => basket(add));
    const put = yardKit(batch);
    PAILS.forEach(([px, pz], i) => put?.('bucket', [px, floor(px, pz), pz], i * 2.1));
  });
}
