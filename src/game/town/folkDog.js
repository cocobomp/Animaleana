// 🐕 Le chien d'un passant, en laisse à côté de lui ; quand il croise les tiens, il vient leur dire bonjour, nez à nez.

import * as THREE from 'three';

import { createAnimal } from '../../sim/animal.js';
import { AnimalEntity } from '../AnimalEntity.js';
import { SoftLeash } from '../models/softLeash.js';

const HEEL = { left: 0.68, fwd: 0.15 }; // (m)
const LEASH = 2.3; // (m)
const GREET = { near: 4.2, seconds: 5, every: 38, first: 6 }; // (m, s) : tes chiens à cette distance, il vient
const RUN = 2.6; // (m/s)
const SIT_AFTER = 1.4; // (s) : son maître s'arrête, il s'assoit
const ADULT_DAYS = 1200;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class FolkDog {
  /** walker : son maître (townFolk.js) ; look : { breed, colorIndex, sex }. */
  constructor(game, walker, look) {
    this.game = game;
    this.walker = walker;
    const data = createAnimal({ species: 'dog', ageDays: ADULT_DAYS, name: '', ...look });
    data.gear = { neck: { item: 'collar', color: look.collar, own: true } };
    this.e = new AnimalEntity(data, game.world, game.scene);
    this.e.scripted = true;
    this.leash = new SoftLeash(game.scene, look.lead);
    this.coolDown = GREET.first;
    this.greeting = null;
    this.still = 0;
    this.hand = new THREE.Vector3();
    this.neck = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.heel(this.e.position);
  }

  /** Sa place à côté de son maître. */
  heel(out) {
    const { position: p, heading: h } = this.walker;
    out.set(p.x + Math.cos(h) * HEEL.left + Math.sin(h) * HEEL.fwd, 0, p.z - Math.sin(h) * HEEL.left + Math.cos(h) * HEEL.fwd);
    out.y = this.game.world.heightAt(out.x, out.z);
    return out;
  }

  /** Un de ses chiens à elle, tout près et tranquille. */
  friendNear() {
    let best = null;
    let bestD = GREET.near;
    for (const o of this.game.entities.values()) {
      if (o.data.species !== 'dog' || o.inside || o.speed > 0.6) continue;
      const d = this.walker.position.distanceTo(o.position);
      if (d < bestD) [best, bestD] = [o, d];
    }
    return best;
  }

  update(dt, ctx) {
    this.coolDown -= dt;
    if (!this.greeting && this.coolDown <= 0 && !this.walker.seat) this.meet(this.friendNear());
    if (this.greeting) this.greet(dt);
    else this.follow(dt);
    this.e.update(dt, ctx);
    this.hold();
  }

  meet(friend) {
    if (!friend) return;
    this.greeting = { friend, left: GREET.seconds, isThere: false };
    this.walker.isHeld = true;
  }

  greet(dt) {
    const g = this.greeting;
    const { friend } = g;
    const nose = (friend.data.look.bodyLen * friend.scale + this.e.data.look.bodyLen * this.e.scale) * 0.5 + 0.34;
    this.goal.set(friend.position.x + Math.sin(friend.heading) * nose, 0, friend.position.z + Math.cos(friend.heading) * nose);
    const d = this.go(this.goal, RUN, dt);
    this.walker.face(friend.position, dt);
    if (d < 0.35) this.turn(Math.atan2(friend.position.x - this.e.position.x, friend.position.z - this.e.position.z), dt);
    if (d < 0.35 && !g.isThere) this.sayHello(friend);
    g.isThere ||= d < 0.35;
    g.left -= g.isThere ? dt : dt * 0.4;
    if (g.left > 0 && friend.position.distanceTo(this.walker.position) < GREET.near + 2) return;
    this.greeting = null;
    this.walker.isHeld = false;
    this.coolDown = GREET.every;
  }

  sayHello(friend) {
    for (const e of [this.e, friend]) {
      e.happyFor = GREET.seconds;
      e.emit('💕', 2);
    }
    friend.speak('happy', 3);
  }

  /** Il marche au pied ; à l'arrêt, il finit par s'asseoir. */
  follow(dt) {
    const d = this.go(this.heel(this.goal), RUN, dt);
    this.still = this.walker.speed < 0.15 && d < 0.3 ? this.still + dt : 0;
    this.e.posing = this.still > SIT_AFTER ? 'sit' : null;
    if (d < 0.3) this.turn(this.walker.heading, dt);
  }

  /** Un pas vers un point ; renvoie ce qui reste (m). */
  go(goal, most, dt) {
    const { e } = this;
    const p = e.position;
    const dx = goal.x - p.x;
    const dz = goal.z - p.z;
    const d = Math.hypot(dx, dz);
    const want = d < 0.12 ? 0 : Math.min(most, 0.35 + d * 2.2);
    e.speed += (want - e.speed) * Math.min(1, dt * 7);
    if (d > 0.12) {
      this.turn(Math.atan2(dx, dz), dt);
      const step = Math.min(d, e.speed * dt);
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
    }
    p.y = this.game.world.heightAt(p.x, p.z);
    if (e.speed > 0.3) e.posing = null;
    return d;
  }

  turn(heading, dt) {
    const diff = wrap(heading - this.e.heading);
    this.e.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * 6);
  }

  hold() {
    const { hands, root } = this.walker.avatar;
    root.updateWorldMatrix(true, true);
    hands[0].getWorldPosition(this.hand); // (la gauche : il marche à gauche)
    const { model, position } = this.e;
    if (model.leashPoint) model.leashPoint.getWorldPosition(this.neck);
    else this.neck.copy(position).setY(position.y + (model.y0 + this.e.data.look.bodyR) * this.e.scale);
    this.leash.hold(this.hand, this.neck, LEASH, position.y);
  }

  dispose() {
    this.leash.dispose();
    this.e.dispose();
  }
}
