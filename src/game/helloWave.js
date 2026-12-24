// 👋 Le bonjour d'un personnage (visiteur, client, élève, passant, vendeuse) : la main monte à côté de la tête, coude plié,
// se balance deux ou trois fois, puis le bras redescend. Il regarde celle qu'il salue, et ne recommence que si elle est
// toujours là, bien plus tard. Avant, le bras restait tendu en l'air tant qu'il attendait.
import * as THREE from 'three';

import { gfx } from './gfx.js';
import { armIK } from './models/avatarRig.js';

/** Le bras monte, puis redescend (s) ; pace : va-et-vient de la main (rad/s) ; late : retard du poignet (rad). */
const HELLO = { up: 0.42, down: 0.55, pace: 11, late: 0.9 };
/** Durée d'un bonjour (s), et le moins possible entre la montée et la descente. */
export const HELLO_TIME = 1.9;
const WAVE_MIN = 0.4;
/** On salue celle qui est à moins de ça (m), une première fois après first s, puis pas avant again + more s. */
export const HELLO_NEAR = 8;
const AGAIN = { first: 0.25, again: 10, more: 2 };
/** La main (m, depuis l'épaule : dehors, en haut, devant), son balancement, et ce qu'elle dépasse en arrivant. */
const HAND = { out: 0.185, up: 0.25, ahead: 0.12, swing: 0.075, over: 0.035 };
/** Le coude reste en bas, un peu dehors ; le poignet suit la main (rad). */
const ELBOW = { out: 0.62, down: -1, ahead: 0.1 };
const WRIST = 0.3;
/** Le corps suit : le buste s'écarte du bras levé, la tête se penche, un petit signe de tête au début (rad). */
const BODY = { lean: 0.045, tilt: 0.1, nod: 0.1 };
/** Celle qu'on regarde : le corps ne tourne que si elle est trop de côté (rad), à cette vitesse (rad/s). */
const TURN = { from: 0.7, to: 0.12, speed: 3.2 };

const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _hand = new THREE.Vector3();
const _pole = new THREE.Vector3();

/** De combien le bras est levé (0 à 1), t s après le début d'un bonjour de length s. */
export function raised(t, length = HELLO_TIME) {
  if (t <= 0 || t >= length) return 0;
  return ease(clamp01(t / HELLO.up)) * ease(clamp01((length - t) / HELLO.down));
}

export class HelloWave {
  /** hand : la main levée (0 gauche, 1 droite) ; delay : s d'attente en plus la première fois (chacun son tour). */
  constructor(hand = 1, { delay = 0 } = {}) {
    this.hand = hand;
    this.t = Infinity; // (s depuis le début du bonjour)
    this.length = HELLO_TIME;
    this.wait = AGAIN.first + delay;
  }

  get isOn() {
    return this.t < this.length;
  }

  /** Un bonjour, tout de suite (delay : dans tant de s) ; le bras déjà levé reste levé plus longtemps, sans à-coup. */
  greet({ seconds = HELLO_TIME, delay = 0 } = {}) {
    const isUp = this.isOn && this.t < this.length - HELLO.down;
    if (this.isOn && !isUp) return;
    if (!isUp) this.t = -delay;
    this.length = Math.max(isUp ? this.t + seconds : seconds, HELLO.up + WAVE_MIN + HELLO.down);
    this.wait = this.length - this.t + AGAIN.again + Math.random() * AGAIN.more;
  }

  /** Une image. isWaiting : il attend la joueuse, à l'arrêt ; distance : où elle est (m). */
  update(dt, isWaiting = false, distance = Infinity) {
    this.t += dt;
    this.wait -= dt;
    if (isWaiting && this.wait <= 0 && distance < HELLO_NEAR) this.greet();
  }

  /** Il s'en va : le bras redescend. */
  stop() {
    if (this.isOn) this.length = Math.min(this.length, Math.max(this.t, 0) + HELLO.down);
  }

  /** Le geste, par-dessus l'attente (après updateAvatarLife). */
  pose(a) {
    const k = raised(this.t, this.length);
    if (k <= 0) return;
    const i = this.hand;
    const s = i === 0 ? 1 : -1;
    const beat = (this.t - HELLO.up * 0.6) * HELLO.pace;
    const swing = gfx.calm ? 0 : k;
    const { x, y, z } = a.arms[i].position;
    // (elle arrive un peu trop haut, puis se pose)
    const over = HAND.over * Math.sin(Math.PI * clamp01(this.t / (HELLO.up * 2)));
    _hand.set(x + s * (HAND.out + HAND.swing * Math.sin(beat) * swing), y + HAND.up + over, z + HAND.ahead);
    armIK(a, i, _hand, _pole.set(s * ELBOW.out, ELBOW.down, ELBOW.ahead), k);
    a.hands[i].rotation.set(0, 0, s * WRIST * Math.sin(beat - HELLO.late) * swing);
    a.torso.rotation.z += s * BODY.lean * k;
    a.head.rotation.z -= s * BODY.tilt * k;
    a.head.rotation.x += BODY.nod * Math.sin(Math.PI * clamp01(this.t / 0.7));
  }
}

/** Où est p pour quelqu'un placé en at et tourné vers heading (rad, positif à sa gauche). */
export const bearingOf = (p, at, heading) => wrap(Math.atan2(p.x - at.x, p.z - at.z) - heading);

/**
 * Se tourne vers p quand il est trop de côté, sans pivoter à chacun de ses pas (la tête et les yeux font le reste).
 * who : { position, heading } ; renvoie l'angle qui reste, pour le regard (updateAvatarLife, o.face).
 */
export function turnToSee(who, p, dt) {
  const off = bearingOf(p, who.position, who.heading);
  if (Math.abs(off) > TURN.from) who.isTurning = true;
  if (Math.abs(off) < TURN.to) who.isTurning = false;
  if (!who.isTurning) return off;
  const step = Math.sign(off) * Math.min(Math.abs(off), dt * TURN.speed);
  who.heading += step;
  return off - step;
}
