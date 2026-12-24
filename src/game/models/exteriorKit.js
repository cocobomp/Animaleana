// Matières et détails de façade des bâtiments où l'on entre (maison, écurie, sellerie, refuge, boutiques) : enduit, pierre,
// bois peint, vitres, auvent de porte et rosier grimpant. Matières photographiques (facade.js) quand elles sont
// chargées, couleurs unies sinon. Fenêtres : deepWindow.js ; toits : oldRoof.js.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { windowMaterials } from './buildings.js';
import { facadeMaterial } from './facade.js';
import { mat, add } from './interiorKit.js';
import { bounceInShade } from './shadeBounce.js';
import { snowEdgeMaterial } from './snowEdges.js';
import { bakeMeshes } from './tackModels.js';
import { windowGlass } from './windowGlass.js';

/** Vitre : reflets du ciel et rideaux (windowGlass.js) ; s'allume la nuit (World.updateSky). */
export function glassMaterial() {
  const m = windowGlass();
  windowMaterials.push(m);
  return m;
}

/** Marque une matière de plante (fanée l'hiver : src/game/winterPlants.js). */
function plant(m, kind) {
  m.userData.plant = kind;
  return m;
}

const CREAM = 0xe6dcc8; // la peinture des boiseries : un blanc cassé qui a pris le soleil
const RIDGE_CLAY = 0x7d5a4a; // les faîtières, en terre cuite passée sur tous les toits (l'usage en Normandie)
const DRESSED_STONE = 0xc4b9a3; // la pierre taillée des fenêtres, des seuils et des appuis
const SLAB = 0xb9b2a8; // la dalle qui dépasse au pied des murs, avant la terre des éclaboussures

/** Boiserie peinte et un peu usée (facade.js « paint »), ou une peinture unie sans les photos. */
export const paintedWood = (color = CREAM) => facadeMaterial('paint', color, { roughness: 0.75 }) ?? bounceInShade(mat(color, 0.7));

/** Matières d'une façade : enduit, pierre, bois peint (volets, porte), boiseries claires, toit et faîtage, fleurs. */
export function facadeKit({ wall = 0xf3e7d3, shutter = 0x4f8796, door = 0x7a4a2c, roof = 0x59616b, roofKind = 'slate', stone = 0xb3aa9b } = {}) {
  return {
    wall: facadeMaterial('plaster', wall) ?? mat(wall, 0.9),
    stone: facadeMaterial('stone', stone) ?? mat(stone, 0.95),
    roof: facadeMaterial(roofKind, roof, { relief: 1.1, roughness: 0.75 }) ?? mat(roof, 0.75),
    ridge: facadeMaterial('plaster', RIDGE_CLAY, { scale: 0.5, side: THREE.DoubleSide }) ?? mat(RIDGE_CLAY, 0.85, { side: THREE.DoubleSide }),
    shutter: facadeMaterial('planks', shutter, { rotate: true, roughness: 0.7 }) ?? mat(shutter, 0.7),
    door: facadeMaterial('planks', door, { rotate: true, roughness: 0.65 }) ?? mat(door, 0.6),
    trim: paintedWood(),
    sill: facadeMaterial('plaster', DRESSED_STONE, { scale: 0.6 }) ?? mat(DRESSED_STONE, 0.9),
    slab: facadeMaterial('plaster', SLAB, { scale: 0.6 }) ?? mat(SLAB, 0.95),
    glass: glassMaterial(),
    soil: mat(0x4a3424, 1),
    leaf: plant(mat(0x3f7a36, 0.8), 'leaf'),
    bloom: plant(mat(0xd8343c, 0.6), 'bloom'),
    bloom2: plant(mat(0xf2f0ea, 0.6), 'bloom'),
    iron: mat(0x2c2c30, 0.5, { metalness: 0.5 }),
    zinc: bounceInShade(mat(0x7f868b, 0.55, { metalness: 0.25 })),
    snow: snowEdgeMaterial(),
  };
}

// Rosier grimpant : feuilles par mètre de tige, écart à la tige (m), une rose toutes les n feuilles.
const ROSE = { leaves: { high: 95, low: 50 }, spread: 0.15, bloomEvery: 11, leaf: 0.085 };

/** Une feuille : un losange plié le long de sa nervure. */
function leafShape(s) {
  const g = new THREE.BufferGeometry();
  const f = s * 0.3;
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -s, 0, s * 0.62, 0, f, 0, s, 0, 0, -s, 0, 0, s, 0, -s * 0.62, 0, f], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * Rosier grimpant contre un mur (plan z = 0, dehors vers +z) : stems, des tiges en points [x, y] du pied à la cime. Les
 * feuilles et les roses fanent l'hiver comme les jardinières (winterPlants.js).
 */
function climbingRose(parent, K, stems) {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rose = new THREE.Group();
  for (const points of stems) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0.05)));
    add(rose, new THREE.TubeGeometry(curve, 14, 0.02, 5), K.soil, [0, 0, 0]);
    const count = Math.round(curve.getLength() * ROSE.leaves[gfx.quality === 'high' ? 'high' : 'low']);
    for (let i = 0; i < count; i++) {
      const t = Math.pow((i + rnd()) / count, 0.85);
      const p = curve.getPoint(Math.min(1, 0.08 + t * 0.92));
      const spread = ROSE.spread * (0.6 + t);
      const at = [p.x + (rnd() + rnd() - 1) * spread, p.y + (rnd() + rnd() - 1) * spread, 0.03 + rnd() * 0.13];
      add(rose, leafShape(ROSE.leaf * (0.7 + rnd() * 0.6)), K.leaf, at, [(rnd() - 0.3) * 0.9, (rnd() - 0.5) * 1.3, rnd() * 6.3]);
      if (i % ROSE.bloomEvery === 4) add(rose, new THREE.IcosahedronGeometry(0.045 + rnd() * 0.02, 1), i % 4 ? K.bloom : K.bloom2, [at[0], at[1], 0.15 + rnd() * 0.04]);
    }
  }
  bakeMeshes(rose);
  parent.add(rose);
}

/** Trois tiges en éventail entre une porte (son bord : x) et la fenêtre voisine, depuis le sol (y). */
const roseStems = (x, y) => [
  [[x - 0.35, y + 0.1], [x - 0.12, y + 1.0], [x + 0.02, y + 1.75], [x - 0.08, y + 2.35]],
  [[x - 0.35, y + 0.1], [x - 0.42, y + 0.9], [x - 0.36, y + 1.6], [x - 0.5, y + 2.4]],
  [[x - 0.36, y + 0.1], [x - 0.6, y + 0.7], [x - 0.72, y + 1.3], [x - 0.74, y + 1.9]],
];

/** Avant-toit au-dessus d'une porte : petit toit à un pan sur deux consoles ; hasRose : un rosier y grimpe. */
export function doorCanopy(parent, K, { at, w = 2, hasRose = false }) {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  const pitch = 0.42;
  add(g, new THREE.BoxGeometry(w, 0.08, 0.9), K.roof, [0, 0.12, 0.42], [pitch, 0, 0]);
  add(g, new THREE.BoxGeometry(w + 0.06, 0.1, 0.1), K.trim, [0, -0.06, 0.82]);
  for (const s of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.08, 0.08, 0.8), K.trim, [s * (w / 2 - 0.12), -0.12, 0.4]);
    add(g, new THREE.BoxGeometry(0.07, 0.55, 0.07), K.trim, [s * (w / 2 - 0.12), -0.36, 0.06], [0.6, 0, 0]);
  }
  if (hasRose) climbingRose(g, K, roseStems(-w / 2, -at[1]));
  return g;
}
