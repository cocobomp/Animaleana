// Détails de façade des bâtiments où l'on entre (maison, écurie, sellerie) : fenêtres à petits bois avec vitre qui
// reflète le ciel, appui en pierre, volets et jardinière fleurie ; avant-toit au-dessus de la porte ; faîtage et rives
// du toit. Matières photographiques (facade.js) quand elles sont chargées, couleurs unies sinon.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { mat, add } from './interiorKit.js';
import { windowMaterials } from './buildings.js';
import { facadeMaterial } from './facade.js';
import { MeshBatch } from './shapes.js';
import { windowGlass } from './windowGlass.js';
import { yardKit } from './yardKit.js';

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

/** Matières d'une façade : enduit, pierre, bois peint (volets, porte), boiseries blanches, fleurs. */
export function facadeKit({ wall = 0xf3e7d3, shutter = 0x4f8796, door = 0x7a4a2c, roof = 0x59616b, roofKind = 'slate', stone = 0xb3aa9b } = {}) {
  return {
    wall: facadeMaterial('plaster', wall) ?? mat(wall, 0.9),
    stone: facadeMaterial('stone', stone) ?? mat(stone, 0.95),
    roof: facadeMaterial(roofKind, roof, { relief: 1.1, roughness: 0.75 }) ?? mat(roof, 0.75),
    shutter: facadeMaterial('planks', shutter, { rotate: true, roughness: 0.7 }) ?? mat(shutter, 0.7),
    door: facadeMaterial('planks', door, { rotate: true, roughness: 0.65 }) ?? mat(door, 0.6),
    trim: mat(0xf4efe6, 0.6),
    sill: facadeMaterial('stone', 0xd9d2c5, { relief: 0.4 }) ?? mat(0xd8d2c8, 0.9),
    glass: glassMaterial(),
    soil: mat(0x4a3424, 1),
    leaf: plant(mat(0x3f7a36, 0.8), 'leaf'),
    bloom: plant(mat(0xd8343c, 0.6), 'bloom'),
    bloom2: plant(mat(0xf2f0ea, 0.6), 'bloom'),
    iron: mat(0x2c2c30, 0.5, { metalness: 0.5 }),
  };
}

/**
 * Fenêtre complète dans un mur : encadrement, petits bois (croisée), vitre, appui, volets ouverts et jardinière.
 * at : [x, y, z] du centre de la vitre, sur la face extérieure du mur ; dir : +1 / -1, côté du mur vers lequel la
 * fenêtre regarde ; alongX : le mur suit l'axe X (sinon Z).
 */
export function windowUnit(parent, K, { at, dir = 1, alongX = true, w = 0.95, h = 1.05, shutters = true, flowers = false }) {
  const g = new THREE.Group();
  g.position.set(...at);
  // (repère local : x le long du mur, z vers l'extérieur)
  g.rotation.y = alongX ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  parent.add(g);
  const fw = 0.08;
  // Encadrement (4 montants), vitre en retrait, croisée.
  add(g, new THREE.BoxGeometry(w + fw * 2, fw, 0.12), K.trim, [0, h / 2 + fw / 2, 0.02]);
  add(g, new THREE.BoxGeometry(w + fw * 2, fw, 0.12), K.trim, [0, -h / 2 - fw / 2, 0.02]);
  for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(fw, h, 0.12), K.trim, [s * (w / 2 + fw / 2), 0, 0.02]);
  add(g, new THREE.BoxGeometry(w, h, 0.04), K.glass, [0, 0, -0.03], null, false);
  add(g, new THREE.BoxGeometry(0.045, h, 0.06), K.trim, [0, 0, 0.0], null, false);
  add(g, new THREE.BoxGeometry(w, 0.045, 0.06), K.trim, [0, h * 0.12, 0.0], null, false);
  // Appui en pierre qui dépasse.
  add(g, new THREE.BoxGeometry(w + 0.34, 0.07, 0.2), K.sill, [0, -h / 2 - fw - 0.03, 0.08]);
  if (shutters) {
    const sw = w / 2 + 0.04;
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + fw + sw / 2 + 0.03);
      add(g, new THREE.BoxGeometry(sw, h + fw * 2, 0.045), K.shutter, [x, 0, 0.04]);
      // Barres et écharpe en Z (volets normands).
      for (const k of [-0.34, 0.34]) add(g, new THREE.BoxGeometry(sw - 0.06, 0.06, 0.03), K.shutter, [x, k * h, 0.075], null, false);
      add(g, new THREE.BoxGeometry(0.05, h * 0.72, 0.03), K.shutter, [x, 0, 0.075], [0, 0, s * 0.55], false);
      add(g, new THREE.BoxGeometry(0.03, 0.03, 0.06), K.iron, [s * (w / 2 + fw + 0.02), h * 0.3, 0.06], null, false);
    }
  }
  if (flowers) {
    // Jardinière en bois sous la fenêtre : terre, gazanias et fougères (sans les vrais modèles : des boules de fleurs).
    const y = -h / 2 - fw - 0.2;
    add(g, new THREE.BoxGeometry(w + 0.2, 0.22, 0.24), K.shutter, [0, y, 0.2]);
    add(g, new THREE.BoxGeometry(w + 0.12, 0.04, 0.18), K.soil, [0, y + 0.1, 0.2], null, false);
    const b = new MeshBatch();
    const put = yardKit(b, (K.yard ??= {}));
    if (put) {
      const tufts = gfx.quality === 'high' ? 5 : 2;
      for (let i = 0; i < tufts; i++) {
        const fx = (i / (tufts - 1) - 0.5) * w * (tufts > 2 ? 0.86 : 0.5);
        put('gazania', [fx, y + 0.11, 0.17], [0.5, i * 2.3, 0], 2.9); // (penchés vers la cour : on voit les fleurs)
        if (i % 2 && tufts > 2) put('fern', [fx - w * 0.14, y + 0.08, 0.22], i, [0.62, 0.7, 0.45]);
      }
      b.build(g, { shadow: false });
    }
    const n = put ? 0 : 7;
    for (let i = 0; i < n; i++) {
      const fx = (i / (n - 1) - 0.5) * (w + 0.02);
      const fy = y + 0.17 + (i % 2) * 0.04;
      add(g, new THREE.IcosahedronGeometry(0.1, 0), K.leaf, [fx, fy, 0.2 + (i % 2 ? 0.05 : -0.03)], [i, i * 2, 0], false);
      add(g, new THREE.IcosahedronGeometry(0.055, 1), i % 3 === 1 ? K.bloom2 : K.bloom, [fx + 0.03, fy + 0.09, 0.23], null, false);
    }
  }
  return g;
}

/** Avant-toit au-dessus d'une porte : petit toit à un pan sur deux consoles. */
export function doorCanopy(parent, K, { at, w = 2 }) {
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
  return g;
}

/** Faîtage et rives d'un toit à deux pans (faîte le long de X, à la hauteur h au-dessus du haut des murs). */
export function roofTrim(parent, K, { w, d, h, overhang = 0.5 }) {
  add(parent, new THREE.CylinderGeometry(0.12, 0.12, w + overhang * 2 + 0.06, 10), K.roof, [0, h + 0.05, 0], [0, 0, Math.PI / 2]);
  // (mêmes pente, longueur et milieu que les pans de gableRoof)
  const drop = (h * overhang) / (d / 2);
  const len = Math.hypot(d / 2 + overhang, h + drop);
  const slope = Math.atan2(h, d / 2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(parent, new THREE.BoxGeometry(0.07, 0.26, len), K.trim, [sx * (w / 2 + overhang + 0.035), (h - drop) / 2 + 0.04, sz * (d / 2 + overhang) / 2], [sz * slope, 0, 0]);
    }
  }
}
