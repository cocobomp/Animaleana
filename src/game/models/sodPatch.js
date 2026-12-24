// Une motte de pré : un carré de brins, que nearGrass.js répète devant la caméra (tourné, chaque brin changé de taille et de
// vert selon sa place : on ne voit pas la répétition). Les brins poussent en touffes et sont rangés de façon que les
// premiers couvrent déjà tout le carré : n'en dessiner qu'une part éclaircit le pré sans y faire de trous.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const SEED = 90210;
// Suite de points bien répartis (Roberts, R2) : chaque nouveau brin tombe dans le plus grand vide.
const STEP_X = 0.7548776662;
const STEP_Z = 0.569840291;
// Touffes par mètre carré, part du chemin que ses brins font vers leur cœur, hauteurs d'une touffe à l'autre.
const CLUMP = { perM2: 15, pull: 0.55, tall: [0.6, 1.45] };
// Hauteur (m) des brins : du ras aux plus hauts ; part et hauteur des tiges qui dépassent.
const BLADE = { low: 0.05, high: 0.155, stalks: 0.05, stalk: [0.17, 0.26] };
const HALF_WIDTH = [0.0032, 0.0052]; // (m, au pied)
const LEAN = [0.25, 0.95]; // (part de la hauteur : penché, d'un brin à l'autre)
const FACING = 0.5; // (de combien la face d'un brin tourne sa lumière : ils n'ont pas tous la même clarté)

const between = ([a, b], k) => a + (b - a) * k;
/** Le plus court chemin de a à b dans un carré de côté 1 qui se répète. */
const wrapped = (from, to) => to - from - Math.round(to - from);

/** Le cœur de touffe le plus proche de (u, v), dans le carré qui se répète. */
function nearestClump(clumps, u, v) {
  let best = null;
  let near = Infinity;
  for (const c of clumps) {
    const d = Math.hypot(wrapped(u, c.u), wrapped(v, c.v));
    if (d < near) [near, best] = [d, c];
  }
  return best;
}

/** Ajoute un brin : sa ligne (pied, coude s'il est courbé, pointe), sa demi-largeur de chaque côté, sa place, son sort. */
function addBlade(parts, { seat, dir, height, lean, half, own }, isPlain) {
  const [dx, dz] = dir;
  const first = parts.seat.length / 2;
  const vertex = (up, out, side) => {
    parts.pos.push(dx * lean * out, height * up, dz * lean * out);
    parts.side.push(-dz * half * side, dx * half * side);
    parts.nor.push(-dx * FACING, 1, -dz * FACING);
    parts.seat.push(...seat);
    parts.own.push(...own, up);
  };
  vertex(0, 0, 1);
  vertex(0, 0, -1);
  if (isPlain) {
    vertex(1, 1, 0);
    parts.idx.push(first, first + 1, first + 2);
    return;
  }
  vertex(0.62, 0.36, 0.78);
  vertex(0.62, 0.36, -0.78);
  vertex(1, 1, 0);
  parts.idx.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 4);
}

/**
 * La motte : blades brins sur un carré de side m, larges de wide fois la normale ; isPlain : un triangle par brin, sinon trois,
 * courbés. Attributs : position (la ligne du brin, depuis son pied), blade (sa demi-largeur), seat (son pied dans le
 * carré, centré), own (deux hasards : le vert, la taille ; puis de 0 au pied à 1 à la pointe). userData.perBlade : indices
 * par brin.
 */
export function sodPatch({ blades, side, wide = 1, isPlain = false }) {
  const rng = mulberry32(SEED);
  const clumps = Array.from({ length: Math.round(CLUMP.perM2 * side * side) }, () => ({ u: rng(), v: rng(), tall: between(CLUMP.tall, rng()), hue: rng() }));
  const parts = { pos: [], side: [], nor: [], seat: [], own: [], idx: [] };
  for (let i = 0; i < blades; i++) {
    const [u, v] = [(0.5 + i * STEP_X) % 1, (0.5 + i * STEP_Z) % 1];
    const c = nearestClump(clumps, u, v);
    const [toU, toV] = [wrapped(u, c.u), wrapped(v, c.v)];
    const pull = CLUMP.pull * rng();
    // (les brins s'ouvrent autour du cœur de leur touffe)
    const turn = Math.atan2(-toV, -toU) + (rng() - 0.5) * 3.4;
    const isStalk = rng() < BLADE.stalks;
    const height = isStalk ? between(BLADE.stalk, rng()) : (BLADE.low + rng() ** 1.6 * (BLADE.high - BLADE.low)) * c.tall;
    addBlade(parts, {
      seat: [(((u + toU * pull) % 1 + 1) % 1 - 0.5) * side, (((v + toV * pull) % 1 + 1) % 1 - 0.5) * side],
      dir: [Math.cos(turn), Math.sin(turn)],
      height,
      lean: height * between(LEAN, rng()) * (isStalk ? 0.6 : 1),
      half: between(HALF_WIDTH, rng()) * wide * (isStalk ? 0.6 : 1),
      own: [Math.min(0.999, c.hue * 0.5 + rng() * 0.5), rng()],
    }, isPlain);
  }
  const geo = new THREE.InstancedBufferGeometry();
  const add = (name, list, size) => geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  add('position', parts.pos, 3);
  add('normal', parts.nor, 3);
  add('blade', parts.side, 2);
  add('seat', parts.seat, 2);
  add('own', parts.own, 3);
  geo.setIndex(parts.idx);
  geo.userData.perBlade = isPlain ? 3 : 9;
  return geo;
}
