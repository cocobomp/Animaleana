// Du côté ouvert de la pièce (le mur entre elle et la caméra s'efface), le sol et les murs continuent un peu et se
// perdent dans le noir, à la place d'un bord net sur le vide (insideShell.js ; insideView.js les montre et les cache).

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { surfaceMaterial } from './furnitureKit.js';
import { add } from './interiorKit.js';
import { ATTIC, PANEL_H, PANEL_TILE, SIDES, UP, face } from './insideParts.js';
import { bakeMeshes } from './tackModels.js';

const APRON = 3.6; // (m) le sol continue du côté ouvert, et se perd dans le noir

/** Le noir gagne en s'éloignant du bord (y : de la pièce vers le dehors) et au-delà de ses deux bouts (half). */
function dusk(geo, half) {
  const p = geo.attributes.position;
  const c = new Float32Array(p.count * 4).fill(1);
  const ease = (v) => Math.min(1, Math.max(0, v)) ** 0.75;
  for (let i = 0; i < p.count; i++) {
    const out = 0.5 - p.getY(i) / APRON;
    const beside = (Math.abs(p.getX(i)) - half) / APRON;
    c[i * 4 + 3] = 1 - (1 - ease(out * 1.05)) * (1 - ease(beside * 1.3));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
}

/** Le mur d'à côté qui continue lui aussi, au bout s (-1, +1) de ce côté ouvert. */
function sideRun(parent, M, o, { name, s, edge, half }) {
  const run = new THREE.Group();
  const turn = SIDES[name].rot;
  const at = new THREE.Vector3(s * half, 0, -edge - APRON / 2).applyAxisAngle(UP, turn); // (repère du côté : +z vers la pièce)
  run.position.copy(at);
  run.rotation.y = turn - (s * Math.PI) / 2;
  const span = [-APRON / 2, APRON / 2];
  const [f, top] = [o.floorY, o.h];
  face(run, M.wall, [...span, f, top + ATTIC], 0);
  if (o.panel !== null) face(run, M.panel, [...span, f, f + PANEL_H], 0.03, PANEL_TILE);
  add(run, new THREE.BoxGeometry(APRON, 0.055, 0.075), M.wood, [0, f + PANEL_H, 0.035], null, false);
  add(run, new THREE.BoxGeometry(APRON, 0.13, 0.05), M.trim, [0, f + 0.065, 0.035], null, false);
  bakeMeshes(run);
  const veil = face(run, M.dusk, [...span, f, top + ATTIC], 0.08);
  const p = veil.geometry.attributes.position;
  const c = new Float32Array(p.count * 4).fill(1);
  for (let i = 0; i < p.count; i++) c[i * 4 + 3] = p.getX(i) * s > 0 ? 0 : 1;
  veil.geometry.setAttribute('color', new THREE.BufferAttribute(c, 4));
  parent.add(run);
}

/** Le sol qui continue au-delà d'un côté ouvert et se perd dans le noir (à la place d'un bord net sur le vide). */
export function apron(o, M, name) {
  const g = new THREE.Group();
  const along = name === 'front' || name === 'back';
  const sign = name === 'front' || name === 'right' ? 1 : -1;
  const edge = (along ? o.d : o.w) / 2 - o.inset - 0.04; // (à cheval sur le sol de la pièce : pas de fente)
  const half = (along ? o.w : o.d) / 2 - o.inset;
  const slab = (material, a, b, y, cuts = [1, 1]) => {
    const m = add(g, new THREE.PlaneGeometry(b - a, APRON, ...cuts), material, [0, 0, 0], null, false);
    const mid = (a + b) / 2;
    m.position.set(along ? mid : sign * (edge + APRON / 2), y, along ? sign * (edge + APRON / 2) : mid);
    m.rotation.set(-Math.PI / 2, 0, { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 }[name]);
    return m;
  };
  for (const f of o.floors) {
    const reaches = sign * (along ? f[sign > 0 ? 'z1' : 'z0'] : f[sign > 0 ? 'x1' : 'x0']) > edge - 0.3;
    if (!reaches) continue;
    const span = along ? [f.x0, f.x1] : [f.z0, f.z1];
    const [a, b] = span.map((v) => (Math.abs(v) > half - 0.3 ? v + Math.sign(v) * APRON : v)); // (et jusque dans les coins)
    const isTurned = !along; // (les lames gardent leur sens)
    const m = surfaceMaterial(f.name, (b - a) / f.tile, APRON / f.tile, { tint: f.tint, turn: isTurned });
    slab(m, a, b, o.floorY - 0.004);
  }
  if (gfx.quality === 'high') for (const s of [-1, 1]) sideRun(g, M, o, { name, s, edge, half });
  const veil = slab(M.dusk, -half - APRON, half + APRON, o.floorY + 0.02, [24, 8]);
  dusk(veil.geometry, half);
  return g;
}
