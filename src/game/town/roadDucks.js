// 🦆 Une cane et ses canetons traversent à la queue leu leu : on attend, bien sûr.

import * as THREE from 'three';

import { plainMaterials, TownBatch } from './townBatch.js';
import { quack } from './townSounds.js';
import { ROADSIDE, RoadEvent } from './roadEvent.js';

const DUCKLINGS = 6;
const START_X = -3.9; // (m) : la cane a déjà une patte sur la route
const CLEAR_X = 1.2; // (m) : le dernier caneton a passé notre voie
const FAR_SIDE = 7;
const PACE = { calm: 0.75, hurry: 1.5 }; // (m/s)
const GAP = 0.42; // (m) entre deux
const WADDLE = 9; // (rad/s)
const SIZE = { duck: 1.15, duckling: 0.52 };
const BROWN = { back: 0x7a5c3e, belly: 0xa98a63, head: 0x6b4f36, beak: 0xd98a2b, foot: 0xd9792b };
const YELLOW = { back: 0xe3c24e, belly: 0xf0d878, head: 0xe9cb58, beak: 0xc97a35, foot: 0xd07b3a };

/** Un canard debout, le bec vers +z, haut d'environ 0,4 m à l'échelle 1. */
function duckForms(b, C) {
  const ball = (r) => new THREE.SphereGeometry(r, 12, 9);
  b.put('paint', ball(1), C.back, [0, 0.21, -0.02], [-0.16, 0, 0], [0.105, 0.1, 0.19]);
  b.put('paint', ball(1), C.belly, [0, 0.175, 0.02], null, [0.095, 0.085, 0.165]);
  b.put('paint', new THREE.ConeGeometry(0.055, 0.14, 8), C.back, [0, 0.255, -0.215], [-1.05, 0, 0], [1, 1, 0.5]);
  b.put('paint', new THREE.CylinderGeometry(0.034, 0.055, 0.15, 9), C.head, [0, 0.31, 0.125], [0.28, 0, 0]);
  b.put('paint', ball(0.056), C.head, [0, 0.395, 0.155]);
  b.put('gloss', ball(1), C.beak, [0, 0.385, 0.225], null, [0.028, 0.013, 0.045]);
  for (const s of [-1, 1]) {
    b.put('paint', ball(1), C.back, [s * 0.095, 0.215, -0.03], [-0.12, 0, 0], [0.028, 0.07, 0.14]);
    b.put('gloss', ball(0.0095), 0x14100c, [s * 0.043, 0.407, 0.185]);
    b.put('paint', new THREE.CylinderGeometry(0.01, 0.01, 0.1, 5), C.foot, [s * 0.045, 0.06, 0.0]);
    b.put('paint', ball(1), C.foot, [s * 0.045, 0.01, 0.025], null, [0.032, 0.008, 0.045]);
  }
}

function duckModel(C, size) {
  const b = new TownBatch(plainMaterials());
  const g = new THREE.Group();
  duckForms(b, C);
  b.finish(g);
  g.scale.setScalar(size);
  return g;
}

export class DuckCrossing extends RoadEvent {
  constructor(o) {
    super(o);
    this.stopGap = 3.6;
    this.view = { pos: [2.1, 2.2, -0.9], look: [0.95, 0.1, 6.2], fov: 54 };
    this.lead = duckModel(BROWN, SIZE.duck);
    this.family = [this.lead, ...this.brood()];
    this.family.forEach((d, i) => {
      d.position.x = START_X - i * GAP - (i ? 0.25 : 0);
      d.rotation.y = Math.PI / 2;
      this.group.add(d);
    });
    this.hurry = 0;
    this.quackIn = 0.4;
  }

  /** Les canetons : la même forme, partagée. */
  brood() {
    const one = duckModel(YELLOW, SIZE.duckling);
    return Array.from({ length: DUCKLINGS }, (_, i) => (i ? one.clone() : one));
  }

  get startsAt() {
    return 34; // (on les voit passer presque tous, arrêté devant eux)
  }

  isBlocking() {
    return this.family.at(-1).position.x < CLEAR_X;
  }

  play(dt) {
    this.hurry = Math.max(0, this.hurry - dt);
    this.family.forEach((d, i) => {
      const goal = i ? this.family[i - 1].position.x - GAP - (i === 1 ? 0.25 : 0) : FAR_SIDE;
      const pace = this.hurry > 0 ? PACE.hurry : PACE.calm;
      const step = Math.min(Math.max(0, goal - d.position.x), pace * (i ? 1.25 : 1) * dt);
      d.position.x += step;
      const t = this.time * WADDLE * (i ? 1.5 : 1) + i * 1.3;
      const isMoving = step > pace * dt * 0.2 ? 1 : 0;
      d.position.y = Math.max(ROADSIDE.heightAt(d.position.x), -0.03) + Math.abs(Math.sin(t)) * 0.018 * isMoving;
      d.position.z = Math.sin(d.position.x * 0.9) * 0.22;
      d.rotation.z = Math.sin(t) * 0.12 * isMoving;
      d.rotation.y = Math.PI / 2 - Math.cos(d.position.x * 0.9) * 0.2;
    });
    this.chatter(dt);
  }

  chatter(dt) {
    this.quackIn -= dt;
    if (this.quackIn > 0 || this.ahead < -20) return;
    this.quackIn = 0.35 + Math.random() * 0.7;
    quack(Math.random() < 0.65);
  }

  onHorn() {
    this.hurry = 1.6;
    quack();
  }
}
