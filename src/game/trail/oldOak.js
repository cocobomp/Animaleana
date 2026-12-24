// Le vieux chêne d'une balade : l'arbre vient des bois du pays (grove.js) ; ici, ses racines qui affleurent, la grosse
// branche basse et la balançoire qui y pend. Elle bouge un peu au vent, jamais si l'on a demandé moins d'animations.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { barkCurve, barkTube } from './barkTube.js';
import { tinted } from './tinted.js';

const TURN = Math.PI * 2;
/** L'arbre à planter (grove.js) : le plus large des chênes. */
const OAK = { species: 'oak', s: 1.9, r: 0.01 };
/** Sa grosse branche basse, du milieu du tronc jusqu'au bout (m). */
const LIMB = { points: [[-0.28, 2.5, -0.34], [0.75, 2.98, -0.24], [2.4, 3.3, 0.08], [4.5, 3.62, -0.2]], thick: 0.25, thin: 0.07 };
/** Les bouquets de feuilles qui poussent sur la branche : part de sa longueur, taille, tour. */
const LEAVES = [[0.42, 0.38, 5.1], [0.76, 0.5, 2.1], [0.88, 0.62, 4.2], [0.99, 0.72, 0.9]];
const LEAVES_LOW = 0.12; // (leur pied est dans la branche)
const SWING = { along: 0.63, seat: 0.56, wide: 0.62, sway: 0.05, pace: 1.35 }; // (along : part de la branche ; seat : m du sol)
const ROPE = { radius: 0.014, loop: 0.185, color: 0xb79f74 };
const ROOTS = 7;

/** Les racines qui sortent de terre autour du pied. floor(x, z) : le sol, dans le repère de l'arbre. */
function roots(floor) {
  return Array.from({ length: ROOTS }, (_, i) => {
    const a = (i / ROOTS) * TURN + Math.sin(i * 5) * 0.25;
    const far = 1.5 + 0.7 * Math.abs(Math.sin(i * 3.7));
    const spot = (r, up, slip = 0) => { const [x, z] = [Math.sin(a + slip) * r, Math.cos(a + slip) * r]; return [x, floor(x, z) + up, z]; };
    return barkTube([spot(0.3, 0.5), spot(0.62, 0.14), spot(far * 0.6, 0.06, 0.16), spot(far, -0.08, -0.05)], { thick: 0.17, thin: 0.05, sides: 7 });
  });
}

/** La balançoire, pendue à long mètres sous la branche : une planche usée et ses deux cordes nouées. */
function swing(long) {
  const { radius, loop, color } = ROPE;
  const parts = [tinted(new THREE.BoxGeometry(SWING.wide, 0.045, 0.24).translate(0, -long, 0), 0x8a7258)];
  for (const s of [-1, 1]) {
    const x = s * (SWING.wide / 2 - 0.07);
    parts.push(tinted(new THREE.CylinderGeometry(radius, radius, long, 5).translate(x, -long / 2, 0), color));
    parts.push(tinted(new THREE.SphereGeometry(0.036, 6, 5).translate(x, -long - 0.045, 0), color));
    for (const dy of [-0.02, 0.025]) parts.push(tinted(new THREE.TorusGeometry(loop, 0.017, 5, 12).rotateY(Math.PI / 2).translate(x, dy, 0), color));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  parts.forEach((g) => g.dispose());
  Object.assign(mesh, { castShadow: true, receiveShadow: true });
  mesh.onBeforeRender = () => {
    if (gfx.calm) return;
    mesh.rotation.x = Math.sin(gfx.time.value * SWING.pace) * SWING.sway * (0.4 + gfx.wind.value);
    mesh.updateMatrixWorld(true);
  };
  return mesh;
}

/**
 * Le vieux chêne en { x, z, turn } : { trees (à planter), bark (formes d'écorce à réunir), swing }. ground(x, z).
 */
export function oldOak({ x, z, turn }, ground) {
  const [cos, sin, top] = [Math.cos(turn), Math.sin(turn), ground(x, z)];
  const there = ([lx, ly, lz]) => ({ x: x + lx * cos + lz * sin, y: top + ly, z: z - lx * sin + lz * cos });
  const floor = (lx, lz) => { const p = there([lx, 0, lz]); return ground(p.x, p.z) - top; };
  const limb = barkCurve(LIMB.points);
  const on = (part) => there(limb.getPointAt(part).toArray());
  const leaves = LEAVES.map(([part, s, r]) => { const p = on(part); return { species: 'hazel', ...p, y: p.y - LEAVES_LOW * s, s, r }; });
  const trees = [{ ...OAK, x, y: top, z, turn }, ...leaves];
  const bark = [barkTube(LIMB.points, { ...LIMB, sides: 9, isBranch: true }), ...roots(floor)].map((g) => g.rotateY(turn).translate(x, top, z));
  const knot = on(SWING.along);
  const hung = new THREE.Group();
  hung.position.set(knot.x, knot.y, knot.z);
  hung.rotation.y = turn;
  hung.add(swing(knot.y - ground(knot.x, knot.z) - SWING.seat));
  return { trees, bark, swing: hung };
}
