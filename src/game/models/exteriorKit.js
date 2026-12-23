// Détails de façade des bâtiments où l'on entre (maison, écurie, sellerie) : fenêtres à petits bois avec vitre qui
// reflète le ciel, appui en pierre, volets et jardinière fleurie ; avant-toit au-dessus de la porte ; faîtage et rives
// du toit. Matières photographiques (facade.js) quand elles sont chargées, couleurs unies sinon.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { mat, add } from './interiorKit.js';
import { windowMaterials } from './buildings.js';
import { facadeMaterial } from './facade.js';
import { snowEdgeMaterial, snowLedge, roofSnowEdges } from './snowEdges.js';
import { bakeMeshes } from './tackModels.js';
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
  const trim = mat(0xf4efe6, 0.6);
  return {
    wall: facadeMaterial('plaster', wall) ?? mat(wall, 0.9),
    stone: facadeMaterial('stone', stone) ?? mat(stone, 0.95),
    roof: facadeMaterial(roofKind, roof, { relief: 1.1, roughness: 0.75 }) ?? mat(roof, 0.75),
    shutter: facadeMaterial('planks', shutter, { rotate: true, roughness: 0.7 }) ?? mat(shutter, 0.7),
    door: facadeMaterial('planks', door, { rotate: true, roughness: 0.65 }) ?? mat(door, 0.6),
    trim,
    sill: facadeMaterial('stone', 0xd9d2c5, { relief: 0.4 }) ?? mat(0xd8d2c8, 0.9),
    glass: glassMaterial(),
    soil: mat(0x4a3424, 1),
    leaf: plant(mat(0x3f7a36, 0.8), 'leaf'),
    bloom: plant(mat(0xd8343c, 0.6), 'bloom'),
    bloom2: plant(mat(0xf2f0ea, 0.6), 'bloom'),
    iron: mat(0x2c2c30, 0.5, { metalness: 0.5 }),
    // (gouttières : sur téléphone, la peinture des boiseries, sans appel de dessin de plus)
    zinc: gfx.quality === 'high' ? mat(0x8e969c, 0.5, { metalness: 0.45 }) : trim,
    snow: snowEdgeMaterial(),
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
  // Linteau peint, plus large que la fenêtre, qui jette une ombre sur l'encadrement ; l'hiver, la neige coiffe tout.
  add(g, new THREE.BoxGeometry(w + 0.36, 0.13, 0.15), K.trim, [0, h / 2 + fw + 0.065, 0.04]);
  const [edge, sillY] = [w / 2 + 0.17, -h / 2 - fw + 0.01];
  const topY = h / 2 + fw + 0.135;
  const ledges = [snowLedge([-edge, sillY, 0.12], [edge, sillY, 0.12], 0.05, at[0] + at[2]), snowLedge([-edge, topY, 0.07], [edge, topY, 0.07], 0.04, at[0] - at[2])];
  add(g, mergeGeometries(ledges), K.snow, [0, 0, 0], null, false);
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

/** Tuyau rond entre deux points. */
function pipeBetween(a, b, r = 0.042) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  return new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, r, 7);
}

/**
 * Faîtage, rives, gouttières et descentes d'un toit à deux pans (faîte le long de X, à la hauteur h au-dessus du haut des
 * murs, hauts de wallH), et ses bourrelets de neige.
 */
export function roofTrim(parent, K, { w, d, h, wallH, overhang = 0.5 }) {
  add(parent, new THREE.CylinderGeometry(0.12, 0.12, w + overhang * 2 + 0.06, 10), K.roof, [0, h + 0.05, 0], [0, 0, Math.PI / 2]);
  // (mêmes pente, longueur et milieu que les pans de gableRoof)
  const drop = (h * overhang) / (d / 2);
  const len = Math.hypot(d / 2 + overhang, h + drop);
  const slope = Math.atan2(h, d / 2);
  const reach = d / 2 + overhang;
  K.roof.userData.rise = h + drop;
  add(parent, roofSnowEdges({ half: w / 2 + overhang, reach, low: 0.1 - drop, high: h + 0.12 }), K.snow, [0, 0, 0], null, false);
  const zinc = [];
  for (const s of [-1, 1]) {
    // (gouttière collée au bord, sans jour entre les deux, et sa descente collée au coin du mur)
    const [half, y, z] = [w / 2 + overhang, -drop + 0.02, s * (reach + 0.02)];
    zinc.push(pipeBetween([-half, y, z], [half, y, z], 0.065));
    const pipe = [[s * (w / 2 + 0.2), -drop - 0.06, s * reach], [s * (w / 2 + 0.2), -drop - 0.3, s * (d / 2 + 0.2)], [s * (w / 2 + 0.2), 0.1 - wallH, s * (d / 2 + 0.2)]];
    for (let i = 0; i < 2; i++) zinc.push(pipeBetween(pipe[i], pipe[i + 1]));
  }
  add(parent, mergeGeometries(zinc), K.zinc, [0, 0, 0]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(parent, new THREE.BoxGeometry(0.07, 0.26, len), K.trim, [sx * (w / 2 + overhang + 0.035), (h - drop) / 2 + 0.04, sz * (d / 2 + overhang) / 2], [sz * slope, 0, 0]);
    }
  }
}
