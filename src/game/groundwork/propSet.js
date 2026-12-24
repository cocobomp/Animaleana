// Des objets posés autour de toi (barres, obstacle, plots) : ils tombent en place l'un après l'autre avec un petit rebond,
// et rentrent dans le sol quand on s'en va. Tout est libéré à la fin.
import * as THREE from 'three';

import { reducedMotion } from '../../ui/dom.js';
import { disposeModel } from '../models/animalModel.js';

const IN = 0.34; // (s)
const EACH = 0.09; // (s) l'un après l'autre
const OUT = 0.18;
const DROP = 0.55; // (m) d'où ils tombent
const HIT = 0.55; // (part du temps) ils touchent le sol
const BOUNCE = 0.045; // (m)

export class PropSet {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.root = new THREE.Group();
    this.pieces = [];
    this.isLeaving = false;
    this.outT = 0;
    scene.add(this.root);
  }

  /** Pose un objet : son milieu, son cap. */
  put(mesh, { x, z, yaw = 0 }) {
    const y = this.world.heightAt(x, z);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.visible = false;
    this.root.add(mesh);
    this.pieces.push({ mesh, y, t: reducedMotion() ? IN : -this.pieces.length * EACH, isDown: false });
  }

  leave() {
    this.isLeaving = true;
  }

  /** Vrai quand il ne reste plus rien à montrer. */
  get isGone() {
    return this.isLeaving && this.outT >= (reducedMotion() ? 0 : OUT);
  }

  /** Une image. onDown() : un objet vient de toucher le sol. */
  update(dt, onDown) {
    if (this.isLeaving) {
      this.outT += dt;
      const k = Math.max(0.01, 1 - (this.outT / OUT) ** 2);
      for (const p of this.pieces) p.mesh.scale.setScalar(k);
      return;
    }
    for (const p of this.pieces) if (p.t <= IN) this.fall(p, dt, onDown);
  }

  fall(p, dt, onDown) {
    p.t += dt;
    const k = Math.min(1, p.t / IN);
    p.mesh.visible = p.t > 0;
    if (k < HIT) {
      p.mesh.position.y = p.y + DROP * (1 - (Math.max(0, k) / HIT) ** 2);
      p.mesh.scale.setScalar(0.6 + 0.4 * (Math.max(0, k) / HIT));
      return;
    }
    p.mesh.scale.setScalar(1);
    p.mesh.position.y = p.y + BOUNCE * Math.sin((Math.PI * (k - HIT)) / (1 - HIT)) * (1 - k);
    if (p.isDown) return;
    p.isDown = true;
    onDown?.(p.mesh.position);
  }

  dispose() {
    this.scene.remove(this.root);
    disposeModel(this.root);
  }
}
