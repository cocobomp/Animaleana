// 🚂 Le passage à niveau : les feux clignotent, les barrières descendent, un petit train rouge passe en sifflant.

import * as THREE from 'three';

import { roadsideHeight } from '../road/roadGround.js';
import { RoadEvent } from './roadEvent.js';
import { plainMaterials, TownBatch } from './townBatch.js';
import { crossingBell, trainWheels, trainWhistle } from './townSounds.js';

const TRACK = { half: 130, step: 4, flat: 15, gauge: 0.5, z: 0 }; // (m)
const RED = 0xb3261f;
const CREAM = 0xefe6d2;
const DARK = 0x1f262b;
const CAR = { len: 9.6, w: 2.35, gap: 0.5, count: 3, floor: 0.75 };
const TRAIN = { speed: 15, from: 118, warn: 2.4 }; // (m/s, m, s : les barrières d'abord)
const BARRIER = { x: 4.35, z: 3.1, len: 4.1, seconds: 1.5 };
const BLINK = 2.6; // (par seconde)
const BELL_EVERY = 0.55;

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** La hauteur de la voie : à plat sur la route, puis elle suit le relief. */
const railY = (x) => 0.02 + (roadsideHeight(x) + 0.22) * smooth(TRACK.flat, TRACK.flat + 26, Math.abs(x));

/** Le long de la voie : une bande (largeur, hauteur) posée d'un point à l'autre. */
function along(b, kind, color, { z = 0, w, h, y = 0 }) {
  for (let x = -TRACK.half; x < TRACK.half; x += TRACK.step) {
    const [a, c] = [railY(x), railY(x + TRACK.step)];
    const len = Math.hypot(TRACK.step, c - a) + 0.04;
    b.box(kind, [len, h, w], color, [x + TRACK.step / 2, (a + c) / 2 + y, z], [0, 0, Math.atan2(c - a, TRACK.step)]);
  }
}

function trackForms(b) {
  along(b, 'paint', 0x7d776f, { w: 2.5, h: 0.5, y: -0.27 });
  for (const s of [-1, 1]) along(b, 'iron', 0x8d8377, { z: s * TRACK.gauge, w: 0.07, h: 0.09, y: 0.03 });
  for (let x = -TRACK.half; x < TRACK.half; x += 0.9) {
    if (Math.abs(x) < 3.9 || Math.abs(x) > 60) continue;
    b.box('paint', [0.24, 0.06, 1.75], 0x5b4a3c, [x, railY(x) + 0.0, 0]);
  }
  b.box('paint', [7.6, 0.06, 1.9], 0x5f6062, [0, 0.0, 0]); // le plancher entre les rails, sur la route
}

/** Une voiture du train, le long de x. */
function carForms(b, x0, isLead) {
  const y = CAR.floor;
  const { len, w } = CAR;
  b.box('gloss', [len, 1.05, w], RED, [x0, y + 0.52, 0]);
  b.box('gloss', [len, 0.12, w + 0.02], CREAM, [x0, y + 1.06, 0]);
  b.box('gloss', [len - 0.1, 0.72, w - 0.04], DARK, [x0, y + 1.46, 0]);
  b.box('gloss', [len, 0.26, w], RED, [x0, y + 1.93, 0]);
  b.put('paint', new THREE.CylinderGeometry(w * 0.52, w * 0.52, len - 0.1, 18, 1, false, 0, Math.PI), 0xb9bcc0, [x0, y + 2.04, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.24]);
  for (let i = 0; i <= 5; i++) b.box('gloss', [0.16, 0.74, w + 0.01], RED, [x0 - len / 2 + 0.08 + (i * (len - 0.16)) / 5, y + 1.46, 0]);
  b.box('paint', [len - 0.8, 0.4, w - 0.5], 0x2b2e32, [x0, y - 0.16, 0]);
  for (const s of [-1, 1]) for (const k of [-0.6, 0.6]) b.put('iron', new THREE.CylinderGeometry(0.36, 0.36, w - 0.7, 16), 0x3a3d42, [x0 + s * (len / 2 - 1.5) + k, 0.38, 0], [Math.PI / 2, 0, 0]);
  if (!isLead) return;
  for (const s of [-1, 1]) b.put('gloss', new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14), 0xfff3cf, [x0 - len / 2 - 0.02, y + 0.42, s * 0.72], [0, 0, Math.PI / 2]);
  b.box('gloss', [0.05, 0.75, w - 0.35], DARK, [x0 - len / 2 - 0.02, y + 1.46, 0]);
}

export class LevelCrossing extends RoadEvent {
  constructor(o) {
    super(o);
    this.stopGap = 6.2;
    this.M = plainMaterials();
    const b = new TownBatch(this.M);
    trackForms(b);
    b.finish(this.group);
    this.cars = this.buildTrain();
    this.gates = [1, -1].map((s) => this.buildGate(s));
    this.x = TRAIN.from;
    this.closed = 0;
    this.bellIn = 0;
    this.wheelIn = 0;
  }

  buildTrain() {
    return Array.from({ length: CAR.count }, (_, i) => {
      const b = new TownBatch(this.M);
      const g = new THREE.Group();
      carForms(b, 0, i === 0);
      b.finish(g);
      g.visible = false;
      this.group.add(g);
      return g;
    });
  }

  /** Une barrière, sa croix et ses deux feux ; side 1 : à gauche. Chacune barre la voie de son côté. */
  buildGate(side) {
    const post = new THREE.Group();
    const b = new TownBatch(this.M);
    b.rod('iron', [0, 0, 0], [0, 2.9, 0], 0.055, 0xe8e6e0, 8);
    b.box('paint', [0.34, 1.0, 0.34], 0xe8e6e0, [0, 0.5, 0.25]);
    for (const r of [0.65, -0.65]) {
      b.box('paint', [1.25, 0.16, 0.03], 0xf4f1ea, [0, 2.65, 0.07], [0, 0, r]);
      for (const k of [-1, 1]) b.box('paint', [0.3, 0.161, 0.032], RED, [k * 0.38 * Math.cos(r), 2.65 + k * 0.38 * Math.sin(r), 0.071], [0, 0, r]);
    }
    b.box('paint', [0.74, 0.32, 0.08], 0x17191b, [0, 2.05, 0.06]);
    b.finish(post);
    const lamps = [-1, 1].map((s) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x6b1512, emissive: 0xff2a1a, emissiveIntensity: 0, roughness: 0.4 }));
      m.position.set(s * 0.2, 2.05, 0.1 * -1);
      post.add(m);
      return m;
    });
    const arm = new THREE.Group();
    arm.position.set(0, 1.0, 0.25);
    const a = new TownBatch(this.M);
    for (let i = 0; i < 8; i++) a.box('paint', [BARRIER.len / 8, 0.12, 0.05], i % 2 ? RED : 0xf4f1ea, [(i + 0.5) * (BARRIER.len / 8), 0, 0]);
    a.finish(arm);
    post.add(arm);
    // (la nôtre est de notre côté de la voie, l'autre en face ; chacune part du bord et barre sa file)
    post.position.set(side * -BARRIER.x, 0, side * -BARRIER.z);
    post.rotation.y = side > 0 ? 0 : Math.PI;
    this.group.add(post);
    return { post, arm, lamps };
  }

  get startsAt() {
    return 92;
  }

  /** Le dernier wagon a dégagé la route. */
  get isGone() {
    return this.x < -4 - CAR.count * (CAR.len + CAR.gap);
  }

  isBlocking() {
    return !this.isGone || this.closed > 0.35;
  }

  play(dt) {
    const isShut = !this.isGone;
    this.closed = THREE.MathUtils.clamp(this.closed + (isShut ? dt : -dt) / BARRIER.seconds, 0, 1);
    const k = smooth(0, 1, this.closed);
    const on = Math.sin(this.time * BLINK * Math.PI) > 0;
    for (const { arm, lamps } of this.gates) {
      arm.rotation.z = (1 - k) * 1.42 + Math.sin(this.time * 14) * 0.012 * (k > 0.97 ? 1 : 0);
      lamps.forEach((m, i) => { m.material.emissiveIntensity = this.closed > 0.02 && on === (i === 0) ? 3.2 : 0; });
    }
    if (isShut) this.ding(dt);
    if (this.time > TRAIN.warn) this.runTrain(dt);
  }

  ding(dt) {
    this.bellIn -= dt;
    if (this.bellIn > 0) return;
    this.bellIn = BELL_EVERY;
    crossingBell();
  }

  runTrain(dt) {
    if (this.x < -TRACK.half - CAR.count * CAR.len) return;
    if (this.x === TRAIN.from) trainWhistle();
    this.x -= TRAIN.speed * dt;
    this.cars.forEach((g, i) => {
      const x = this.x + i * (CAR.len + CAR.gap) + CAR.len / 2;
      const slope = (railY(x + 3) - railY(x - 3)) / 6;
      g.visible = Math.abs(x) < TRACK.half;
      g.position.set(x, railY(x) + 0.06 + Math.sin(this.time * 9 + i) * 0.008, 0);
      g.rotation.z = Math.atan(slope);
    });
    this.wheelIn -= dt;
    if (this.wheelIn > 0 || Math.abs(this.x) > 60) return;
    this.wheelIn = 0.34;
    trainWheels();
  }

  onHorn() {
    if (this.time > TRAIN.warn && !this.isGone) trainWhistle();
  }
}
