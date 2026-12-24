// Le reste du magasin : l'estrade des six paniers, le coin des chats, la caisse, l'entrée. Peint dans le même ensemble
// que les rayons ; les paniers et l'arbre à chat sont ceux qu'on achète.

import * as THREE from 'three';

import { TREE_SPOTS, TUNNEL } from '../models/catToyModels.js';
import { buildPetBeds } from '../models/petBedModels.js';
import { roundRug } from '../models/petFurniture.js';
import { addToy } from '../models/petToyModels.js';
import { shade } from '../models/petToyShapes.js';
import { DESK, DISC, FLOOR, PODIUM, SHELF_PLAN } from './petMarketPlan.js';
import { bag } from './petMarketShelves.js';

const OAK = 0xd8b98a;
const PALE = 0xf4ecdd;
const CABLE = 0x6a6f73;

/** Les six paniers de l'estrade : de vraies tailles, du chihuahua au grand chien. x, étage, largeur, profondeur. */
const SHOWN_BEDS = [
  { model: 'cushion', color: 'sage', x: -1.55, low: true, w: 0.98, d: 0.76, turn: 0.12 },
  { model: 'donut', color: 'rose', x: 0, low: true, w: 0.7, d: 0.56, turn: 0 },
  { model: 'crate', color: 'honey', x: 1.5, low: true, w: 0.62, d: 0.5, turn: -0.14 },
  { model: 'tent', color: 'sky', x: -1.5, w: 0.62, d: 0.52, turn: 0.18 },
  { model: 'sofa', color: 'grey', x: 0.05, w: 1.12, d: 0.82, turn: 0 },
  { model: 'wicker', color: 'clay', x: 1.6, w: 0.84, d: 0.66, turn: -0.16 },
];

const lowZ = PODIUM.at[1] + PODIUM.low.d / 2;
const highZ = PODIUM.at[1] - PODIUM.high.d / 2;

/** Où est chaque panier de l'estrade (repère du bâtiment) : pour le toucher du doigt. */
export const BED_PLACES = Object.fromEntries(SHOWN_BEDS.map((b) => [b.model, [b.x, FLOOR + (b.low ? PODIUM.low.h : PODIUM.high.h), b.low ? lowZ : highZ]]));

/** L'estrade à deux marches, ses paniers, le grand panneau qui pend au-dessus, le plateau tournant devant. */
export function bedPodium(parent, { still, signs }) {
  const { w, low, high } = PODIUM;
  const { accent, show } = SHELF_PLAN.beds;
  for (const [step, z] of [[low, lowZ], [high, highZ]]) {
    still.box([w, step.h - 0.03, step.d], PALE, [0, FLOOR + (step.h - 0.03) / 2, z]);
    still.box([w + 0.04, 0.03, step.d + 0.03], OAK, [0, FLOOR + step.h - 0.015, z]);
    still.box([w, 0.03, 0.012], accent, [0, FLOOR + step.h - 0.05, z + step.d / 2 + 0.008]);
  }
  const { group } = buildPetBeds(SHOWN_BEDS.map(({ model, color, w: bw, d, turn }) => ({ model, color, w: bw, d, turn, at: BED_PLACES[model] })));
  parent.add(group);
  turntable(still, show, DISC.beds);
  const at = [0, 2.9, highZ - 0.5];
  still.box([2.5, 0.62, 0.05], shade(accent, 0.72), at);
  signs.sign('beds', { at: [at[0], at[1], at[2] + 0.028], size: [2.4, 0.6] });
  for (const s of [-1, 1]) still.add(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), CABLE, [s * 1.05, 3.5, at[2]]);
}

/** Un plateau tournant posé au sol. */
function turntable(set, [x, z], r) {
  set.add(new THREE.CylinderGeometry(r, r + 0.02, DISC.h - 0.012, 56), OAK, [x, FLOOR + (DISC.h - 0.012) / 2, z]);
  set.add(new THREE.CylinderGeometry(r - 0.03, r - 0.03, 0.012, 56), 0xfbf6ec, [x, FLOOR + DISC.h - 0.006, z]);
}

/** Le coin des chats : deux arbres, un tunnel, un tapis, des planches au mur, une corbeille de souris. */
export function catCorner(set, signs) {
  const { accent, show } = SHELF_PLAN.cats;
  roundRug(set, [4.7, FLOOR, -3.1], 1.75);
  turntable(set, show, DISC.cats);
  addToy(set, 'catTree', { color: 'cream', at: [6.2, FLOOR, -4.15], turn: -0.5, lite: true });
  addToy(set, 'catTree', { color: 'grey', at: [6.25, FLOOR, -2.75], turn: -1.1, scale: 0.82, lite: true });
  addToy(set, 'tunnel', { color: 'rose', at: [4.55, FLOOR, -4.35], turn: 0.08, lite: true });
  const [bx, bz] = [5.15, -2.35];
  set.add(new THREE.CylinderGeometry(0.21, 0.17, 0.2, 22, 1, true), OAK, [bx, FLOOR + 0.1, bz]);
  set.add(new THREE.CylinderGeometry(0.19, 0.18, 0.02, 22), shade(OAK, 0.6), [bx, FLOOR + 0.13, bz]);
  for (let i = 0; i < 9; i++) addToy(set, i % 3 ? 'mouse' : 'bellBall', { color: ['grey', 'cream', 'rose', 'honey', 'sky'][i % 5], at: [bx + Math.cos(i * 2.4) * 0.11, FLOOR + 0.14 + (i % 2) * 0.012, bz + Math.sin(i * 2.4) * 0.11], turn: i, lite: true });
  // (des planches où sauter, le long du mur du fond)
  for (const [x, y] of [[2.75, 1.05], [3.35, 1.5], [4.05, 1.9]]) {
    set.box([0.56, 0.035, 0.28], OAK, [x, FLOOR + y, -4.7]);
    set.box([0.5, 0.02, 0.24], accent, [x, FLOOR + y + 0.026, -4.7]);
  }
  set.box([2.1, 0.5, 0.05], shade(accent, 0.72), [4.95, FLOOR + 2.42, -4.8]);
  signs.sign('cats', { at: [4.95, FLOOR + 2.42, -4.772], size: [1.76, 0.44] });
}

/** Où un chat grimpe et passe, dans ce coin (l'arbre et le tunnel montrés sur le plateau ont les mêmes repères). */
export const CAT_SPOTS = { tree: TREE_SPOTS, tunnel: TUNNEL };

/** La caisse : un comptoir clair, un plateau de bois, une petite gamme de médailles. */
export function checkout(set) {
  const { at: [x, z], len } = DESK;
  set.box([0.6, 0.92, len], PALE, [x, FLOOR + 0.46, z]);
  set.box([0.74, 0.05, len + 0.12], OAK, [x - 0.02, FLOOR + 0.945, z]);
  for (let k = 0; k < 4; k++) set.box([0.02, 0.62, len / 4 - 0.1], 0x7f9a4c, [x - 0.305, FLOOR + 0.48, z - len / 2 + (k + 0.5) * (len / 4)]);
  // (des sacs en papier empilés, prêts à remplir)
  for (let k = 0; k < 5; k++) set.box([0.26, 0.012, 0.3], shade(0xc9a06c, 0.92 + (k % 2) * 0.1), [x + 0.02, FLOOR + 0.98 + k * 0.012, z + 0.72], [0, k * 0.05, 0]);
}

/** L'entrée : un paillasson, une pile de sacs, un bac de balles, des paniers à courses. */
export function entrance(set, signs) {
  set.box([1.7, 0.012, 0.9], 0x6f6257, [0, FLOOR + 0.006, 4.25]);
  set.box([1.56, 0.014, 0.76], 0x8a7b6d, [0, FLOOR + 0.008, 4.25]);
  // La pile de croquettes, à gauche de la porte.
  set.box([1.5, 0.12, 0.9], shade(OAK, 0.8), [-4.6, FLOOR + 0.06, 4.0]);
  [[-0.48, 0], [0, 0], [0.48, 0], [-0.24, 1], [0.24, 1], [0, 2]].forEach(([dx, level], i) => {
    bag(set, signs, ['dog', 'cat', 'dog', 'puppy', 'dog', 'paw'][i], { at: [-4.6 + dx, FLOOR + 0.12 + level * 0.46, 4.05 - level * 0.05], w: 0.42, h: 0.5, turn: Math.PI });
  });
  // Le bac de balles.
  const [x, z] = [-2.35, 4.15];
  set.add(new THREE.CylinderGeometry(0.34, 0.28, 0.5, 26, 1, true), 0xd39a2e, [x, FLOOR + 0.25, z]);
  set.add(new THREE.TorusGeometry(0.34, 0.018, 7, 30), OAK, [x, FLOOR + 0.5, z], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 26; i++) {
    const r = Math.sqrt((i + 0.5) / 26) * 0.28;
    addToy(set, 'squeakyBall', { color: ['red', 'sky', 'honey', 'mint'][i % 4], at: [x + Math.cos(i * 2.4) * r, FLOOR + 0.42 + (0.28 - r) * 0.28, z + Math.sin(i * 2.4) * r], lite: true });
  }
}
