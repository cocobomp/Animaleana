// Le coin des animaux : paniers d'osier garnis d'un coussin, jouets, laisses au mur, gamelles, niche, griffoir,
// planches à chat, sacs de litière (maison des animaux, refuge, animalerie, salon). Peu d'appels de dessin : l'osier,
// les coussins, et tout le reste en un seul maillage (paintedSet.js).

import * as THREE from 'three';

import { fabricTexture, wickerTexture } from './insideFabrics.js';
import { PaintedSet } from './paintedSet.js';

const TAU = Math.PI * 2;
/** Coussins : des teintes passées, comme de vrais tissus. */
export const CUSHIONS = { slate: 0x8b9298, linen: 0xcfc1a8, clay: 0xa17c6c, sage: 0x939a88 };
const WICKER = 0xe2bd8c;
// Profil du panier (rayon, hauteur) : dehors, le bord roulé, dedans ; et celui du coussin, bombé, creusé au milieu.
const RIM = [[0.33, 0], [0.385, 0.05], [0.415, 0.12], [0.42, 0.175], [0.405, 0.205], [0.375, 0.205], [0.358, 0.175], [0.345, 0.1], [0.335, 0.03]];
const PAD = [[0.352, 0.05], [0.352, 0.09], [0.33, 0.128], [0.27, 0.142], [0.18, 0.13], [0.0, 0.112]];
const DIP = 0.45; // (part du bord qui descend devant, pour entrer)
const LONG = 1.18; // (un ovale : plus large que profond)
/** Hauteur du coussin où l'animal se couche, pour un panier à l'échelle 1. */
export const BED_TOP = 0.112;

const lathe = (points, segments) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

/** Le bord descend devant (+z), en douceur. */
function dipFront(geo) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const front = Math.max(0, p.getZ(i) / Math.max(0.01, Math.hypot(p.getX(i), p.getZ(i)))) ** 3;
    p.setY(i, p.getY(i) * (1 - DIP * front));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Des paniers garnis : list = [{ at: [x, y, z], rot, scale, color }]. Deux appels de dessin en tout. */
export function petBeds(parent, list) {
  const wicker = new PaintedSet();
  const pads = new PaintedSet();
  for (const { at, rot = 0, scale = 1, color = CUSHIONS.linen } of list) {
    const size = [scale * LONG, scale, scale];
    const rim = dipFront(lathe(RIM, 28));
    const uv = rim.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 3);
    wicker.add(rim, WICKER, at, [0, rot, 0], size);
    wicker.add(new THREE.CylinderGeometry(0.335, 0.335, 0.03, 20), WICKER, [at[0], at[1] + 0.02, at[2]], [0, rot, 0], size);
    const pad = lathe(PAD, 28);
    const puv = pad.attributes.uv;
    for (let i = 0; i < puv.count; i++) puv.setXY(i, puv.getX(i) * 6, puv.getY(i) * 2);
    pads.add(pad, color, at, [0, rot, 0], size);
  }
  const rims = wicker.build({ map: wickerTexture(), roughness: 0.85, side: THREE.DoubleSide });
  const cushions = pads.build({ map: fabricTexture(), roughness: 1, side: THREE.DoubleSide });
  parent.add(rims, cushions);
  return { rims, cushions };
}

/** Une balle à deux tons. */
function ball(set, r, [a, b], [x, y, z]) {
  set.add(new THREE.SphereGeometry(r, 14, 10), a, [x, y + r, z]);
  set.add(new THREE.TorusGeometry(r * 0.98, r * 0.12, 6, 18), b, [x, y + r, z], [0.6, 0.4, 0]);
}

/** Un os à mâcher. */
function bone(set, [x, y, z], rot) {
  const c = 0xe6dcc4;
  set.tube(0.018, 0.13, c, [x, y + 0.022, z], [Math.PI / 2, 0, rot]);
  for (const s of [-1, 1]) {
    for (const o of [-1, 1]) {
      const dx = -Math.sin(rot) * s * 0.07 + Math.cos(rot) * o * 0.018;
      const dz = Math.cos(rot) * s * 0.07 + Math.sin(rot) * o * 0.018;
      set.add(new THREE.SphereGeometry(0.024, 10, 8), c, [x + dx, y + 0.024, z + dz]);
    }
  }
}

/** Un bac de bois plein de jouets. */
export function toyCrate(set, [x, y, z], rot = 0) {
  const wood = [0xa47a4c, 0x94693f];
  const at = (dx, dz) => [x + dx * Math.cos(rot) + dz * Math.sin(rot), z - dx * Math.sin(rot) + dz * Math.cos(rot)];
  for (const [dx, dz, w, d] of [[0, 0.19, 0.6, 0.02], [0, -0.19, 0.6, 0.02], [0.29, 0, 0.02, 0.38], [-0.29, 0, 0.02, 0.38]]) {
    const [px, pz] = at(dx, dz);
    for (const [k, h] of [0.07, 0.19].entries()) set.box([w, 0.1, d], wood[k], [px, y + h, pz], [0, rot, 0]);
  }
  set.box([0.58, 0.02, 0.38], 0x5a3f28, [x, y + 0.03, z], [0, rot, 0]);
  const toys = [[-0.17, 0.06, 0.09, [0xb5523f, 0xe8dcc4]], [0.02, -0.06, 0.1, [0x4f7f8c, 0xe8dcc4]], [0.17, 0.07, 0.075, [0xc99a3f, 0x7a4a2c]], [-0.12, -0.1, 0.065, [0x6f8f5c, 0xe8dcc4]]];
  for (const [dx, dz, r, c] of toys) {
    const [px, pz] = at(dx, dz);
    ball(set, r, c, [px, y + 0.13, pz]);
  }
}

/** Jouets qui traînent : une balle, un os, une corde à nœuds. */
export function looseToys(set, [x, y, z]) {
  ball(set, 0.055, [0xb5523f, 0xe8dcc4], [x, y, z]);
  bone(set, [x + 0.42, y, z + 0.2], 0.7);
  set.add(new THREE.TorusGeometry(0.1, 0.017, 6, 16, 4.4), 0xd9cdb0, [x - 0.35, y + 0.02, z + 0.28], [Math.PI / 2, 0, 0.5]);
  for (const s of [-1, 1]) set.add(new THREE.SphereGeometry(0.03, 8, 6), 0x4f7f8c, [x - 0.35 + s * 0.08, y + 0.028, z + 0.2]);
}

/** Deux gamelles d'inox dans leur support de bois, croquettes et eau. */
export function feeder(set, [x, y, z], rot = 0) {
  set.box([0.66, 0.11, 0.3], 0x9a7046, [x, y + 0.055, z], [0, rot, 0]);
  for (const [s, c] of [[-1, 0x7a5230], [1, 0x9cc6d8]]) {
    const px = x + s * 0.16 * Math.cos(rot);
    const pz = z - s * 0.16 * Math.sin(rot);
    set.add(new THREE.TorusGeometry(0.105, 0.014, 6, 20), 0xc6cbce, [px, y + 0.115, pz], [Math.PI / 2, 0, 0]);
    set.add(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 18), c, [px, y + 0.112, pz]);
  }
}

/** Bac à litière et sa pelle. */
export function litterTray(set, [x, y, z], rot = 0) {
  set.add(new THREE.CylinderGeometry(0.36, 0.31, 0.13, 4, 1, true), 0x6f8794, [x, y + 0.065, z], [0, rot + Math.PI / 4, 0], [1.1, 1, 0.8]);
  set.add(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 4), 0xd8d2c4, [x, y + 0.05, z], [0, rot + Math.PI / 4, 0], [1.1, 1, 0.8]);
  set.box([0.05, 0.02, 0.24], 0x4a5a64, [x + 0.16, y + 0.12, z], [0.4, rot, 0]);
}

/** Niche d'intérieur en bois, son toit à deux pans, un coussin au fond ; l'ouverture regarde +z. */
export function kennelHouse(set, [x, y, z], rot = 0, color = 0xb88a58) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (dx, dy, dz) => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
  const dark = 0x6d4a2c;
  for (const sx of [-1, 1]) {
    set.box([0.03, 0.5, 0.78], color, at(sx * 0.4, 0.25, 0), [0, rot, 0]);
    set.box([0.19, 0.52, 0.03], color, at(sx * 0.31, 0.26, 0.38), [0, rot, 0]);
    set.add(new THREE.BoxGeometry(0.56, 0.035, 0.92), dark, at(sx * 0.225, 0.68, 0.01), [0, rot, -sx * 0.62]);
  }
  set.box([0.8, 0.5, 0.03], color, at(0, 0.25, -0.38), [0, rot, 0]);
  set.box([0.8, 0.03, 0.78], dark, at(0, 0.03, 0), [0, rot, 0]);
  const gable = new THREE.Shape();
  gable.moveTo(-0.41, 0);
  gable.lineTo(0.41, 0);
  gable.lineTo(0, 0.31);
  for (const dz of [0.365, -0.395]) set.add(new THREE.ExtrudeGeometry(gable, { depth: 0.03, bevelEnabled: false }), color, at(0, 0.5, dz), [0, rot, 0]);
  set.box([0.44, 0.03, 0.035], color, at(0, 0.5, 0.38), [0, rot, 0]);
  set.add(new THREE.SphereGeometry(0.3, 16, 8), CUSHIONS.slate, at(0, 0.07, 0.04), [0, rot, 0], [1.1, 0.3, 1.1]);
}

/** Patères et laisses au mur (repère du mur : u le long, y, la pièce vers +z). */
export function leashRack(set, u, y) {
  set.box([1.3, 0.12, 0.03], 0x7a5636, [u, y, 0.05]);
  const straps = [0x9a4a3a, 0x3f6070, 0x7d8a5a, 0xb08a42];
  straps.forEach((c, k) => {
    const x = u - 0.48 + k * 0.32;
    set.tube(0.012, 0.09, 0x3a3634, [x, y, 0.1], [Math.PI / 2, 0, 0], 6);
    set.add(new THREE.TorusGeometry(0.1, 0.012, 5, 20), c, [x, y - 0.25, 0.09], [0, 0.15, 0], [0.55, 2.5, 1]);
    if (k % 2) set.add(new THREE.TorusGeometry(0.075, 0.018, 6, 18), straps[(k + 1) % 4], [x + 0.02, y - 0.09, 0.11], [0.1, 0, 0]);
  });
}

/** Le parcours du chat au mur : trois planches garnies de moquette, un pont, un hublot. */
export function catShelves(set, u, y) {
  for (const [dx, dy, w] of [[0, 0, 0.6], [0.72, 0.32, 0.5], [1.4, 0.05, 0.55]]) {
    set.box([w, 0.035, 0.28], 0x9a7046, [u + dx, y + dy, 0.15]);
    set.box([w - 0.05, 0.02, 0.24], 0xc9bca4, [u + dx, y + dy + 0.027, 0.15]);
    for (const s of [-1, 1]) set.box([0.02, 0.14, 0.2], 0x3f3a36, [u + dx + s * (w / 2 - 0.08), y + dy - 0.08, 0.11], [0, 0, 0]);
  }
  set.add(new THREE.TorusGeometry(0.19, 0.03, 8, 28), 0x9a7046, [u + 1.42, y + 0.27, 0.16]);
}

/** Un sac plein : ventru au milieu, pincé et plat en haut. */
export function sack(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d, 5, 8, 3).translate(0, h / 2, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / h;
    const u = Math.abs(p.getX(i)) / (w / 2);
    const belly = v > 0.86 ? 0.16 : Math.min(1, 0.3 + (0.9 - v) * 4) * (1 - 0.3 * u * u);
    p.setZ(i, p.getZ(i) * (belly + (v < 0.05 ? -0.12 : 0)));
    p.setX(i, p.getX(i) * (0.94 + 0.06 * Math.sin(v * Math.PI)));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sacs de croquettes debout contre un mur, le haut roulé. */
export function foodSacks(set, [x, y, z], rot = 0) {
  const sacks = [[0, 0, 0.7, 0xb59468], [0.42, 0.04, 0.58, 0x66808c], [0.2, 0.26, 0.46, 0x94685a]];
  for (const [dx, dz, h, c] of sacks) {
    const px = x + dx * Math.cos(rot) + dz * Math.sin(rot);
    const pz = z - dx * Math.sin(rot) + dz * Math.cos(rot);
    set.add(sack(0.38, h, 0.2), c, [px, y, pz], [0, rot, 0]);
    set.box([0.22, h * 0.34, 0.02], 0xeee6d4, [px + 0.1 * Math.sin(rot), y + h * 0.45, pz + 0.1 * Math.cos(rot)], [0, rot, 0]);
    set.add(new THREE.SphereGeometry(0.055, 12, 8), c, [px + 0.112 * Math.sin(rot), y + h * 0.47, pz + 0.112 * Math.cos(rot)], [0, rot, 0], [1, 1, 0.12]);
  }
}

/** Tapis rond tressé : un fond de lin, deux fines bordures. */
export function roundRug(set, [x, y, z], r = 1.1) {
  const bands = [[0.3, 0xb7a68c], [0.34, 0x8a7560], [0.62, 0xc2b299], [0.66, 0x8a7560], [0.86, 0xb7a68c], [0.94, 0x7d8480], [1, 0xc2b299]];
  bands.forEach(([edge, c], k) => {
    const [a, b] = [k ? r * bands[k - 1][0] : 0, r * edge];
    set.add(new THREE.RingGeometry(Math.max(0.001, a), b, 44, 1, 0, TAU), c, [x, y + 0.012, z], [-Math.PI / 2, 0, 0]);
  });
}
