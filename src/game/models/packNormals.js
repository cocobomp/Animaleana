// Des normales plus légères pour les murs et les toits, fusionnés une fois pour toutes : quatre octets par sommet au lieu
// de douze (exactes pour un mur droit, à un quart de degré près pour le reste). À appeler en dernier : une géométrie ainsi
// serrée ne se fusionne plus avec les autres.

import * as THREE from 'three';

const TOP = 127;

/** Les trois composantes de normal (de −1 à 1) en octets signés, calées sur quatre. */
function packed(normal) {
  const data = new Int8Array(normal.count * 4);
  for (let i = 0; i < normal.count; i++) {
    data[i * 4] = Math.round(normal.getX(i) * TOP);
    data[i * 4 + 1] = Math.round(normal.getY(i) * TOP);
    data[i * 4 + 2] = Math.round(normal.getZ(i) * TOP);
  }
  return new THREE.BufferAttribute(data, 4, true);
}

/** Serre les normales de tous les maillages fixes sous root. */
export function packNormals(root) {
  root.traverse((o) => {
    const { normal } = o.geometry?.attributes ?? {};
    if (o.isMesh && !o.isSkinnedMesh && normal?.array instanceof Float32Array) o.geometry.setAttribute('normal', packed(normal));
  });
}
