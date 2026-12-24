// Une coquille enroulée (un escargot, un bulot) : un tube qui grossit en tournant autour de son axe.

import * as THREE from 'three';

/**
 * turns : ses tours ; growth : combien elle grossit à chaque tour ; radius : celui du dernier tour, axe compris (m) ;
 * tube : l'épaisseur du tube (part du rayon) ; spire : de combien la pointe sort (part du rayon). L'axe est selon z, la
 * pointe vers +z ; l'ouverture finit à l'angle end (radians).
 */
export function spiralShell({ turns = 3.2, growth = 2.1, radius = 0.018, tube = 0.52, spire = 0.55, end = -0.6, segs = 64, sides = 12 }) {
  const pos = [];
  const uv = [];
  const index = [];
  const outer = radius / (1 + tube);
  for (let i = 0; i <= segs; i++) {
    const back = turns * (1 - i / segs);
    const k = growth ** -back;
    const a = end - back * Math.PI * 2;
    for (let j = 0; j <= sides; j++) {
      const f = (j / sides) * Math.PI * 2;
      const away = outer * k * (1 + tube * Math.cos(f));
      pos.push(Math.cos(a) * away, Math.sin(a) * away, outer * (spire * (1 - k) + tube * k * Math.sin(f)));
      uv.push((i / segs) * turns, j / sides);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < sides; j++) {
      const [a, b, c, d] = [i * row + j, i * row + j + 1, (i + 1) * row + j, (i + 1) * row + j + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
