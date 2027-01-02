// Les objets de la cour, un par fonction, ajoutés à un lot (MeshBatch) : pots fleuris, banc, tonneau, bottes de foin,
// lanterne, abreuvoir en pierre, barre d'attache, brouette, massif au pied de l'arbre. Leurs places : farmProps.js et
// westDecor.js. Les vrais modèles viennent de yardKit.js (M.put) ; sans eux, une forme simple les remplace.

import * as THREE from 'three';

import { gfx } from './gfx.js';
import { windowMaterials } from './models/buildings.js';
import { beam, hay, hayPatch, iron, painted, PAINT, plain, rawStone, rod, squareBale, tub, wood, WOOD, zinc } from './models/propKit.js';
import { yardKit } from './models/yardKit.js';
import { placeWater, stillWater } from './stillWater.js';

const TWINE = 0xb39b70;
const CURB_STONES = { high: 15, low: 11 };
const TROUGH_WATER = { half: [0.82, 0.28], y: 0.48 }; // (abreuvoir de pierre : demi-côtés et hauteur de l'eau, m)
/** Rayon de la bordure de pierres au pied de l'arbre (m). */
export const CURB_RADIUS = 1.15;

/** Marque une matière de plante (fanée l'hiver : src/game/winterPlants.js). */
function plant(m, kind) {
  m.userData.plant = kind;
  return m;
}

/** Les matières des objets de la cour et du verger ; put : pose un vrai modèle dans le lot b (null s'ils manquent). */
export function yardMaterials(b) {
  const lamp = plain(0xfff0c8, 0.3, { emissive: 0xffc66b, emissiveIntensity: 0 });
  windowMaterials.push(lamp); // (s'allume la nuit : World.updateSky)
  const soil = plain(0x4b3a2b, 1);
  soil.userData.snow = 0.6;
  return {
    put: yardKit(b),
    wood: wood(WOOD.mid, { rotate: true }),
    bench: wood(WOOD.light),
    iron: iron(),
    zinc: zinc(),
    twine: plain(TWINE, 0.9),
    pot: plain(0xa5674a, 0.9),
    soil,
    leaf: plant(plain(0x4c7038, 0.85), 'leaf'),
    blooms: [0xb23a40, 0xd9b45a, 0xc9879a, 0xe4dfd2].map((c) => plant(plain(c, 0.7), 'bloom')),
    apples: [plain(0xa63a32, 0.45), plain(0xb9a046, 0.45)],
    straw: hay(),
    stone: rawStone(),
    water: stillWater({ color: 0x2b474c, half: TROUGH_WATER.half, depth: 0.34, floor: 0x5b5647, wall: 0x857e6e, photo: 'cour' }),
    cloth: plain(0x5d6f7c, 0.95, { side: THREE.DoubleSide }),
    barrow: painted(PAINT.fir, { side: THREE.DoubleSide }),
    lamp,
  };
}

/** Une touffe fleurie (k : laquelle) : gazanias, trèfles roses et une fougère de temps en temps. */
export function tuft(b, M, [x, y, z], k, scale = 1) {
  if (!M.put) {
    b.add(new THREE.IcosahedronGeometry(0.2 * scale, 1), M.leaf, [x, y + 0.08, z], null, [1.2, 0.8, 1.2]);
    return;
  }
  if (k % 3 === 2) M.put('fern', [x, y - 0.02, z], k * 1.7, 1.05 * scale);
  else {
    M.put('gazania', [x, y, z], [(k % 2 ? 0.3 : -0.3), k * 2.1, 0.15], 3.5 * scale);
    if (gfx.quality === 'high') M.put('sorrel', [x + 0.1 * scale, y, z + 0.06], k, 4 * scale);
  }
}

/** Tonneau en chêne cerclé de fer (téléphone : la même silhouette, dix fois plus légère). */
export function barrel(b, M, x, z, y) {
  if (M.put && gfx.quality === 'high') {
    M.put('barrel', [x, y, z], x * 3 + z, [0.84, 1, 0.84]);
    return;
  }
  const belly = [[0, 0.83], [0.24, 0.83], [0.24, 0.86], [0.265, 0.86], [0.312, 0.43], [0.265, 0]];
  b.add(new THREE.LatheGeometry(belly.reverse().map((p) => new THREE.Vector2(...p)), 14), M.wood, [x, y, z]);
  for (const [h, r] of [[0.05, 0.277], [0.25, 0.3], [0.61, 0.3], [0.81, 0.277]]) b.add(new THREE.CylinderGeometry(r, r, 0.05, 14, 1, true), M.iron, [x, y + h, z]);
}

/** Pot de fleurs en terre cuite, garni (k : la touffe). */
export function flowerPot(b, M, x, z, y, k) {
  if (M.put) M.put('pot', [x, y, z], k, [1.75, 1.7, 1.75]);
  else b.add(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 12), M.pot, [x, y + 0.18, z]);
  b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14), M.soil, [x, y + 0.33, z]);
  tuft(b, M, [x, y + 0.34, z], k * 3, 1);
  tuft(b, M, [x + 0.05, y + 0.34, z - 0.05], k * 3 + 1, 0.8);
}

/** Jardinière en planches, garnie. */
export function planter(b, M, x, z, y, rot) {
  if (!M.put) return;
  b.local([x, y, z], rot, () => {
    M.put('planter', [0, 0, 0], 0, [0.9, 0.85, 0.8]);
    b.add(new THREE.BoxGeometry(1.0, 0.03, 0.26), M.soil, [0, 0.31, 0]);
    [-0.34, 0, 0.34].forEach((dx, i) => tuft(b, M, [dx, 0.32, 0], [0, 2, 4][i], 0.85));
  });
}

/** Banc en lattes et fonte, dos au mur (rot : lacet du banc). */
export function bench(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    if (M.put) {
      M.put('bench', [0, 0, 0], 0, [0.72, 0.96, 0.82]);
      return;
    }
    b.add(beam(1.5, 0.07, 0.38), M.bench, [0, 0.45, 0]);
    b.add(beam(1.5, 0.3, 0.06), M.bench, [0, 0.75, -0.18], [-0.12, 0, 0]);
    for (const s of [-1, 1]) b.add(beam(0.07, 0.45, 0.34), M.iron, [s * 0.65, 0.22, 0]);
  });
}

/** Botte de foin rectangulaire, serrée par ses deux ficelles. */
export function bale(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    b.add(squareBale(0.95, 0.42, 0.5, x * 3 + z + y), M.straw);
    for (const s of [-0.22, 0.22]) b.add(new THREE.BoxGeometry(0.014, 0.405, 0.482), M.twine, [s, 0.21, 0]);
  });
}

/**
 * Lanterne sur poteau de fonte. La vitre est un maillage à part, à sa place (pas fusionnée) : la lueur qu'elle pose au
 * sol la nuit (World.makeWindowGlow) part de sa position.
 */
export function lampPost(b, M, group, [x, z, y]) {
  b.add(new THREE.CylinderGeometry(0.085, 0.11, 0.3, 10), M.iron, [x, y + 0.15, z]);
  b.add(new THREE.CylinderGeometry(0.034, 0.05, 2.1, 10), M.iron, [x, y + 1.3, z]);
  for (const h of [0.32, 2.05]) b.add(new THREE.SphereGeometry(0.065, 10, 6), M.iron, [x, y + h, z], null, [1, 0.6, 1]);
  b.add(new THREE.CylinderGeometry(0.15, 0.07, 0.07, 4), M.iron, [x, y + 2.36, z], [0, Math.PI / 4, 0]);
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) rod(b, M.iron, [x + dx * 0.1, y + 2.38, z + dz * 0.1], [x + dx * 0.14, y + 2.73, z + dz * 0.14], 0.011, 5);
  b.add(new THREE.CylinderGeometry(0.05, 0.25, 0.16, 4), M.iron, [x, y + 2.81, z], [0, Math.PI / 4, 0]);
  b.add(new THREE.SphereGeometry(0.035, 8, 6), M.iron, [x, y + 2.92, z]);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.33, 4).rotateY(Math.PI / 4), M.lamp);
  glass.position.set(x, y + 2.55, z);
  group.add(glass);
}

/** Bordure de pierres brutes et massif fleuri au pied de l'arbre de la cour. */
export function treeRing(b, M, x, z, y) {
  b.add(hayPatch(CURB_RADIUS * 1.72, CURB_RADIUS * 1.72, 0.15, 4), M.soil, [x, y + 0.03, z]);
  const stones = CURB_STONES[gfx.quality === 'high' ? 'high' : 'low'];
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * Math.PI * 2 + ((i * 5) % 3) * 0.03;
    const r = CURB_RADIUS + (((i * 7) % 5) - 2) * 0.018;
    const size = (1.45 + ((i * 7) % 5) * 0.13) * Math.sqrt(CURB_STONES.high / stones);
    const at = [x + Math.cos(a) * r, y - 0.06, z + Math.sin(a) * r];
    if (M.put) M.put('stone', at, [0, i * 2.4, 0], [size * 1.15, size * 0.85, size]);
    else b.add(new THREE.DodecahedronGeometry(0.17, 1), M.stone, [at[0], y + 0.08, at[2]], [0, a, 0], [1.3, 0.62, 0.9]);
  }
  const tufts = gfx.quality === 'high' ? 9 : 5;
  for (let i = 0; i < tufts; i++) {
    const a = (i / tufts) * Math.PI * 2 + 0.4;
    const r = 0.62 + (i % 3) * 0.09;
    tuft(b, M, [x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r], i, 0.95 + (i % 2) * 0.25);
  }
}

/** Pompe à bras en fonte : socle, colonne, chapeau, bec courbé et balancier. */
function handPump(b, M, x) {
  b.add(new THREE.CylinderGeometry(0.13, 0.16, 0.06, 12), M.iron, [x, 0.03, 0]);
  b.add(new THREE.CylinderGeometry(0.055, 0.065, 0.78, 12), M.iron, [x, 0.42, 0]);
  b.add(new THREE.CylinderGeometry(0.085, 0.075, 0.36, 12), M.iron, [x, 0.95, 0]);
  b.add(new THREE.SphereGeometry(0.088, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.iron, [x, 1.13, 0]);
  for (const h of [0.79, 1.12]) b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 12), M.iron, [x, h, 0]);
  b.add(new THREE.TorusGeometry(0.15, 0.03, 7, 9, Math.PI / 2), M.iron, [x + 0.16, 0.8, 0]);
  rod(b, M.iron, [x + 0.02, 0.95, 0], [x + 0.18, 0.95, 0], 0.032, 8);
  rod(b, M.iron, [x, 1.1, 0], [x, 1.3, 0], 0.015);
  rod(b, M.iron, [x + 0.1, 1.33, 0], [x - 0.42, 0.98, 0], 0.016);
  b.add(new THREE.SphereGeometry(0.032, 8, 6), M.iron, [x - 0.42, 0.98, 0]);
}

/** Abreuvoir creusé dans la pierre, plein d'eau, avec sa pompe à bras. */
export function stoneTrough(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    for (const s of [-1, 1]) b.add(beam(0.34, 0.16, 0.74, 0.03), M.stone, [s * 0.62, 0.06, 0]);
    b.local([0, 0.1, 0], 0, () => tub(b, M.stone, [1.9, 0.46, 0.82], 0.13, 0.045));
    const [halfW, halfD] = TROUGH_WATER.half;
    b.add(new THREE.PlaneGeometry(halfW * 2, halfD * 2).rotateX(-Math.PI / 2), M.water, [0, TROUGH_WATER.y, 0]);
    handPump(b, M, -1.15);
  });
  placeWater(M.water, [x, y + TROUGH_WATER.y, z], rot);
}

/** Seau en tôle galvanisée, son anse retombée. */
function zincBucket(b, M, x, z) {
  b.add(new THREE.LatheGeometry([[0, 0.012], [0.1, 0.012], [0.105, 0], [0.15, 0.29], [0.158, 0.295], [0.146, 0.285], [0.103, 0.02], [0, 0.02]].map((p) => new THREE.Vector2(...p)), 16), M.zinc, [x, 0, z]);
  b.add(new THREE.TorusGeometry(0.15, 0.006, 5, 14, Math.PI), M.iron, [x, 0.27, z], [1.9, 0, 0]);
}

/** Brouette : caisse de tôle évasée, roue à pneu, brancards de bois ; load : ce qu'elle porte (matière) ou null. */
export function wheelbarrow(b, M, load = null) {
  b.local([0, 0, 0], 0, () => {
    // (caisse : un tronc de pyramide ouvert, plus évasé vers la roue)
    const tray = new THREE.CylinderGeometry(0.5, 0.33, 0.28, 4, 1, true).rotateY(Math.PI / 4);
    b.add(tray, M.barrow, [0, 0.5, 0.02], [0.1, 0, 0], [0.92, 1, 1.22]);
    b.add(new THREE.PlaneGeometry(0.43, 0.57).rotateX(-Math.PI / 2), M.barrow, [0, 0.362, 0.02], [0.1, 0, 0]);
    for (const [dx, dz, w, d] of [[0, 0.455, 0.67, 0.03], [0, -0.41, 0.67, 0.03], [0.325, 0.02, 0.03, 0.87], [-0.325, 0.02, 0.03, 0.87]]) b.add(beam(w, 0.025, d, 0.008), M.barrow, [dx, 0.64 - dz * 0.1, dz]);
    if (load) b.add(hayPatch(0.44, 0.62, 0.2, 2), load, [0, 0.55, 0.0], [0.1, 0, 0]);
    if (M.put) M.put('tyre', [0, 0, 0.66], [0, Math.PI / 2, 0], [0.62, 0.62, 0.55]);
    else b.add(new THREE.TorusGeometry(0.15, 0.04, 8, 16), M.iron, [0, 0.19, 0.66], [0, Math.PI / 2, 0]);
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), M.zinc, [0, 0.19, 0.66], [0, 0, Math.PI / 2]);
    rod(b, M.iron, [-0.17, 0.19, 0.66], [0.17, 0.19, 0.66], 0.014);
    for (const s of [-1, 1]) {
      rod(b, M.wood, [s * 0.14, 0.2, 0.7], [s * 0.3, 0.52, -0.95], 0.022);
      rod(b, M.iron, [s * 0.23, 0.37, -0.28], [s * 0.25, 0, -0.36], 0.014);
      rod(b, M.iron, [s * 0.19, 0.34, 0.05], [s * 0.25, 0, -0.36], 0.012);
    }
  });
}

/** Barre d'attache en bois (deux poteaux, une lisse, deux anneaux), deux seaux et la brouette à côté. */
export function hitchRail(b, M, len) {
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.075, 0.09, 1.24, 10), M.wood, [s * len / 2, 0.6, 0]);
    b.add(new THREE.ConeGeometry(0.075, 0.06, 10), M.wood, [s * len / 2, 1.25, 0]);
    b.add(new THREE.TorusGeometry(0.05, 0.008, 6, 14), M.iron, [s * len * 0.22, 0.98, 0.05]);
  }
  b.add(new THREE.CylinderGeometry(0.052, 0.06, len + 0.3, 10), M.bench, [0, 1.06, 0], [0, 0, Math.PI / 2]);
  if (M.put) M.put('bucket', [-0.6, 0, 0.42], 0.5, 0.78);
  else zincBucket(b, M, -0.6, 0.42);
  zincBucket(b, M, -0.1, 0.45);
  b.local([len / 2 + 1.0, 0, 0.3], 0.5, () => wheelbarrow(b, M, M.straw));
}
