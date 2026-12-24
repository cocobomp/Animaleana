// Un tube courbe qui s'amincit : une tige, une dent de fourche, une patte de crabe, l'anse d'une amphore.

import * as THREE from 'three';

/** points : [[x, y, z], …] ; radius(k) : le rayon (m), de 0 (le début) à 1 (la fin). */
export function tendril(points, radius, { segs = 10, sides = 6 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, segs, 1, sides, false);
  const { position, normal } = geo.attributes;
  const at = new THREE.Vector3();
  for (let j = 0; j <= segs; j++) {
    curve.getPointAt(j / segs, at);
    const r = radius(j / segs);
    for (let i = 0; i <= sides; i++) {
      const k = j * (sides + 1) + i;
      position.setXYZ(k, at.x + normal.getX(k) * r, at.y + normal.getY(k) * r, at.z + normal.getZ(k) * r);
    }
  }
  return geo;
}

/** Un rayon qui passe de a à b le long du tube. */
export const taper = (a, b) => (k) => a + (b - a) * k;
