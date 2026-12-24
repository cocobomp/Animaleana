// Le stick de travail dans ta main, et la petite corde qui se balance au bout. Il montre à ton cheval où aller : il ne le
// touche jamais (le geste vient de src/game/groundwork/handler.js).
import * as THREE from 'three';

import { disposeModel } from '../models/animalModel.js';
import { STICK, workStickModel } from '../models/groundworkTools.js';
import { RopeLine } from './ropeLine.js';

const CORD = { rows: 9, step: 0.055, r: 0.0042, color: 'white' }; // (m) une corde d'à peu près un avant-bras
const GRAVITY = 9.8;
const DRAG = 0.965; // (part de son élan gardée à chaque image à 60 i/s)
const STEP = 1 / 60;
const STEPS_MAX = 3;
const PASSES = 5;
const GROW_TIME = 0.22; // (s) il arrive dans ta main
const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _tip = new THREE.Vector3();

export class StickInHand {
  constructor(scene, color) {
    this.scene = scene;
    this.mesh = workStickModel(color);
    this.mesh.traverse((o) => {
      o.frustumCulled = false;
      o.userData.handheld = true; // (se voit aussi dans un bâtiment : src/game/insideView.js)
    });
    scene.add(this.mesh);
    this.cord = new RopeLine(scene, CORD);
    this.last = this.cord.points.map((p) => p.clone());
    this.age = 0;
    this.left = 0;
  }

  /** end : ta main ; dir : où pointe le stick (monde) ; ground : le sol (m). */
  update(dt, { end, dir, ground }) {
    this.age += dt;
    const k = Math.min(1, this.age / GROW_TIME);
    this.mesh.position.copy(end);
    this.mesh.quaternion.setFromUnitVectors(_up, dir);
    this.mesh.scale.setScalar(Math.max(0.01, 1 - (1 - k) ** 3));
    _tip.copy(end).addScaledVector(dir, (STICK.length - STICK.hold + 0.012) * this.mesh.scale.y);
    if (this.age === dt) this.hang(_tip);
    this.left = Math.min(STEPS_MAX * STEP, this.left + dt);
    for (; this.left >= STEP; this.left -= STEP) this.swing();
    this.pull(_tip, ground);
    this.cord.shape();
  }

  /** Au départ, elle pend tout droit. */
  hang(tip) {
    this.cord.points.forEach((p, i) => p.set(tip.x, tip.y - i * CORD.step, tip.z));
    this.last.forEach((p, i) => p.copy(this.cord.points[i]));
  }

  /** Un pas de balancement : l'élan de chaque nœud, et la pesanteur. */
  swing() {
    for (let i = 1; i < CORD.rows; i++) {
      const p = this.cord.points[i];
      _d.subVectors(p, this.last[i]).multiplyScalar(DRAG);
      this.last[i].copy(p);
      p.add(_d).y -= GRAVITY * STEP * STEP;
    }
  }

  /** Attachée au bout du stick, elle ne s'étire pas et ne rentre pas dans le sol. */
  pull(tip, ground) {
    const { points } = this.cord;
    points[0].copy(tip);
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 1; i < CORD.rows; i++) {
        _d.subVectors(points[i], points[i - 1]);
        const off = _d.length() - CORD.step;
        _d.setLength(off * (i === 1 ? 1 : 0.5));
        points[i].sub(_d);
        if (i > 1) points[i - 1].add(_d);
        points[i].y = Math.max(ground + CORD.r, points[i].y);
      }
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    disposeModel(this.mesh);
    this.cord.dispose();
  }
}
