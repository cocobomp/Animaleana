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
import { mat, add, WallKit, gableRoof, gables, plateTexture } from './interiorKit.js';
import { facadeKit, windowUnit, doorCanopy, roofTrim } from './exteriorKit.js';
import { furnish, surfaceMaterial } from './furnitureKit.js';
import { panelMaterial, partitionCaps, windowsBySide, wallLining } from './roomShell.js';
import { rugTexture } from './insideTextures.js';
import { petBeds } from './petFurniture.js';
import { bakeMeshes } from './tackModels.js';

export const HOUSE_W = 10;
export const HOUSE_D = 7;
const H = 2.8;
const CUT = 1.3;
const PANEL = 0xc9d3c4; // lambris peint, vert tilleul
const BOOK_ROWS = [0.55, 0.92, 1.29]; // hauteur des rayons de la bibliothèque (m)

export function houseRooms() {
  return [
    { id: 'bedroom', x0: -5, x1: -1.5, z0: -3.5, z1: 3.5, door: { axis: 'x', wall: -1.5, at: 1.25, gap: 1.3 } },
    { id: 'kitchen', x0: -1.5, x1: 5, z0: -3.5, z1: -0.5, door: { axis: 'z', wall: -0.5, at: 2.65, gap: 1.3 } },
  ];
}

export const HOUSE_HALL = { x0: -1.5, x1: 5, z0: -0.5, z1: 3.5 }; // le salon

export function houseModel(label) {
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

  // Sols photographiés : parquet dans le salon et la chambre, carrelage dans la cuisine (furnitureKit.js).
  add(lower, new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), mat(0x8a8178), [0, 0.06, 0], null, false);
  add(inner, new THREE.BoxGeometry(3.5, 0.02, 7), surfaceMaterial('parquet', 2.2, 4.4, { tint: 0xe8d2b8 }), [-3.25, 0.13, 0], null, false);
  add(inner, new THREE.BoxGeometry(6.5, 0.02, 4), surfaceMaterial('parquet', 4, 2.5), [1.75, 0.13, 1.5], null, false);
  add(inner, new THREE.BoxGeometry(6.5, 0.02, 3), surfaceMaterial('carrelage', 6, 2.8, { tint: 0xd9d5cb, roughness: 0.45 }), [1.75, 0.13, -2], null, false);

  // Façade (exteriorKit.js) : enduit crème, soubassement en moellons, ardoises, volets bleu-vert.
  const K = facadeKit({ wall: 0xf3e7d3, shutter: 0x4f8796, door: 0x7a4a2c, roof: 0x5d6670, roofKind: 'slate' });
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

  // Porte d'entrée (pivote), perron, panneau.
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-0.8, 0, D / 2);
  g.add(doorHinge);
  add(doorHinge, new THREE.BoxGeometry(1.56, 2.1, 0.07), K.door, [0.78, 1.18, 0]);
  for (const y of [0.55, 1.75]) add(doorHinge, new THREE.BoxGeometry(1.4, 0.07, 0.03), K.iron, [0.78, y, 0.05], null, false);
  add(doorHinge, new THREE.SphereGeometry(0.05, 8, 6), mat(0xd9b44a, 0.3, { metalness: 0.8 }), [1.4, 1.15, 0.06]);
  add(lower, new THREE.BoxGeometry(2.4, 0.25, 1.2), K.sill, [0, 0.12, D / 2 + 0.6]);
  // Encadrement de la porte, avant-toit et lanterne.
  add(upper, new THREE.BoxGeometry(0.14, H - CUT, 0.1), K.trim, [-0.87, CUT + (H - CUT) / 2, D / 2 + 0.1]);
  add(upper, new THREE.BoxGeometry(0.14, H - CUT, 0.1), K.trim, [0.87, CUT + (H - CUT) / 2, D / 2 + 0.1]);
  doorCanopy(upper, K, { at: [0, 2.42, D / 2 + 0.05], w: 2.3, hasRose: true });
  add(upper, new THREE.BoxGeometry(0.16, 0.24, 0.16), K.glass, [1.25, 2.0, D / 2 + 0.2], null, false);
  add(upper, new THREE.BoxGeometry(0.2, 0.04, 0.2), K.iron, [1.25, 2.14, D / 2 + 0.2], null, false);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: plateTexture(`🏠 ${label}`, '#5b4636', '#fff8e8'), roughness: 0.7 }));
  sign.position.set(0, 2.55, D / 2 + 0.12);
  upper.add(sign);

  // Fenêtres (s'allument la nuit comme les autres bâtiments) : croisée, volets, jardinières devant.
  const win = (x, z, alongX, flowers = false) => {
    const dir = alongX ? Math.sign(z) : Math.sign(x);
    const at = alongX ? [x, 1.85, z + dir * 0.11] : [x + dir * 0.11, 1.85, z];
    windowUnit(upper, K, { at, dir, alongX, w: 0.95, h: 1.0, flowers });
  };
  const windows = [[-3.25, D / 2, true, true], [3, D / 2, true, true], [2, -D / 2, true], [-3.25, -D / 2, true], [W / 2, 1.5, false], [-W / 2, -1, false]];
  for (const w of windows) win(...w);

  // Toit d'ardoises (faîtage, rives blanches) et cheminée en pierre.
  const roof = new THREE.Group();
  roof.add(gableRoof(W, D, 2.2, K.roof, 0.5));
  roof.add(gables(W, D, 2.2, wallMat));
  roofTrim(roof, K, { w: W, d: D, h: 2.2, wallH: H, overhang: 0.5 });
  add(roof, new THREE.BoxGeometry(0.85, 2.1, 0.85), K.stone, [2.5, 1.65, -1]);
  add(roof, new THREE.BoxGeometry(1.0, 0.12, 1.0), K.sill, [2.5, 2.74, -1]);
  add(roof, new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10), mat(0x8a5a40, 0.8), [2.35, 2.92, -0.9]);
  add(roof, new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), mat(0x8a5a40, 0.8), [2.65, 2.9, -1.1]);
  roof.position.y = H;
  upper.add(roof);

  // ------------------------------------------------ salon
  const living = new THREE.Group();
  detail.add(living);
  add(living, new THREE.BoxGeometry(2.4, 0.02, 1.8), mat(0xa85c4a, 1, { map: rugTexture() }), [2.6, 0.15, 1.5], null, false); // tapis
  // Canapé, fauteuil, table basse, bibliothèque et plantes : vrais meubles (Poly Haven), formes simples en attendant.
  living.add(furnish(new THREE.Group(), [
    { key: 'sofa', at: [4.5, 0.14, 1.5], rot: -Math.PI / 2, scale: 1.2 },
    { key: 'armchair', at: [1.25, 0.14, 2.55], rot: 2.3, scale: 0.95 },
    { key: 'coffee_table', at: [2.75, 0.14, 1.5], scale: [0.62, 0.95, 0.5] },
    { key: 'bookshelf', at: [0.4, 0.14, -0.15], scale: [0.95, 0.9, 0.62] },
    { key: 'plant', at: [4.55, 0.14, -0.1], scale: 3.2 },
    { key: 'plant', at: [-1.15, 0.14, 3.1], scale: 2.6, rot: 1.2 },
  ]));
  // Livres sur les rayons de la bibliothèque (une rangée par rayon).
  const bookColors = [0x8f3f34, 0x3d5f7a, 0xb08a42, 0x4f6f4c, 0x67486a, 0xcfc4ae];
  const books = new THREE.Group();
  living.add(books);
  BOOK_ROWS.forEach((y, r) => {
    for (let k = 0; k < 7; k++) {
      const hh = 0.24 + ((k + r) % 3) * 0.03;
      add(books, new THREE.BoxGeometry(0.1, hh, 0.2), mat(bookColors[(k + r * 2) % 6], 0.8), [-0.05 + k * 0.13 - (r % 2) * 0.1, y + hh / 2, -0.15], [0, 0, k === 6 ? 0.25 : 0], false);
    }
  });
  bakeMeshes(books);
  // Lampadaire.
  add(living, new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), mat(0x333333, 0.4, { metalness: 0.6 }), [4.5, 0.88, 3.1]);
  const lampMat = mat(0xfff3d0, 0.4, { emissive: 0xffd27a, emissiveIntensity: 0 });
  add(living, new THREE.CylinderGeometry(0.15, 0.25, 0.3, 14, 1, true), lampMat, [4.5, 1.7, 3.1], null, false);
  // Coin des animaux : panier et gamelles.
  const basket = new THREE.Group();
  living.add(basket);
  basket.position.set(-0.9, 0.14, 0.14);
  const { cushions: cushion } = petBeds(basket, [{ at: [0, 0, 0], scale: 0.95, color: 0xffffff }]);
  const bowls = new THREE.Group();
  living.add(bowls);
  for (const [x, c] of [[-0.05, 0xd94a3a], [0.35, 0x3a78d9]]) {
    add(bowls, new THREE.CylinderGeometry(0.16, 0.12, 0.09, 14), mat(c, 0.5), [x, 0.18, -0.12]);
  }
  add(bowls, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), mat(0x7a5532, 1), [-0.05, 0.22, -0.12], null, false);
  add(bowls, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), mat(0x7ab8e0, 0.1), [0.35, 0.22, -0.12], null, false);
  // Saleté du salon : poils et jouets qui traînent.
  const livingDirt = new THREE.Group();
  detail.add(livingDirt);
  const furMat = mat(0xb8a088, 1);
  const toyMats = [mat(0xe0c040, 0.6), mat(0xd94a3a, 0.6), mat(0x4ab07a, 0.6)];
  for (let k = 0; k < 12; k++) {
    const x = -1.1 + ((k * 0.73) % 5.4);
    const z = 0.0 + ((k * 1.37) % 3.2);
    const toy = k % 4 === 0;
    const m = toy
      ? add(livingDirt, new THREE.SphereGeometry(0.09, 10, 8), toyMats[k % 3], [x, 0.23, z])
      : add(livingDirt, new THREE.SphereGeometry(0.1, 6, 4), furMat, [x, 0.16, z], null, false);
    if (!toy) m.scale.set(1.4, 0.3, 1);
    m.userData.threshold = 20 + ((k * 37) % 70);
  }

  // ------------------------------------------------ cuisine
  const kitchen = new THREE.Group();
  detail.add(kitchen);
  add(kitchen, new THREE.BoxGeometry(4.5, 0.9, 0.62), mat(0xe9e4da, 0.6), [2.45, 0.58, -3.12]);
  // Façades des placards : une porte tous les 56 cm, sa moulure et son bouton ; crédence de carreaux.
  const doorMat = mat(0xb9c6b8, 0.6);
  const panelMat = mat(0xc9d3c6, 0.6);
  const knobMat = mat(0xa8823e, 0.35, { metalness: 0.7 });
  for (let k = 0; k < 8; k++) {
    const x = 0.48 + k * 0.563;
    add(kitchen, new THREE.BoxGeometry(0.53, 0.76, 0.03), doorMat, [x, 0.6, -2.8], null, false);
    add(kitchen, new THREE.BoxGeometry(0.4, 0.6, 0.02), panelMat, [x, 0.6, -2.782], null, false);
    add(kitchen, new THREE.SphereGeometry(0.018, 8, 6), knobMat, [x + (k % 2 ? -0.21 : 0.21), 0.86, -2.77], null, false);
  }
  add(kitchen, new THREE.BoxGeometry(4.6, 0.34, 0.02), surfaceMaterial('carrelage', 6, 0.45, { tint: 0xc9d6d2, roughness: 0.3 }), [2.45, 1.25, -3.36], null, false);
  for (const y of [1.0, 1.75]) add(kitchen, new THREE.BoxGeometry(0.03, 0.3, 0.03), knobMat, [-0.64, y, -2.68], null, false); // poignées du frigo
  add(kitchen, new THREE.BoxGeometry(4.6, 0.06, 0.68), mat(0x6e5a48, 0.5), [2.45, 1.05, -3.12]);
  add(kitchen, new THREE.BoxGeometry(0.7, 0.05, 0.45), mat(0xb8c0c6, 0.2, { metalness: 0.8 }), [1.6, 1.07, -3.1], null, false); // évier
  add(kitchen, new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8), mat(0xb8c0c6, 0.2, { metalness: 0.8 }), [1.6, 1.25, -3.35]);
  add(kitchen, new THREE.BoxGeometry(0.75, 0.04, 0.55), mat(0x222222, 0.4), [3.6, 1.09, -3.1], null, false); // plaques
  for (const x of [3.42, 3.78]) add(kitchen, new THREE.CylinderGeometry(0.12, 0.12, 0.01, 14), mat(0x444444, 0.5), [x, 1.12, -3.1], null, false);
  add(kitchen, new THREE.BoxGeometry(0.8, 1.9, 0.7), mat(0xf4f4f1, 0.4), [-0.95, 1.08, -3.05]); // frigo
  bakeMeshes(kitchen);
  const dining = furnish(new THREE.Group(), [
    { key: 'table', at: [0.6, 0.14, -1.8], rot: Math.PI / 2, scale: [0.42, 0.75, 0.82] },
    { key: 'chair', at: [0.6, 0.14, -1.12], rot: Math.PI, scale: 0.82 },
    { key: 'chair', at: [0.6, 0.14, -2.5], scale: 0.82 },
  ]);
  kitchen.add(dining);
  const kitchenDirt = new THREE.Group();
  detail.add(kitchenDirt);
  const plateMat = mat(0xf5f5f0, 0.3);
  const crumbs = mat(0x9a6a3a, 1);
  for (let k = 0; k < 5; k++) {
    const m = add(kitchenDirt, new THREE.CylinderGeometry(0.16, 0.12, 0.03, 14), plateMat, [1.15 - (k % 2) * 0.05, 1.11 + k * 0.035, -2.85]);
    m.userData.threshold = 25 + k * 14;
  }
  for (let k = 0; k < 2; k++) {
    const m = add(kitchenDirt, new THREE.CylinderGeometry(0.16, 0.12, 0.03, 14), plateMat, [0.35 + k * 0.5, 0.85, -1.8]);
    m.userData.threshold = 50 + k * 20;
    const c = add(kitchenDirt, new THREE.SphereGeometry(0.06, 6, 4), crumbs, [0.35 + k * 0.5, 0.88, -1.8], null, false);
    c.userData.threshold = 50 + k * 20;
  }

  // ------------------------------------------------ chambre
  const bedroom = new THREE.Group();
  detail.add(bedroom);
  add(bedroom, new THREE.BoxGeometry(1.6, 0.4, 2.2), mat(0x7a5532, 0.7), [-3.4, 0.33, -2.3]);
  add(bedroom, new THREE.BoxGeometry(1.6, 0.9, 0.1), mat(0x6a4426, 0.7), [-3.4, 0.6, -3.38]);
  add(bedroom, new THREE.BoxGeometry(1.5, 0.16, 2.05), mat(0xf4f1ea, 1), [-3.4, 0.6, -2.28]);
  add(bedroom, new THREE.BoxGeometry(0.6, 0.12, 0.35), mat(0xffffff, 1), [-3.75, 0.72, -3.05]);
  add(bedroom, new THREE.BoxGeometry(0.6, 0.12, 0.35), mat(0xffffff, 1), [-3.05, 0.72, -3.05]);
  const blanket = add(bedroom, new THREE.BoxGeometry(1.56, 0.06, 1.4), mat(0x3f7cc4, 0.95), [-3.4, 0.71, -1.95]);
  bedroom.add(furnish(new THREE.Group(), [{ key: 'nightstand', at: [-4.5, 0.14, -3.05], scale: 0.85 }, { key: 'plant', at: [-1.95, 0.14, -3.1], scale: 3 }]));
  const bedLamp = add(bedroom, new THREE.ConeGeometry(0.14, 0.22, 12, 1, true), lampMat, [-4.5, 0.85, -3.05], null, false);
  bedLamp.userData.lamp = true;
  const wardrobe = new THREE.Group();
  bedroom.add(wardrobe);
  furnish(wardrobe, [{ key: 'wardrobe', at: [-4.55, 0.14, 2.4], rot: Math.PI / 2, scale: [1.25, 0.8, 0.85] }]);
  add(bedroom, new THREE.BoxGeometry(1.6, 0.02, 1.2), mat(0x8a9f7c, 1, { map: rugTexture() }), [-3.3, 0.15, 0.2], null, false); // tapis
  const bedroomDirt = new THREE.Group();
  detail.add(bedroomDirt);
  const clothes = [mat(0xc23b2b, 1), mat(0x2d3a4f, 1), mat(0xe0b040, 1)];
  for (let k = 0; k < 4; k++) {
    const m = add(bedroomDirt, new THREE.BoxGeometry(0.45, 0.04, 0.3), clothes[k % 3], [-4.2 + k * 0.6, 0.17, -0.4 + (k % 2) * 1.1], [0, k * 0.7, 0], false);
    m.userData.threshold = 25 + k * 15;
  }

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
    { lx: -0.95, lz: -3.05, hx: 0.42, hz: 0.38 },
    { lx: 0.6, lz: -1.8, hx: 0.6, hz: 0.45 },
    { lx: -3.4, lz: -2.3, hx: 0.82, hz: 1.12 },
    { lx: -4.6, lz: 2.4, hx: 0.33, hz: 0.67 },
    { lx: 0.4, lz: -0.25, hx: 0.67, hz: 0.2 },
  );

  bakeMeshes(inner);
  bakeMeshes(lining);
  bakeMeshes(half);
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
      sconces: { back: [[0.55, 0, 1.95], [3.9, 0, 1.95]], left: [[0, 0.6, 1.95]], right: [[0, 0.1, 1.95], [0, 2.9, 1.95]] },
      pictures: {
        back: [{ x: -0.95, y: 2.35, size: 0.34, kind: 'clock' }, { x: -4.4, y: 1.9, size: 0.5, kind: 'horse' }],
        right: [{ z: -1.6, y: 1.85, size: 0.5, kind: 'hills' }], left: [{ z: 1.6, y: 1.85, size: 0.55, kind: 'hills' }],
      },
    },
    detail,
    lampMat,
    doorHinge,
    cushion,
    basket,
    blanket,
    heaters,
    robot,
    dirt: { living: livingDirt, kitchen: kitchenDirt, bedroom: bedroomDirt },
    spots: {
      living: { obj: living, lx: 2.6, lz: 2.6 },
      bowls: { obj: bowls, lx: 0.15, lz: 0.5 },
      basket: { obj: basket, lx: -0.6, lz: 0.7 },
      kitchen: { obj: kitchen, lx: 1.6, lz: -2.4 },
      bed: { obj: bedroom, lx: -2.6, lz: -0.8 },
      wardrobe: { obj: wardrobe, lx: -3.8, lz: 2.4 },
    },
    rects: kit.rects,
  };
}
