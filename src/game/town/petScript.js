// 🐾 Une petite mise en scène : une suite de gestes (marcher, sauter, se tourner, attendre) jouée par un animal ou par la
// joueuse, un pas après l'autre. Le script les pose lui-même ; eux ne font que s'animer (scripted).

import * as THREE from 'three';

import { realCatPose } from '../models/catReal.js';
import { realDogPose } from '../models/dogReal.js';

const TURN = 6; // (rad/s) : il se tourne en marchant
const NEAR = 0.06; // (m)

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k) => k * k * (3 - 2 * k);

export class PetScript {
  /** who : { position, heading, speed } (un animal, la joueuse) ; ground : hauteur du sol en (x, z). */
  constructor(who, ground = () => 0) {
    this.who = who;
    this.ground = ground;
    this.steps = [];
    this.age = 0;
  }

  get isDone() {
    return !this.steps.length;
  }

  add(update) {
    this.steps.push(update);
    return this;
  }

  wait(seconds) {
    return this.add(() => {
      this.who.speed = 0;
      return this.age >= seconds;
    });
  }

  run(fn) {
    return this.add(() => {
      fn(this.who);
      return true;
    });
  }

  /** Va à point ({ x, z }) à cette vitesse (m/s) ; floor : la hauteur d'un plancher, sinon le sol. */
  walk(point, speed, { floor = null } = {}) {
    return this.add((dt) => {
      const p = this.who.position;
      const dx = point.x - p.x;
      const dz = point.z - p.z;
      const d = Math.hypot(dx, dz);
      const step = Math.min(d, speed * dt);
      if (d > NEAR) this.face(Math.atan2(dx, dz), dt * TURN);
      if (d > 0) {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
      }
      p.y = floor ?? this.ground(p.x, p.z);
      this.who.speed = speed;
      return d - step <= NEAR;
    });
  }

  /** Se tourne sur place vers un cap. */
  turn(heading) {
    return this.add((dt) => {
      this.who.speed = 0;
      this.face(heading, dt * TURN);
      return Math.abs(wrap(heading - this.who.heading)) < 0.03;
    });
  }

  /** Un saut en arc jusqu'à point ({ x, y, z }) : high (m) au-dessus de la ligne droite. */
  jump(point, { seconds, high }) {
    let from = null;
    return this.add(() => {
      const { who } = this;
      from ??= who.position.clone();
      const k = Math.min(1, this.age / seconds);
      who.position.lerpVectors(from, point, k);
      who.position.y += high * 4 * k * (1 - k);
      who.heading = Math.atan2(point.x - from.x, point.z - from.z);
      who.speed = 0;
      this.leap(ease(k));
      return k >= 1;
    });
  }

  leap(k) {
    const md = this.who.model;
    if (md && !realDogPose(md, 'jump', 1, null, k)) realCatPose(md, 'jump', 1, null, k);
  }

  face(heading, most) {
    const { who } = this;
    const diff = wrap(heading - who.heading);
    who.heading += Math.sign(diff) * Math.min(Math.abs(diff), most);
  }

  update(dt) {
    if (!this.steps.length) return;
    this.age += dt;
    if (!this.steps[0](dt)) return;
    this.steps.shift();
    this.age = 0;
  }
}

/** Un point du sol. */
export const at = (x, z, y = 0) => new THREE.Vector3(x, y, z);
