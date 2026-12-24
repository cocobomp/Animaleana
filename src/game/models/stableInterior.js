// Écurie où l'on entre : une grande porte, une allée, des box à demi-portes (4 au début,
// les autres servent de réserve tant qu'on ne les a pas achetés), le foin, l'eau et la sellerie.
// Repère local : 16 m (x) × 10 m (z), la porte regarde vers +Z. On peut la rallonger (vue construction) :
// deux colonnes de box de plus à chaque fois (8 → 12 → 16 box), une de chaque côté de l'entrée.
//
//   z = -5  ┌────┬────┬────┬────┬────┐   rangée du fond : box 3, 0, 1, 2, 6
//           │ B3 │ B0 │ B1 │ B2 │ B6 │
//   z = -1.4├─▭──┴─▭──┴─▭──┴─▭──┴─▭──┤
//           │          allée         │
//   z = 1.4 ├─▭──┬─▭──┬      ┬─▭──┬─▭─┤   devant : sellerie, box 4, entrée, box 5, box 7
//           │sel.│ B4 │entrée│ B5 │ B7 │
//   z = 5   └────┴────┴ ⇧⇧⇧ ┴────┴────┘

import * as THREE from 'three';
import { droppingModel } from './droppings.js';
import { facadeKit } from './exteriorKit.js';
import { facadeMaterial } from './facade.js';
import { finishBuilding } from './finishBuilding.js';
import { surfaceMaterial } from './furnitureKit.js';
import { mat, add, indoorMaterial, WallKit, gables, plankTexture, strawMaterial, texturedMat, plateTexture } from './interiorKit.js';
import { oldRoof } from './oldRoof.js';
import { MeshBatch } from './shapes.js';
import { stableFloor, strawBed } from './stableFloor.js';
import { hayRack, hayStack, propMaterials, ribbonRow, rubberTub, sweepingCorner, toolWall, waterTap } from './stableProps.js';
import { halters, tackCorner } from './stableTack.js';
import { scatterMaterial, storeRoom } from './storeRoom.js';
import { bakeMeshes } from './tackModels.js';
import { flatOpening } from './wallShade.js';

export const STABLE_W = 16;
export const STABLE_D = 10;
const H = 3.2;
const CUT = 1.3;
const ROOF = { h: 2.1, overhang: 0.7 };
const LEAF = { w: 1.7, h: 2.65, board: 0.15, thick: 0.035 }; // un vantail de la grande porte (m)
const AISLE = 1.4; // l'allée va de z = -1.4 à z = 1.4
const BOX_W = 3.2;
const DOOR_GAP = 1.7;
const PLATE = [0.72, 0.18]; // la plaque au nom du cheval (m)
const STAINS = ['poop', 'pee', 'poop', 'poop'];
const LITTER_TOP = 0.115; // (m) la paille d'un box, au milieu
const PASSAGE = 1.6; // l'entrée va de x = -1.6 à x = 1.6
// Les bottes de foin de l'entrée : [z, rang].
const BALES = [[1.95, 0], [2.47, 0], [2.99, 0], [3.51, 0], [2.2, 1], [2.73, 1], [3.26, 1], [2.48, 2], [3.0, 2]];

/** Nombre de colonnes (de 3,2 m) et longueur de l'écurie pour une taille donnée (0, 1, 2). */
export const stableColumns = (ext = 0) => 5 + 2 * ext;
export const stableWidth = (ext = 0) => stableColumns(ext) * BOX_W;

/**
 * Box dans l'ordre où on les débloque : x du centre et rangée (-1 fond, +1 devant).
 * Les 8 premiers ne changent pas de rôle quand on rallonge ; les nouveaux s'ajoutent aux deux bouts.
 */
export function boxSlots(ext = 0) {
  const m = (stableColumns(ext) - 1) / 2; // colonne de l'entrée
  const order = [[-1, m - 1], [-1, m], [-1, m + 1], [-1, m - 2], [1, m - 1], [1, m + 1], [-1, m + 2], [1, m + 2]];
  for (let k = 1; k <= ext; k++) order.push([-1, m + 2 + k], [1, m + 2 + k], [-1, m - 2 - k], [1, m - 1 - k]);
  return order.map(([row, col]) => ({ cx: (col - m) * BOX_W, row }));
}
export const BOX_SLOTS = boxSlots(0);

const rowRange = (row) => (row < 0 ? [-STABLE_D / 2, -AISLE] : [AISLE, STABLE_D / 2]);

/** Un vantail de la grande porte, ouvert sur le côté s : planches dressées, cadre de planches peintes et écharpe. */
function barnLeaf(parent, { doorMat, trim }, s) {
  const { w, h, board, thick } = LEAF;
  const leaf = new THREE.Group();
  leaf.position.set(s * 2.55, 0.01 + h / 2, STABLE_D / 2 + 0.16);
  parent.add(leaf);
  add(leaf, new THREE.BoxGeometry(w, h, 0.08), doorMat, [0, 0, 0]);
  const z = 0.04 + thick / 2;
  for (const k of [-1, 1]) add(leaf, new THREE.BoxGeometry(board, h, thick), trim, [k * (w - board) / 2, 0, z], null, false);
  for (const k of [-1, 0, 1]) add(leaf, new THREE.BoxGeometry(w - board * 2, board, thick), trim, [0, k * (h - board) / 2, z], null, false);
  // (une écharpe dans chaque moitié, du bas côté gonds vers le haut)
  const [across, up] = [w - board * 2, (h - board * 3) / 2];
  for (const k of [-1, 1]) {
    const at = [0, k * (up + board) / 2, z - 0.004];
    add(leaf, new THREE.BoxGeometry(Math.hypot(across, up) - 0.05, board * 0.85, thick), trim, at, [0, 0, s * k * Math.atan2(up, across)], false);
  }
}

/** Pièces (pour la navigation) : chaque pièce a une porte sur un mur. */
export function stableRooms(ext = 0) {
  const W = stableWidth(ext);
  const rooms = boxSlots(ext).map((b, i) => {
    const [z0, z1] = rowRange(b.row);
    return { id: `box${i}`, box: i, x0: b.cx - BOX_W / 2, x1: b.cx + BOX_W / 2, z0, z1, door: { axis: 'z', wall: b.row < 0 ? -AISLE : AISLE, at: b.cx, gap: DOOR_GAP } };
  });
  rooms.push({ id: 'tack', x0: -W / 2, x1: -W / 2 + BOX_W, z0: AISLE, z1: 5, door: { axis: 'z', wall: AISLE, at: -W / 2 + BOX_W / 2, gap: 1.3 } });
  rooms.push({ id: 'passage', x0: -1.6, x1: 1.6, z0: AISLE, z1: 5, door: { axis: 'z', wall: AISLE, at: 0, gap: 3.2 } });
  return rooms;
}

/** L'allée, d'un bout à l'autre. */
export const stableHall = (ext = 0) => ({ x0: -stableWidth(ext) / 2, x1: stableWidth(ext) / 2, z0: -AISLE, z1: AISLE });
export const STABLE_HALL = stableHall(0);

/** Un groupe de plus dans parent. */
function group(parent) {
  const g = new THREE.Group();
  parent.add(g);
  return g;
}

export function stableModel(label, ext = 0) {
  const g = new THREE.Group();
  const lower = new THREE.Group();
  const upper = new THREE.Group(); // caché quand le joueur est dedans
  const half = new THREE.Group(); // cloisons des box : elles restent en coupe
  g.add(lower, half, upper);
  const kit = new WallKit(lower, upper, { h: H, cut: CUT });
  const low = new WallKit(half, upper, { h: CUT, cut: CUT });
  const W = stableWidth(ext);
  const D = STABLE_D;
  const X0 = -W / 2; // bout de la sellerie
  const slots = boxSlots(ext);
  const walls = [];
  for (let k = 1; k < stableColumns(ext); k++) walls.push(X0 + k * BOX_W); // cloisons entre les colonnes

  // Sol : pavés dans l'allée (stableFloor.js), terre battue ailleurs.
  const floor = add(g, new THREE.BoxGeometry(W, 0.06, D), mat(0x7d6a52, 1), [0, 0.03, 0], null, false);
  floor.receiveShadow = true;
  const slabs = surfaceMaterial('dalles', 0.8, 0.8, { tint: 0x8f877b }); // (sans les photos de la cour)
  const aisleDirt = stableFloor(g, { w: W, aisle: AISLE, passage: PASSAGE, end: D / 2 }, slabs);

  // Murs extérieurs (bois foncé) et cloisons des box (bois clair).
  // Bardage brun-rouge et toit de tuiles (photos : facade.js), sinon les planches peintes.
  const K = facadeKit({ roof: 0xa0583a, roofKind: 'tiles', door: 0x6b3d22 });
  const siding = facadeMaterial('siding', 0x9a5532, { rotate: true });
  const outer = siding ?? texturedMat(plankTexture('#8b4f2e', true, 'stable'), W / 2, 1.6);
  const outerUp = siding ?? texturedMat(plankTexture('#8b4f2e', true, 'stable'), W / 2, 1);
  const inner = indoorMaterial('planks', 0xb08e68, { roughness: 0.8 }) ?? texturedMat(plankTexture('#b58a5c', false, 'box'), 2, 1);
  kit.segment('x', -D / 2, -W / 2, W / 2, outer, { upperMat: outerUp });
  kit.segment('z', -W / 2, -D / 2, D / 2, outer, { upperMat: outerUp });
  kit.segment('z', W / 2, -D / 2, D / 2, outer, { upperMat: outerUp });
  kit.withGaps('x', D / 2, -W / 2, W / 2, [[0, 3.2, 2.7]], outer, { upperMat: outerUp });

  // Cloisons : bas plein, haut en barreaux (les barreaux sont dans le haut, cachés quand on est dedans).
  const backGaps = slots.filter((b) => b.row < 0).map((b) => [b.cx, DOOR_GAP, 0]).sort((a, b) => a[0] - b[0]);
  low.withGaps('x', -AISLE, -W / 2, W / 2, backGaps, inner);
  // Devant : la porte de la sellerie (premier bout), puis celles des box.
  const frontGaps = [[X0 + BOX_W / 2, 1.3, 0], ...slots.filter((b) => b.row > 0).map((b) => [b.cx, DOOR_GAP, 0])].sort((a, b) => a[0] - b[0]);
  low.withGaps('x', AISLE, -W / 2, -1.6, frontGaps.filter(([c]) => c < 0), inner);
  low.withGaps('x', AISLE, 1.6, W / 2, frontGaps.filter(([c]) => c > 0), inner);
  for (const x of walls) {
    low.segment('z', x, -D / 2, -AISLE, inner);
    low.segment('z', x, AISLE, D / 2, inner);
  }
  const wallCount = kit.rects.length + low.rects.length;
  kit.rects.push(...low.rects);
  boxCaps(half, { slots, walls, X0 });
  // Barreaux au-dessus des cloisons : ceux du fond restent en coupe, ceux de devant partent avec le haut.
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6);
  const barMat = mat(0x2f2f33, 0.4, { metalness: 0.6 });
  const m4 = new THREE.Matrix4();
  const barRow = (parent, a, b) => {
    const at = [];
    for (const x of walls) for (let z = a + 0.15; z < b - 0.1; z += 0.22) at.push([x, z]);
    const inst = new THREE.InstancedMesh(barGeo, barMat, at.length);
    at.forEach(([x, z], i) => inst.setMatrixAt(i, m4.makeTranslation(x, CUT + 0.43, z)));
    inst.castShadow = true;
    parent.add(inst);
    // (la lisse en bois au-dessus)
    for (const x of walls) add(parent, new THREE.BoxGeometry(0.12, 0.08, b - a), railMat, [x, CUT + 0.88, (a + b) / 2]);
  };
  const railMat = mat(0x5f3f26, 0.8);
  barRow(half, -D / 2, -AISLE);
  barRow(upper, AISLE, D / 2);

  // Soubassement en moellons dehors (sauf devant la grande porte).
  for (const [w, d, x, z] of [[W + 0.26, 0.26, 0, -D / 2], [0.26, D, -W / 2, 0], [0.26, D, W / 2, 0], [W / 2 - 1.6, 0.26, -(W / 4 + 0.8), D / 2], [W / 2 - 1.6, 0.26, W / 4 + 0.8, D / 2]]) {
    add(lower, new THREE.BoxGeometry(w, 0.5, d), K.stone, [x, 0.25, z]);
  }
  // Coins et encadrement de la porte en bois peint.
  const { trim } = K;
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) {
    add(lower, new THREE.BoxGeometry(0.26, CUT, 0.26), trim, [x, CUT / 2, z]);
    add(upper, new THREE.BoxGeometry(0.26, H - CUT, 0.26), trim, [x, CUT + (H - CUT) / 2, z]);
  }
  add(upper, new THREE.BoxGeometry(3.6, 0.16, 0.28), trim, [0, 2.75, D / 2]);
  // Grandes portes coulissantes, ouvertes sur le côté.
  const doorMat = facadeMaterial('planks', 0x6b3d22, { rotate: true, roughness: 0.65 }) ?? texturedMat(plankTexture('#6b3d22', true, 'door'), 1, 1);
  for (const s of [-1, 1]) barnLeaf(upper, { doorMat, trim }, s);
  add(upper, new THREE.BoxGeometry(5.6, 0.1, 0.1), mat(0x333333, 0.4, { metalness: 0.7 }), [0, 2.72, D / 2 + 0.2]);
  // L'enseigne, accrochée devant la gouttière (derrière, le toit la cachait).
  const signZ = D / 2 + ROOF.overhang + 0.16;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), new THREE.MeshStandardMaterial({ map: plateTexture(`🐴 ${label}`, '#3f2a1c', '#fff8e8'), roughness: 0.7 }));
  sign.position.set(0, 3.12, signZ);
  upper.add(sign);
  add(upper, new THREE.BoxGeometry(2.86, 0.76, 0.05), doorMat, [0, 3.12, signZ - 0.03]);

  // Fenêtres au-dessus des box du fond.
  const { glass } = K;
  const openings = slots.filter((x) => x.row < 0).map(({ cx }) => ({ cx, y: 2.3 }));
  for (const { cx, y } of openings) {
    add(upper, new THREE.BoxGeometry(1, 0.7, 0.24), trim, [cx, y, -D / 2]);
    add(upper, new THREE.BoxGeometry(0.84, 0.54, 0.26), glass, [cx, y, -D / 2]);
  }

  // Toit.
  const roof = new THREE.Group();
  roof.add(gables(W, D, ROOF.h, outerUp));
  oldRoof(roof, K, { w: W, d: D, wallH: H, ...ROOF });
  roof.position.y = H;
  upper.add(roof);
  // Lampes sous la charpente (s'allument la nuit si on a acheté l'éclairage).
  const lampMat = mat(0xfff3d0, 0.4, { emissive: 0xffd27a, emissiveIntensity: 0 });
  const lamps = Math.max(3, Math.round(W / 5.3));
  for (let i = 0; i < lamps; i++) add(upper, new THREE.SphereGeometry(0.16, 10, 8), lampMat, [(i / (lamps - 1) - 0.5) * (W - 6), H - 0.25, 0], null, false);

  // ------------------------------------------------ contenu des box
  const kitBox = boxMaterials();
  const boxes = slots.map((b, i) => buildBox(g, b, i, kitBox));

  halters(g, slots.map((b) => ({ x: b.cx + DOOR_GAP / 2 + 0.36, z: b.row * AISLE - b.row * 0.13, face: -b.row })));
  const tack = tackCorner(g, X0);

  // L'entrée : le foin d'un côté ; le balai, l'eau et la brouette de l'autre.
  const hay = hayStack(group(g), -1.25, BALES);
  const water = waterTap(group(g), [1.47, 2.75], -1);
  const broom = sweepingCorner(group(g), { broom: [1.44, 1.9], barrow: [1.18, 4.05] });

  // Le foin et la brouette gênent le passage.
  kit.rects.push({ lx: -1.27, lz: 2.75, hx: 0.28, hz: 1.05 }, { lx: 1.2, lz: 4.1, hx: 0.33, hz: 0.75 });

  finishBuilding({ lower, upper, half }, {
    glass, walls: [outer],
    plan: { w: W, d: D, h: H, roofH: ROOF.h, overhang: ROOF.overhang, openings: openings.map(({ cx, y }) => flatOpening({ at: [cx, y, -D / 2], dir: -1, w: 1, h: 0.7 })) },
  });
  return {
    group: g,
    upper,
    outer: [lower],
    walls: wallCount,
    inside: stableInside({ W, D, slots, walls, X0 }),
    lampMat,
    glass,
    boxes,
    spots: {
      tack: { obj: tack, lx: X0 + BOX_W / 2, lz: 3.2 },
      hay: { obj: hay, lx: -0.5, lz: 2.8 },
      water: { obj: water, lx: 0.7, lz: 2.8 },
      broom: { obj: broom, lx: 0.7, lz: 1.9 },
      aisle: { obj: aisleDirt },
    },
    rects: kit.rects,
  };
}

/** Les matières communes à tous les box (une par rôle : les box se dessinent en moins d'appels). */
function boxMaterials() {
  return {
    door: indoorMaterial('planks', 0x7d4d2c, { rotate: true, roughness: 0.7 }) ?? texturedMat(plankTexture('#7a4a28', true, 'boxdoor'), 1, 1),
    brace: mat(0x5a3a22, 0.75),
    ...propMaterials(),
    slab: indoorMaterial('plaster', 0x86735b, { roughness: 1, relief: 1.6 }) ?? mat(0x7d6a52, 1),
    litter: scatterMaterial(),
  };
}

/** Ferrures et écharpe d'une demi-porte, côté allée (face : +1 ou -1). */
function doorFittings(hinge, M, face) {
  const mid = DOOR_GAP / 2;
  for (const y of [0.18, 1.2]) add(hinge, new THREE.BoxGeometry(DOOR_GAP - 0.06, 0.1, 0.03), M.brace, [mid, y, face * 0.045]);
  add(hinge, new THREE.BoxGeometry(DOOR_GAP * 0.98, 0.1, 0.028), M.brace, [mid, 0.62, face * 0.044], [0, 0, 0.44]);
  for (const y of [0.18, 1.2]) add(hinge, new THREE.BoxGeometry(0.5, 0.045, 0.014), M.iron, [0.27, y, face * 0.067], null, false);
  add(hinge, new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), M.iron, [DOOR_GAP - 0.1, 0.92, face * 0.075], [0, 0, Math.PI / 2], false);
}

/** Lisses de bois qui coiffent les cloisons des box, poteaux aux angles. */
function boxCaps(parent, { slots, walls, X0 }) {
  const wood = indoorMaterial('planks', 0x7a5232, { roughness: 0.75 }) ?? mat(0x7a5232, 0.8);
  const depth = STABLE_D / 2 - AISLE;
  for (const x of walls) for (const s of [-1, 1]) add(parent, new THREE.BoxGeometry(0.24, 0.06, depth), wood, [x, CUT + 0.03, s * (AISLE + depth / 2)]);
  const side = (BOX_W - DOOR_GAP) / 2; // (de part et d'autre de chaque porte)
  for (const b of slots) {
    for (const s of [-1, 1]) add(parent, new THREE.BoxGeometry(side, 0.06, 0.26), wood, [b.cx + s * (DOOR_GAP / 2 + side / 2), CUT + 0.03, b.row * AISLE]);
  }
  for (const s of [-1, 1]) add(parent, new THREE.BoxGeometry(0.95, 0.06, 0.26), wood, [X0 + BOX_W / 2 + s * (0.65 + 0.475), CUT + 0.03, AISLE]);
}

/** L'écurie vue de dedans (insideShell.js) : planches, poteaux et entrait devant les box du fond, une fenêtre par box. */
function stableInside({ W, D, slots, walls, X0 }) {
  const back = slots.filter((b) => b.row < 0).map((b) => [b.cx, -D / 2]);
  const postZ = D / 2 - AISLE - 0.1; // (du mur du fond à l'allée)
  return {
    w: W, d: D, h: H + 0.1, floorY: 0.08, doorW: 3.2, doorH: 2.7, planks: true, paint: 0xac8c66, panel: null, wood: 0x5f3f26, trim: 0xd9ccb4, windowY: 2.35,
    windows: { back, front: slots.filter((b) => b.row > 0).map((b) => [b.cx, D / 2]), left: [], right: [] },
    sconces: { back: walls.map((x) => [x, 0, 2.45]), left: [[0, 0, 2.3]], right: [[0, 0, 2.3]] },
    pictures: { left: [{ z: 0, y: 1.62, size: 0.62, kind: 'horse' }] },
    dress(g, M, name) {
      if (name === 'right') toolWall(g);
      if (name === 'left') for (const u of [-0.95, 0.95]) ribbonRow(g, u, 1.66);
      if (name !== 'back') return;
      for (const x of [X0 + 0.12, ...walls, -X0 - 0.12]) {
        add(g, new THREE.BoxGeometry(0.17, H, 0.17), M.wood, [x, H / 2, postZ]);
        for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.1, 0.8, 0.1), M.wood, [x + s * 0.27, H - 0.36, postZ], [0, 0, -s * 0.75]);
      }
      add(g, new THREE.BoxGeometry(W - 0.2, 0.2, 0.2), M.wood, [0, H, postZ]);
    },
  };
}

/** Un box : paille au sol, râtelier, seau, demi-porte avec plaque, et réserve tant qu'il est fermé. */
function buildBox(parent, slot, i, M) {
  const g = new THREE.Group();
  parent.add(g);
  const [z0, z1] = rowRange(slot.row);
  const cz = (z0 + z1) / 2;
  const inW = BOX_W - 0.3;
  const inD = z1 - z0 - 0.3;
  const back = slot.row < 0 ? z0 + 0.25 : z1 - 0.25; // mur du fond du box
  const strawMat = strawMaterial(0xe0c46e);
  const straw = add(g, strawBed(inW, inD, i), strawMat, [slot.cx, 0.062, cz], null, false);
  // Crottins et flaques, de plus en plus nombreux quand le box est sale.
  const stains = STAINS.map((kind, k) => {
    const s = droppingModel({ id: `box${i}-${k}`, kind, species: 'horse' });
    s.position.set(slot.cx + Math.sin(k * 2.1 + i * 1.3) * 0.9, LITTER_TOP, cz + Math.cos(k * 1.4 + i) * 0.9);
    g.add(s);
    return s;
  });
  // Râtelier à foin dans le coin et seau d'eau.
  const rack = new THREE.Group();
  g.add(rack);
  const rackX = slot.cx - BOX_W / 2 + 0.5;
  const inward = slot.row < 0 ? 1 : -1;
  const lot = new MeshBatch();
  hayRack(lot, M, [rackX, back - inward * 0.12], inward, i);
  rubberTub(lot, M, [slot.cx + BOX_W / 2 - 0.45, 0.1, back + inward * 0.15]);
  lot.build(rack);
  // Abreuvoir automatique (amélioration).
  const waterer = add(g, new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x9aa3ab, 0.3, { metalness: 0.7 }), [slot.cx, 0.9, back + (slot.row < 0 ? 0.12 : -0.12)], [Math.PI, 0, 0]);
  waterer.visible = false;

  // Demi-porte qui pivote sur sa charnière.
  const doorZ = slot.row < 0 ? -AISLE : AISLE;
  const hinge = new THREE.Group();
  hinge.position.set(slot.cx - DOOR_GAP / 2, 0, doorZ);
  g.add(hinge);
  const face = slot.row < 0 ? 1 : -1; // (côté de l'allée)
  add(hinge, new THREE.BoxGeometry(DOOR_GAP - 0.04, 1.2, 0.07), M.door, [DOOR_GAP / 2, 0.68, 0]);
  doorFittings(hinge, M, face);
  bakeMeshes(hinge);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(...PLATE), new THREE.MeshStandardMaterial({ map: plateTexture('—'), roughness: 0.6 }));
  plate.position.set(DOOR_GAP / 2, 0.98, face * 0.076); // (devant les ferrures)
  if (slot.row > 0) plate.rotation.y = Math.PI;
  hinge.add(plate);
  // Réserve (box pas encore acheté).
  const storage = storeRoom({ x: slot.cx, z: cz, dir: slot.row < 0 ? 1 : -1, i }, M);
  g.add(storage);

  return {
    i,
    slot,
    group: g,
    straw,
    strawMat,
    stains,
    hay: rack.children[0],
    waterer,
    hinge,
    plate,
    storage,
    plateText: '—',
    sign: slot.row < 0 ? 1 : -1, // sens d'ouverture de la porte (vers l'allée)
    center: { lx: slot.cx, lz: cz },
    inner: { lx: slot.cx, lz: cz + (slot.row < 0 ? 0.6 : -0.6) },
    door: { lx: slot.cx, lz: doorZ },
  };
}
