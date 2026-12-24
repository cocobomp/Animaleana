// Les trois pièces de la maison (houseInterior.js), meublées : le salon, la cuisine et la chambre. Les gros meubles sont
// de vrais modèles (furnitureKit.js), les objets viennent de livingThings.js, kitchenThings.js et bedroomThings.js.
// dirt : ce qui traîne quand la pièce n'est pas propre ; chaque chose apparaît à partir de sa saleté (threshold).

import * as THREE from 'three';

import { furnish, surfaceMaterial } from '../furnitureKit.js';
import { add, mat } from '../interiorKit.js';
import { bakeMeshes } from '../tackModels.js';
import { bedroomThings, quilt } from './bedroomThings.js';
import { kilimTexture } from '../kilimTexture.js';
import { STOVE_X, kitchenThings } from './kitchenThings.js';
import { BOOKCASE, livingThings } from './livingThings.js';

const FLOOR = 0.14;
const WORKTOP = 1.08;
const { PI } = Math;

// (un tapis fin : l'ombre de qui marche dessus et le soleil de la fenêtre s'y voient)
const rug = (g, palette, [x, z], [w, d], turn = 0) => add(g, new THREE.BoxGeometry(w, 0.02, d), mat(0xffffff, 1, { map: kilimTexture(palette) }), [x, FLOOR - 0.0065, z], [0, turn, 0], false);

/** Un abat-jour : il brille la nuit (lampMat). */
const shade = (g, lampMat, [x, y, z], [top, bottom, h]) => add(g, new THREE.CylinderGeometry(top, bottom, h, 24, 1, true), lampMat, [x, y, z], null, false);

function floorLamp(g, lampMat, x, z) {
  const brass = mat(0x8f7443, 0.4, { metalness: 0.7 });
  add(g, new THREE.CylinderGeometry(0.15, 0.16, 0.025, 24), brass, [x, FLOOR + 0.013, z]);
  add(g, new THREE.CylinderGeometry(0.012, 0.012, 1.5, 10), brass, [x, FLOOR + 0.76, z]);
  shade(g, lampMat, [x, FLOOR + 1.6, z], [0.13, 0.21, 0.26]);
}

/** Les gamelles des animaux, sur leur tapis. */
function petBowls() {
  const g = new THREE.Group();
  add(g, new THREE.BoxGeometry(0.78, 0.01, 0.4), mat(0x5d6660, 1), [-0.02, FLOOR + 0.006, -0.18], null, false);
  for (const [x, color, inside, rough] of [[-0.2, 0xb5533f, 0x6b4a2e, 1], [0.17, 0x4a6f8c, 0x8fb4c4, 0.08]]) {
    const bowl = new THREE.LatheGeometry([[0.05, 0.02], [0.125, 0], [0.13, 0.012], [0.112, 0.075], [0.1, 0.078], [0.085, 0.03], [0, 0.022]].map((p) => new THREE.Vector2(...p)), 28);
    add(g, bowl, mat(color, 0.32, { side: THREE.DoubleSide }), [x, FLOOR + 0.01, -0.18]);
    add(g, new THREE.CircleGeometry(0.096, 24).rotateX(-PI / 2), mat(inside, rough), [x, FLOOR + 0.068, -0.18], null, false);
  }
  return g;
}

/** Poils et jouets qui traînent. */
function livingDirt() {
  const g = new THREE.Group();
  const fur = mat(0xb8a088, 1);
  const toys = [mat(0xc9a63c, 0.6), mat(0xb5432f, 0.6), mat(0x4a9068, 0.6)];
  for (let k = 0; k < 12; k++) {
    const [x, z] = [-1.1 + ((k * 0.73) % 5.4), (k * 1.37) % 3.2];
    const isToy = k % 4 === 0;
    const m = isToy
      ? add(g, new THREE.SphereGeometry(0.06, 14, 10), toys[(k / 4) % 3], [x, FLOOR + 0.06, z])
      : add(g, new THREE.SphereGeometry(0.1, 6, 4), fur, [x, FLOOR + 0.02, z], null, false);
    if (!isToy) m.scale.set(1.4, 0.3, 1);
    m.userData.threshold = 20 + ((k * 37) % 70);
  }
  return g;
}

export function livingRoom(detail, lampMat) {
  const living = new THREE.Group();
  detail.add(living);
  rug(living, 'brick', [2.62, 1.5], [2.8, 2.1]);
  living.add(furnish(new THREE.Group(), [
    { key: 'sofa', at: [4.5, FLOOR, 1.5], rot: -PI / 2, scale: 1.2 },
    { key: 'armchair', at: [1.25, FLOOR, 2.55], rot: 2.3, scale: 0.95 },
    { key: 'coffee_table', at: [2.75, FLOOR, 1.5], scale: [0.62, 0.95, 0.5] },
    { key: 'bookshelf', at: [BOOKCASE.x, FLOOR, BOOKCASE.z], scale: [0.95, 0.9, 0.62] },
    { key: 'plant', at: [1.86, FLOOR, -0.2], scale: 2.2, rot: 0.7 },
    { key: 'plant', at: [-1.12, FLOOR, 3.16], scale: 2.4, rot: 1.2 },
  ]));
  floorLamp(living, lampMat, 4.55, 3.1);
  const { group, fire } = livingThings();
  const basket = new THREE.Group(); // (celui d'un de tes animaux : PetBedRoom.js homeBasket)
  basket.position.set(-0.9, FLOOR, 0.14);
  const bowls = petBowls();
  const dirt = livingDirt();
  living.add(group, basket, bowls);
  detail.add(dirt);
  return { living, basket, bowls, dirt, fire };
}

/** Les placards (le four prend la place d'une porte), le plan de travail, la crédence. */
function cupboards(g) {
  add(g, new THREE.BoxGeometry(4.5, 0.9, 0.62), mat(0xe4ddcd, 0.6), [2.45, 0.58, -3.12]);
  const [door, panel, knob] = [mat(0x8fa294, 0.55), mat(0x9dafa1, 0.55), mat(0xa8823e, 0.35, { metalness: 0.7 })];
  for (let k = 0; k < 8; k++) {
    const x = 0.48 + k * 0.563;
    if (Math.abs(x - STOVE_X) < 0.2) continue;
    add(g, new THREE.BoxGeometry(0.53, 0.76, 0.03), door, [x, 0.6, -2.8], null, false);
    add(g, new THREE.BoxGeometry(0.4, 0.6, 0.02), panel, [x, 0.6, -2.782], null, false);
    add(g, new THREE.SphereGeometry(0.018, 10, 8), knob, [x + (k % 2 ? -0.21 : 0.21), 0.86, -2.765], null, false);
  }
  add(g, new THREE.BoxGeometry(4.6, 0.34, 0.02), surfaceMaterial('carrelage', 6, 0.45, { tint: 0xe6e0d2, roughness: 0.25 }), [2.45, 1.25, -3.36], null, false);
  add(g, new THREE.BoxGeometry(4.6, 0.06, 0.68), surfaceMaterial('parquet', 2.6, 0.38, { tint: 0xd8b48c, roughness: 0.42 }), [2.45, 1.05, -3.12]);
}

/** La vaisselle sale, sur le plan de travail et sur la table. */
function kitchenDirt() {
  const g = new THREE.Group();
  const [plate, crumbs] = [mat(0xf0ede4, 0.3), mat(0x9a6a3a, 1)];
  const dish = (x, y, z, threshold) => {
    const m = add(g, new THREE.CylinderGeometry(0.13, 0.08, 0.022, 22), plate, [x, y, z]);
    m.userData.threshold = threshold;
  };
  for (let k = 0; k < 5; k++) dish(2.32 - (k % 2) * 0.03, WORKTOP + 0.012 + k * 0.024, -2.98, 25 + k * 14);
  for (let k = 0; k < 2; k++) {
    const [x, threshold] = [0.36 + k * 0.48, 50 + k * 20];
    dish(x, 0.874, -1.5 - k * 0.5, threshold);
    add(g, new THREE.SphereGeometry(0.045, 8, 6), crumbs, [x, 0.888, -1.5 - k * 0.5], null, false).userData.threshold = threshold;
  }
  return g;
}

export function kitchenRoom(detail) {
  const kitchen = new THREE.Group();
  detail.add(kitchen);
  cupboards(kitchen);
  bakeMeshes(kitchen);
  rug(kitchen, 'sage', [1.98, -2.32], [1.5, 0.62]);
  kitchen.add(kitchenThings(), furnish(new THREE.Group(), [
    { key: 'table', at: [0.6, FLOOR, -1.8], rot: PI / 2, scale: [0.42, 0.75, 0.82] },
    { key: 'chair', at: [0.6, FLOOR, -1.12], rot: PI, scale: 0.82 },
    { key: 'chair', at: [0.6, FLOOR, -2.5], scale: 0.82 },
  ]));
  const dirt = kitchenDirt();
  detail.add(dirt);
  return { kitchen, dirt };
}

/** Les vêtements par terre. */
function bedroomDirt() {
  const g = new THREE.Group();
  const clothes = [mat(0x9c4032, 1), mat(0x2d3a4f, 1), mat(0xb8933f, 1)];
  for (let k = 0; k < 4; k++) {
    const m = add(g, new THREE.SphereGeometry(0.24, 12, 6), clothes[k % 3], [-4.2 + k * 0.6, FLOOR + 0.02, -0.3 + (k % 2) * 1.2], [0, k * 0.7, 0], false);
    m.scale.set(1, 0.16, 0.7);
    m.userData.threshold = 25 + k * 15;
  }
  return g;
}

export function bedRoom(detail, lampMat) {
  const bedroom = new THREE.Group();
  detail.add(bedroom);
  rug(bedroom, 'sage', [-3.2, 0.52], [2.0, 1.5]);
  const blanket = quilt();
  blanket.position.set(-3.4, 0.69, -1.86);
  bedroom.add(bedroomThings(lampMat), blanket, furnish(new THREE.Group(), [
    { key: 'nightstand', at: [-4.5, FLOOR, -3.05], scale: 0.85 },
    { key: 'plant', at: [-1.95, FLOOR, -3.05], scale: 3 },
  ]));
  shade(bedroom, lampMat, [-4.5, 1.0, -3.05], [0.075, 0.125, 0.16]);
  const wardrobe = furnish(new THREE.Group(), [{ key: 'wardrobe', at: [-4.55, FLOOR, 2.4], rot: PI / 2, scale: [1.25, 0.8, 0.85] }]);
  bedroom.add(wardrobe);
  const dirt = bedroomDirt();
  detail.add(dirt);
  return { bedroom, wardrobe, blanket, dirt };
}
