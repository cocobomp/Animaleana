// Les joints des portières d'une voiture : un trait fin posé sur la tôle. (Avant : des barres noires à 5 cm du flanc,
// dont une pendait devant la roue arrière.) La portière arrière contourne le passage de roue.

import * as THREE from 'three';

const HALF_WIDE = 0.004; // (m)
const OFF = 0.002; // (m) : devant la tôle, jamais dedans
const CORNER = 0.07; // (m) : l'angle arrondi, en bas de la portière avant
const PIECES = 4; // (par montant et par arrondi : assez pour suivre le flanc bombé)

/**
 * Les traits, vus de côté (x : z de la voiture ; y : hauteur) : le tour des deux portières, puis le joint entre elles.
 * o : { front, middle, back (z), sill, belt (hauteurs), arch: { z, y, r } (autour du passage de roue arrière) }
 */
export function seamPaths({ front, middle, back, sill, belt, arch }) {
  const fall = (path, z, from, to) => {
    path.moveTo(z, from);
    for (let i = 1; i <= PIECES; i++) path.lineTo(z, from + ((to - from) * i) / PIECES);
    return path;
  };
  const around = fall(new THREE.Path(), front, belt, sill + CORNER);
  around.quadraticCurveTo(front, sill, front - CORNER, sill);
  around.absarc(arch.z, arch.y, arch.r, Math.asin((sill - arch.y) / arch.r), Math.acos((back - arch.z) / arch.r));
  around.lineTo(back, belt);
  return [around, fall(new THREE.Path(), middle, belt, sill)].map((path) => path.getPoints(PIECES));
}

/** Un trait en ruban, sur le flanc side (1 : à gauche, -1 : à droite), à x du milieu : ses triangles, l'un après l'autre. */
function ribbon(points, side, x) {
  const edges = points.map((p, i) => {
    const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).setLength(HALF_WIDE);
    return [[side * x, p.y + along.x, p.x - along.y], [side * x, p.y - along.x, p.x + along.y]];
  });
  const out = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const [[a, b], [c, d]] = [edges[i], edges[i + 1]];
    out.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]).flat());
  }
  return out;
}

/** Les joints des deux flancs, pour une voiture de demi-largeur half : une seule pièce, à galber avec la caisse. */
export function doorSeams(material, half, doors) {
  const paths = seamPaths(doors);
  const positions = [1, -1].flatMap((side) => paths.flatMap((points) => ribbon(points, side, half + OFF)));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
