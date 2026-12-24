// Le clou ou le crochet de fer forgé où pend un objet, contre le mur (le mur en z = 0, nous en +z).

import * as THREE from 'three';

import { tendril } from './tendril.js';

export const forgedIron = (keep) => keep(new THREE.MeshStandardMaterial({ color: 0x3a3937, roughness: 0.62, metalness: 0.55 }));

/** Un clou à tête carrée, qui sort de out (m). */
export function nail(b, iron, [x, y], out = 0.02) {
  b.add(new THREE.CylinderGeometry(0.0028, 0.0024, out, 6), iron, [x, y, out / 2], [Math.PI / 2, 0, 0]);
  b.add(new THREE.CylinderGeometry(0.0072, 0.0058, 0.005, 4), iron, [x, y, out], [Math.PI / 2, 0.7, 0]);
}

/** Un crochet et sa platine. */
export function hook(b, iron, [x, y], out = 0.06) {
  b.add(new THREE.BoxGeometry(0.026, 0.07, 0.005), iron, [x, y, 0.0025]);
  b.add(tendril([[x, y + 0.012, 0.004], [x, y + 0.004, out * 0.6], [x, y + 0.004, out * 0.9], [x, y + 0.026, out]], () => 0.0046, { segs: 10, sides: 7 }), iron);
}
