// Refuge et clinique vétérinaire où l'on entre (coquille : roomShell.js ; meubles : furnitureKit.js).
// Repère local : 9 m × 7 m, la porte d'entrée regarde vers +Z, au milieu de la façade.
//
// Refuge :                                       Clinique (la cloison du chenil : un retour de chaque côté) :
//   z = -3.5 ┌ box │ box │ box │ box ┐              z = -3.5 ┌ salle d'examen ┬ accueil (bureau)   ┐
//            │      chenil          │                        │  table   ▭     ▭  chaises    bancs │
//   z = -0.6 ├─────────▭────────────┤                        │                │                   │
//            │ bancs   accueil  bureau │             z = 3.5 └────────────────┴─── porte ─────────┘
//   z = 3.5  └──────── porte ───────┘                       x = -4.5        -1.4                  4.5

import * as THREE from 'three';

import { furnish } from './furnitureKit.js';
import { examFloor, examWall } from './clinicFurniture.js';
import { examTable, kennelRow } from './interiorProps.js';
import { add, mat } from './interiorKit.js';
import { kilimTexture } from './kilimTexture.js';
import { PaintedSet } from './paintedSet.js';
import { CUSHIONS, feeder, foodSacks, leashRack, petBeds, toyCrate } from './petFurniture.js';
import { bakeShell, roomShell } from './roomShell.js';
import { bakeMeshes } from './tackModels.js';
import { adoptionBoard, blanketPile, bunting, kennelSlates, waitingTable, waterCooler } from './welcomeThings.js';

export const CARE_SIZE = { w: 9, d: 7, h: 3.4 };
const KENNEL_WALL = -0.6; // cloison entre l'accueil et le chenil du refuge
const KENNEL_FRONT = -2.0; // grilles des box (le couloir du chenil va jusqu'à la cloison)
const KENNEL_GAP = 5.8; // (m) la cloison du chenil n'est qu'un retour de chaque côté : en entrant, on voit les box
const EXAM_WALL = -0.6; // cloison entre la salle d'examen et l'accueil de la clinique

const EXAM_TABLE = { x: -2.3, z: -1.35 };
const EXAM_DOOR = { at: -0.9, w: 2.2 };

export const refugeRooms = () => [
  { id: 'kennels', x0: -4.5, x1: 4.5, z0: -3.5, z1: KENNEL_WALL, door: { axis: 'z', wall: KENNEL_WALL, at: 0, gap: KENNEL_GAP } },
];
/** Le panier de chaque box : à partir du milieu du box (src/game/ShelterPets.js y couche l'animal). */
export const KENNEL_BED = { dx: -0.4, z: -2.78, scale: 1.05 };
export const REFUGE_HALL = { x0: -4.3, x1: 4.3, z0: KENNEL_WALL, z1: 3.3 };
export const vetRooms = () => [
  { id: 'exam', x0: -4.5, x1: EXAM_WALL, z0: -3.5, z1: 3.5, door: { axis: 'x', wall: EXAM_WALL, at: EXAM_DOOR.at, gap: EXAM_DOOR.w } },
];
export const VET_HALL = { x0: EXAM_WALL, x1: 4.3, z0: -3.3, z1: 3.3 };

/** Refuge : chenil de quatre box au fond (paniers, gamelles), accueil avec bureau, bancs et photos des adoptés. */
export function refugeModel(label) {
  const { w, d } = CARE_SIZE;
  const s = roomShell({
    ...CARE_SIZE, wall: 0xc8dcc8, roof: 0x4b6e5c, roofKind: 'slate', roofH: 2.2, door: 0x2f5a46,
    sign: [label, '#2f5a46', '🐾'], paint: 0xf1e8d0, lambrisTint: 0x9dbf9f,
    inside: { sconces: { back: [[-1.5, 0], [1.5, 0]], left: [[0, 0.6]], right: [[0, 0.4]] }, pictures: { left: [{ z: 1.3, y: 1.85, size: 0.46, kind: 'dog' }, { z: 1.95, y: 1.85, size: 0.46, kind: 'heart' }, { z: 2.6, y: 1.85, size: 0.46, kind: 'paw' }], right: [{ z: 2.8, y: 1.85, size: 0.5, kind: 'hills' }] } },
    windows: [[-3.29, -d / 2, true], [3.29, -d / 2, true], [-2.7, d / 2, true], [2.7, d / 2, true], [w / 2, -1.75, false], [w / 2, 1.75, false]],
    floors: [
      { name: 'parquet', x0: -4.38, x1: 4.38, z0: KENNEL_WALL, z1: 3.38, tile: 1.6, tint: 0xe4d6c4 },
      { name: 'dalles', x0: -4.38, x1: 4.38, z0: -3.38, z1: KENNEL_WALL, tile: 1.2, tint: 0xc4bfb4 },
    ],
    partitions: [{ axis: 'x', fixed: KENNEL_WALL, a: -4.4, b: 4.4, gaps: [[0, KENNEL_GAP]] }],
  });
  const still = new THREE.Group();
  s.detail.add(still);
  const kennels = kennelRow(still, { x0: -4.38, x1: 4.38, z0: -3.38, z1: KENNEL_FRONT, n: 4 });
  const tones = [CUSHIONS.slate, CUSHIONS.clay, CUSHIONS.sage, CUSHIONS.linen];
  petBeds(s.detail, kennels.centers.map((x, k) => ({ at: [x + KENNEL_BED.dx, 0.14, KENNEL_BED.z], rot: k % 2 ? 0.15 : -0.12, scale: KENNEL_BED.scale, color: tones[k] })));
  const things = new PaintedSet();
  foodSacks(things, [-3.95, 0.14, -0.1], 0.2);
  toyCrate(things, [3.85, 0.14, 2.55], Math.PI / 2 - 0.1);
  feeder(things, [-1.75, 0.14, 3.05]);
  s.detail.add(things.build());
  s.inside.mounts = {
    back: () => {
      const wall = new THREE.Group();
      wall.add(adoptionBoard({ u: 0, y: 2.12 }), bunting({ u0: -4.2, u1: 0, y: 3.12 }), bunting({ u0: 0, u1: 4.2, y: 3.12 }));
      return wall;
    },
    right: () => {
      const wall = new PaintedSet();
      leashRack(wall, 0.0, 1.65);
      return wall.build();
    },
  };
  add(s.detail, new THREE.BoxGeometry(2.7, 0.02, 1.95), mat(0xffffff, 1, { map: kilimTexture('sage') }), [0.1, 0.1335, 1.15], null, false); // (fin)
  s.detail.add(
    kennelSlates(kennels.centers.map((x) => [x - 0.72, 1.02, KENNEL_FRONT + 0.045])),
    waterCooler([-3.95, 2.45], Math.PI / 2),
    blanketPile([3.95, 1.32, -0.26], 0.2),
  );
  const desk = new THREE.Group();
  s.detail.add(desk);
  const furniture = furnish(new THREE.Group(), [
    ...kennels.centers.map((x) => ({ key: 'bowl', at: [x + 0.6, 0.14, -2.3], scale: 2 })),
    { key: 'bench', at: [-3.75, 0.14, 1.3], rot: Math.PI / 2 },
    { key: 'cabinet', at: [3.68, 0.14, -0.27] },
    { key: 'lantern', at: [3.3, 1.32, -0.3] },
    { key: 'box', at: [3.6, 0.14, 2.8], rot: 0.3 },
    { key: 'plant', at: [-1.3, 0.14, 3.05], scale: 3 },
  ]);
  furnish(desk, [
    { key: 'desk', at: [3.1, 0.14, 1.35], rot: -Math.PI / 2, scale: 0.85 },
    { key: 'chair_school', at: [3.85, 0.14, 1.35], rot: -Math.PI / 2 },
    { key: 'medkit', at: [3.1, 0.82, 0.85], rot: 1.8, scale: 0.7 },
  ]);
  s.detail.add(furniture);
  bakeMeshes(still);
  s.rects.push(
    { lx: 0, lz: KENNEL_FRONT, hx: 4.4, hz: 0.08 },
    { lx: -3.75, lz: 1.3, hx: 0.28, hz: 0.62 },
    { lx: 3.68, lz: -0.27, hx: 0.62, hz: 0.33 },
    { lx: -3.85, lz: -0.1, hx: 0.4, hz: 0.25 },
    { lx: -3.95, lz: 2.45, hx: 0.25, hz: 0.25 },
    { lx: 3.4, lz: 1.35, hx: 0.75, hz: 0.88 },
    { lx: 3.85, lz: 2.6, hx: 0.22, hz: 0.32 },
  );
  bakeShell(s);
  return {
    ...s,
    stands: { hall: [0, 1.4], kennels: [0, -1.3] },
    spots: {
      desk: { obj: desk, lx: 2.2, lz: 1.35 },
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
    inside: { sconces: { back: [[-0.35, 0], [3.6, 0]], right: [[0, 0]], left: [[0, 0.6]] }, pictures: { back: [{ x: 0.75, y: 1.95, size: 0.6, kind: 'cross' }, { x: 3.1, y: 2.35, size: 0.36, kind: 'clock' }], right: [{ z: 0.75, y: 1.95, size: 0.5, kind: 'dog' }] } },
    windows: [[2.1, -d / 2, true], [-2.7, d / 2, true], [2.7, d / 2, true], [w / 2, -1.75, false], [w / 2, 1.75, false], [-w / 2, -1.2, false]],
    floors: [
      { name: 'carrelage', x0: -4.38, x1: EXAM_WALL, z0: -3.38, z1: 3.38, tile: 0.9, tint: 0xb9c6c8 },
      { name: 'dalles', x0: EXAM_WALL, x1: 4.38, z0: -3.38, z1: 3.38, tile: 1.4, tint: 0xb8b2a6 },
    ],
    partitions: [{ axis: 'z', fixed: EXAM_WALL, a: -3.4, b: 3.4, gaps: [[EXAM_DOOR.at, EXAM_DOOR.w]] }],
  });
  // La croix verte lumineuse de la façade (comme l'ancienne clinique), sous la gouttière : un caisson blanc, le vert devant.
  const casing = mat(0xe4e2da, 0.6);
  const green = mat(0x17884a, 0.5, { emissive: 0x17884a, emissiveIntensity: 0.25 });
  for (const [size, thick, deep, look] of [[0.84, 0.32, 0.12, casing], [0.76, 0.24, 0.15, green]]) {
    add(s.upper, new THREE.BoxGeometry(thick, size, deep), look, [3.79, 2.3, d / 2 + 0.1]);
    add(s.upper, new THREE.BoxGeometry(size, thick, deep), look, [3.79, 2.3, d / 2 + 0.1]);
  }
  const still = new THREE.Group();
  s.detail.add(still);
  const table = examTable(s.detail, { at: [EXAM_TABLE.x, 0.14, EXAM_TABLE.z] });
  bakeMeshes(table);
  s.detail.add(examFloor({ counter: { x0: -4.3, x1: -0.75, z: -3.08 }, scale: [-3.6, 0.95], drip: [-1.5, -1.25], stool: [-3.55, -0.75], bin: [-4.1, -2.45], y: 0.14 }));
  s.inside.mounts = {
    back: () => examWall({ cabinet: -2.75, lamp: EXAM_TABLE.x, reach: EXAM_TABLE.z + d / 2 - 0.1, xray: -1.45, posters: [], tableY: 1.06 }),
    left: () => examWall({ posters: [['dog', -1.2, 1.8], ['cat', -1.85, 1.8], ['vaccines', 2.4, 1.8]] }),
  };
  const desk = new THREE.Group();
  s.detail.add(desk);
  const furniture = furnish(new THREE.Group(), [
    { key: 'medkit', at: [-1.05, 1.03, -3.05], rot: 0.2, scale: 0.6 },
    { key: 'cabinet', at: [-3.0, 0.14, 2.95], rot: Math.PI },
    { key: 'crate_plastic', at: [-2.8, 1.32, 2.95], rot: 0.1 },
    { key: 'chair_school', at: [-3.95, 0.14, 1.5], rot: Math.PI / 2 },
    { key: 'bench', at: [3.9, 0.14, 0.1], rot: -Math.PI / 2 },
    { key: 'bench', at: [3.9, 0.14, 1.4], rot: -Math.PI / 2 },
    { key: 'chair_school', at: [2.1, 0.14, 2.85], rot: Math.PI },
    { key: 'chair_school', at: [2.8, 0.14, 2.85], rot: Math.PI },
    { key: 'plant', at: [-0.9, 0.14, 3.05], scale: 3 },
    { key: 'plant', at: [4.0, 0.14, -2.9], scale: 3.2, rot: 2 },
  ]);
  furnish(desk, [
    { key: 'desk', at: [2.0, 0.14, -2.0], scale: 0.9 },
    { key: 'register', at: [2.5, 0.85, -2.05], rot: Math.PI, scale: 0.6 },
    { key: 'chair_school', at: [2.0, 0.14, -2.75] },
  ]);
  s.detail.add(furniture, waitingTable([2.85, 0.75]), waterCooler([-0.25, 1.35], Math.PI / 2));
  add(s.detail, new THREE.BoxGeometry(1.5, 0.02, 0.8), mat(0x55625d, 1), [0, 0.15, 2.85], null, false); // le paillasson
  bakeMeshes(still);
  s.rects.push(
    { lx: 2.85, lz: 0.75, hx: 0.4, hz: 0.4 },
    { lx: -0.25, lz: 1.35, hx: 0.2, hz: 0.2 },
    { lx: EXAM_TABLE.x, lz: EXAM_TABLE.z, hx: 0.68, hz: 0.36 },
    { lx: -2.5, lz: -3.08, hx: 1.8, hz: 0.32 },
    { lx: -3.6, lz: 0.85, hx: 0.5, hz: 0.38 },
    { lx: -3.0, lz: 2.95, hx: 0.62, hz: 0.33 },
    { lx: 3.9, lz: 0.7, hx: 0.28, hz: 1.5 },
    { lx: 2.45, lz: 2.85, hx: 0.65, hz: 0.33 },
    { lx: -3.95, lz: 1.5, hx: 0.33, hz: 0.28 },
    { lx: 2.0, lz: -2.2, hx: 0.95, hz: 0.75 },
  );
  bakeShell(s);
  return {
    ...s,
    stands: { hall: [0.9, 0.9], exam: [-2.2, 0.3] },
    spots: {
      table: { obj: table, lx: EXAM_TABLE.x, lz: -0.2 },
      desk: { obj: desk, lx: 2.0, lz: -1.05 },
    },
  };
}
