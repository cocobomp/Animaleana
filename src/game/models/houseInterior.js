// Maison où l'on entre : un salon (panier et gamelles des animaux), une cuisine et une chambre.
// Repère local : 10 m (x) × 7 m (z), la porte d'entrée regarde vers +Z.
//
//   z = -3.5 ┌─────────┬──────────────────┐
//            │         │  cuisine         │
//   z = -0.5 │ chambre ├──────▭───────────┤
//            │         ▭  salon           │
//   z = 3.5  └─────────┴───⇧──────────────┘
//          x = -5    -1.5   0             5

import * as THREE from 'three';
import { deepWindow, windowOpening } from './deepWindow.js';
import { facadeKit, doorCanopy } from './exteriorKit.js';
import { finishBuilding } from './finishBuilding.js';
import { surfaceMaterial } from './furnitureKit.js';
import { CHEST } from './house/bedroomThings.js';
import { BOOKCASE, COATS, STOVE } from './house/livingThings.js';
import { bedRoom, kitchenRoom, livingRoom } from './house/rooms.js';
import { mat, add, WallKit, gables } from './interiorKit.js';
import { oldRoof } from './oldRoof.js';
import { panelMaterial, partitionCaps, windowsBySide, wallLining } from './roomShell.js';
import { bakeMeshes } from './tackModels.js';

export const HOUSE_W = 10;
export const HOUSE_D = 7;
const H = 2.8;
const CUT = 1.3;
const ROOF = { h: 2.2, overhang: 0.5 };
const CANOPY = { w: 2.3, y: 2.42 };
const PANEL = 0xc9d3c4; // lambris peint, vert tilleul

export function houseRooms() {
  return [
    { id: 'bedroom', x0: -5, x1: -1.5, z0: -3.5, z1: 3.5, door: { axis: 'x', wall: -1.5, at: 1.25, gap: 1.3 } },
    { id: 'kitchen', x0: -1.5, x1: 5, z0: -3.5, z1: -0.5, door: { axis: 'z', wall: -0.5, at: 2.65, gap: 1.3 } },
  ];
}

export const HOUSE_HALL = { x0: -1.5, x1: 5, z0: -0.5, z1: 3.5 }; // le salon

export function houseModel() {
  const g = new THREE.Group();
  const lower = new THREE.Group();
  const upper = new THREE.Group();
  // Tout l'intérieur (sols, doublage, mobilier) : dessiné seulement dedans ou près de la porte (Interiors.js).
  const detail = new THREE.Group();
  const inner = new THREE.Group();
  const lining = new THREE.Group(); // doublage des murs : caché en coupe (insideShell.js a les siens)
  const half = new THREE.Group(); // cloisons basses : elles restent en coupe
  detail.add(inner, lining);
  g.add(lower, half, upper, detail);
  const kit = new WallKit(lower, upper, { h: H, cut: CUT });
  const W = HOUSE_W;
  const D = HOUSE_D;

  // Façade (exteriorKit.js) : enduit crème, soubassement en moellons, ardoises, volets bleu-vert, sur une dalle.
  const K = facadeKit({ wall: 0xf3e7d3, shutter: 0x4f8796, door: 0x7a4a2c, roof: 0x5d6670, roofKind: 'slate' });
  add(lower, new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), K.slab, [0, 0.06, 0], null, false);
  // Sols photographiés : parquet dans le salon et la chambre, carrelage dans la cuisine (furnitureKit.js).
  add(inner, new THREE.BoxGeometry(3.5, 0.02, 7), surfaceMaterial('parquet', 2.2, 4.4, { tint: 0xe8d2b8 }), [-3.25, 0.13, 0], null, false);
  add(inner, new THREE.BoxGeometry(6.5, 0.02, 4), surfaceMaterial('parquet', 4, 2.5), [1.75, 0.13, 1.5], null, false);
  add(inner, new THREE.BoxGeometry(6.5, 0.02, 3), surfaceMaterial('carrelage', 6, 2.8, { tint: 0xd9d5cb, roughness: 0.45 }), [1.75, 0.13, -2], null, false);

  const wallMat = K.wall;
  const innerMat = mat(0xf6efe0, 0.9);
  kit.segment('x', -D / 2, -W / 2, W / 2, wallMat);
  kit.segment('z', -W / 2, -D / 2, D / 2, wallMat);
  kit.segment('z', W / 2, -D / 2, D / 2, wallMat);
  kit.withGaps('x', D / 2, -W / 2, W / 2, [[0, 1.6, 2.2]], wallMat);
  const walls = kit.rects.length + 4; // (murs et cloisons ; la suite de rects : les meubles)
  const low = new WallKit(half, upper, { h: H, cut: CUT });
  low.withGaps('z', -1.5, -D / 2, D / 2, [[1.25, 1.3, 2.1]], innerMat, { thick: 0.14 });
  low.withGaps('x', -0.5, -1.5, W / 2, [[2.65, 1.3, 2.1]], innerMat, { thick: 0.14 });
  kit.rects.push(...low.rects);
  // Doublage dedans : lambris en bas des murs, peinture crème au-dessus (roomShell.js).
  const lin = { inner: lining, thick: 0.2, lambris: panelMaterial(PANEL, 8), paint: innerMat, rail: mat(0x8a6a48, 0.7) };
  wallLining(lin, 'x', -D / 2, -W / 2 + 0.12, W / 2 - 0.12, 1);
  wallLining(lin, 'z', -W / 2, -D / 2 + 0.12, D / 2 - 0.12, 1);
  wallLining(lin, 'z', W / 2, -D / 2 + 0.12, D / 2 - 0.12, -1);
  wallLining(lin, 'x', D / 2, -W / 2 + 0.12, W / 2 - 0.12, -1, [[0, 1.7]]);
  // (et des deux côtés de chaque cloison)
  for (const side of [-1, 1]) {
    wallLining({ ...lin, inner, thick: 0.14 }, 'z', -1.5, -D / 2 + 0.12, D / 2 - 0.12, side, [[1.25, 1.3]]);
    wallLining({ ...lin, inner, thick: 0.14 }, 'x', -0.5, -1.4, W / 2 - 0.12, side, [[2.65, 1.3]]);
  }
  // Soubassement en moellons en bas des murs, et chaînages d'angle en pierre.
  const stone = K.stone;
  for (const [w, d, x, z] of [[W + 0.24, 0.24, 0, -D / 2], [0.24, D, -W / 2, 0], [0.24, D, W / 2, 0], [W / 2 - 0.8, 0.24, -(W / 4 + 0.4), D / 2], [W / 2 - 0.8, 0.24, W / 4 + 0.4, D / 2]]) {
    add(lower, new THREE.BoxGeometry(w, 0.55, d), stone, [x, 0.27, z]);
  }
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) {
    add(lower, new THREE.BoxGeometry(0.34, CUT - 0.55, 0.34), stone, [x, 0.55 + (CUT - 0.55) / 2, z]);
    add(upper, new THREE.BoxGeometry(0.34, H - CUT, 0.34), stone, [x, CUT + (H - CUT) / 2, z]);
  }

  // Porte d'entrée (pivote) et perron.
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-0.8, 0, D / 2);
  g.add(doorHinge);
  add(doorHinge, new THREE.BoxGeometry(1.6, 2.1, 0.07), K.door, [0.8, 1.18, 0]);
  for (const y of [0.55, 1.75]) add(doorHinge, new THREE.BoxGeometry(1.4, 0.07, 0.03), K.iron, [0.78, y, 0.05], null, false);
  add(doorHinge, new THREE.SphereGeometry(0.05, 8, 6), mat(0xd9b44a, 0.3, { metalness: 0.8 }), [1.4, 1.15, 0.06]);
  add(lower, new THREE.BoxGeometry(2.4, 0.25, 1.2), K.sill, [0, 0.12, D / 2 + 0.6]);
  // Encadrement de la porte, avant-toit et lanterne.
  add(upper, new THREE.BoxGeometry(0.14, H - CUT, 0.1), K.trim, [-0.87, CUT + (H - CUT) / 2, D / 2 + 0.1]);
  add(upper, new THREE.BoxGeometry(0.14, H - CUT, 0.1), K.trim, [0.87, CUT + (H - CUT) / 2, D / 2 + 0.1]);
  doorCanopy(upper, K, { at: [0, CANOPY.y, D / 2 + 0.05], w: CANOPY.w, hasRose: true });
  add(upper, new THREE.BoxGeometry(0.16, 0.24, 0.16), K.glass, [1.25, 2.0, D / 2 + 0.2], null, false);
  add(upper, new THREE.BoxGeometry(0.2, 0.04, 0.2), K.iron, [1.25, 2.14, D / 2 + 0.2], null, false);

  // Fenêtres (s'allument la nuit comme les autres bâtiments) : croisée, volets, jardinières devant.
  const windows = [[-3.25, D / 2, true, true], [3, D / 2, true, true], [2, -D / 2, true], [-3.25, -D / 2, true], [W / 2, 1.5, false], [-W / 2, -1, false]];
  const units = windows.map(([x, z, alongX, flowers = false]) => {
    const dir = alongX ? Math.sign(z) : Math.sign(x);
    return { at: alongX ? [x, 1.85, z + dir * 0.11] : [x + dir * 0.11, 1.85, z], dir, alongX, w: 0.95, h: 1.0, flowers };
  });
  for (const unit of units) deepWindow(upper, K, unit);

  // Toit d'ardoises (oldRoof.js) et cheminée en pierre.
  const roof = new THREE.Group();
  roof.add(gables(W, D, ROOF.h, wallMat));
  oldRoof(roof, K, { w: W, d: D, wallH: H, ...ROOF });
  add(roof, new THREE.BoxGeometry(0.85, 2.1, 0.85), K.stone, [2.5, 1.65, -1]);
  add(roof, new THREE.BoxGeometry(1.0, 0.12, 1.0), K.sill, [2.5, 2.74, -1]);
  add(roof, new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10), mat(0x8a5a40, 0.8), [2.35, 2.92, -0.9]);
  add(roof, new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), mat(0x8a5a40, 0.8), [2.65, 2.9, -1.1]);
  roof.position.y = H;
  upper.add(roof);

  // Les pièces, meublées (house/rooms.js).
  const lampMat = mat(0xfff3d0, 0.4, { emissive: 0xffd27a, emissiveIntensity: 0, side: THREE.DoubleSide });
  const { living, basket, bowls, fire, dirt: livingDirt } = livingRoom(detail, lampMat);
  const { kitchen, dirt: kitchenDirt } = kitchenRoom(detail);
  const { bedroom, wardrobe, blanket, dirt: bedroomDirt } = bedRoom(detail, lampMat);

  // Radiateurs (amélioration « chauffage ») et robot aspirateur.
  const heaters = new THREE.Group();
  detail.add(heaters);
  for (const [x, z, ry] of [[3, 3.3, 0], [-3.25, 3.3, 0], [2, -3.32, 0]]) {
    add(heaters, new THREE.BoxGeometry(0.9, 0.5, 0.1), mat(0xf2f2f2, 0.4), [x, 0.5, z], [0, ry, 0]);
  }
  heaters.visible = false;
  const robot = add(detail, new THREE.CylinderGeometry(0.2, 0.2, 0.08, 18), mat(0x2b2b30, 0.3, { metalness: 0.4 }), [2.6, 0.2, 2.2]);
  add(robot, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), mat(0x4ad07a, 0.3, { emissive: 0x4ad07a, emissiveIntensity: 0.8 }), [0.1, 0.05, 0], null, false);
  robot.visible = false;

  // Le mobilier gêne le passage.
  kit.rects.push(
    { lx: 4.6, lz: 1.5, hx: 0.5, hz: 1.15 },
    { lx: 2.45, lz: -3.12, hx: 2.3, hz: 0.35 },
    { lx: -0.95, lz: -3.03, hx: 0.4, hz: 0.38 },
    { lx: 0.6, lz: -1.8, hx: 0.6, hz: 0.45 },
    { lx: -3.4, lz: -2.3, hx: 0.82, hz: 1.12 },
    { lx: CHEST.x, lz: CHEST.z, hx: 0.6, hz: 0.24 },
    { lx: -4.6, lz: 2.4, hx: 0.33, hz: 0.67 },
    { lx: BOOKCASE.x, lz: BOOKCASE.z - 0.1, hx: 0.67, hz: 0.2 },
    { lx: STOVE.x + 0.3, lz: STOVE.z, hx: 0.62, hz: 0.3 },
    { lx: COATS.x, lz: COATS.z, hx: 0.24, hz: 0.24 },
  );

  bakeMeshes(inner);
  bakeMeshes(lining);
  finishBuilding({ lower, upper, half, hinges: [doorHinge] }, {
    glass: K.glass, walls: [wallMat],
    plan: { w: W, d: D, h: H, roofH: ROOF.h, overhang: ROOF.overhang, openings: units.map(windowOpening), canopies: [{ axis: 2, sign: 1, u: 0, w: CANOPY.w, y: CANOPY.y, out: 0.9 }] },
  });
  const partitions = [
    { axis: 'z', fixed: -1.5, a: -D / 2 + 0.1, b: D / 2 - 0.1, gaps: [[1.25, 1.3]] },
    { axis: 'x', fixed: -0.5, a: -1.43, b: W / 2 - 0.1, gaps: [[2.65, 1.3]] },
  ];
  return {
    group: g,
    upper,
    outer: [lower, lining],
    walls,
    inside: {
      w: W, d: D, h: H, floorY: 0.14, doorW: 1.6, paint: 0xf0e2c6, panel: PANEL, curtains: 0x7f9db0, windowY: 1.85,
      floors: [
        { name: 'parquet', x0: -5, x1: -1.5, z0: -3.5, z1: 3.5, tile: 1.6, tint: 0xe8d2b8 },
        { name: 'parquet', x0: -1.5, x1: 5, z0: -0.5, z1: 3.5, tile: 1.6 },
        { name: 'carrelage', x0: -1.5, x1: 5, z0: -3.5, z1: -0.5, tile: 1.08, tint: 0xd9d5cb },
      ],
      windows: windowsBySide(windows, D), caps: partitionCaps(partitions),
      sconces: { back: [[3.16, 0, 1.95]], left: [[0, 0.6, 1.95]], right: [[0, -2.75, 1.95], [0, 2.9, 1.95]] },
      pools: [[4.5, 3.0, 1.7], [STOVE.x, STOVE.z + 0.75, 1.3], [-4.3, -2.4, 1.1]], // (le lampadaire, le poêle, la lampe de chevet)
      pictures: {
        back: [{ x: -0.95, y: 2.35, size: 0.34, kind: 'clock' }, { x: -4.4, y: 1.9, size: 0.5, kind: 'horse' }],
        right: [{ z: -1.6, y: 1.85, size: 0.5, kind: 'hills' }], left: [{ z: 1.6, y: 1.85, size: 0.55, kind: 'hills' }],
      },
    },
    detail,
    lampMat,
    doorHinge,
    basket,
    blanket,
    fire,
    heaters,
    robot,
    dirt: { living: livingDirt, kitchen: kitchenDirt, bedroom: bedroomDirt },
    spots: {
      living: { obj: living, lx: 2.6, lz: 2.6 },
      bowls: { obj: bowls, lx: 0.0, lz: 0.5 },
      basket: { obj: basket, lx: -0.6, lz: 0.7 },
      kitchen: { obj: kitchen, lx: 1.6, lz: -2.4 },
      bed: { obj: bedroom, lx: -2.45, lz: -0.8 },
      wardrobe: { obj: wardrobe, lx: -3.8, lz: 2.4 },
    },
    rects: kit.rects,
  };
}
