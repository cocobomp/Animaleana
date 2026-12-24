// L'éolienne de ranch (pompe à eau) derrière l'arène western : tour de bois à quatre pieds, roue de dix-huit pales de
// tôle, gouvernail, réservoir. La roue tourne, elle suit le vent.
import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { iron, PAINT, painted, plain, rod, wood, WOOD, zinc } from '../models/propKit.js';
import { MeshBatch } from '../models/shapes.js';

const TOP = 6.4;
const FOOT = 1.15; // (demi-écart des pieds au sol, puis en haut)
const HEAD = 0.22;
const BLADES = 18;
const WHEEL = 1.35;

/** Une pale : un trapèze de tôle un peu vrillé, plus large au bout. */
function blade() {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) + 0.5;
    const w = 0.13 + 0.2 * v;
    const x = p.getX(i) * w;
    p.setXYZ(i, x, 0.38 + v * (WHEEL - 0.38), x * 0.55);
  }
  geo.computeVertexNormals();
  return geo;
}

function tower(b, frame) {
  const spread = (y) => FOOT + (HEAD - FOOT) * (y / TOP);
  const corner = (y, i) => {
    const s = spread(y);
    return [(i === 0 || i === 3 ? -1 : 1) * s, y, (i < 2 ? -1 : 1) * s];
  };
  for (let i = 0; i < 4; i++) {
    rod(b, frame, corner(0, i), corner(TOP, i), 0.055, 6);
    for (const [y0, y1] of [[0.1, 1.9], [1.9, 3.6], [3.6, 5.1]]) {
      rod(b, frame, corner(y0, i), corner(y1, (i + 1) % 4), 0.025, 5);
      rod(b, frame, corner(y1, i), corner(y1, (i + 1) % 4), 0.032, 5);
    }
  }
}

/** Renvoie le groupe ; userData.turn(dt) fait tourner la roue. */
export function windPump() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const metal = iron();
  tower(b, wood(WOOD.grey, { rotate: true }));
  rod(b, metal, [0, 0.2, 0], [0, TOP, 0], 0.03, 6);
  // réservoir en tôle au pied
  b.add(new THREE.CylinderGeometry(0.95, 0.95, 0.75, gfx.quality === 'high' ? 28 : 16, 1, true), zinc(0x9aa3a6, { side: THREE.DoubleSide }), [1.9, 0.38, 0.3]);
  b.add(new THREE.CylinderGeometry(0.92, 0.92, 0.02, 20), painted(0x4f6f7a, { roughness: 0.2 }), [1.9, 0.6, 0.3]);
  b.build(g);
  const head = new THREE.Group();
  head.position.y = TOP + 0.12;
  head.rotation.y = 0.5;
  const hb = new MeshBatch();
  rod(hb, metal, [0, 0, 0.55], [0, 0, -1.5], 0.035, 6);
  const tail = new THREE.BoxGeometry(0.02, 0.62, 0.95);
  hb.add(tail, plain(PAINT.oxblood, 0.6), [0, 0.02, -1.75]); // (matières unies : ce qui tourne ne garde pas une photo fixe)
  hb.build(head);
  const wheel = new THREE.Group();
  wheel.position.z = 0.58;
  const wb = new MeshBatch();
  const vane = plain(0xb9c0c2, 0.45, { metalness: 0.45, side: THREE.DoubleSide });
  for (let i = 0; i < BLADES; i++) wb.add(blade(), vane, null, [0, 0, (i / BLADES) * Math.PI * 2]);
  for (const r of [0.55, WHEEL - 0.08]) wb.add(new THREE.TorusGeometry(r, 0.014, 4, 30), metal);
  wb.add(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10), metal, null, [Math.PI / 2, 0, 0]);
  wb.build(wheel);
  head.add(wheel);
  g.add(head);
  g.userData.turn = (dt, time) => {
    wheel.rotation.z -= dt * (1.5 + 0.5 * Math.sin(time * 0.31));
    head.rotation.y = 0.5 + 0.12 * Math.sin(time * 0.17);
  };
  return g;
}
