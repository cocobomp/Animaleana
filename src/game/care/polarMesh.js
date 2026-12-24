// Un relief sculpté dans un contour (la sole d'un sabot, un onglon) : des anneaux, du milieu au bord, puis le flanc.

import * as THREE from 'three';

/**
 * around : points par anneau ; rings : la part du contour de chaque anneau (croissante, jusqu'à 1) ;
 * outline(angle) → { x, z } ; surface(x, z, k) → { y, color } ; skirt : le flanc, du haut vers le bas, chaque rang :
 * (point du contour, angle) → { x, y, z, color }. center : le milieu des anneaux. uv : à plat (uvScale par mètre).
 */
export function polarMesh({ around, rings, outline, surface, skirt = [], center = { x: 0, z: 0 }, uvScale = 1 }) {
  const [pos, color, uv] = [[], [], []];
  const put = (x, z, { y, color: c }) => {
    pos.push(x, y, z);
    color.push(c.r, c.g, c.b);
    uv.push(x * uvScale, (z + y) * uvScale);
  };
  put(center.x, center.z, surface(center.x, center.z, 0));
  const edges = Array.from({ length: around }, (_, i) => outline((i / around) * Math.PI * 2));
  for (const k of rings) {
    for (const edge of edges) {
      const [x, z] = [center.x + (edge.x - center.x) * k, center.z + (edge.z - center.z) * k];
      put(x, z, surface(x, z, k));
    }
  }
  for (const row of skirt) {
    edges.forEach((edge, i) => {
      const p = row(edge, (i / around) * Math.PI * 2);
      put(p.x, p.z, p);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(ringFaces(around, rings.length + skirt.length));
  geo.computeVertexNormals();
  return geo;
}

function ringFaces(around, rows) {
  const index = [];
  for (let i = 0; i < around; i++) {
    const next = (i + 1) % around;
    index.push(0, 1 + next, 1 + i);
    for (let j = 0; j < rows - 1; j++) {
      const [a, b] = [1 + j * around, 1 + (j + 1) * around];
      index.push(a + i, a + next, b + i, a + next, b + next, b + i);
    }
  }
  return index;
}

/** La même forme vue dans un miroir (z → -z). */
export function mirrored(geo) {
  const out = geo.clone();
  out.scale(1, 1, -1);
  const { array } = out.index;
  for (let i = 0; i < array.length; i += 3) [array[i + 1], array[i + 2]] = [array[i + 2], array[i + 1]];
  out.computeVertexNormals();
  return out;
}
