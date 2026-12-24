// Le vieux chêne d'une balade : l'arbre vient des bois du pays (grove.js) ; ici, ses racines qui affleurent, la grosse
// branche basse et la balançoire qui y pend. Elle bouge un peu au vent, jamais si l'on a demandé moins d'animations.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { tinted } from './tinted.js';

export const OAK_SIZE = 1.9;
const TURN = Math.PI * 2;
const BARK = 0x958a7f;
const LIMB = { from: [0.15, 2.85, 0], bend: [1.7, 3.35, 0.12], to: [4.3, 3.62, -0.25], thick: 0.21, thin: 0.06 };
const SWING = { at: 2.75, up: 3.44, seat: 0.56, wide: 0.62, sway: 0.05, pace: 1.35 }; // (at : m du tronc)
const ROOTS = 7;

/** Un tuyau d'écorce qui s'affine, le long de points. */
export function branch(points, thick, thin, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const steps = Math.max(6, points.length * 4);
  const geo = new THREE.TubeGeometry(curve, steps, 1, sides);
  const { position } = geo.attributes;
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const middle = curve.getPointAt(t);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      const lump = 1 + 0.14 * Math.sin(j * 2.1 + t * 9);
      v.fromBufferAttribute(position, k).sub(middle).multiplyScalar((thick + (thin - thick) * t) * lump).add(middle);
      position.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return tinted(geo.deleteAttribute('uv'), BARK);
}

/** Les racines qui sortent de terre autour du pied. floor(x, z) : le sol, dans le repère de l'arbre. */
function roots(floor) {
  return Array.from({ length: ROOTS }, (_, i) => {
    const a = (i / ROOTS) * TURN + Math.sin(i * 5) * 0.25;
    const far = 1.5 + 0.7 * Math.abs(Math.sin(i * 3.7));
    const spot = (r, up, slip = 0) => { const [x, z] = [Math.sin(a + slip) * r, Math.cos(a + slip) * r]; return [x, floor(x, z) + up, z]; };
    return branch([spot(0.3, 0.5), spot(0.62, 0.14), spot(far * 0.6, 0.06, 0.16), spot(far, -0.08, -0.05)], 0.17, 0.05, 7);
  });
}

/** La balançoire : une planche usée et ses deux cordes, nouées sur la branche. */
function swing() {
  const rope = 0xb79f74;
  const parts = [tinted(new THREE.BoxGeometry(SWING.wide, 0.045, 0.24), 0x8a7258)];
  for (const s of [-1, 1]) {
    const x = s * (SWING.wide / 2 - 0.07);
    parts.push(tinted(new THREE.CylinderGeometry(0.014, 0.014, SWING.up - SWING.seat, 5).translate(x, (SWING.up - SWING.seat) / 2, 0), rope));
    parts.push(tinted(new THREE.SphereGeometry(0.036, 6, 5).translate(x, -0.045, 0), rope));
    for (const dy of [-0.03, 0.02]) parts.push(tinted(new THREE.TorusGeometry(0.19, 0.016, 5, 12).rotateY(Math.PI / 2).translate(x, SWING.up - SWING.seat + dy, 0), rope));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  parts.forEach((g) => g.dispose());
  Object.assign(mesh, { castShadow: true, receiveShadow: true });
  return mesh;
}

/**
 * Ce qui s'ajoute au vieux chêne planté en { x, z, turn } : { bark (formes d'écorce à réunir), swing }. ground(x, z).
 */
export function oldOak({ x, z, turn }, ground) {
  const [cos, sin, top] = [Math.cos(turn), Math.sin(turn), ground(x, z)];
  const floor = (lx, lz) => ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - top;
  const bark = [branch([LIMB.from, LIMB.bend, LIMB.to], LIMB.thick, LIMB.thin, 9), ...roots(floor)].map((g) => g.rotateY(turn).translate(x, top, z));
  const pivot = new THREE.Group();
  const seat = swing();
  seat.position.y = SWING.seat - SWING.up;
  const [px, pz] = [SWING.at * cos, -SWING.at * sin];
  pivot.position.set(x + px, top + SWING.up, z + pz);
  pivot.rotation.set(0, turn, 0, 'YXZ');
  pivot.add(seat);
  seat.onBeforeRender = () => {
    if (gfx.calm) return;
    pivot.rotation.x = Math.sin(gfx.time.value * SWING.pace) * SWING.sway * (0.4 + (gfx.wind.value ?? 0));
    pivot.updateMatrixWorld(true);
  };
  return { bark, swing: pivot };
}
