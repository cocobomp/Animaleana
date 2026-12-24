// ✨ Les lumières de Noël, dans un lot de pièces peintes (TownBatch : gloss, le verni ; glass, les ampoules).

import * as THREE from 'three';

const STAR_GOLD = 0xe2b64f;

export const bulb = (b, x, y, z, r = 0.05) => b.put('glass', new THREE.SphereGeometry(r, 6, 5), 0, [x, y, z]);

/** Une étoile à cinq branches, lumineuse le soir. */
export function star(b, x, y, z, r = 0.34) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 ? r * 0.44 : r;
    return new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k);
  });
  b.put('gloss', new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.05, bevelEnabled: false }), STAR_GOLD, [x, y, z - 0.025]);
  bulb(b, x, y, z + 0.05, 0.09);
  bulb(b, x, y, z - 0.05, 0.09);
}
