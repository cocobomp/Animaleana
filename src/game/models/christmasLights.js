// ✨ Les lumières de Noël, dans un lot de pièces peintes (TownBatch : gloss, le verni ; glass, les ampoules).

import * as THREE from 'three';

const STAR = { color: 0xe8b94a, points: 5, inner: 0.42, thick: 0.3, heart: 0.16 }; // (parts du rayon)

export const bulb = (b, x, y, z, r = 0.05) => b.put('glass', new THREE.SphereGeometry(r, 6, 5), 0, [x, y, z]);

/** Une étoile à facettes : des deux côtés, son cœur est plus épais que ses pointes. */
function facets(r) {
  const corner = (i) => {
    const a = (i / (STAR.points * 2)) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 ? r * STAR.inner : r;
    return [Math.cos(a) * k, Math.sin(a) * k, 0];
  };
  const spots = Array.from({ length: STAR.points * 2 }, (_, i) => i).flatMap((i) => [
    [0, 0, r * STAR.thick], corner(i), corner(i + 1),
    [0, 0, -r * STAR.thick], corner(i + 1), corner(i),
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(spots.length * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

/** Une étoile à cinq branches, lumineuse le soir. */
export function star(b, x, y, z, r = 0.34) {
  b.put('gloss', facets(r), STAR.color, [x, y, z]);
  for (const side of [-1, 1]) bulb(b, x, y, z + side * r * STAR.thick, r * STAR.heart);
}
