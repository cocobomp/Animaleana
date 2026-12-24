// Andalousie et Pampa : village blanc, oliviers en terrasses et moulin ; estancia, corral rond et poteaux à perte de vue.

import * as THREE from 'three';

import { beam, painted, plain, rawStone, roofing, stone, wood, WOOD } from '../propKit.js';
import { noise3 } from '../shapes.js';
import { at, boardFence, dryWall, EAST, gableRoof, glass, house, mill, onGround, poles, SOUTH, WEST } from './kit.js';

const FACE_NORTH = Math.PI;
const FACE_EAST = Math.PI / 2;

/** Un cyprès : une flamme de feuillage sombre, bosselée. */
export function cypress(b, material, [x, y, z], tall = 8, seed = 0) {
  const prof = [[0.12, -0.3], [0.5, 0.35], [0.78, 1.6], [0.8, 3], [0.62, 5], [0.34, 6.8], [0, 8]];
  const geo = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 11);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + noise3(p.getX(i) * 2.4 + seed, p.getY(i) * 1.7, p.getZ(i) * 2.4) * 0.6;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  b.add(geo, material, [x, y, z], [0, seed, 0], [tall / 8, tall / 8, tall / 8]);
}

/** Le village blanc sur sa butte : des cubes chaulés serrés sous leurs tuiles, et le clocher. */
function whiteVillage(world, b, M) {
  const homes = [[-14, 0, 6, 5, 4.2, 0.2], [-7.5, 3, 6.5, 5.4, 5.6, -0.15], [-1, -2, 5.6, 5, 3.6, 0.1], [5.5, 1.5, 7, 5.6, 5.4, -0.25], [12.5, -1, 6, 5, 4, 0.2], [-10.5, 9, 6, 5, 7.2, 0.1], [2.5, 9, 6.4, 5.4, 7.6, -0.1], [9.5, 8.5, 5.6, 5, 6.6, 0.15], [17, 6, 5.4, 5, 5, -0.2]];
  homes.forEach(([dx, dz, w, d, h, turn], i) => {
    onGround(world, b, { x: SOUTH.x + dx, z: SOUTH.z + dz, turn: FACE_NORTH + turn, w, d, base: M.wall }, () => {
      house(b, M, [w, d, h], { roofH: 1.1, over: 0.25, cols: 2, floors: h > 5 ? 2 : 1, door: i % 2 ? 0.24 : -0.24 });
    });
  });
  onGround(world, b, { x: SOUTH.x - 4, z: SOUTH.z + 10, turn: FACE_NORTH, w: 4, d: 4, base: M.wall }, () => {
    b.add(new THREE.BoxGeometry(3.4, 15, 3.4), M.wall, [0, 7.5, 0]);
    for (let k = 0; k < 4; k++) b.add(new THREE.BoxGeometry(1.1, 2.2, 0.1), M.dark, [Math.sin((k * Math.PI) / 2) * 1.7, 12.6, Math.cos((k * Math.PI) / 2) * 1.7], [0, (k * Math.PI) / 2, 0]);
    b.add(beam(3.9, 0.35, 3.9), M.trim, [0, 14.9, 0]);
    b.add(new THREE.ConeGeometry(2.7, 2.6, 4), M.roof, [0, 16.3, 0], [0, Math.PI / 4, 0]);
  });
}

export function andalusia(world, b, group) {
  const M = { wall: painted(0xf4efe4, { roughness: 0.95, relief: 1 }), roof: roofing(0xa9623f, 'tiles'), trim: painted(0xc49a55), door: painted(0x35618a), glass: glass(), dark: plain(0x2c241c, 0.9) };
  whiteVillage(world, b, M);
  // oliviers en terrasses, retenues par des murets, au levant
  const terrace = stone(0xb79b6e);
  const olives = [];
  for (let row = 0; row < 4; row++) {
    const x = 54 + row * 7.5;
    dryWall(world, b, [[x - 3.2, -8], [x - 2.4, 14], [x - 3.4, 38]], terrace, 0.95);
    for (let i = 0; i < 6; i++) olives.push({ x: x + Math.sin(i * 4 + row) * 0.8, z: -5 + i * 7.6 + (row % 2) * 3.4 });
  }
  world.decorTrees.push({ type: 'olive', spots: olives.map(({ x, z }, i) => ({ x, z, s: 0.42 + ((i * 7) % 5) * 0.035, r: i * 1.9 })) });
  mill(world, b, group, { ...WEST, turn: FACE_EAST - 0.35, M: { ...M, roof: painted(0x3f5a72), base: M.wall, cloth: 0xefe7d6, frame: 0x4a3626 }, radius: [3, 2.8], h: 7.4, len: 7.2, wide: 1.6 });
  const leaf = plain(0x2f4630, 0.95);
  [[-79, 20], [-81, 25], [-84, 53], [-82, 58], [-13, 74], [21, 76], [24, 82]].forEach(([x, z], i) => cypress(b, leaf, at(world, x, z), 7 + (i % 3) * 1.4, i * 2.1));
}

/** L'ombú, l'arbre-herbe de la Pampa : un tronc énorme aux racines gonflées, une couronne en parasol. */
function ombu(world, b, x, z) {
  const bark = rawStone(0x7d6a52);
  const [px, y, pz] = at(world, x, z);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    b.add(new THREE.SphereGeometry(1, 9, 6).scale(1.5, 0.55, 0.7), bark, [px + Math.cos(a) * 1.4, y + 0.1, pz + Math.sin(a) * 1.4], [0, -a, 0]);
    if (i < 4) b.add(new THREE.CylinderGeometry(0.28, 0.62, 5, 8), bark, [px + Math.cos(a * 1.7) * 1.2, y + 2.6, pz + Math.sin(a * 1.7) * 1.2], [Math.sin(a * 1.7) * 0.42, 0, -Math.cos(a * 1.7) * 0.42]);
  }
  b.add(new THREE.CylinderGeometry(0.8, 1.5, 3, 10), bark, [px, y + 1.2, pz]);
  world.colliders.push({ x, z, hw: 1.8, hd: 1.8 });
  const crown = Array.from({ length: 5 }, (_, i) => ({ x: x + Math.cos(i * 1.26) * 2.3, z: z + Math.sin(i * 1.26) * 2.3, s: 0.95, r: i * 1.3 }));
  world.decorTrees.push({ type: 'deciduous', spots: crown });
}

/** Le corral rond, pieux serrés de bois dur, son portail et son poteau de dressage. */
function corral(world, b) {
  const post = wood(WOOD.dark, { rotate: true });
  const R = 9;
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * Math.PI * 2;
    if (Math.abs(a - Math.PI) < 0.2) continue; // (l'entrée, vers la ferme)
    const [x, z] = [EAST.x + Math.cos(a) * R, EAST.z + Math.sin(a) * R];
    const h = 1.9 + Math.sin(i * 7) * 0.18;
    b.add(new THREE.CylinderGeometry(0.13, 0.16, h + 0.4, 6), post, at(world, x, z, h / 2 - 0.2), [Math.sin(i * 3) * 0.05, 0, Math.cos(i * 5) * 0.05]);
    if (i % 5 === 0) world.colliders.push({ x, z, hw: 1.7, hd: 1.7, small: true });
  }
  b.add(new THREE.CylinderGeometry(0.2, 0.24, 3.2, 8), post, at(world, EAST.x, EAST.z, 1.4));
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.2, 0.24, 4.2, 8), post, at(world, EAST.x - R, EAST.z + s * 1.9, 1.9));
  const [gx, gy, gz] = at(world, EAST.x - R, EAST.z, 4.1);
  b.add(new THREE.CylinderGeometry(0.17, 0.17, 5, 8).rotateX(Math.PI / 2), post, [gx, gy, gz]);
}

export function pampa(world, b) {
  const M = { wall: painted(0xe9d9c4, { roughness: 0.95, relief: 1 }), roof: roofing(0x9c4a35, 'tiles'), trim: painted(0xf1ebdf), door: painted(0x2f5a46), glass: glass(), dark: plain(0x2a211a, 0.9) };
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.3, w: 17, d: 9, base: stone(0xb0a38c) }, () => {
    house(b, M, [16, 6, 3.6], { roofH: 1.7, over: 0.3, cols: 6, door: 0 });
    // galerie à colonnes blanches, son toit en appentis
    b.add(beam(16.8, 0.14, 3), M.roof, [0, 3.3, 4.3], [0.2, 0, 0]);
    for (let i = 0; i < 7; i++) b.add(new THREE.CylinderGeometry(0.13, 0.15, 3, 8), M.trim, [(i / 6 - 0.5) * 16, 1.5, 5.5]);
    b.add(beam(16.4, 0.2, 0.2), M.trim, [0, 3, 5.5]);
  });
  ombu(world, b, 18, 70);
  corral(world, b);
  const grey = wood(WOOD.grey, { rotate: true });
  poles(world, b, [[-150, -40], [-126, -14], [-104, 10], [-86, 32], [-72, 56], [-58, 82], [-46, 110], [-34, 140]], { wood: grey });
  boardFence(world, b, [[-78, -20], [-74, 20], [-66, 52]], { material: grey, every: 4, post: [0.14, 1.5], rails: [0.4, 0.8, 1.2], rail: [0.05, 0.04] });
}
