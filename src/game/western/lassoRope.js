// ➰ Le lasso : la boucle qui tourne au-dessus de la tête, vole, retombe autour du cou du veau et se resserre, ou tombe sur
// le sable et se rembobine ; la corde qui la relie à la main, puis au pommeau, molle ou tendue. Repère du monde.
// L'épreuve (LassoSession.js) donne chaque image la main, le pommeau, le cap, et le cou du veau attrapé.
import * as THREE from 'three';

import { ropeMat } from '../models/tackModels.js';
import { THROW } from '../../sim/lasso.js';
import { lerp, smooth } from '../../sim/western.js';
import { RopeLine } from './ropeLine.js';

const COLOR = 'brownWhite'; // (deux brins : elle se voit sur le sable comme sur les arbres)
const TURN = Math.PI * 2;
const SPIN = { rate: [1.25, 2.15], reach: 0.14, a: 0.6, b: 0.5, tilt: 0.24 }; // (tours par seconde, molle puis lancée)
const HANG = { a: 0.27, b: 0.16 };
const GROUND = { a: 0.56, b: 0.42, y: 0.02 };
const NECK_CLOSE = 0.24; // (s pour se resserrer sur le cou)
const REWIND = THROW.rewind - 0.4; // (s, après l'avoir laissée posée)
const LIE = 0.4; // (s posée sur le sable avant de la rembobiner)
const BLEND = 0.16;
const LIFT = 0.55; // (m : la cloche du vol)
const FLANK = 0.46; // (m : la demi-largeur du cheval, jambe comprise)
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();

const newPose = () => ({ c: new THREE.Vector3(), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), a: HANG.a, b: HANG.b });

function copyPose(from, to) {
  for (const k of ['c', 'u', 'v']) to[k].copy(from[k]);
  to.a = from.a;
  to.b = from.b;
}

/** Va de l'ancienne pose à la nouvelle : k de 0 à 1. */
function mixPose(from, to, k, out) {
  for (const key of ['c', 'u', 'v']) out[key].lerpVectors(from[key], to[key], k);
  out.u.normalize();
  out.v.addScaledVector(out.u, -out.v.dot(out.u)).normalize();
  out.a = lerp(from.a, to.a, k);
  out.b = lerp(from.b, to.b, k);
}

export class LassoRope {
  constructor(parent) {
    const mat = ropeMat(COLOR).clone();
    this.loop = new RopeLine(parent, mat, { rows: 36, r: 0.022, closed: true });
    this.line = new RopeLine(parent, mat, { rows: 26, r: 0.019 });
    this.path = Array.from({ length: 5 }, () => new THREE.Vector3());
    this.curve = new THREE.CatmullRomCurve3(this.path, false, 'centripetal');
    this.pose = newPose();
    this.from = newPose();
    this.goal = newPose();
    this.phi = 0;
    this.power = 0; // (0 à 1 : la boucle prend de la vitesse ; posée par l'épreuve)
    this.tension = 0; // (0 molle, 1 tendue)
    this.steps = { idle: this.stepIdle, spin: this.stepSpin, fly: this.stepFly, neck: this.stepNeck, ground: this.stepGround, rewind: this.stepRewind };
    this.go('idle');
  }

  /** Change d'état : la boucle part de là où elle est. */
  go(state) {
    copyPose(this.pose, this.from);
    this.state = state;
    this.t = 0;
  }

  /** Lance vers land (Vector3) en time secondes ; hit : elle suit le cou du veau (body.neck) jusqu'au bout. */
  fly(land, time, hit) {
    this.land = land.clone();
    this.flight = time;
    this.hit = hit;
    this.go('fly');
    this.start = null;
  }

  /** On l'enlève du cou, ou elle tombe : elle se rembobine depuis le sable. */
  drop() {
    this.land = this.pose.c.clone();
    this.go('ground');
  }

  /** La durée d'un tour de boucle (s). */
  get turnTime() {
    return 1 / lerp(...SPIN.rate, this.power);
  }

  get isBusy() {
    return this.state === 'fly' || this.state === 'ground' || this.state === 'rewind';
  }

  /**
   * body : { hand, horn (Vector3), heading, floor (y du sol), neck : { c, axis, r } ou null }.
   * Renvoie ce qui arrive : 'turn' (un tour de boucle), 'landed' (fin du vol), 'ready' (rembobinée) ou null.
   */
  update(dt, body) {
    this.t += dt;
    const news = this.steps[this.state].call(this, dt, body);
    this.drawLoop();
    this.drawLine(body);
    return news;
  }

  blend(time = BLEND) {
    mixPose(this.from, this.goal, smooth(this.t, 0, time), this.pose);
  }

  /** Au repos : une petite boucle pend dans la main droite. */
  stepIdle(dt, { hand, heading }) {
    const { c, u, v } = this.goal;
    u.copy(UP);
    v.set(Math.sin(heading), 0, Math.cos(heading));
    c.copy(hand).addScaledVector(UP, -HANG.a * 0.96);
    Object.assign(this.goal, HANG);
    this.blend(0.22);
    return null;
  }

  /** Elle tourne autour de la main, dans un plan un peu penché. */
  stepSpin(dt, { hand, heading }) {
    const before = this.phi;
    this.phi += TURN * lerp(...SPIN.rate, this.power) * dt;
    const { c, u, v } = this.goal;
    const at = heading + this.phi;
    const tilt = (dir) => SPIN.tilt * Math.sin(dir - heading + 0.6);
    u.set(-Math.sin(at), -tilt(at), -Math.cos(at)).normalize();
    v.set(Math.cos(at), tilt(at + Math.PI / 2), -Math.sin(at));
    v.addScaledVector(u, -v.dot(u)).normalize();
    const grow = lerp(0.62, 1, this.power);
    this.goal.a = SPIN.a * grow;
    this.goal.b = SPIN.b * grow;
    c.copy(hand).addScaledVector(UP, 0.1).addScaledVector(u, -(SPIN.reach + this.goal.a));
    this.blend();
    return Math.floor(this.phi / TURN) > Math.floor(before / TURN) ? 'turn' : null;
  }

  /** En vol : une cloche, la boucle s'ouvre et bascule vers le veau. */
  stepFly(dt, { hand, neck }) {
    const k = Math.min(1, this.t / this.flight);
    if (this.hit && neck) this.land.copy(neck.c);
    this.start ??= this.from.c.clone().sub(hand); // (elle part de la main, qui avance avec le cheval)
    this.from.c.copy(hand).add(this.start);
    const { c, u, v } = this.goal;
    _a.subVectors(hand, this.land).setY(0).normalize(); // (vers le cavalier)
    u.copy(_a).multiplyScalar(0.86).addScaledVector(UP, 0.5 * k).normalize();
    v.crossVectors(UP, _a);
    c.copy(this.land).addScaledVector(UP, this.hit ? 0.1 : 0);
    this.goal.a = SPIN.a * 1.05;
    this.goal.b = SPIN.b * 1.12;
    mixPose(this.from, this.goal, k ** 0.85, this.pose);
    this.pose.c.y += Math.sin(k * Math.PI) * LIFT;
    return k === 1 ? 'landed' : null;
  }

  /** Autour du cou : la boucle se resserre, sa petite ganse vers le cavalier. */
  stepNeck(dt, { horn, neck }) {
    const { c, u, v } = this.goal;
    c.copy(neck.c);
    u.subVectors(horn, neck.c);
    u.addScaledVector(neck.axis, -u.dot(neck.axis)).normalize();
    v.crossVectors(neck.axis, u).normalize();
    this.goal.a = this.goal.b = neck.r;
    this.blend(NECK_CLOSE);
    return null;
  }

  /** Posée à plat sur le sable. */
  stepGround(dt, { hand, floor }) {
    const { c, u, v } = this.goal;
    c.copy(this.land).setY(floor + GROUND.y);
    u.subVectors(hand, this.land).setY(0).normalize();
    v.crossVectors(UP, u);
    this.goal.a = GROUND.a;
    this.goal.b = GROUND.b;
    this.blend(0.14);
    if (this.t > LIE) this.go('rewind');
    return null;
  }

  /** Elle glisse sur le sable, se referme et remonte dans la main. */
  stepRewind(dt, { hand, heading, floor }) {
    const k = Math.min(1, this.t / REWIND);
    const { c, u, v } = this.goal;
    _a.copy(hand).addScaledVector(UP, -HANG.a);
    c.copy(_a);
    u.subVectors(hand, this.from.c).setY(0).normalize().lerp(UP, smooth(k, 0.7, 1)).normalize();
    v.set(Math.sin(heading), 0, Math.cos(heading));
    Object.assign(this.goal, HANG);
    mixPose(this.from, this.goal, k * k * (3 - 2 * k), this.pose);
    this.pose.c.y = lerp(floor + GROUND.y, _a.y, smooth(k, 0.72, 1));
    if (k < 1) return null;
    this.go('idle');
    return 'ready';
  }

  drawLoop() {
    const { c, u, v, a, b } = this.pose;
    const flutter = this.state === 'spin' || this.state === 'fly' ? 0.03 : 0;
    _b.crossVectors(u, v);
    this.loop.draw((k, p) => {
      const at = k * TURN;
      p.copy(c).addScaledVector(u, Math.cos(at) * a).addScaledVector(v, Math.sin(at) * b).addScaledVector(_b, flutter * Math.sin(at * 2 + this.phi));
    });
  }

  /** Veau derrière : la corde passe le long de la cuisse du cavalier et du flanc, jamais à travers le cheval. */
  passFlank(p, horn, end, heading, scale) {
    _b.subVectors(end, horn).setY(0).normalize();
    const back = -(_b.x * Math.sin(heading) + _b.z * Math.cos(heading));
    if (back <= 0) return;
    const right = -_b.x * Math.cos(heading) + _b.z * Math.sin(heading);
    this.side = Math.abs(right) > 0.2 ? Math.sign(right) : this.side ?? 1;
    const out = FLANK * scale * this.side;
    p.set(horn.x - Math.cos(heading) * out, horn.y - 0.12, horn.z + Math.sin(heading) * out);
    p.x -= Math.sin(heading) * 0.75 * scale;
    p.z -= Math.cos(heading) * 0.75 * scale;
    p.lerpVectors(_c.lerpVectors(horn, end, 0.25), _d.copy(p), smooth(back, 0, 0.35));
  }

  /** Du pommeau à la main, puis à la ganse ; après le veau, du pommeau au cou, molle ou tendue. */
  drawLine({ hand, horn, floor, heading, scale = 1 }) {
    const { c, u, a } = this.pose;
    const end = _a.copy(c).addScaledVector(u, a);
    const [p0, p1, p2, p3, p4] = this.path;
    p0.copy(horn);
    p4.copy(end);
    if (this.state === 'neck') {
      const sag = (1 - this.tension) * 0.55;
      for (const [p, k] of [[p1, 0.25], [p2, 0.5], [p3, 0.75]]) p.lerpVectors(p0, p4, k).addScaledVector(UP, -sag * 4 * k * (1 - k));
      this.passFlank(p1, p0, p4, heading, scale);
    } else {
      p2.copy(hand);
      p1.lerpVectors(p0, p2, 0.5).addScaledVector(UP, -0.16);
      p3.lerpVectors(p2, p4, 0.5).addScaledVector(UP, this.state === 'fly' ? 0.12 : -0.03);
      if (this.state === 'ground' || this.state === 'rewind') p3.y = Math.min(p3.y, floor + 0.25);
    }
    for (const p of this.path) p.y = Math.max(p.y, floor + 0.015);
    this.line.draw((k, p) => this.curve.getPoint(k, p));
  }
}
