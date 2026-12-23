// Jouets de l'enclos des lapins : roue d'exercice, tunnel, balle, plateforme et foin, en bois, osier et corde. La pièce
// animée (userData.part) reste à part ; ses couleurs sont unies (les photos sont posées dans le repère du monde).

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { beam, hay, hayPatch, plain, rod, wood, WOOD } from './propKit.js';
import { MeshBatch } from './shapes.js';

const WICKER = 0xa07d50;
const ROPE = 0xb7a47e;

/** Grande roue d'exercice en bois sur son support. */
function wheel(b, part) {
  const frame = wood(WOOD.dark, { rotate: true });
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) rod(b, frame, [s * 0.25, 0.03, z * 0.24], [s * 0.25, 0.44, 0], 0.022, 7);
    b.add(beam(0.06, 0.05, 0.6), frame, [s * 0.25, 0.025, 0]);
  }
  b.add(beam(0.56, 0.04, 0.06), frame, [0, 0.025, -0.24]);
  b.add(beam(0.56, 0.04, 0.06), frame, [0, 0.025, 0.24]);
  part.position.y = 0.42;
  const p = new MeshBatch();
  const rim = plain(0x8a6a47, 0.75);
  const slat = plain(0xb39468, 0.8);
  for (const s of [-1, 1]) {
    p.add(new THREE.TorusGeometry(0.38, 0.022, 7, 28), rim, [s * 0.17, 0, 0], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 3; i++) p.add(beam(0.02, 0.74, 0.035, 0.005), rim, [s * 0.17, 0, 0], [(i * Math.PI) / 3, 0, 0]);
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    p.add(beam(0.36, 0.012, 0.085, 0.004), slat, [0, Math.sin(a) * 0.372, Math.cos(a) * 0.372], [-a - Math.PI / 2, 0, 0]);
  }
  p.build(part);
}

/** Tunnel d'osier tressé : des brins en long passés dans des cerceaux. */
function tunnel(b) {
  const weave = plain(WICKER, 0.9);
  const dark = plain(0x7a5b38, 0.9);
  b.add(new THREE.CylinderGeometry(0.19, 0.19, 1.16, 18, 1, true), plain(0x6f5535, 1, { side: THREE.DoubleSide }), [0, 0.2, 0], [0, 0, Math.PI / 2]);
  const hoops = gfx.quality === 'high' ? 15 : 7;
  for (let i = 0; i < hoops; i++) b.add(new THREE.TorusGeometry(0.2, 0.017, 4, 16), i % 2 ? weave : dark, [-0.56 + (i * 1.12) / (hoops - 1), 0.2, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    rod(b, i % 2 ? dark : weave, [-0.6, 0.2 + Math.sin(a) * 0.207, Math.cos(a) * 0.207], [0.6, 0.2 + Math.sin(a) * 0.207, Math.cos(a) * 0.207], 0.012, 4);
  }
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.2, 0.028, 7, 20), weave, [s * 0.6, 0.2, 0], [0, Math.PI / 2, 0]);
}

/** Balle en osier : six cerceaux croisés. */
function ball(part) {
  part.position.y = 0.11;
  const p = new MeshBatch();
  const weave = plain(WICKER, 0.9);
  p.add(new THREE.SphereGeometry(0.094, 12, 8), plain(0x5f4830, 1));
  for (let i = 0; i < 6; i++) p.add(new THREE.TorusGeometry(0.1, 0.011, 5, 18), weave, [0, 0, 0], [i * 1.05, i * 1.9, 0]);
  p.build(part);
}

/** Cabane-plateforme en planches, son entrée ronde et sa rampe à barreaux. */
function platform(b) {
  const plank = wood(WOOD.light, { rotate: true, scale: 0.6 });
  const trim = wood(WOOD.dark);
  b.add(beam(0.58, 0.32, 0.48), plank, [0, 0.16, 0]);
  b.add(beam(0.7, 0.035, 0.6), trim, [0, 0.335, 0]);
  b.add(beam(0.38, 0.022, 0.26), trim, [-0.46, 0.16, 0], [0, 0, 0.72]);
  for (let i = 0; i < 4; i++) b.add(beam(0.02, 0.014, 0.26, 0.003), plank, [-0.58 + i * 0.075, 0.072 + i * 0.067, 0], [0, 0, 0.72]);
  b.add(new THREE.CircleGeometry(0.115, 18), plain(0x17110c, 1), [0, 0.15, 0.2425]);
  b.add(new THREE.TorusGeometry(0.12, 0.014, 6, 20), trim, [0, 0.15, 0.243]);
}

/** Jouet id de l'enclos (HUTCH_TOYS, src/sim/activities.js). userData.part : la pièce animée, ou null. */
export function hutchToy(id) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const part = id === 'wheel' || id === 'ball' ? new THREE.Group() : null;
  if (part) g.add(part);
  switch (id) {
    case 'wheel': wheel(b, part); break;
    case 'tunnel': tunnel(b); break;
    case 'ball': ball(part); break;
    case 'platform': platform(b); break;
    default: { // foin, sous son petit râtelier
      b.add(hayPatch(0.62, 0.5, 0.2, 3), hay());
      const bar = wood(WOOD.mid);
      for (const s of [-1, 1]) rod(b, bar, [s * 0.26, 0, -0.2], [s * 0.26, 0.36, -0.2], 0.018);
      rod(b, plain(ROPE, 0.9), [-0.28, 0.33, -0.2], [0.28, 0.33, -0.2], 0.014);
    }
  }
  b.build(g);
  g.userData.part = part;
  return g;
}
