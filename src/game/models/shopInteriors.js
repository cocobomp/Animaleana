// Animalerie et maison des animaux où l'on entre (coquille : roomShell.js ; meubles : furnitureKit.js).
// Repère local : la porte d'entrée regarde vers +Z, au milieu de la façade.
//
// Animalerie, 9 m × 7 m :                         Maison des animaux, 8 m × 5 m :
//   z = -3.5 ┌ rayons de croquettes ─ aquarium ┐    z = -2.5 ┌ paniers ─ paniers ─ arbre à chat ┐
//            │ présentoirs        comptoir  ▯  │             │ étagère              gamelles    │
//            │ cage      paniers à vendre    ▯ │    z = 2.5  └──────────── porte ───────────────┘
//   z = 3.5  └────────────── porte ───────────┘

import * as THREE from 'three';

import { buildAvatar, poseAvatar } from './avatarModel.js';
import { furnish } from './furnitureKit.js';
import { aquarium, birdCage, catTree, counter, cubbyGoods, displayPen, kibbleRow } from './interiorProps.js';
import { PaintedSet } from './paintedSet.js';
import {
  BED_TOP, CUSHIONS, catShelves, feeder, foodSacks, kennelHouse, leashRack, litterTray, looseToys, petBeds, roundRug, toyCrate,
} from './petFurniture.js';
import { bakeShell, roomShell } from './roomShell.js';
import { bakeMeshes } from './tackModels.js';

export const PETSHOP = { w: 9, d: 7, h: 3.4 };
export const PETSHOP_HALL = { x0: -4.3, x1: 4.3, z0: -3.3, z1: 3.3 };
export const PETHOUSE_ROOM = { w: 8, d: 5, h: 2.9 };
export const PETHOUSE_HALL = { x0: -3.8, x1: 3.8, z0: -2.3, z1: 2.3 };

/** Enclos des petits à vendre : centre, taille, et la place de chacun (src/game/ShelterPets.js, ShopPets). */
export const SHOP_PEN = {
  at: [-1.0, 0.14, 0.45], w: 2.4, d: 1.6, stand: 1.75,
  places: [[-1.62, 0.46, 0.2], [-0.4, 0.46, 0.15], [-1.2, 0.41, 0.82], [-0.3, 0.41, 0.85]],
};
const SHELF_Z = -3.1;
const BASKET_Z = -1.75;

/** Animalerie : rayons de croquettes, aquarium, présentoirs, cage à oiseaux, comptoir et vendeur. */
export function petshopModel(label) {
  const { w, d } = PETSHOP;
  const s = roomShell({
    ...PETSHOP, wall: 0xe2cda6, roof: 0x9a4a32, roofKind: 'tiles', roofH: 2.2, shutters: 0x7a3b2a, door: 0x2f5a46,
    chimney: [-2.8, -1.2], sign: [label, '#7a3b2a', '🏡'], paint: 0xf0dcb8, lambrisTint: 0x9fbca8,
    inside: { sconces: { back: [[1.2, 0], [4.05, 0]], left: [[0, 1.6]], right: [[0, 0.1]] }, pictures: { back: [{ x: 0.35, y: 1.95, size: 0.62, kind: 'dog' }], left: [{ z: 2.4, y: 2.0, size: 0.5, kind: 'paw' }], right: [{ z: -2.75, y: 1.95, size: 0.5, kind: 'heart' }] } },
    windows: [[-2.7, d / 2, true], [2.7, d / 2, true], [w / 2, -1.75, false], [w / 2, 1.75, false]],
    floors: [{ name: 'parquet', x0: -4.38, x1: 4.38, z0: -3.38, z1: 3.38, tile: 1.6 }],
  });
  const still = new THREE.Group();
  s.detail.add(still);
  const furniture = furnish(new THREE.Group(), [
    { key: 'shelves_steel', at: [-3.6, 0.14, SHELF_Z] },
    { key: 'shelves_steel', at: [-2.45, 0.14, SHELF_Z] },
    { key: 'shelves_steel', at: [-1.3, 0.14, SHELF_Z] },
    { key: 'cabinet', at: [2.6, 0.14, -3.1] },
    { key: 'shelves_display', at: [-4.1, 0.14, -0.9] },
    { key: 'shelves_display', at: [-4.1, 0.14, 0.4] },
    { key: 'register', at: [3.55, 1.08, 1.6], rot: Math.PI / 2, scale: 0.8 },
    { key: 'plant', at: [-1.3, 0.14, 3.05], scale: 3 },
    { key: 'plant', at: [1.3, 0.14, 3.05], scale: 2.6, rot: 1 },
    { key: 'box', at: [0.2, 0.14, -3.05], rot: 0.2 },
    { key: 'box', at: [0.6, 0.14, -3.0], rot: -0.3, scale: 0.8 },
    { key: 'box', at: [0.4, 0.48, -3.05], rot: 0.5, scale: 0.7 },
    { key: 'bowl', at: [-0.85, 0.4, 1.0], scale: 1.5 },
    { key: 'bowl', at: [-1.95, 0.4, 0.95], scale: 1.5 },
  ]);
  s.detail.add(furniture);
  // Rayons : sacs de croquettes et paquets sur chaque étagère (une rangée par niveau).
  for (const x of [-3.6, -2.45, -1.3]) {
    for (const [y, k] of [[0.18, 1], [0.66, 2], [1.14, 3], [1.62, 4]]) kibbleRow(still, { a: x - 0.5, b: x + 0.5, y, z: SHELF_Z + 0.05, seed: k + Math.round(x * 3) });
  }
  // L'enclos des petits à vendre, au milieu : paille, deux paniers, une barrière basse.
  displayPen(still, SHOP_PEN);
  petBeds(s.detail, [{ at: [-1.62, 0.39, 0.16], scale: 0.82, color: CUSHIONS.clay }, { at: [-0.4, 0.39, 0.11], scale: 0.82, color: CUSHIONS.slate }]);
  for (const z of [-0.9, 0.4]) cubbyGoods(still, { x: -4.1, z, seed: Math.round(z * 10) });
  const desk = counter(s.detail, { at: [3.45, 0.14, 1.2], len: 2.4 });
  bakeMeshes(desk);
  const fish = aquarium(s.detail, { at: [2.6, 1.32, -3.1] });
  birdCage(still, { at: [-3.4, 0.14, 2.4] });
  catTree(still, { at: [3.4, 0.14, -1.4], rotY: -0.4 });
  bakeMeshes(still);
  // Le vendeur, derrière le comptoir.
  const seller = buildAvatar({ skin: 0xc68a64, hair: 0x2a1c14, hairStyle: 'short', top: 0x2f5a46, bottom: 0x3a3a4a, shoes: 0x3a2a1c, hat: false, body: 'man' });
  poseAvatar(seller, 'stand');
  seller.root.position.set(4.05, 0.14, 1.1);
  seller.root.rotation.y = -Math.PI / 2;
  seller.arms.forEach((arm) => arm.rotation.set(-0.3, 0, 0));
  s.detail.add(seller.root);
  s.rects.push(
    { lx: -2.45, lz: SHELF_Z, hx: 1.75, hz: 0.3 },
    { lx: 2.6, lz: -3.1, hx: 0.6, hz: 0.33 },
    { lx: -4.1, lz: -0.25, hx: 0.22, hz: 1.2 },
    { lx: -1.0, lz: 0.45, hx: 1.2, hz: 0.8 },
    { lx: 3.45, lz: 1.2, hx: 0.36, hz: 1.25 },
    { lx: 4.05, lz: 1.1, hx: 0.3, hz: 0.3 },
    { lx: 3.4, lz: -1.4, hx: 0.38, hz: 0.33 },
    { lx: -3.4, lz: 2.4, hx: 0.28, hz: 0.28 },
  );
  bakeShell(s);
  return {
    ...s,
    seller,
    stands: { hall: [1.2, 0.6] },
    update: (t) => fish.update(t),
    spots: { counter: { obj: desk, lx: 2.55, lz: 1.2 } },
  };
}

/** Maison des animaux : paniers le long du fond, arbre à chat, étagère, gamelles ; beds : où dorment les animaux rangés. */
export function petHouseModel(label) {
  const { w, d } = PETHOUSE_ROOM;
  const s = roomShell({
    ...PETHOUSE_ROOM, wall: 0xf3d9a4, roof: 0xb4553a, roofKind: 'tiles', roofH: 1.5, shutters: 0x3d7a8c, door: 0x3d7a8c,
    sign: [label, '#3d7a8c', '🐾'], paint: 0xf3dfb8, lambrisTint: 0x8fb4be, doorW: 1.4,
    inside: { curtains: 0xb98f78, windowY: 1.85, sconces: { back: [[-3.45, 0], [-0.55, 0], [3.4, 0]] }, pictures: { back: [{ x: -1.3, y: 1.8, size: 0.5, kind: 'paw' }, { x: 0.1, y: 1.8, size: 0.42, kind: 'heart' }], left: [{ z: -1.5, y: 1.8, size: 0.42, kind: 'dog' }] } },
    windows: [[-2.4, d / 2, true], [2.4, d / 2, true], [w / 2, 0, false], [-w / 2, 0, false]],
    floors: [{ name: 'parquet', x0: -3.88, x1: 3.88, z0: -2.38, z1: 2.38, tile: 1.6, tint: 0xf2d9b6 }],
  });
  const still = new THREE.Group();
  s.detail.add(still);
  const beds = [];
  const colors = [CUSHIONS.slate, CUSHIONS.clay, CUSHIONS.linen, CUSHIONS.sage];
  const nests = [-3.1, -1.9, -0.7, 0.5].map((x, k) => {
    const scale = [0.95, 1.08, 1.08, 0.95][k];
    beds.push({ lx: x, lz: BASKET_Z, y: BED_TOP * scale });
    return { at: [x, 0.14, BASKET_Z], rot: k % 2 ? 0.16 : -0.12, scale, color: colors[k] };
  });
  petBeds(s.detail, nests);
  const things = new PaintedSet();
  roundRug(things, [0, 0.14, 0.35], 1.25);
  toyCrate(things, [-3.35, 0.14, -0.55], Math.PI / 2 + 0.1);
  looseToys(things, [0.45, 0.16, 0.55]);
  kennelHouse(things, [1.85, 0.14, -1.72], -0.12);
  litterTray(things, [3.35, 0.14, -0.35], Math.PI / 2);
  feeder(things, [-3.3, 0.14, 1.65], Math.PI / 2);
  foodSacks(things, [2.55, 0.14, 1.85], 2.9);
  s.detail.add(things.build());
  s.inside.mounts = {
    back: () => {
      const wall = new PaintedSet();
      leashRack(wall, -2.55, 1.6);
      catShelves(wall, 1.0, 1.72);
      return wall.build();
    },
  };
  const furniture = furnish(new THREE.Group(), [
    { key: 'shelves_painted', at: [3.55, 0.14, 0.9], rot: -Math.PI / 2 },
    { key: 'pillows', at: [-3.3, 0.14, 0.6], rot: Math.PI / 2, scale: 1.1 },
    { key: 'plant', at: [3.45, 0.14, 1.95], scale: 2.6 },
    { key: 'broom', at: [-3.7, 0.14, 2.05], tilt: -0.12, rot: 0.3 },
  ]);
  s.detail.add(furniture);
  beds.push({ lx: -3.3, lz: 0.6, y: 0.31 }, { lx: 0.4, lz: 0.1, y: 0.02 }, { lx: -0.6, lz: 0.5, y: 0.02 }, { lx: 1.85, lz: -1.0, y: 0.01 });
  catTree(still, { at: [3.2, 0.14, -1.6], rotY: -0.5 });
  beds.push({ lx: 3.0, lz: -1.5, y: 0.79 });
  bakeMeshes(still);
  s.rects.push(
    { lx: -1.3, lz: BASKET_Z, hx: 2.3, hz: 0.42 },
    { lx: 1.85, lz: -1.72, hx: 0.45, hz: 0.45 },
    { lx: -3.35, lz: -0.55, hx: 0.2, hz: 0.3 },
    { lx: 2.6, lz: 1.95, hx: 0.42, hz: 0.25 },
    { lx: 3.2, lz: -1.6, hx: 0.42, hz: 0.4 },
    { lx: 3.55, lz: 0.9, hx: 0.22, hz: 0.3 },
  );
  bakeShell(s);
  return {
    ...s,
    beds,
    stands: { hall: [0, 0.2] },
    spots: { baskets: { obj: furniture, lx: -1.3, lz: -0.8 } },
  };
}
