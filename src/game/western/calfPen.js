// Le parc à veaux, dans un coin de l'arène : trois côtés de rondins, un portillon qui pivote sur ses gonds, un abreuvoir et
// un peu de foin. Le cheval n'y entre pas (murs du monde) ; les veaux, si, quand le portillon s'ouvre.
import * as THREE from 'three';

import { iron, hay, rod, squareBale, wood, WOOD, zinc } from '../models/propKit.js';
import { MeshBatch } from '../models/shapes.js';
import { logFence } from './arenaModel.js';

/** Le parc (repère de la carrière) : coin ouest, portillon vers +x. */
export const PEN = { x0: -19.9, x1: -13.4, z0: -12.9, z1: -6.4, gateZ: -9.6, gateHalf: 1.35 };
export const PEN_GATE = { x: PEN.x1, z: PEN.gateZ };
const OPEN = -1.75; // (rad : le portillon ouvert, rabattu dehors)
const SWING = 4.2;
const WALL = 0.14;

function gateLeaf(mats) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const len = PEN.gateHalf * 2 - 0.12;
  for (const y of [0.35, 0.7, 1.05, 1.3]) rod(b, mats.rail, [0, y, 0.06], [0, y, len], 0.032, 6);
  for (const z of [0.08, len]) rod(b, mats.post, [0, 0.22, z], [0, 1.4, z], 0.042, 6);
  rod(b, mats.rail, [0, 0.38, 0.1], [0, 1.28, len - 0.05], 0.028, 6);
  rod(b, mats.iron, [-0.05, 0.9, len - 0.02], [-0.05, 0.9, len + 0.16], 0.016, 5);
  b.build(g);
  return g;
}

export class CalfPen {
  constructor(arena) {
    this.arena = arena;
    const root = arena.add(new THREE.Group());
    const mats = { post: wood(WOOD.dark, { rotate: true }), rail: wood(WOOD.mid), iron: iron() };
    const b = new MeshBatch();
    const { x0, x1, z0, z1, gateZ, gateHalf } = PEN;
    logFence(b, [x0, z1], [x1, z1], mats);
    logFence(b, [x1, z1], [x1, gateZ + gateHalf], mats);
    logFence(b, [x1, gateZ - gateHalf], [x1, z0], mats);
    b.add(squareBale(0.98, 0.42, 0.52, 41), hay(), [x0 + 1.1, 0, z1 - 0.9], [0, 0.4, 0]);
    this.trough(b);
    b.build(root);
    this.leaf = gateLeaf(mats);
    this.leaf.position.set(x1, 0, gateZ - gateHalf + 0.06);
    root.add(this.leaf);
    this.open = 0;
    this.want = 0;
    this.block();
  }

  trough(b) {
    const tin = zinc();
    b.local([PEN.x0 + 0.75, 0, PEN.z0 + 1.6], 0, () => {
      b.add(new THREE.BoxGeometry(0.6, 0.04, 1.7), tin, [0, 0.16, 0]);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(0.03, 0.42, 1.7), tin, [s * 0.3, 0.36, 0]);
        b.add(new THREE.BoxGeometry(0.6, 0.42, 0.03), tin, [0, 0.36, s * 0.85]);
      }
      b.add(new THREE.BoxGeometry(0.56, 0.01, 1.66), new THREE.MeshStandardMaterial({ color: 0x4f7f95, roughness: 0.08, metalness: 0.1 }), [0, 0.5, 0]);
    });
  }

  /** Les murs que le cheval sent. */
  block() {
    const { x0, x1, z0, z1 } = PEN;
    this.arena.block({ x: (x0 + x1) / 2, z: z1, hw: (x1 - x0) / 2, hd: WALL });
    this.arena.block({ x: x1, z: (z0 + z1) / 2, hw: WALL, hd: (z1 - z0) / 2 });
  }

  swing(isOpen) {
    this.want = isOpen ? 1 : 0;
  }

  update(dt) {
    if (Math.abs(this.want - this.open) < 0.002) return;
    this.open += (this.want - this.open) * (1 - Math.exp(-SWING * dt));
    this.leaf.rotation.y = OPEN * this.open;
  }
}
