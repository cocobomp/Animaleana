// 🚜 Un tracteur et sa remorque de foin, tout doucement devant nous : il se range sur le bas-côté, le fermier salue.

import * as THREE from 'three';

import { plainMaterials, TownBatch } from './townBatch.js';
import { ROADSIDE, RoadEvent } from './roadEvent.js';
import { horn } from './townSounds.js';
import { Walker } from './walker.js';

const RED = 0xb5382c;
const TIRE = 0x1d1d1d;
const HUB = 0xd8b04a;
const HAY = 0xcdb15e;
const WOOD = 0x7a5a3a;
const LANE = -1.9; // (m) : notre voie
const VERGE = -5.0; // (m) : rangé
const SPEED = { roll: 5.5, crawl: 1.6 }; // (m/s)
const PULL_OVER_AT = 24; // (m)
const LENGTH = 7.6; // (m) : la remorque est derrière
const DRIVER = { x: LANE, y: 1.36, z: -0.62 };
const WHEELS = [[0.78, 0.72, -0.55, 0.36], [0.62, 0.4, 1.35, 0.24]]; // [x, rayon, z, largeur]

function wheel(b, x, r, z, w) {
  b.put('paint', new THREE.CylinderGeometry(r, r, w, 18), TIRE, [x, r, z], [0, 0, Math.PI / 2]);
  b.put('gloss', new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.03, 14), HUB, [x, r, z], [0, 0, Math.PI / 2]);
}

/** Le tracteur, l'avant vers +z, puis la remorque chargée de foin. */
function tractorForms(b) {
  b.box('gloss', [0.62, 0.5, 1.5], RED, [0, 1.0, 1.0]);
  b.box('gloss', [0.66, 0.08, 1.54], RED, [0, 1.27, 1.0]);
  b.box('paint', [0.5, 0.4, 0.05], 0x23262a, [0, 0.99, 1.77]);
  for (const s of [-1, 1]) {
    b.put('gloss', new THREE.SphereGeometry(0.09, 10, 8), 0xf4ecd0, [s * 0.24, 1.13, 1.77]);
    b.box('gloss', [0.34, 0.07, 1.15], RED, [s * 0.76, 1.52, -0.55]);
    b.box('gloss', [0.34, 0.3, 0.07], RED, [s * 0.76, 1.37, 0.0], [0.5, 0, 0]);
    for (const [x, r, z, w] of WHEELS) wheel(b, s * x, r, z, w);
    for (const z of [-1.0, 0.12]) b.rod('iron', [s * 0.5, 1.2, z], [s * 0.46, 2.55, z * 0.9 - 0.05], 0.03, 0x23262a);
  }
  b.box('gloss', [1.16, 0.07, 1.5], RED, [0, 2.58, -0.45]);
  b.box('paint', [0.95, 0.28, 1.1], 0x2a2d31, [0, 0.86, -0.45]);
  b.box('paint', [0.46, 0.1, 0.42], 0x3a2c22, [0, 1.3, -0.78]);
  b.box('paint', [0.46, 0.4, 0.09], 0x3a2c22, [0, 1.54, -0.98], [-0.12, 0, 0]);
  b.rod('iron', [0.22, 1.25, 1.35], [0.22, 2.05, 1.35], 0.035, 0x2f3236);
  b.put('iron', new THREE.TorusGeometry(0.19, 0.016, 6, 18), 0x1d1f22, [0, 1.66, -0.1], [-0.9, 0, 0]);
}

function trailerForms(b) {
  b.box('paint', [1.9, 0.12, 4.2], WOOD, [0, 0.92, -3.9]);
  b.rod('iron', [0, 0.72, -1.05], [0, 0.82, -1.9], 0.05, 0x3a3d42);
  for (const s of [-1, 1]) for (const z of [-3.2, -4.6]) wheel(b, s * 0.82, 0.36, z, 0.22);
  for (const [y, n] of [[1.32, 3], [1.96, 2]]) {
    for (let i = 0; i < n; i++) {
      const z = -3.9 + (i - (n - 1) / 2) * 1.32;
      b.put('paint', new THREE.CylinderGeometry(0.64, 0.64, 1.75, 18), HAY, [0, y + 0.3, z], [0, 0, Math.PI / 2]);
      for (const s of [-1, 1]) b.put('paint', new THREE.CylinderGeometry(0.5, 0.5, 0.02, 16), 0xb7994c, [s * 0.885, y + 0.3, z], [0, 0, Math.PI / 2]);
    }
  }
  for (const s of [-1, 1]) b.box('gloss', [0.16, 0.1, 0.05], 0xc0392b, [s * 0.75, 0.85, -6.02]);
}

const WATCH = { from: 24, after: 3 }; // (m) : la caméra le regarde

export class SlowTractor extends RoadEvent {
  constructor(o) {
    super(o);
    this.stopGap = 5;
    this.view = { pos: [2.7, 2.7, -5.2], look: [-1.5, 1.0, 5], fov: 66 };
    const b = new TownBatch(plainMaterials());
    this.rig = new THREE.Group();
    tractorForms(b);
    trailerForms(b);
    b.finish(this.rig);
    this.group.add(this.rig);
    this.rig.position.x = LANE;
    this.driver = new Walker({ scene: this.rig, world: ROADSIDE, character: 'homme2', seed: 5 });
    this.driver.sit({ x: 0, z: DRIVER.z, y: DRIVER.y, floor: 0.0, heading: 0 });
    this.run = 0; // (m) : ce qu'il a roulé depuis sa place
    this.side = 0; // 0 sur la route, 1 rangé
  }

  get startsAt() {
    return 170;
  }

  /** La remorque est encore sur notre voie, juste devant. */
  isBlocking() {
    return this.side < 0.75;
  }

  /** De derrière jusqu'au dépassement : on le voit rangé à droite, et le paysan qui salue. */
  isWatched() {
    return this.rear < WATCH.from && this.rear > -LENGTH - WATCH.after;
  }

  /** L'arrière de la remorque, devant nous (m). */
  get rear() {
    return this.ahead + this.run - LENGTH;
  }

  get wall() {
    return { at: this.rear, speed: this.side > 0.2 ? SPEED.crawl : SPEED.roll };
  }

  play(dt) {
    const isClose = this.rear < PULL_OVER_AT;
    if (isClose && this.rear > -LENGTH * 2) this.side = Math.min(1, this.side + dt * 0.42);
    const speed = this.side > 0.2 ? SPEED.crawl : SPEED.roll;
    if (this.rear > -90) this.run += speed * dt;
    const k = this.side * this.side * (3 - 2 * this.side);
    const { position, rotation } = this.rig;
    position.x = LANE + (VERGE - LANE) * k;
    position.z = this.run;
    position.y = Math.abs(Math.sin(this.time * 11)) * 0.012;
    rotation.y = -Math.sin(this.side * Math.PI) * 0.16;
    rotation.z = Math.sin(this.time * 2.3) * 0.006;
    this.dodge = k > 0.4 && this.rear > -LENGTH - 8 ? 1.15 : 0;
    if (!this.hasWaved && this.rear < 6 && this.side > 0.5) {
      this.hasWaved = true;
      this.driver.wave(4);
    }
    this.driver.update(dt);
  }

  onHorn() {
    this.driver.wave(2.5);
    setTimeout(horn, 420);
  }

  dispose() {
    this.driver.dispose();
    super.dispose();
  }
}
