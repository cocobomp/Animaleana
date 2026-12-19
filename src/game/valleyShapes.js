// Deux formes de la vallée (src/game/valleyModels.js) : un bloc de pierre irrégulier et un toit à deux pans plein.

import * as THREE from 'three';

import { mulberry32 } from '../sim/rng.js';

const ROUGHNESS = 0.14; // part de la taille dont un sommet peut bouger

/** Un bloc de pierre taillé à la main : une boîte dont les sommets ont un peu bougé (seed : toujours le même bloc). */
export function stoneBlock(w, h, d, seed) {
  const geo = new THREE.BoxGeometry(w, h, d, 2, 3, 1);
  const rng = mulberry32(seed * 7919 + 11);
  const moved = new Map(); // (les faces ont leurs propres sommets : un même coin bouge pareil partout)
  const { position } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!moved.has(key)) moved.set(key, [w, h * 0.5, d].map((size) => (rng() - 0.5) * Math.min(size, 1) * ROUGHNESS));
    const [dx, dy, dz] = moved.get(key);
    position.setXYZ(i, position.getX(i) + dx, position.getY(i) + dy, position.getZ(i) + dz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Un toit à deux pans (faîte selon x), sa base en y = 0. */
export function gable(w, d, h) {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}
