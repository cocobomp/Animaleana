// 🎶 Les obstacles du parcours country (places : src/sim/countryCourse.js), en bois et à la chaux : le portail et ses deux
// ailes, le petit pont, les piquets du slalom, les barres où l'on recule, le cercle, l'étoile du spin, la zone d'arrêt.
import * as THREE from 'three';

import { BRIDGE, bridgeHeight, CHUTE, GATE, RING, slalomPoles, SPIN, STOP } from '../../sim/countryCourse.js';
import { gfx } from '../gfx.js';
import { beam, iron, painted, PAINT, rod, wood, WOOD } from '../models/propKit.js';
import { MeshBatch } from '../models/shapes.js';
import { log, logFence } from './arenaModel.js';
import { Barrel, barrelKit } from './barrelModel.js';
import { chalkLine } from './ground.js';

const WING = 1.9; // (m de barrière de chaque côté du portail)
const BOARD = 0.225; // (m : une planche du pont)
const OPEN = 1.72; // (rad : le battant s'écarte devant le cheval)
const SWING = 3.4;
const RING_POINTS = 64;

const materials = () => ({
  post: wood(WOOD.dark, { rotate: true }), rail: wood(WOOD.mid), plank: wood(WOOD.light), iron: iron(),
  red: painted(PAINT.oxblood), white: painted(PAINT.white),
});

const circle = (x, z, r, n = RING_POINTS) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
});

/** Une étoile à cinq branches. */
const star = (x, z, r) => Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
  const k = i % 2 ? r * 0.42 : r;
  return { x: x + Math.cos(a) * k, z: z + Math.sin(a) * k };
});

/** Le battant, gonds en 0 (côté +z), il s'étend vers le loquet (−z). */
function gateLeaf(mats) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const end = -(GATE.width - 0.16);
  for (const y of [0.34, 0.62, 0.9, 1.18]) b.add(beam(0.035, 0.1, -end, 0.008), mats.plank, [0, y, end / 2]);
  for (const z of [-0.05, end]) b.add(beam(0.06, 1.12, 0.1, 0.01), mats.rail, [0, 0.78, z]);
  rod(b, mats.rail, [0.03, 0.34, -0.1], [0.03, 1.18, end + 0.06], 0.034, 6);
  // (le loquet : une poignée haute, à portée de main depuis la selle)
  rod(b, mats.iron, [0.05, 1.12, end], [0.05, 1.42, end], 0.014, 6);
  rod(b, mats.iron, [0.05, 1.42, end], [0.05, 1.42, end + 0.16], 0.016, 6);
  b.build(g);
  return g;
}

function gateFrame(b, mats) {
  const [latch, hinge] = [GATE.z - GATE.width / 2, GATE.z + GATE.width / 2];
  for (const z of [latch, hinge]) log(b, mats.post, [GATE.x, -0.05, z], [GATE.x, 1.75, z], 0.1, z);
  logFence(b, [GATE.x, latch - 0.12], [GATE.x, latch - WING], mats);
  logFence(b, [GATE.x, hinge + 0.12], [GATE.x, hinge + WING], mats);
}

function bridge(b, mats) {
  const from = BRIDGE.x - BRIDGE.length / 2;
  const n = Math.round(BRIDGE.length / BOARD);
  for (let i = 0; i < n; i++) {
    const x = from + (i + 0.5) * (BRIDGE.length / n);
    const slope = Math.atan2(bridgeHeight(x + 0.05, BRIDGE.z) - bridgeHeight(x - 0.05, BRIDGE.z), 0.1);
    const width = BRIDGE.width + ((i * 5) % 3) * 0.025;
    b.add(beam(BOARD - 0.018, 0.045, width, 0.006), i % 4 === 1 ? mats.rail : mats.plank, [x, bridgeHeight(x, BRIDGE.z) - 0.022, BRIDGE.z], [0, ((i % 3) - 1) * 0.006, slope]);
  }
  for (const s of [-1, 1]) {
    const z = BRIDGE.z + s * (BRIDGE.width / 2 + 0.03);
    log(b, mats.post, [from + 0.5, 0.05, z], [from + BRIDGE.length - 0.5, 0.05, z], 0.07, s);
    log(b, mats.rail, [from + 0.35, BRIDGE.height + 0.07, z], [from + BRIDGE.length - 0.35, BRIDGE.height + 0.07, z], 0.05, s + 4);
  }
}

function poles(b, mats) {
  const seg = gfx.quality === 'high' ? 14 : 8;
  for (const p of slalomPoles()) {
    b.add(new THREE.CylinderGeometry(0.2, 0.23, 0.09, seg), mats.post, [p.x, 0.045, p.z]);
    for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), i % 2 ? mats.white : mats.red, [p.x, 0.27 + i * 0.36, p.z]);
    b.add(new THREE.SphereGeometry(0.05, 8, 6), mats.white, [p.x, 1.92, p.z]);
  }
}

function chute(b, mats) {
  const [x0, x1] = [CHUTE.back + 0.4, CHUTE.front];
  for (const s of [-1, 1]) {
    const z = CHUTE.z + s * (CHUTE.width / 2);
    log(b, mats.plank, [x0, 0.14, z], [x1, 0.14, z], 0.065, s);
    for (const x of [x0 + 0.25, x1 - 0.25]) {
      b.add(beam(0.1, 0.09, 0.42, 0.01), mats.post, [x, 0.045, z]);
      b.add(new THREE.CylinderGeometry(0.068, 0.068, 0.3, 8), mats.red, [x, 0.14, z], [0, 0, Math.PI / 2]);
    }
  }
}

function chalk(g) {
  const zone = [[STOP.near, -2.3], [STOP.near, 2.3], [STOP.far, 2.3], [STOP.far, -2.3]].map(([x, z]) => ({ x, z: STOP.z + z }));
  g.add(
    chalkLine(circle(RING.x, RING.z, RING.r), { width: 0.2, closed: true }),
    chalkLine(circle(SPIN.x, SPIN.z, SPIN.r, 40), { width: 0.16, closed: true }),
    chalkLine(star(SPIN.x, SPIN.z, SPIN.r * 0.72), { width: 0.12, closed: true, opacity: 0.8 }),
    chalkLine(zone, { width: 0.18, closed: true }),
  );
}

export class CountryProps {
  constructor(arena) {
    const root = arena.add(new THREE.Group());
    const mats = materials();
    const b = new MeshBatch();
    gateFrame(b, mats);
    bridge(b, mats);
    poles(b, mats);
    chute(b, mats);
    b.build(root);
    root.add(new Barrel(barrelKit(), 'ring', RING).root); // (au milieu du cercle : on galope autour)
    chalk(root);
    this.leaf = gateLeaf(mats);
    this.leaf.position.set(GATE.x, 0, GATE.z + GATE.width / 2 - 0.08);
    root.add(this.leaf);
    this.latch = new THREE.Vector3(GATE.x + 0.05, 1.4, GATE.latch + 0.12);
    this.open = 0;
    this.want = 0;
    this.addWalls(arena);
  }

  addWalls(arena) {
    this.arena = arena;
    const half = GATE.width / 2 + WING / 2;
    for (const s of [-1, 1]) arena.block({ x: GATE.x, z: GATE.z + s * half, hw: 0.14, hd: WING / 2 });
    arena.block({ x: RING.x, z: RING.z, hw: 0.34, hd: 0.34 });
    this.shut = arena.block({ x: GATE.x, z: GATE.z, hw: 0.12, hd: GATE.width / 2 });
  }

  /** Le portail s'ouvre (on peut passer), puis se referme derrière. */
  swing(isOpen) {
    this.want = isOpen ? 1 : 0;
    if (isOpen && this.shut) {
      this.arena.unblock(this.shut);
      this.shut = null;
    }
  }

  update(dt) {
    if (Math.abs(this.want - this.open) < 0.002) return;
    this.open += (this.want - this.open) * (1 - Math.exp(-SWING * dt));
    this.leaf.rotation.y = OPEN * this.open;
  }
}
