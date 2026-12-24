// 🚗 Ton personnage au volant : assis dans son siège, les deux mains sur le volant (elles tournent avec lui), un pied à la
// pédale ; il respire, cligne des yeux et jette un coup d'œil au rétroviseur. Vu de son siège, sa tête s'efface : on voit
// ses propres bras. Avant, la voiture roulait toute seule.

import * as THREE from 'three';

import { disposeModel } from '../models/animalModel.js';
import { buildAvatar } from '../models/avatarModel.js';
import { restHips } from '../models/avatarPelvis.js';
import { armIK, footTo, legReach, RIG, rootToTorso, updateAvatarLife } from '../models/avatarRig.js';

const LEAN = -0.1; // (rad) : le dos contre le siège
const NOD = 0.06; // … et la tête qui regarde la route
// Mains à « dix heures dix » (rad sur le cercle) ; le cercle est dans le creux des doigts : la paume en dehors, et du côté
// du conducteur (m).
const HANDS = { at: 0.42, out: 0.03, near: 0.03 };
const ELBOW = { side: 0.55, down: -1, back: -0.35 };
const WRIST = { x: -0.25, z: 0.12 };
// Pieds (m, depuis la hanche, à l'échelle du personnage) : le droit à la pédale, le gauche à côté.
const FEET = { x: 0.1, ahead: 0.56, down: 0.3, pedal: 0.05, tilt: -0.5 };
// Coup d'œil au rétroviseur : tous les, pendant (s), et de combien il tourne la tête (rad).
const GLANCE = { every: 7, spread: 5, lasts: 1.1, yaw: -0.5, pitch: -0.05, ease: 7 };
const HIDDEN = 1e-3; // (l'échelle de la tête, vue de ses propres yeux)

const _t = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const RIDING = { riding: true };

export class Driver {
  /** car : le modèle du véhicule (vehicles.js) : son groupe, son volant (steering) et la place du conducteur (driverSeat). */
  constructor(look, car) {
    this.car = car;
    this.avatar = buildAvatar({ ...look, isPlayer: true });
    this.headScale = this.avatar.head.scale.x;
    this.seat = new THREE.Group();
    const { x, y, z, scale } = car.driverSeat;
    this.seat.position.set(x, y - RIG.hipY * scale, z);
    this.seat.scale.setScalar(scale);
    this.seat.add(this.avatar.root);
    car.group.add(this.seat);
    this.glance = 0;
    this.glanceIn = GLANCE.every;
    this.update(0);
  }

  /** Vu de ses propres yeux : sans sa tête, qui cacherait tout. */
  setInside(isInside) {
    this.avatar.head.scale.setScalar(isInside ? HIDDEN : this.headScale);
  }

  update(dt) {
    const a = this.avatar;
    restHips(a);
    a.root.position.set(0, 0, 0);
    this.look(dt);
    this.sitLegs();
    this.holdWheel();
    updateAvatarLife(a, dt, RIDING);
  }

  /** Il regarde la route, et de temps en temps le rétroviseur. */
  look(dt) {
    this.glanceIn -= dt;
    if (this.glanceIn < -GLANCE.lasts) this.glanceIn = GLANCE.every + Math.random() * GLANCE.spread;
    const want = this.glanceIn < 0 ? 1 : 0;
    this.glance += (want - this.glance) * Math.min(1, dt * GLANCE.ease);
    const { torso, head } = this.avatar;
    torso.rotation.set(LEAN, 0, 0);
    head.rotation.set(NOD - LEAN + GLANCE.pitch * this.glance, GLANCE.yaw * this.glance, 0);
  }

  sitLegs() {
    const a = this.avatar;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const isPedal = i === 1;
      _t.set(s * FEET.x, RIG.hipY - FEET.down, FEET.ahead + (isPedal ? FEET.pedal : 0));
      legReach(a, i, _t, _pole.set(s * 0.12, 1, 0.2));
      footTo(a, i, _q.setFromEuler(_e.set(FEET.tilt, 0, 0)));
    }
  }

  /** Les mains sur le cercle du volant, où qu'il soit tourné. */
  holdWheel() {
    const a = this.avatar;
    const { steering, wheelRadius } = this.car;
    this.car.group.updateWorldMatrix(true, true);
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const r = wheelRadius + HANDS.out;
      _t.set(s * Math.cos(HANDS.at) * r, Math.sin(HANDS.at) * r, -HANDS.near);
      a.root.worldToLocal(steering.localToWorld(_t));
      rootToTorso(a, _t);
      armIK(a, i, _t, _pole.set(s * ELBOW.side, ELBOW.down, ELBOW.back), 1);
      a.hands[i].rotation.set(WRIST.x, 0, s * WRIST.z);
    }
  }

  dispose() {
    this.seat.removeFromParent();
    disposeModel(this.avatar.root);
  }
}
