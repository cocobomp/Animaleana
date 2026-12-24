// 🏘️ Le parking à l'entrée de la ville : ses places peintes, trois voitures garées, le muret et la haie tout autour, et la
// route par où l'on arrive. Tout va dans le même lot que la rue (townBatch.js).

import * as THREE from 'three';

import { CAR_ACCENT, carForms } from './bakedCar.js';
import { PARKED, PARKING_LOT, ROAD_IN } from './townPlaces.js';

const LINE = 0xe9e6dc;
const WALL = 0xb3ab9b;
const HEDGE = 0x47703a;
const BAY = { z0: 31, z1: 36.2, line: 0.1, lift: 0.012 };
const BAYS = [-9.4, -6.8, -4.2, 3.2, 5.9, 8.5, 11.1, 13.7, 16.3];
const WALL_H = 0.62;

const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

/** Une haie taillée (le haut un peu irrégulier) sur son muret, de a à c. */
function hedgeWall(b, [xa, za], [xc, zc]) {
  const len = Math.hypot(xc - xa, zc - za);
  b.local([(xa + xc) / 2, 0, (za + zc) / 2], Math.atan2(-(zc - za), xc - xa), () => {
    b.box('stone', [len, WALL_H, 0.42], WALL, [0, WALL_H / 2, 0]);
    b.box('stone', [len + 0.06, 0.08, 0.52], WALL, [0, WALL_H + 0.04, 0]);
    const n = Math.max(1, Math.round(len / 0.72));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * len;
      const up = 0.42 + ((i * 7) % 5) * 0.025;
      b.put('leaf', new THREE.IcosahedronGeometry(0.5, 1).rotateX(i).rotateY(i * 0.7), HEDGE, [x, WALL_H + up * 0.62, 0], null, [1.02, up * 1.5, 0.62]);
    }
  });
}

/** Un panneau bleu de parking. */
function sign(b, x, z) {
  b.local([x, 0, z], 0, () => {
    b.rod('iron', [0, 0, 0], [0, 2.3, 0], 0.03, 0x8b9094);
    b.box('gloss', [0.52, 0.52, 0.03], 0x2360a8, [0, 2.12, 0.03]);
    // (le P blanc, en trois traits)
    b.box('gloss', [0.07, 0.36, 0.01], 0xffffff, [-0.08, 2.12, 0.052]);
    b.put('gloss', new THREE.TorusGeometry(0.085, 0.035, 6, 14, Math.PI), 0xffffff, [-0.03, 2.2, 0.052], [0, 0, -Math.PI / 2]);
  });
}

function parkedCars(b, world) {
  const byColor = new Map();
  for (const c of PARKED) {
    const forms = byColor.get(c.color) ?? byColor.set(c.color, carForms(c.color, CAR_ACCENT, { isPassing: true })).get(c.color);
    b.local([c.x, 0, c.z], c.heading, () => {
      b.add(forms.shiny.clone(), b.M.gloss);
      b.add(forms.plate.clone(), b.M.gloss);
      b.add(forms.dull.clone(), b.M.paint);
      b.add(forms.glass.clone(), b.M.carGlass);
    });
    world.colliders.push({ x: c.x, z: c.z, hw: 1.05, hd: 2.4, equip: true });
  }
  for (const forms of byColor.values()) for (const g of Object.values(forms)) g.dispose();
}

export function townParking(b, world) {
  const { x0, x1, z0, z1 } = PARKING_LOT;
  for (const x of BAYS) b.put('paint', flat(BAY.line, BAY.z1 - BAY.z0), LINE, [x, BAY.lift, (BAY.z0 + BAY.z1) / 2]);
  const back = z1 + 0.4;
  hedgeWall(b, [x0 - 0.4, back], [ROAD_IN.x0 - 0.2, back]);
  hedgeWall(b, [ROAD_IN.x1 + 0.2, back], [x1 + 0.4, back]);
  hedgeWall(b, [x0 - 0.4, z0], [x0 - 0.4, back]);
  hedgeWall(b, [x1 + 0.4, z0], [x1 + 0.4, back]);
  hedgeWall(b, [x0 - 0.4, z0], [-7.8, z0]);
  // (la route qui repart vers la campagne, ses deux bords clairs)
  for (const x of [ROAD_IN.x0 + 0.25, ROAD_IN.x1 - 0.25]) b.put('paint', flat(0.12, ROAD_IN.z1 - ROAD_IN.z0), LINE, [x, BAY.lift, (ROAD_IN.z0 + ROAD_IN.z1) / 2]);
  sign(b, x1 - 0.7, z0 + 1.1);
  parkedCars(b, world);
}
