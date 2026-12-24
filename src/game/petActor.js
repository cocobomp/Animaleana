// 🎬 Un chien, un chat ou un lapin du jeu dirigé un moment par une petite scène (essayer un panier, jouer) : il marche
// où on lui dit, monte, se couche, prend un jouet dans sa gueule, puis reprend sa vie. Aucune règle ici : des gestes.

import * as THREE from 'three';

import { keepTongueIn } from './dogMouth.js';
import { INSIDE_LAYER } from './insideView.js';

const TURN = 9; // (vivacité quand il tourne)
const TROT = 1.5; // (m/s, à l'échelle 1)
const TAU = Math.PI * 2;

const UP = new THREE.Vector3(0, 1, 0);
const CLOSE = 0.12; // (m : une chose si près de son nez, il ne la regarde plus)
// (un chat endormi : couché, les yeux fermés ; en boule, sa tête disparaît dans son ventre)
const CAT_POSE = { sniff: 'crouch', sleep: 'loaf' };
// Couché, son corps est devant ses hanches : il recule pour être au milieu de son panier (m, à l'échelle 1).
const BACK = { dog: 0.07, cat: 0.08 };
const BACK_IN_TENT = 0.06; // (m)

const _v = new THREE.Vector3();

export const angleDiff = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const smooth = (k) => k * k * (3 - 2 * k);

/** De combien il recule, couché dans ce modèle de panier (m). */
export const lyingBack = (e, model) => (model === 'tent' ? BACK_IN_TENT : (BACK[e.data.species] ?? 0) * e.scale);

export class PetActor {
  constructor(e) {
    this.e = e;
    this.lift = 0; // (m au-dessus du sol)
    this.speed = 0;
    this.pose = 'stand';
    this.isLit = !!e.root.layers?.isEnabled?.(INSIDE_LAYER);
    e.careHold = true; // (AnimalEntity.update : il ne décide plus de rien)
    e.scripted = true;
    e.posing = null;
    e.state = 'idle';
    keepTongueIn(e);
  }

  get pos() {
    return this.e.root.position;
  }

  get species() {
    return this.e.data.species;
  }

  /** Longueur du corps (m), pour s'arrêter devant une chose sans la traverser. */
  get reach() {
    return { dog: 0.52, cat: 0.27, rabbit: 0.2 }[this.species] * this.e.scale;
  }

  get trot() {
    return TROT * Math.max(0.45, Math.sqrt(this.e.scale));
  }

  face(want, dt, rate = TURN) {
    const diff = angleDiff(this.e.heading, want);
    this.e.heading += diff * Math.min(1, dt * rate);
    return Math.abs(diff) < 0.06;
  }

  /** Va vers (x, z) à la vitesse v ; il freine en arrivant. Vrai quand il y est. */
  go({ x, z }, v, dt, stop = 0.06) {
    const dx = x - this.pos.x;
    const dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d <= stop) {
      this.speed = 0;
      return true;
    }
    this.face(Math.atan2(dx, dz), dt);
    const off = Math.abs(angleDiff(this.e.heading, Math.atan2(dx, dz)));
    this.speed = Math.min(v, 0.25 + d * 3) * Math.max(0.25, 1 - off * 0.6);
    const step = Math.min(d, this.speed * dt);
    this.pos.x += (dx / d) * step;
    this.pos.z += (dz / d) * step;
    return false;
  }

  /** Un saut de from à to ({ x, y, z } : y au-dessus du sol), k de 0 à 1 ; arc : hauteur du saut (m). */
  hop(from, to, k, arc = 0.12) {
    const s = smooth(Math.min(1, k));
    this.pos.x = from.x + (to.x - from.x) * s;
    this.pos.z = from.z + (to.z - from.z) * s;
    this.lift = from.y + (to.y - from.y) * s + Math.sin(Math.PI * Math.min(1, k)) * arc;
    this.speed = k < 1 ? this.trot * 0.8 : 0;
  }

  /** Tourne sur lui-même en marchant autour de c : k de 0 à 1 pour turns tours. */
  circle(c, start, k, { turns, r, dt }) {
    const a = start + k * turns * TAU;
    this.pos.x = c.x + Math.sin(a + Math.PI / 2) * r;
    this.pos.z = c.z + Math.cos(a + Math.PI / 2) * r;
    this.e.heading = a + Math.PI;
    this.speed = 0.42 * Math.max(0.4, this.e.scale) * (dt > 0 ? 1 : 0);
  }

  /** Où est sa gueule (monde). */
  mouth(out) {
    const m = this.e.model;
    const at = m.accessoryFit?.mouth;
    if (m.head && at) return m.head.localToWorld(out.copy(at));
    const reach = this.reach;
    return out.set(this.pos.x + Math.sin(this.e.heading) * reach, this.pos.y + 0.3 * this.e.scale, this.pos.z + Math.cos(this.e.heading) * reach);
  }

  /** Tient ce jouet dans la gueule : en travers, son milieu entre les dents. size : { r, h, out }. */
  carry(toy, { h, out = 0 }) {
    this.mouth(_v);
    const a = this.e.heading;
    toy.parent.worldToLocal(_v);
    toy.position.set(_v.x + Math.sin(a) * out, _v.y - h / 2, _v.z + Math.cos(a) * out);
    toy.rotation.set(0, a, 0);
  }

  /** Il suit des yeux un point du monde ; null, ou tout contre son nez : il regarde devant lui. */
  watch(target) {
    this.gaze ??= new THREE.Vector3();
    if (target) this.gaze.copy(target).sub(this.mouth(_v)).applyAxisAngle(UP, -this.e.heading);
    this.e.lookAt = target && this.gaze.length() > CLOSE ? this.gaze : null;
  }

  /** Applique la pose de l'image. heightAt : le sol. */
  update(dt, heightAt) {
    if (this.isReleased) return; // (la scène s'est finie au milieu de l'image)
    const { e } = this;
    this.pos.y = heightAt(this.pos.x, this.pos.z) + this.lift;
    e.speed = this.speed;
    e.sleeping = this.pose === 'sleep';
    e.posing = { sit: 'sit', down: 'down' }[this.pose] ?? null;
    e.sniffing = this.pose === 'sniff';
    e.state = { wag: 'play', eat: 'eat' }[this.pose] ?? 'idle';
    e.catPoseOverride = (this.species === 'cat' && CAT_POSE[this.pose]) || null;
    if (this.species === 'rabbit' && (this.pose === 'sniff' || this.pose === 'eat')) e.petAction = this.pose;
    e.pose(dt, false);
    if (e.status) e.status.visible = false; // (son humeur, au-dessus de sa tête : pas pendant la scène)
  }

  /** Il reprend sa vie, les pattes au sol. */
  release() {
    const { e } = this;
    this.isReleased = true;
    this.lift = 0;
    e.careHold = false;
    e.scripted = false;
    e.posing = null;
    e.sniffing = false;
    e.sleeping = false;
    e.catPoseOverride = null;
    e.lookAt = null;
    e.speed = 0;
    e.state = 'idle';
    e.timer = 0.5;
    e.statusKey = undefined; // (son humeur revient)
    e.snap();
  }
}

/** Une suite de gestes : chacun est une fonction (dt, t) qui dit vrai quand il est fini. */
export class Steps {
  constructor(list) {
    this.list = list;
    this.i = 0;
    this.t = 0;
  }

  get done() {
    return this.i >= this.list.length;
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    if (this.list[this.i](dt, this.t)) {
      this.i += 1;
      this.t = 0;
    }
  }
}

/** Un geste qui dure sec secondes : fn(k, dt), k de 0 à 1. */
export const during = (sec, fn = () => {}) => (dt, t) => {
  fn(Math.min(1, t / sec), dt);
  return t >= sec;
};
/** Un geste immédiat. */
export const once = (fn) => () => {
  fn();
  return true;
};
