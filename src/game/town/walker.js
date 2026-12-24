// 🚶 Quelqu'un de la ville (un passant, le vacher, le fermier sur son tracteur) : un personnage du jeu qui marche
// tranquillement d'un point à l'autre, s'arrête, s'assoit, fait coucou.

import * as THREE from 'three';

import { disposeModel } from '../models/animalModel.js';
import { CHARACTERS } from '../models/avatarCharacters.js';
import {
  addAvatarShadow, animateAvatarRide, animateAvatarWalk, buildAvatar, removeAvatarShadow, stridePhase, updateAvatarLife,
} from '../models/avatarModel.js';

const PACE = 1.15; // (m/s) : on se promène
const TURN = 4.5; // (rad/s)
const ARRIVED = 0.25; // (m)
const WAVE_UP = 2.5; // (rad) : le bras levé
// Assis : la hanche d'un adulte debout (m), et où vont les pieds et les mains (m, repère du personnage).
const HIP = { adult: 0.9, child: 0.82 };
const SEATED = { gait: 0, phase: 0, posting: false, bob: 0, seatZ: 0, footX: 0.11, footZ: 0.44, kneeOut: 0.12, reinsY: 0.98, reinsZ: 0.3 };
const CLOTHES = [0x4f7a8c, 0xb7693f, 0x6d7f4f, 0x8a4f5c, 0x5b5f86, 0xc9a25a];
const TROUSERS = [0x3a3f4a, 0x5a4a3f, 0x46566b];

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Walker {
  /** scene, world (heightAt), character : un des personnages réalistes du jeu ; seed : ses couleurs de repli. */
  constructor({ scene, world, character, seed = 1 }) {
    this.scene = scene;
    this.world = world;
    const { body, girl } = CHARACTERS[character];
    this.isAdult = body !== 'child';
    this.avatar = buildAvatar({
      skin: 0xe0ac86, hair: 0x4a3222, hairStyle: girl ? 'long' : 'short', top: CLOTHES[seed % CLOTHES.length], bottom: TROUSERS[seed % TROUSERS.length],
      shoes: 0x3b2a20, hat: false, character, body,
    }, seed);
    this.root = new THREE.Group();
    this.root.userData.visitor = this; // (son ombre au sol, sur téléphone : castBlobs.js)
    this.root.add(this.avatar.root);
    addAvatarShadow(this.avatar, this.root);
    scene.add(this.root);
    this.path = [];
    this.heading = 0;
    this.speed = 0;
    this.phase = seed;
    this.time = seed;
    this.pace = PACE * (this.isAdult ? 1 : 1.12) * (0.92 + (seed % 5) * 0.04);
    this.life = { speed: 0, busy: false };
    this.seat = null;
    this.waveFor = 0;
  }

  get position() {
    return this.root.position;
  }

  place(x, z, heading = this.heading) {
    this.root.position.set(x, this.world.heightAt(x, z), z);
    this.heading = heading;
    this.root.rotation.y = heading;
  }

  /** Marche de point en point, puis onArrive. */
  walk(points, onArrive = null) {
    this.standUp();
    this.path = [...points];
    this.onArrive = onArrive;
  }

  stop() {
    this.path = [];
    this.onArrive = null;
  }

  /** S'assoit : { x, z, y (hauteur de l'assise), heading }. */
  sit(seat) {
    this.seat = seat;
    this.path = [];
    this.speed = 0;
    this.root.position.set(seat.x, seat.floor ?? this.world.heightAt(seat.x, seat.z), seat.z);
    this.heading = seat.heading;
  }

  standUp() {
    if (!this.seat) return;
    this.seat = null;
    this.avatar.root.position.set(0, 0, 0);
  }

  wave(seconds = 2) {
    this.waveFor = seconds;
  }

  /** Se tourne vers un point, à l'arrêt. */
  face(p, dt) {
    this.turnTo(Math.atan2(p.x - this.position.x, p.z - this.position.z), dt);
  }

  turnTo(heading, dt) {
    const diff = wrap(heading - this.heading);
    this.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * TURN);
    return diff;
  }

  step(dt) {
    let want = 0;
    const goal = this.isHeld ? null : this.path[0]; // (arrêté : il regarde qui lui parle, plus son chemin)
    const p = this.position;
    if (goal) {
      const dx = goal.x - p.x;
      const dz = goal.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < ARRIVED + this.speed * dt) {
        this.path.shift();
        if (!this.path.length) this.arrived();
      } else {
        const diff = this.turnTo(Math.atan2(dx, dz), dt);
        want = this.pace * Math.max(0.25, Math.cos(Math.min(1.3, Math.abs(diff))));
      }
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 5);
    p.x += Math.sin(this.heading) * this.speed * dt;
    p.z += Math.cos(this.heading) * this.speed * dt;
    p.y = this.world.heightAt(p.x, p.z);
  }

  arrived() {
    const fn = this.onArrive;
    this.onArrive = null;
    fn?.();
  }

  update(dt) {
    this.time += dt;
    this.waveFor = Math.max(0, this.waveFor - dt);
    const { avatar } = this;
    if (this.seat) {
      const seatY = this.seat.y - (this.isAdult ? HIP.adult : HIP.child);
      animateAvatarRide(avatar, { ...SEATED, seatY, footY: 0.09 - seatY });
    } else {
      this.step(dt);
      this.phase += stridePhase(this.speed, dt);
      animateAvatarWalk(avatar, this.phase, this.speed);
    }
    this.root.rotation.y = this.heading;
    this.life.speed = this.speed;
    this.life.busy = this.waveFor > 0 || !!this.seat;
    updateAvatarLife(avatar, dt, this.life);
    if (this.waveFor > 0) this.raiseHand();
  }

  raiseHand() {
    const k = Math.min(1, this.waveFor * 3);
    this.avatar.arms[0].rotation.set(0, 0, (WAVE_UP + Math.sin(this.time * 7) * 0.32) * k);
    this.avatar.elbows[0].rotation.set(-0.35, 0, 0);
  }

  dispose() {
    this.scene.remove(this.root);
    disposeModel(this.avatar.root);
    removeAvatarShadow(this.avatar);
  }
}
