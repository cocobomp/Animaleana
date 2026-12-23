// Objets faits par le code pour les intérieurs des bâtiments des animaux (ce que les modèles tout faits n'ont pas) :
// comptoir, aquarium et ses poissons, cage à oiseaux, arbre à chat, sacs de croquettes, table d'examen, box du chenil.
// Chaque fonction ajoute ses pièces à un groupe ; Interiors.js fusionne ce qui ne bouge pas.

import * as THREE from 'three';

import { add, indoorMaterial, mat, strawMaterial } from './interiorKit.js';
import { packTexture } from './insideTextures.js';

const STEEL = () => mat(0xc4c9cc, 0.35, { metalness: 0.7 });

/** Comptoir de magasin (long de len le long de z, client du côté -x) avec plateau foncé. */
export function counter(parent, { at, len = 2, wood = 0x9a6a40, top = 0x4a3220 }) {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  add(g, new THREE.BoxGeometry(0.62, 0.92, len), mat(wood, 0.7), [0, 0.46, 0]);
  add(g, new THREE.BoxGeometry(0.74, 0.05, len + 0.1), mat(top, 0.5), [-0.03, 0.945, 0]);
  for (let k = 0; k < Math.floor(len / 0.5); k++) {
    add(g, new THREE.BoxGeometry(0.02, 0.62, 0.4), mat(top, 0.6), [-0.32, 0.48, -len / 2 + 0.27 + k * 0.5]);
  }
  return g;
}

// Couleurs des emballages (passées, comme de vrais cartons) ; une matière par couleur pour tout le magasin.
const PACK_COLORS = [0xa84438, 0x3f6c8c, 0xc79a48, 0x55805a, 0x7b5478, 0xbd7446, 0xd8cfbf];
let packs = null;
const packMaterial = (k) => {
  packs ??= PACK_COLORS.map((c) => mat(c, 0.7, { map: packTexture() }));
  return packs[k % PACK_COLORS.length];
};

/** Sacs de croquettes et paquets posés en rangée (x de a à b, à la hauteur y, profondeur z). */
export function kibbleRow(parent, { a, b, y, z, rotY = 0, seed = 1 }) {
  let x = a;
  let k = Math.abs(seed);
  while (x < b - 0.12) {
    const big = k % 3 === 0;
    const w = big ? 0.26 : 0.14;
    const h = big ? 0.36 : 0.22;
    const m = add(parent, new THREE.BoxGeometry(w, h, big ? 0.14 : 0.08), packMaterial(k), [x + w / 2, y + h / 2, z], [0, rotY + (k % 2 ? 0.06 : -0.04), 0], false);
    if (big) m.scale.set(1, 1, 1.4);
    x += w + 0.03;
    k += 1;
  }
}

/**
 * Articles dans les casiers d'un présentoir (casiers 2 × 4, le long de z, ouverts vers +x) : boîtes, jouets, balles.
 */
export function cubbyGoods(parent, { x, z, seed = 0 }) {
  let k = Math.abs(seed);
  for (const y of CUBBY_Y) {
    for (const dz of [-0.26, 0.26]) {
      const c = packMaterial(k);
      if (k % 3 === 2) {
        for (const o of [-0.07, 0.07]) add(parent, new THREE.SphereGeometry(0.065, 12, 8), c, [x + 0.02, y + 0.065, z + dz + o], null, false);
      } else {
        add(parent, new THREE.BoxGeometry(0.2, 0.2 + (k % 2) * 0.06, 0.32), c, [x, y + 0.1 + (k % 2) * 0.03, z + dz], [0, (k % 2 ? 0.08 : -0.05), 0], false);
      }
      k += 1;
    }
  }
}
const CUBBY_Y = [0.06, 0.42, 0.8, 1.17];

/** Aquarium posé sur un meuble : vitre, eau, sable, plantes ; les poissons nagent (fish.update). */
export function aquarium(parent, { at, w = 1.1, h = 0.55, d = 0.42 }) {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  add(g, new THREE.BoxGeometry(w, 0.06, d), mat(0x222222, 0.5), [0, 0.03, 0], null, false);
  add(g, new THREE.BoxGeometry(w - 0.04, 0.05, d - 0.04), mat(0xd8c89a, 1), [0, 0.085, 0], null, false);
  add(g, new THREE.BoxGeometry(w - 0.03, h - 0.12, d - 0.03), mat(0x5aa8c8, 0.05, { transparent: true, opacity: 0.32, depthWrite: false }), [0, h / 2, 0], null, false);
  add(g, new THREE.BoxGeometry(w, h, d), mat(0xe8f6ff, 0.02, { transparent: true, opacity: 0.12, depthWrite: false, metalness: 0.3 }), [0, h / 2 + 0.03, 0], null, false);
  add(g, new THREE.BoxGeometry(w + 0.02, 0.05, d + 0.02), mat(0x222222, 0.5), [0, h + 0.05, 0], null, false);
  const weed = mat(0x3f8a4a, 0.8);
  for (let k = 0; k < 6; k++) {
    add(g, new THREE.ConeGeometry(0.035, 0.22 + (k % 3) * 0.08, 5), weed, [-w / 2 + 0.1 + k * (w - 0.2) / 5, 0.2 + (k % 3) * 0.04, (k % 2 ? 0.1 : -0.1)], null, false);
  }
  // Poissons : un seul maillage instancié, chacun sur son ellipse.
  const geo = new THREE.SphereGeometry(0.03, 8, 6).scale(1.8, 1, 0.6);
  const fishes = new THREE.InstancedMesh(geo, mat(0xffffff, 0.4, { emissive: 0x221100, emissiveIntensity: 0.4 }), 9);
  const tints = [0xff8a2a, 0xffd23a, 0x3ab0ff, 0xff4a6a, 0xff8a2a, 0xf2f2f2, 0x7a5aff, 0xffd23a, 0xff8a2a];
  tints.forEach((c, i) => fishes.setColorAt(i, new THREE.Color(c)));
  fishes.userData.noOccluder = true;
  g.add(fishes);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const swim = (t) => {
    for (let i = 0; i < tints.length; i++) {
      const s = 0.35 + (i % 4) * 0.12;
      const a = t * s + i * 1.7;
      const x = Math.cos(a) * (w / 2 - 0.12) * (0.6 + (i % 3) * 0.15);
      const z = Math.sin(a) * (d / 2 - 0.08) * 0.8;
      q.setFromAxisAngle(up, -a + (s > 0 ? -Math.PI / 2 : Math.PI / 2));
      m4.compose(new THREE.Vector3(x, 0.17 + ((i * 0.07) % (h - 0.3)), z), q, new THREE.Vector3(1, 1, 1));
      fishes.setMatrixAt(i, m4);
    }
    fishes.instanceMatrix.needsUpdate = true;
  };
  swim(0);
  return { group: g, update: (t) => swim(t) };
}

/** Cage à oiseaux ronde sur pied, deux perruches. */
export function birdCage(parent, { at }) {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  const brass = mat(0xd2ab4e, 0.35, { metalness: 0.8 });
  add(g, new THREE.CylinderGeometry(0.03, 0.05, 1.1, 8), brass, [0, 0.55, 0]);
  add(g, new THREE.CylinderGeometry(0.25, 0.25, 0.03, 18), brass, [0, 0.15, 0]);
  add(g, new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), brass, [0, 1.12, 0]);
  const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.55, 4), brass, 20);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    bars.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * 0.27, 1.4, Math.sin(a) * 0.27));
  }
  g.add(bars);
  add(g, new THREE.SphereGeometry(0.28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xd2ab4e, 0.35, { metalness: 0.8, wireframe: true }), [0, 1.66, 0], null, false);
  add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.4, 5), mat(0x8a6240, 0.8), [0, 1.42, 0], [0, 0, Math.PI / 2], false);
  for (const [x, c] of [[-0.08, 0x7ac74a], [0.09, 0x4ab0e0]]) {
    const bird = add(g, new THREE.SphereGeometry(0.045, 10, 8), mat(c, 0.6), [x, 1.48, 0], null, false);
    bird.scale.set(0.9, 1.25, 0.9);
    add(g, new THREE.SphereGeometry(0.03, 8, 6), mat(c === 0x7ac74a ? 0xf2e04a : 0xf2f2f2, 0.6), [x, 1.56, 0.01], null, false);
    add(g, new THREE.ConeGeometry(0.01, 0.025, 5), mat(0xe8b050, 0.5), [x, 1.555, 0.04], [Math.PI / 2, 0, 0], false);
  }
  return g;
}

/** Arbre à chat : socle, poteaux en sisal, plateaux en moquette, niche. */
export function catTree(parent, { at, rotY = 0 }) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = rotY;
  parent.add(g);
  const carpet = mat(0xcfc2ad, 1);
  const sisal = mat(0xb89a68, 1);
  add(g, new THREE.BoxGeometry(0.7, 0.06, 0.55), carpet, [0, 0.03, 0]);
  for (const [x, z, hh] of [[-0.2, -0.12, 1.25], [0.2, 0.12, 0.75]]) add(g, new THREE.CylinderGeometry(0.05, 0.05, hh, 10), sisal, [x, hh / 2, z]);
  add(g, new THREE.BoxGeometry(0.5, 0.05, 0.45), carpet, [0.12, 0.78, 0.08]);
  add(g, new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), carpet, [-0.2, 1.28, -0.12]);
  add(g, new THREE.BoxGeometry(0.36, 0.3, 0.32), carpet, [-0.05, 0.22, 0.02]);
  add(g, new THREE.CircleGeometry(0.1, 14), mat(0x3a3028, 1), [-0.05, 0.22, 0.185], null, false);
  add(g, new THREE.SphereGeometry(0.04, 8, 6), mat(0xe04a4a, 0.6), [0.32, 0.62, 0.2], null, false);
  return g;
}

/** Coussin rond (panier garni) pour un chien ou un chat. */
export function cushion(parent, { at, r = 0.32, color = 0x8fb3cf }) {
  const m = add(parent, new THREE.CylinderGeometry(r, r * 0.95, 0.09, 18), mat(color, 1), at, null, false);
  return m;
}

/** Enclos bas où l'on voit de petits animaux : socle de bois, paille, poteaux et lisses. at : le milieu, au sol. */
export function displayPen(parent, { at, w, d }) {
  const [x, y, z] = at;
  const wood = indoorMaterial('planks', 0x8a6038, { roughness: 0.7 }) ?? mat(0x8a6038, 0.75);
  const light = mat(0xe8dcc4, 0.7);
  const top = y + 0.24;
  add(parent, new THREE.BoxGeometry(w, 0.24, d), wood, [x, y + 0.12, z]);
  const straw = add(parent, new THREE.PlaneGeometry(w - 0.08, d - 0.08), strawMaterial(0xffe9b8), [x, top + 0.015, z], [-Math.PI / 2, 0, 0], false);
  const uv = straw.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.8, uv.getY(i) * 1.2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) add(parent, new THREE.BoxGeometry(0.07, 0.42, 0.07), light, [x + sx * (w / 2 - 0.035), top + 0.2, z + sz * (d / 2 - 0.035)]);
    for (const h of [0.14, 0.34]) {
      add(parent, new THREE.BoxGeometry(0.03, 0.05, d), light, [x + sx * (w / 2 - 0.035), top + h, z]);
      add(parent, new THREE.BoxGeometry(w, 0.05, 0.03), light, [x, top + h, z + sx * (d / 2 - 0.035)]);
    }
  }
}

/** Table d'examen en inox sur pied, avec tapis et balance. */
export function examTable(parent, { at, rotY = 0 }) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = rotY;
  parent.add(g);
  const steel = STEEL();
  add(g, new THREE.BoxGeometry(1.3, 0.05, 0.65), steel, [0, 0.85, 0]);
  add(g, new THREE.BoxGeometry(1.2, 0.012, 0.55), mat(0x3a8fa0, 0.9), [0, 0.88, 0], null, false);
  add(g, new THREE.CylinderGeometry(0.08, 0.1, 0.8, 12), steel, [0, 0.42, 0]);
  add(g, new THREE.BoxGeometry(0.7, 0.05, 0.45), steel, [0, 0.03, 0]);
  add(g, new THREE.BoxGeometry(0.3, 0.02, 0.2), mat(0x2b2b2b, 0.4), [0.45, 0.9, -0.15], null, false);
  return g;
}

/** Box du chenil : murets en carrelage entre les box, grille de face avec porte (le long de x, ouverts vers +z). */
export function kennelRow(parent, { x0, x1, z0, z1, n }) {
  const g = new THREE.Group();
  parent.add(g);
  const wall = mat(0xe8e4da, 0.6);
  const steel = STEEL();
  const step = (x1 - x0) / n;
  for (let k = 0; k <= n; k++) add(g, new THREE.BoxGeometry(0.08, 1.15, z1 - z0), wall, [x0 + k * step, 0.58, (z0 + z1) / 2]);
  const bars = [];
  for (let k = 0; k < n; k++) {
    for (let v = x0 + k * step + 0.12; v < x0 + (k + 1) * step - 0.08; v += 0.11) bars.push(v);
    add(g, new THREE.BoxGeometry(step - 0.08, 0.04, 0.04), steel, [x0 + (k + 0.5) * step, 1.15, z1]);
    add(g, new THREE.BoxGeometry(step - 0.08, 0.04, 0.04), steel, [x0 + (k + 0.5) * step, 0.15, z1]);
  }
  const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 5), steel, bars.length);
  const m4 = new THREE.Matrix4();
  bars.forEach((x, i) => inst.setMatrixAt(i, m4.makeTranslation(x, 0.65, z1)));
  inst.castShadow = true;
  g.add(inst);
  return { group: g, centers: Array.from({ length: n }, (_, k) => x0 + (k + 0.5) * step) };
}
