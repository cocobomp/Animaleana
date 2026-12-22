// Petits objets qui font vivre la cour, collés aux murs des bâtiments où l'on entre (maison, écurie, sellerie) :
// pots de fleurs et banc devant la maison, tonneaux et bottes de foin devant l'écurie, lanternes sur poteau à côté des
// portes (elles s'allument la nuit). Tout est à moins de 0,7 m d'un mur, là où le joueur et les animaux ne
// passent jamais (le collider du bâtiment les repousse avant). Au milieu de la cour : un arbre dans sa bordure de pierres,
// un abreuvoir en pierre et une barre d'attache, hors des passages, avec leurs petits obstacles (yardColliders).

import * as THREE from 'three';
import { MeshBatch } from './models/shapes.js';
import { facadeMaterial } from './models/facade.js';
import { windowMaterials } from './models/buildings.js';
import { addWestDecor } from './westDecor.js'; // verger et potager d'une ferme sans écurie

const mat = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

/** Marque une matière de plante (fanée l'hiver : src/game/winterPlants.js). */
function plant(m, kind) {
  m.userData.plant = kind;
  return m;
}

/** Point du monde à partir d'un point du repère d'un bâtiment (lx le long de la façade, lz vers la porte). */
const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });

function materials() {
  const lamp = mat(0xfff0c8, 0.3, { emissive: 0xffc66b, emissiveIntensity: 0 });
  windowMaterials.push(lamp); // (s'allume la nuit : World.updateSky)
  return {
    wood: facadeMaterial('planks', 0x8a5a36, { rotate: true, roughness: 0.8 }) ?? mat(0x8a5a36),
    bench: facadeMaterial('planks', 0x9a6a42, { roughness: 0.75 }) ?? mat(0x9a6a42),
    iron: mat(0x2c2c30, 0.5, { metalness: 0.55 }),
    pot: mat(0xb8643c, 0.85),
    soil: mat(0x4a3424, 1),
    leaf: plant(mat(0x3f7a36, 0.8), 'leaf'),
    blooms: [0xd8343c, 0xf2d04a, 0xe58ab0, 0xf4f1ea].map((c) => plant(mat(c, 0.6), 'bloom')),
    straw: mat(0xd9b862, 1),
    stone: mat(0x77736a, 0.97),
    water: mat(0x3f6f7d, 0.08, { metalness: 0.2 }),
    bucketA: mat(0x2f5f8a, 0.55, { side: THREE.DoubleSide }),
    bucketB: mat(0x7a2633, 0.55, { side: THREE.DoubleSide }),
    barrow: mat(0x3f6a4a, 0.6, { metalness: 0.3 }),
    lamp,
  };
}

/** Tonneau en bois cerclé de fer. */
function barrel(b, M, x, z, y) {
  b.add(new THREE.CylinderGeometry(0.3, 0.27, 0.85, 14), M.wood, [x, y + 0.425, z]);
  for (const h of [0.15, 0.7]) b.add(new THREE.CylinderGeometry(0.305, 0.3, 0.05, 14), M.iron, [x, y + h, z]);
  b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 14), M.wood, [x, y + 0.86, z]);
}

/** Pot de fleurs en terre cuite : terre, feuillage et fleurs (couleur k). */
function flowerPot(b, M, x, z, y, k) {
  b.add(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 12), M.pot, [x, y + 0.18, z]);
  b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), M.soil, [x, y + 0.34, z]);
  b.add(new THREE.IcosahedronGeometry(0.24, 1), M.leaf, [x, y + 0.52, z]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + k;
    b.add(new THREE.IcosahedronGeometry(0.065, 1), M.blooms[(k + i) % M.blooms.length], [x + Math.cos(a) * 0.17, y + 0.6 + (i % 2) * 0.06, z + Math.sin(a) * 0.17]);
  }
}

/** Banc en bois contre un mur (rot : lacet du banc). */
function bench(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    b.add(new THREE.BoxGeometry(1.5, 0.07, 0.38), M.bench, [0, 0.45, 0]);
    b.add(new THREE.BoxGeometry(1.5, 0.3, 0.06), M.bench, [0, 0.75, -0.18], [-0.12, 0, 0]);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.07, 0.45, 0.34), M.iron, [s * 0.65, 0.22, 0]);
      b.add(new THREE.BoxGeometry(0.06, 0.4, 0.06), M.iron, [s * 0.65, 0.62, -0.17]);
    }
  });
}

/** Botte de foin rectangulaire (avec ses ficelles). */
function bale(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    b.add(new THREE.BoxGeometry(0.95, 0.42, 0.5), M.straw, [0, 0.21, 0]);
    for (const s of [-0.22, 0.22]) b.add(new THREE.BoxGeometry(0.02, 0.43, 0.51), M.iron, [s, 0.21, 0]);
  });
}

/**
 * Lanterne sur poteau. La vitre est un maillage à part, à sa place (pas fusionnée) : la lueur qu'elle pose au sol la
 * nuit (World.makeWindowGlow) part de sa position.
 */
function lampPost(b, M, group, [x, z, y]) {
  b.add(new THREE.CylinderGeometry(0.05, 0.07, 2.4, 8), M.iron, [x, y + 1.2, z]);
  b.add(new THREE.ConeGeometry(0.24, 0.2, 4), M.iron, [x, y + 2.82, z], [0, Math.PI / 4, 0]);
  b.add(new THREE.BoxGeometry(0.3, 0.04, 0.3), M.iron, [x, y + 2.37, z]);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), M.lamp);
  glass.position.set(x, y + 2.55, z);
  group.add(glass);
}

/** L'arbre de la cour (World.build le plante), l'abreuvoir en pierre et la barre d'attache : au large des passages. */
export const YARD_TREE = { x: -4.6, z: 1.2, scale: 1.3, rot: 1.1 };
const YARD_TROUGH = { x: -11.2, z: 3.6, rot: 0.25 };
const HITCH = { lx: 5.4, out: 1.25, len: 2.6 }; // (repère de l'écurie : le long de sa façade, loin de la porte)
const CURB_RADIUS = 1.15;
const CURB_STONES = 14;

/** Bordure de pierres et terre au pied de l'arbre, avec un banc rond en bois. */
function treeRing(b, M, x, z, y) {
  b.add(new THREE.CylinderGeometry(CURB_RADIUS - 0.08, CURB_RADIUS - 0.08, 0.16, 20), M.soil, [x, y + 0.07, z]);
  for (let i = 0; i < CURB_STONES; i++) {
    const a = (i / CURB_STONES) * Math.PI * 2;
    const size = 0.17 + ((i * 7) % 5) * 0.012;
    b.add(new THREE.DodecahedronGeometry(size, 0), M.stone, [x + Math.cos(a) * CURB_RADIUS, y + 0.1, z + Math.sin(a) * CURB_RADIUS], [0, a, 0], [1.3, 0.62, 0.9]);
  }
  for (const [dx, dz, k] of [[0.55, 0.35, 0], [-0.5, 0.45, 1], [0.1, -0.7, 3]]) {
    b.add(new THREE.IcosahedronGeometry(0.2, 1), M.leaf, [x + dx, y + 0.24, z + dz], null, [1.3, 0.8, 1.3]);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + k;
      b.add(new THREE.IcosahedronGeometry(0.05, 1), M.blooms[(k + i) % M.blooms.length], [x + dx + Math.cos(a) * 0.16, y + 0.36, z + dz + Math.sin(a) * 0.16]);
    }
  }
}

/** Abreuvoir taillé dans la pierre, plein d'eau, avec sa pompe à bras en fonte. */
function stoneTrough(b, M, x, z, y, rot) {
  b.local([x, y, z], rot, () => {
    b.add(new THREE.BoxGeometry(1.9, 0.5, 0.8), M.stone, [0, 0.25, 0]);
    b.add(new THREE.BoxGeometry(1.66, 0.02, 0.56), M.water, [0, 0.47, 0]);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.3, 0.14, 0.9), M.stone, [s * 0.7, 0.07, 0]);
    b.add(new THREE.CylinderGeometry(0.07, 0.09, 1.15, 10), M.iron, [-1.15, 0.575, 0]);
    b.add(new THREE.SphereGeometry(0.09, 10, 8), M.iron, [-1.15, 1.17, 0]);
    b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), M.iron, [-0.98, 0.95, 0], [0, 0, Math.PI / 2 - 0.25]);
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), M.iron, [-1.38, 1.02, 0], [0, 0, -0.75]);
  });
}

/** Barre d'attache en bois (deux poteaux, une lisse), deux seaux et une brouette à côté. */
function hitchRail(b, M, len) {
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.08, 1.2, 8), M.wood, [s * len / 2, 0.6, 0]);
  b.add(new THREE.CylinderGeometry(0.055, 0.055, len + 0.3, 8), M.wood, [0, 1.08, 0], [0, 0, Math.PI / 2]);
  for (const [x, c] of [[-0.5, M.bucketA], [-0.05, M.bucketB]]) {
    b.add(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 12, 1, true), c, [x, 0.14, 0.42]);
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), c, [x, 0.01, 0.42]);
  }
  // Brouette : caisse évasée, roue, deux bras.
  b.local([len / 2 + 1.0, 0, 0.3], 0.5, () => {
    b.add(new THREE.BoxGeometry(0.62, 0.26, 0.8), M.barrow, [0, 0.47, 0], [0.12, 0, 0]);
    b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 14), M.iron, [0, 0.19, 0.55], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), M.wood, [s * 0.27, 0.36, -0.15], [Math.PI / 2 - 0.16, 0, 0]);
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), M.iron, [s * 0.27, 0.17, -0.42]);
    }
  });
}

/** Les obstacles de la cour (petits : on les contourne), à ajouter aux colliders du monde. */
export function yardColliders(world) {
  const out = [
    { x: YARD_TREE.x, z: YARD_TREE.z, hw: CURB_RADIUS + 0.15, hd: CURB_RADIUS + 0.15, small: true },
    { x: YARD_TROUGH.x - 0.2, z: YARD_TROUGH.z, hw: 1.25, hd: 0.6, small: true },
  ];
  const stable = world.interiors?.stable;
  if (stable) {
    const p = toWorld(stable, HITCH.lx + 0.4, stable.d / 2 + HITCH.out + 0.15);
    const isTurned = Math.abs(stable.s) > 0.5;
    out.push({ x: p.x, z: p.z, hw: isTurned ? 0.55 : HITCH.len / 2 + 0.9, hd: isTurned ? HITCH.len / 2 + 0.9 : 0.55, small: true });
  }
  return out;
}

/**
 * Ajoute les petits objets de la cour à group (à la maison seulement : les bâtiments où l'on entre en ont besoin).
 * world : pour la hauteur du sol (heightAt), les bâtiments (interiors) et les chemins (paths).
 * west : le plan du verger et du potager de l'ouest (src/sim/farmDecor.js), ou null.
 */
export function addFarmProps(world, group, west = null) {
  const { house, stable, tackroom } = world.interiors ?? {};
  if (!house) return;
  const M = materials();
  const b = new MeshBatch();
  const at = (bld, lx, lz) => {
    const p = toWorld(bld, lx, lz);
    return [p.x, p.z, world.heightAt(p.x, p.z)];
  };
  // Maison : un pot de chaque côté du perron, un banc sous la fenêtre de gauche.
  const hd = house.d / 2;
  for (const [lx, k] of [[-1.55, 0], [1.55, 2]]) {
    const [x, z, y] = at(house, lx, hd + 0.4);
    flowerPot(b, M, x, z, y, k);
  }
  {
    const [x, z, y] = at(house, -3.3, hd + 0.42);
    bench(b, M, x, z, y, house.rot);
  }
  // Écurie : tonneaux et bottes de foin de part et d'autre de la grande porte.
  if (stable) {
    const sd = stable.d / 2;
    for (const lx of [-2.9, -3.5]) barrel(b, M, ...at(stable, lx, sd + 0.38));
    for (const [lx, rot] of [[3.4, 0], [4.5, 0.2]]) {
      const [x, z, y] = at(stable, lx, sd + 0.4);
      bale(b, M, x, z, y, stable.rot + rot);
    }
    const [x, z, y] = at(stable, 4.0, sd + 0.4);
    bale(b, M, x, z, y + 0.42, stable.rot + 0.1);
  }
  // Sellerie : un tonneau et un pot.
  if (tackroom) {
    const td = tackroom.d / 2;
    barrel(b, M, ...at(tackroom, -1.5, td + 0.36));
    const [x, z, y] = at(tackroom, 2.0, td + 0.38);
    flowerPot(b, M, x, z, y, 1);
  }
  // Lanternes à côté des portes de l'écurie et de la sellerie (la maison a la sienne, au mur).
  for (const bld of [stable, tackroom].filter(Boolean)) {
    lampPost(b, M, group, at(bld, bld.door / 2 + 0.55, bld.d / 2 + 0.35));
  }
  // Le cœur de la cour : l'arbre et sa bordure, l'abreuvoir en pierre, la barre d'attache devant l'écurie.
  treeRing(b, M, YARD_TREE.x, YARD_TREE.z, world.heightAt(YARD_TREE.x, YARD_TREE.z));
  stoneTrough(b, M, YARD_TROUGH.x, YARD_TROUGH.z, world.heightAt(YARD_TROUGH.x, YARD_TROUGH.z), YARD_TROUGH.rot);
  if (stable) {
    const [x, z, y] = at(stable, HITCH.lx, stable.d / 2 + HITCH.out);
    b.local([x, y, z], stable.rot, () => hitchRail(b, M, HITCH.len));
  }
  if (west) addWestDecor(b, M, world, west);
  b.build(group);
}
