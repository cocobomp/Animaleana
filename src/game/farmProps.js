// Petits objets qui font vivre la cour, collés aux murs des bâtiments où l'on entre (maison, écurie, sellerie) :
// pots de fleurs et banc devant la maison, tonneaux et bottes de foin devant l'écurie, lanternes sur poteau à côté des
// portes (elles s'allument la nuit). Tout est à moins de 0,7 m d'un mur, là où le joueur et les animaux ne
// passent jamais (le collider du bâtiment les repousse avant) : aucun obstacle de plus, rien à contourner.

import * as THREE from 'three';
import { MeshBatch } from './models/shapes.js';
import { facadeMaterial } from './models/facade.js';
import { windowMaterials } from './models/buildings.js';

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

/**
 * Ajoute les petits objets de la cour à group (à la maison seulement : les bâtiments où l'on entre en ont besoin).
 * world : pour la hauteur du sol (heightAt), les bâtiments (interiors) et les chemins (paths).
 */
export function addFarmProps(world, group) {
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
  b.build(group);
}
