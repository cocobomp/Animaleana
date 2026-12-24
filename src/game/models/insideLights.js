// La lumière d'un intérieur vu en coupe (insideShell.js) : le jour des fenêtres, les appliques, et le rond de lumière au
// pied des lampes.

import * as THREE from 'three';

import { WINDOW } from './insideParts.js';
import { add } from './interiorKit.js';

const SCONCE_HALO = 1.35; // (m)
const POOL_LIFT = 0.036; // (m) au-dessus du sol : plus haut que les tapis et que la pierre du poêle

/** Le jour d'une fenêtre dans la pièce : une tache au sol, et le rai qui y descend. */
export function daylight(g, M, u, o) {
  const w = WINDOW.w;
  const y = o.windowY ?? WINDOW.y;
  const [near, far, lean] = [0.5, 2.5, 0.55];
  const quad = (pts, m) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    geo.setIndex([0, 3, 2, 0, 2, 1]);
    geo.computeVertexNormals();
    add(g, geo, m, [0, 0, 0], null, false);
  };
  const f = o.floorY + 0.018;
  quad([[u - w / 2 + near * lean, f, near], [u + w / 2 + near * lean, f, near], [u + w / 2 + far * lean, f, far], [u - w / 2 + far * lean, f, far]], M.sun);
  if (o.shafts === false) return;
  const top = y + WINDOW.h / 2;
  quad([[u - w / 2, top, 0.05], [u + w / 2, top, 0.05], [u + w / 2 + far * lean, f, far], [u - w / 2 + far * lean, f, far]], M.shaft);
}

/** Un halo rond de rayon r centré en [u, v], coupé aux bords [u0, u1, v0, v1] de ce qui le reçoit : { geo, at }. */
function halo(r, [u, v], [u0, u1, v0, v1]) {
  const [x0, x1] = [Math.max(-r, u0 - u), Math.min(r, u1 - u)];
  const [y0, y1] = [Math.max(-r, v0 - v), Math.min(r, v1 - v)];
  const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  const { uv } = geo.attributes;
  const crop = (k, from, to) => (from + k * (to - from) + r) / (r * 2);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, crop(uv.getX(i), x0, x1), crop(uv.getY(i), y0, y1));
  return { geo, at: [u + (x0 + x1) / 2, v + (y0 + y1) / 2] };
}

/** Applique : une coupelle de laiton, l'ampoule et son halo chaud sur le mur. */
export function sconce(g, M, [u, y], { L, top }) {
  add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), M.brass, [u, y - 0.1, 0.02], [Math.PI / 2, 0, 0], false);
  add(g, new THREE.CylinderGeometry(0.07, 0.03, 0.05, 12), M.brass, [u, y - 0.07, 0.1], null, false);
  add(g, new THREE.CylinderGeometry(0.1, 0.075, 0.17, 14), M.lamp, [u, y + 0.03, 0.1], null, false);
  const { geo, at } = halo(SCONCE_HALO, [u, y], [-L / 2, L / 2, -Infinity, top]);
  add(g, geo, M.glow, [...at, 0.05], null, false);
}

/** Au-delà de chaque mur (caché, le sol continue : insideApron.js) : ce qu'il reste à éclairer, en [x, -z]. */
const BEYOND = {
  front: (w, d) => [-w, w, -Infinity, -d], back: (w, d) => [-w, w, d, Infinity],
  left: (w, d) => [-Infinity, -w, -d, d], right: (w, d) => [w, Infinity, -d, d],
};

/** Au sol, la lumière d'une lampe ou d'un poêle : pools = [[x, z, rayon]] ; dans la pièce, ou au-delà du mur side. */
export function lightPools(g, M, o, side = null) {
  const [w, d] = [o.w / 2 - o.inset, o.d / 2 - o.inset];
  const edges = side ? BEYOND[side](w, d) : [-w, w, -d, d];
  for (const [x, z, r] of o.pools ?? []) {
    if (x + r <= edges[0] || x - r >= edges[1] || r - z <= edges[2] || -z - r >= edges[3]) continue;
    const { geo, at } = halo(r, [x, -z], edges);
    add(g, geo, M.glow, [at[0], o.floorY + POOL_LIFT, -at[1]], [-Math.PI / 2, 0, 0], false);
  }
}
