// Refuge et clinique vétérinaire où l'on entre (coquille : roomShell.js ; meubles : furnitureKit.js).
// Repère local : 9 m × 7 m, la porte d'entrée regarde vers +Z, au milieu de la façade.
//
// Refuge :                                       Clinique :
//   z = -3.5 ┌ box │ box │ box │ box ┐              z = -3.5 ┌ salle d'examen ┬ accueil (bureau)   ┐
//            │      chenil          │                        │  table   ▭     ▭  chaises    bancs │
//   z = -0.6 ├─────────▭────────────┤                        │                │                   │
//            │ bancs   accueil  bureau │             z = 3.5 └────────────────┴─── porte ─────────┘
//   z = 3.5  └──────── porte ───────┘                       x = -4.5        -1.4                  4.5

import * as THREE from 'three';

import { furnish } from './furnitureKit.js';
import { cushion, examTable, kennelRow } from './interiorProps.js';
import { add, mat } from './interiorKit.js';
import { bakeShell, roomShell } from './roomShell.js';
import { bakeMeshes } from './tackModels.js';

export const CARE_SIZE = { w: 9, d: 7, h: 3.4 };
const KENNEL_WALL = -0.6; // cloison entre l'accueil et le chenil du refuge
const KENNEL_FRONT = -2.0; // grilles des box (le couloir du chenil va jusqu'à la cloison)
const EXAM_WALL = -1.4; // cloison entre la salle d'examen et l'accueil de la clinique

export const refugeRooms = () => [
  { id: 'kennels', x0: -4.5, x1: 4.5, z0: -3.5, z1: KENNEL_WALL, door: { axis: 'z', wall: KENNEL_WALL, at: 0, gap: 1.2 } },
];
export const REFUGE_HALL = { x0: -4.3, x1: 4.3, z0: KENNEL_WALL, z1: 3.3 };
export const vetRooms = () => [
  { id: 'exam', x0: -4.5, x1: EXAM_WALL, z0: -3.5, z1: 3.5, door: { axis: 'x', wall: EXAM_WALL, at: -1.6, gap: 1.2 } },
];
export const VET_HALL = { x0: EXAM_WALL, x1: 4.3, z0: -3.3, z1: 3.3 };

/** Refuge : chenil de quatre box au fond (paniers, gamelles), accueil avec bureau, bancs et photos des adoptés. */
export function refugeModel(label) {
  const { w, d } = CARE_SIZE;
  const s = roomShell({
    ...CARE_SIZE, wall: 0xc8dcc8, roof: 0x4b6e5c, roofKind: 'slate', roofH: 2.2, door: 0x2f5a46,
    sign: [label, '#2f5a46', '🐾'], paint: 0xf1e8d0, lambrisTint: 0x9dbf9f,
    inside: { sconces: { back: [[-2.2, 0], [0, 0], [2.2, 0]], left: [[0, 0.6]], right: [[0, 0.4]] }, pictures: { left: [{ z: 1.3, y: 1.85, size: 0.46, kind: 'dog' }, { z: 1.95, y: 1.85, size: 0.46, kind: 'heart' }, { z: 2.6, y: 1.85, size: 0.46, kind: 'paw' }], right: [{ z: 2.8, y: 1.85, size: 0.5, kind: 'hills' }] } },
    windows: [[-3.29, -d / 2, true], [3.29, -d / 2, true], [-2.7, d / 2, true], [2.7, d / 2, true], [w / 2, -1.75, false], [w / 2, 1.75, false]],
    floors: [
      { name: 'parquet', x0: -4.38, x1: 4.38, z0: KENNEL_WALL, z1: 3.38, tile: 1.6 },
      { name: 'dalles', x0: -4.38, x1: 4.38, z0: -3.38, z1: KENNEL_WALL, tile: 1.2, tint: 0xc4bfb4 },
    ],
    partitions: [{ axis: 'x', fixed: KENNEL_WALL, a: -4.4, b: 4.4, gaps: [[0, 1.2]] }],
  });
  const still = new THREE.Group();
  s.detail.add(still);
  const kennels = kennelRow(still, { x0: -4.38, x1: 4.38, z0: -3.38, z1: KENNEL_FRONT, n: 4 });
  const beds = [0x8fb3cf, 0xc2405a, 0x7aa860, 0xe0b040];
  kennels.centers.forEach((x, k) => cushion(still, { at: [x - 0.25, 0.2, -2.72], r: 0.34, color: beds[k] }));
  const desk = new THREE.Group();
  s.detail.add(desk);
  const furniture = furnish(new THREE.Group(), [
    ...kennels.centers.map((x, k) => ({ key: 'basket', at: [x - 0.4, 0.14, -2.72], scale: [2.6, 1.3, 2.6], rot: k % 2 ? 0.25 : -0.2 })),
    ...kennels.centers.map((x) => ({ key: 'bowl', at: [x + 0.6, 0.14, -2.3], scale: 2 })),
    { key: 'bench', at: [-3.75, 0.14, 1.3], rot: Math.PI / 2 },
    { key: 'cabinet', at: [-1.3, 0.14, -0.27] },
    { key: 'lantern', at: [-1.6, 1.32, -0.3] },
    { key: 'crate', at: [3.9, 0.14, -0.15], rot: Math.PI / 2, scale: 0.8 },
    { key: 'box', at: [3.6, 0.14, 2.8], rot: 0.3 },
    { key: 'plant', at: [-1.3, 0.14, 3.05], scale: 3 },
  ]);
  furnish(desk, [
    { key: 'desk', at: [2.3, 0.14, 0.7], scale: 0.85 },
    { key: 'chair_school', at: [2.3, 0.14, 0.05], rot: Math.PI },
    { key: 'medkit', at: [2.8, 0.82, 0.7], rot: 0.3, scale: 0.7 },
  ]);
  s.detail.add(furniture);
  bakeMeshes(still);
  s.rects.push(
    { lx: 0, lz: KENNEL_FRONT, hx: 4.4, hz: 0.08 },
    { lx: -3.75, lz: 1.3, hx: 0.28, hz: 0.62 },
    { lx: -1.3, lz: -0.27, hx: 0.62, hz: 0.33 },
    { lx: 3.9, lz: -0.15, hx: 0.5, hz: 0.22 },
    { lx: 2.3, lz: 0.65, hx: 0.9, hz: 0.45 },
  );
  bakeShell(s);
  return {
    ...s,
    stands: { hall: [0, 1.4], kennels: [0, -1.3] },
    spots: {
      desk: { obj: desk, lx: 2.3, lz: 1.65 },
      kennels: { obj: kennels.group, lx: 0, lz: -1.3 },
    },
  };
}

/** Clinique : salle d'examen (table, lampe, armoire, rayonnages), accueil avec bureau, bancs et chaises d'attente. */
export function vetModel(label) {
  const { w, d } = CARE_SIZE;
  const s = roomShell({
    ...CARE_SIZE, wall: 0xf6f6f3, roof: 0x5b6d7a, roofKind: 'slate', roofH: 2.2, door: 0x2e7d5b,
    sign: [label, '#2e7d5b', '🩺'], paint: 0xe6eee8, lambrisTint: 0x8fbdb0,
    inside: { sconces: { back: [[-0.9, 0], [3.4, 0]], right: [[0, 0]], left: [[0, 0.6]] }, pictures: { back: [{ x: 0.55, y: 1.95, size: 0.6, kind: 'cross' }], right: [{ z: 0.75, y: 1.95, size: 0.5, kind: 'dog' }], left: [{ z: 1.8, y: 1.9, size: 0.6, kind: 'chart' }] } },
    windows: [[2.1, -d / 2, true], [-2.7, d / 2, true], [2.7, d / 2, true], [w / 2, -1.75, false], [w / 2, 1.75, false], [-w / 2, -1.2, false]],
    floors: [
      { name: 'carrelage', x0: -4.38, x1: EXAM_WALL, z0: -3.38, z1: 3.38, tile: 0.9, tint: 0xb9c6c8 },
      { name: 'dalles', x0: EXAM_WALL, x1: 4.38, z0: -3.38, z1: 3.38, tile: 1.4, tint: 0xb8b2a6 },
    ],
    partitions: [{ axis: 'z', fixed: EXAM_WALL, a: -3.4, b: 3.4, gaps: [[-1.6, 1.2]] }],
  });
  // La croix verte lumineuse de la façade (comme l'ancienne clinique).
  const green = mat(0x2fae62, 0.5, { emissive: 0x2fae62, emissiveIntensity: 0.3 });
  add(s.upper, new THREE.BoxGeometry(0.32, 1.0, 0.12), green, [3.75, 2.75, d / 2 + 0.08]);
  add(s.upper, new THREE.BoxGeometry(1.0, 0.32, 0.12), green, [3.75, 2.75, d / 2 + 0.08]);
  const still = new THREE.Group();
  s.detail.add(still);
  const table = examTable(s.detail, { at: [-2.9, 0.14, -1.0], rotY: Math.PI / 2 });
  bakeMeshes(table);
  const desk = new THREE.Group();
  s.detail.add(desk);
  const furniture = furnish(new THREE.Group(), [
    { key: 'shelves_steel', at: [-3.0, 0.14, -3.1], scale: [1.2, 0.9, 1] },
    { key: 'medkit', at: [-3.25, 1.0, -3.05], scale: 0.8 },
    { key: 'medkit', at: [-2.7, 1.42, -3.05], rot: 0.2, scale: 0.7 },
    { key: 'cabinet', at: [-3.0, 0.14, 2.95], rot: Math.PI },
    { key: 'crate_plastic', at: [-2.8, 1.32, 2.95], rot: 0.1 },
    { key: 'chair_school', at: [-3.95, 0.14, 1.5], rot: Math.PI / 2 },
    { key: 'bench', at: [3.9, 0.14, -0.2], rot: -Math.PI / 2 },
    { key: 'bench', at: [3.9, 0.14, 1.6], rot: -Math.PI / 2 },
    { key: 'chair_school', at: [2.1, 0.14, 2.85], rot: Math.PI },
    { key: 'chair_school', at: [2.8, 0.14, 2.85], rot: Math.PI },
    { key: 'plant', at: [-0.9, 0.14, 3.05], scale: 3 },
    { key: 'plant', at: [4.0, 0.14, -2.9], scale: 3.2, rot: 2 },
  ]);
  furnish(desk, [
    { key: 'desk', at: [1.6, 0.14, -2.2], scale: 0.9 },
    { key: 'register', at: [2.1, 0.85, -2.25], rot: Math.PI, scale: 0.6 },
    { key: 'chair_school', at: [1.6, 0.14, -2.95] },
  ]);
  s.detail.add(furniture);
  bakeMeshes(still);
  s.rects.push(
    { lx: -2.9, lz: -1.0, hx: 0.38, hz: 0.7 },
    { lx: -3.0, lz: -3.1, hx: 0.7, hz: 0.3 },
    { lx: -3.0, lz: 2.95, hx: 0.62, hz: 0.33 },
    { lx: 3.9, lz: 0.7, hx: 0.28, hz: 1.5 },
    { lx: 2.45, lz: 2.85, hx: 0.65, hz: 0.33 },
    { lx: -3.95, lz: 1.5, hx: 0.33, hz: 0.28 },
    { lx: 1.6, lz: -2.4, hx: 0.95, hz: 0.75 },
  );
  bakeShell(s);
  return {
    ...s,
    stands: { hall: [1.4, 0.6], exam: [-2.9, 0.4] },
    spots: {
      table: { obj: table, lx: -2.9, lz: 0.3 },
      desk: { obj: desk, lx: 1.6, lz: -1.35 },
    },
  };
}
