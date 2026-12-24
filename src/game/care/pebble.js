// Une forme pleine, plate et arrondie (le dos d'une brosse, une éponge, une étrille) : des anneaux au contour en
// « rectangle rond », du dessous (y le plus bas) au dessus.

import * as THREE from 'three';

const signed = (c, p) => Math.sign(c) * Math.abs(c) ** p;

/**
 * rx, rz : demi-largeurs (m) ; square : 2 = ovale, 6 = presque un rectangle ; rings : [[part de la largeur, hauteur (m)], …]
 * de bas en haut ; tile : taille (m) d'une répétition de la texture ; dent(x, y, z) : un petit relief, le long du rayon (m).
 */
export function pebble({ rx, rz, square = 3, rings, segs = 40, tile = 0.1, dent = null }) {
  const pos = [];
  const uv = [];
  const index = [];
  const last = rings.length - 1;
  rings.forEach(([k, y], j) => {
    for (let i = 0; i <= segs; i++) {
      const a = ((i % segs) / segs) * Math.PI * 2;
      const [cx, cz] = [signed(Math.cos(a), 2 / square), signed(Math.sin(a), 2 / square)];
      const [x, z] = [cx * rx * k, cz * rz * k];
      const push = dent && j > 0 && j < last ? dent(x, y, z) / Math.max(1e-6, Math.hypot(x, z)) : 0;
      pos.push(x * (1 + push), y, z * (1 + push));
      // (les flancs prennent la hauteur en plus : la texture n'y est pas étirée)
      uv.push((x + cx * y) / tile, (z + cz * y) / tile);
    }
  });
  const row = segs + 1;
  for (let j = 0; j < last; j++) {
    for (let i = 0; i < segs; i++) {
      const [a, b, c, d] = [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  for (const [j, up] of [[0, false], [last, true]]) {
    const middle = pos.length / 3;
    pos.push(0, rings[j][1], 0);
    uv.push(0, 0);
    for (let i = 0; i < segs; i++) index.push(middle, ...(up ? [j * row + i + 1, j * row + i] : [j * row + i, j * row + i + 1]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return closeSeam(geo, rings.length, segs);
}

/** Le premier et le dernier point d'un anneau sont au même endroit : la même normale, sinon la couture se voit. */
function closeSeam(geo, rings, segs) {
  const n = geo.attributes.normal;
  const sum = new THREE.Vector3();
  for (let j = 0; j < rings; j++) {
    const [a, b] = [j * (segs + 1), j * (segs + 1) + segs];
    sum.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    for (const i of [a, b]) n.setXYZ(i, sum.x, sum.y, sum.z);
  }
  return geo;
}
