// Le bras droit de la cavalière au lasso : au repos sur la cuisse, levé au-dessus de la tête où le poignet mène la boucle,
// lancé vers l'avant, puis à la corde près du pommeau. Il passe d'un geste à l'autre sans à-coup. Les rênes sont dans la
// main gauche (Player.reinHand).
import * as THREE from 'three';

import { armIK, rootToTorso } from '../models/avatarRig.js';

const RIGHT = 1;
const EASE = { idle: 9, spin: 11, throw: 26, hold: 9, reach: 8, free: 9 };
const ARM = 0.5; // (m : la longueur du bras, presque tendu)
const THROW_TIME = 0.42; // (s : le bras reste tendu vers le veau)
// Décalages depuis l'épaule droite (repère du torse : -x à droite, +y en haut, +z devant).
const REST = new THREE.Vector3(-0.12, -0.33, 0.24);
const HIGH = new THREE.Vector3(-0.05, 0.42, 0.06);
const FAR = new THREE.Vector3(0.02, 0.2, 0.48);
const WRIST = 0.075;
const POLES = {
  idle: new THREE.Vector3(-0.8, -0.5, -0.5),
  spin: new THREE.Vector3(-1, 0.1, 0.1),
  throw: new THREE.Vector3(-0.7, -0.4, 0),
  reach: new THREE.Vector3(-0.6, -0.7, -0.2),
  hold: new THREE.Vector3(-0.8, -0.6, -0.4),
};
const _want = new THREE.Vector3();

export class RoperArm {
  constructor(player) {
    this.player = player;
    this.offset = REST.clone();
    this.pole = POLES.idle.clone();
    this.hand = new THREE.Vector3();
    this.horn = new THREE.Vector3();
    this.gesture = 'idle';
    this.t = 0;
  }

  set(gesture) {
    if (this.gesture === gesture) return;
    this.gesture = gesture;
    this.t = 0;
  }

  /** Tend la main vers un point du monde (le loquet d'un portail). */
  reachFor(target) {
    this.target = target.clone();
    this.set('reach');
  }

  /** phi : l'angle de la boucle (le poignet tourne avec elle). Met à jour this.hand et this.horn (repère du monde). */
  update(dt, phi) {
    const { avatar: a, ride0, mount } = this.player;
    if (!a || !mount) return;
    this.t += dt;
    if (this.gesture === 'throw' && this.t > THROW_TIME) this.set('idle');
    const seat = ride0 ? { y: ride0.reinsY, z: ride0.reinsZ } : { y: 1.5, z: 0.35 };
    this.horn.set(0, seat.y - 0.05, seat.z - 0.06);
    a.root.updateWorldMatrix(true, false);
    if (this.gesture !== 'free') this.reach(a, dt, phi); // (free : le jeu mène ce bras, la caresse par exemple)
    a.root.updateWorldMatrix(false, true);
    a.hands[RIGHT].getWorldPosition(this.hand);
    a.root.localToWorld(this.horn);
  }

  reach(a, dt, phi) {
    const shoulder = a.arms[RIGHT].position;
    this.wanted(a, shoulder, phi);
    this.offset.lerp(_want, 1 - Math.exp(-EASE[this.gesture] * dt));
    this.pole.lerp(POLES[this.gesture], 1 - Math.exp(-10 * dt));
    armIK(a, RIGHT, _want.copy(shoulder).add(this.offset), this.pole, 1);
  }

  wanted(a, shoulder, phi) {
    if (this.gesture === 'spin') _want.set(HIGH.x + Math.sin(phi) * WRIST, HIGH.y + 0.02 * Math.cos(phi), HIGH.z + Math.cos(phi) * WRIST);
    else if (this.gesture === 'throw') _want.copy(FAR);
    else if (this.gesture === 'hold') {
      _want.copy(this.horn).setX(-0.06);
      _want.y += 0.05;
      rootToTorso(a, _want).sub(shoulder);
    } else if (this.gesture === 'reach') {
      rootToTorso(a, a.root.worldToLocal(_want.copy(this.target))).sub(shoulder);
      _want.clampLength(0, ARM);
    } else _want.copy(REST);
  }
}
