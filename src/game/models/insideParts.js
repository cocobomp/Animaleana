// Ce que partagent les pièces de l'intérieur vu en coupe (insideShell.js, insideApron.js) : les quatre côtés, la face
// d'un mur, les mesures du lambris et du haut des murs.

import * as THREE from 'three';

import { add } from './interiorKit.js';

export const PANEL_H = 1.05; // hauteur du lambris (m)
export const PANEL_TILE = 1.1; // largeur d'une répétition du lambris (m)
export const ATTIC = 2.6; // (m) le mur continue au-dessus des solives, dans l'ombre du toit
export const WINDOW = { w: 0.95, h: 1.0, y: 1.95 };
export const UP = new THREE.Vector3(0, 1, 0);

/** Les côtés : place du mur, et de combien il tourne pour que +z regarde la pièce. */
export const SIDES = {
  back: { rot: 0, len: (o) => o.w, at: (o) => [0, 0, -o.d / 2 + o.inset], along: (x) => x },
  front: { rot: Math.PI, len: (o) => o.w, at: (o) => [0, 0, o.d / 2 - o.inset], along: (x) => -x },
  left: { rot: Math.PI / 2, len: (o) => o.d, at: (o) => [-o.w / 2 + o.inset, 0, 0], along: (x, z) => -z },
  right: { rot: -Math.PI / 2, len: (o) => o.d, at: (o) => [o.w / 2 - o.inset, 0, 0], along: (x, z) => z },
};

/** Rectangle plein de la face d'un mur (u de a à b, y de y0 à y1), avec des UV en mètres si tile est donné. */
export function face(g, m, [a, b, y0, y1], z, tile = null) {
  if (b - a < 0.02 || y1 - y0 < 0.02) return null;
  const geo = new THREE.PlaneGeometry(b - a, y1 - y0);
  if (tile) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) ? b : a) / tile, uv.getY(i));
  }
  return add(g, geo, m, [(a + b) / 2, (y0 + y1) / 2, z], null, false);
}
