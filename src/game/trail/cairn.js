// Le cairn des sentiers : un tas de pierres plates monté à la main, étage par étage, une pierre dressée au sommet. Une
// quarantaine de pierres du pays, un seul appel de dessin ; des fleurs poussent au pied.

import * as THREE from 'three';

import { seeded } from '../../sim/rng.js';
import { boulders } from '../models/boulders.js';

const TURN = Math.PI * 2;
/** Les étages : rayon (m), pierres sur le tour, taille d'une pierre (m), hauteur de son milieu (m). */
const COURSES = [
  { r: 1.12, count: 10, s: 0.56, y: 0.1 }, { r: 0.94, count: 9, s: 0.52, y: 0.36 }, { r: 0.76, count: 8, s: 0.47, y: 0.62 }, { r: 0.58, count: 6, s: 0.43, y: 0.87 },
  { r: 0.41, count: 5, s: 0.38, y: 1.1 }, { r: 0.25, count: 3, s: 0.34, y: 1.31 },
];
const HEART = 0.92; // (part du rayon de l'étage : la grosse pierre du milieu)
const FLAT = 0.52;
const CROWN = [{ y: 1.52, s: 0.36, flat: 0.6 }, { y: 1.8, s: 0.24, flat: 1.5 }];
const LOOSE = { count: 7, r: [1.5, 2.3], s: [0.16, 0.32] }; // (celles qui ont roulé)
const FLOWERS = { count: 16, r: [1.25, 2.1], s: [0.55, 0.95] };

/** Des places au hasard autour de (x, z), entre deux rayons. */
function around({ x, z, ground, rng }, { count, r: [near, far], s: [small, big] }) {
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + rng() * 0.8) / count) * TURN;
    const r = near + (far - near) * rng();
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    return { x: px, y: ground(px, pz), z: pz, s: small + (big - small) * rng(), r: rng() * TURN };
  });
}

/** Le cairn posé en (x, z) : { group, flowers (à planter : grove.js) }. stone : { color, moss }, la pierre du pays. */
export function cairn({ x, z }, { ground, stone }) {
  const rng = seeded(`cairn:${Math.round(x)}:${Math.round(z)}`);
  const floor = ground(x, z);
  const stones = COURSES.flatMap(({ r, count, s, y }) => {
    const start = rng() * TURN;
    const ring = Array.from({ length: count }, (_, i) => {
      const a = start + ((i + (rng() - 0.5) * 0.3) / count) * TURN;
      return { x: x + Math.cos(a) * r, y: floor + y + (rng() - 0.5) * 0.05, z: z + Math.sin(a) * r, s: s * (0.9 + rng() * 0.25), flat: FLAT, r: -a };
    });
    return [...ring, { x, y: floor + y, z, s: r * HEART + 0.12, flat: FLAT * 0.6, r: start }];
  });
  const crown = CROWN.map((c) => ({ x: x + (rng() - 0.5) * 0.06, y: floor + c.y, z, s: c.s, flat: c.flat, r: rng() * TURN }));
  const loose = around({ x, z, ground, rng }, LOOSE).map((p) => ({ ...p, y: p.y + p.s * 0.1 }));
  const look = { color: new THREE.Color(stone.color), moss: new THREE.Color(stone.moss), detail: 2, shapes: 2, grain: 2.6 };
  return { group: boulders([...stones, ...crown, ...loose], look), flowers: around({ x, z, ground, rng }, FLOWERS) };
}
