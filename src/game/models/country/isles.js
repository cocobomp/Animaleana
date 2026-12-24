// Angleterre, Normandie, Bretagne : clochers, chaumières, colombages, menhirs et moulins, dans les trois directions que
// le repère du nord (placeDecor.js) ne couvre pas.

import * as THREE from 'three';

import { stoneBlock } from '../../valleyShapes.js';
import { beam, hay, painted, plain, rawStone, roofing, stone, wood } from '../propKit.js';
import { at, church, dryWall, EAST, glass, house, mill, NORTH, onGround, SOUTH, WEST } from './kit.js';

const FACE_NORTH = Math.PI; // (la façade regarde la ferme)
const FACE_WEST = -Math.PI / 2;
const FACE_EAST = Math.PI / 2;

/** Cabine téléphonique rouge et boîte aux lettres ronde, au bord du chemin. */
function phoneBox(world, b, x, z, pane) {
  const [red, dark] = [painted(0xa81f1c, { roughness: 0.45 }), plain(0x1f1d1b, 0.7)];
  onGround(world, b, { x, z, turn: FACE_WEST + 0.35, w: 1.1, d: 1.1 }, () => {
    b.add(beam(1.05, 0.25, 1.05), dark, [0, 0.1, 0]);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) b.add(beam(0.14, 2.3, 0.14), red, [sx * 0.42, 1.35, sz * 0.42]);
    b.add(beam(0.8, 2, 0.8), pane, [0, 1.35, 0]);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const place = (u, y) => [Math.sin(a) * 0.41 + Math.cos(a) * u, y, Math.cos(a) * 0.41 - Math.sin(a) * u];
      for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.76, 0.045, 0.05), red, place(0, 0.5 + i * 0.35), [0, a, 0]);
      for (const u of [-0.2, 0.2]) b.add(new THREE.BoxGeometry(0.04, 1.9, 0.05), red, place(u, 1.35), [0, a, 0]);
      b.add(new THREE.BoxGeometry(0.76, 0.2, 0.06), painted(0xefeade), place(0, 2.42), [0, a, 0]);
    }
    b.add(beam(1.06, 0.3, 1.06), red, [0, 2.6, 0]);
    b.add(new THREE.SphereGeometry(0.72, 12, 5, 0, Math.PI * 2, 0, 0.8).scale(1, 0.6, 1), red, [0, 2.42, 0]);
    b.add(new THREE.CylinderGeometry(0.26, 0.26, 1.35, 14), red, [1.5, 0.7, 0.2]);
    b.add(new THREE.CylinderGeometry(0.31, 0.31, 0.14, 14), red, [1.5, 1.42, 0.2]);
    b.add(new THREE.BoxGeometry(0.28, 0.05, 0.05), dark, [1.5, 1.2, 0.45]);
  });
}

export function england(world, b, group) {
  const M = { wall: stone(0xb0a184), roof: roofing(0x5c5f60), trim: painted(0xd8cfbb), door: painted(0x4f3a2a), glass: glass(), dark: plain(0x26241f, 0.9) };
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.55, w: 7, d: 18, base: M.wall }, () => {
    b.local([0, 0, 5], 0, () => church(b, M, { nave: [6.6, 13, 4.4], roofH: 3.4, tower: [4.4, 12.5], top: 'battlements' }));
  });
  onGround(world, b, { ...NORTH, z: -47, turn: -0.35, w: 10.5, d: 6.4, base: M.wall }, () => house(b, { ...M, door: painted(0x3d5f52) }, [10.5, 6.4, 4.6], { roofH: 3.2, over: 0.2, cols: 4, floors: 2, door: 0.06, chimneys: [-0.44, 0.44] }));
  const thatch = { ...M, wall: painted(0xebe1c9, { roughness: 0.95, relief: 1 }), roof: hay(0x8b7450), door: painted(0x3d5f52), chimney: M.wall };
  onGround(world, b, { ...EAST, turn: FACE_WEST + 0.3, w: 10, d: 6, base: M.wall }, () => house(b, thatch, [10, 6, 2.7], { roofH: 3.3, over: 0.55, cols: 4, door: 0.02, chimneys: [-0.42, 0.42] }));
  onGround(world, b, { x: 74, z: 1, turn: FACE_WEST - 0.4, w: 8, d: 5.5, base: M.wall }, () => house(b, thatch, [8, 5.5, 2.6], { roofH: 3, over: 0.55, cols: 3, door: 0, chimneys: [0.4] }));
  phoneBox(world, b, 47.5, 10.5, M.glass);
  const white = { ...thatch, roof: painted(0xe9e5da), wall: painted(0xdfd9cc), base: M.wall, cloth: 0xe8e2d2, frame: 0xd9d4c8 };
  mill(world, b, group, { ...WEST, turn: FACE_EAST - 0.35, M: white, radius: [3.3, 2.1], h: 9.5, len: 7.4, wide: 1.5, sides: 8, cap: 'dome' });
  for (const line of [[[-73, 4], [-77, 26], [-72, 52], [-82, 70]], [[-77, 26], [-104, 22]], [[52, 30], [70, 34], [96, 28]], [[-22, 70], [-8, 74], [20, 70], [40, 76]]]) dryWall(world, b, line, M.wall);
}

/** Pans de bois d'une façade w × h, à z : poteaux, sablières, écharpes. */
function halfTimber(b, timber, w, h, z) {
  const n = Math.round(w / 0.9);
  for (let i = 0; i <= n; i++) b.add(new THREE.BoxGeometry(0.17, h, 0.08), timber, [(i / n - 0.5) * (w - 0.17), h / 2, z]);
  for (const y of [0.12, h * 0.52, h - 0.1]) b.add(new THREE.BoxGeometry(w, 0.18, 0.09), timber, [0, y, z]);
  for (let i = 0; i < n; i += 2) b.add(new THREE.BoxGeometry(0.13, h * 0.6, 0.08), timber, [((i + 0.5) / n - 0.5) * w, h * 0.26, z], [0, 0, i % 4 ? 0.95 : -0.95]);
}

export function normandy(world, b, group) {
  const M = { wall: painted(0xe9dfc6, { roughness: 0.95, relief: 1 }), roof: roofing(0x4f555c), trim: wood(0x5a4030), door: wood(0x5a4030), glass: glass(), dark: plain(0x26241f, 0.9), chimney: stone(0x9d6a52) };
  const base = stone(0xa89b86);
  const thatch = { ...M, roof: hay(0x86704c) };
  const farmhouse = (spot, turn, [w, d, h], look) => onGround(world, b, { ...spot, turn, w, d, base }, () => {
    house(b, look, [w, d, h], { roofH: 3.2, over: 0.6, cols: Math.round(w / 2.4), door: 0.02, chimneys: [0.3] });
    for (const s of [-1, 1]) halfTimber(b, M.trim, w, h, (s * d) / 2);
  });
  farmhouse({ ...NORTH, z: -45 }, -0.35, [11, 6.4, 3], thatch);
  farmhouse(EAST, FACE_WEST + 0.35, [12, 6.6, 3.1], M);
  const chapel = { ...M, wall: base, trim: painted(0xdccfb4), door: wood(0x5a4030) };
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.5, w: 6.6, d: 17, base }, () => {
    b.local([0, 0, 4.6], 0, () => church(b, chapel, { nave: [6.2, 12, 4.4], roofH: 3.6, tower: [3.8, 9], top: 'spire', tall: 8.5 }));
  });
  mill(world, b, group, { ...WEST, turn: FACE_EAST - 0.35, M: { ...chapel, base, cloth: 0xd9cdb4, frame: 0x5a4636 }, radius: [2.9, 2.4], h: 7, len: 6.4, wide: 1.4 });
}

export function brittany(world, b, group) {
  const granite = stone(0x9c948a);
  const M = { wall: granite, roof: roofing(0x474e58), trim: painted(0xe4ded0), door: painted(0x2f5f86), glass: glass(), dark: plain(0x24252a, 0.9) };
  onGround(world, b, { ...NORTH, z: -45, turn: -0.3, w: 12, d: 6.2, base: granite }, () => {
    house(b, M, [12, 6.2, 3], { roofH: 3.1, over: 0.12, cols: 5, door: 0, chimneys: [-0.46, 0.46] });
    // (volets bleus)
    for (const x of [-4.42, -2.2, 2.2, 4.42]) for (const s of [-0.72, 0.72]) b.add(beam(0.44, 1.2, 0.06), M.door, [x + s, 1.68, 3.15]);
  });
  // alignement de menhirs, au sud
  const raw = rawStone(0x8d877c);
  for (let i = 0; i < 15; i++) {
    const [row, k] = [i % 3, Math.floor(i / 3)];
    const [x, z] = [-9 + k * 5.6 + row * 1.1 + Math.sin(i * 5) * 0.8, 74 + row * 6.5 + Math.cos(i * 3) * 0.9];
    const h = 2.1 + ((i * 7) % 5) * 0.42;
    const [px, y, pz] = at(world, x, z);
    b.add(stoneBlock(1.15 + (i % 3) * 0.18, h, 0.85, i + 2), raw, [px, y + h * 0.42, pz], [Math.sin(i) * 0.06, i * 1.3, Math.cos(i * 2) * 0.07]);
    world.colliders.push({ x, z, hw: 0.6, hd: 0.6 });
  }
  mill(world, b, group, { ...WEST, turn: FACE_EAST - 0.35, M: { ...M, base: granite, cloth: 0xd8cfbc, frame: 0x4f4136 }, radius: [2.7, 2.3], h: 6.6, len: 6, wide: 1.35 });
  dryWall(world, b, [[-72, 12], [-76, 34], [-70, 58]], granite, 1.2);
}
