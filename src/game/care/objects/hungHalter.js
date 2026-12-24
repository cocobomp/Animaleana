// Un licol pendu à son crochet, sa longe en grandes boucles dessous : le vrai licol de la sellerie (tackModels.js).

import * as THREE from 'three';

import { halterOnHook } from '../../models/stableTack.js';
import { bakeMeshes } from '../../models/tackModels.js';
import { rng } from '../textures.js';
import { assembled } from './assembled.js';
import { forgedIron, hook } from './wallNail.js';

const STRAPS = [0x2f5a86, 0x8f3338, 0x3f6f4a, 0x7a4a24];
const HUNG = { y: 0.56, z: 0.055, scale: 0.98 };

export function hungHalter(keep, seed = 1) {
  const g = assembled(keep, (b) => hook(b, forgedIron(keep), [0, HUNG.y + 0.02]));
  const halter = halterOnHook(STRAPS[Math.floor(rng(seed)() * STRAPS.length)]);
  halter.position.set(0, HUNG.y, HUNG.z);
  halter.scale.setScalar(HUNG.scale);
  const worn = new THREE.Group();
  worn.add(halter);
  bakeMeshes(worn);
  worn.traverse((o) => {
    if (o.isMesh) keep(o.geometry);
  });
  g.add(worn);
  return g;
}
