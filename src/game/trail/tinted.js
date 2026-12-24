// Des formes d'une seule couleur chacune, réunies dans une même matière (couleurs des sommets) : un seul appel de dessin
// pour tous les petits objets d'une balade.

import * as THREE from 'three';

/** Donne à geo la couleur color (hex), ou celle que rend color(x, y, z) pour chaque sommet. */
export function tinted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const { position } = g.attributes;
  const values = new Float32Array(position.count * 3);
  const c = new THREE.Color(typeof color === 'function' ? 0 : color);
  for (let i = 0; i < position.count; i++) {
    if (typeof color === 'function') c.set(color(position.getX(i), position.getY(i), position.getZ(i)));
    values.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return g;
}
