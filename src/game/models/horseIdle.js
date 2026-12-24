// Les petites vies d'un cheval à l'arrêt, par-dessus sa pose (horseReal.js) : il te regarde quand tu approches, il
// s'ébroue (tête et encolure secouées, la crinière suit), il se gratte le flanc du bout du nez. Rien quand il est monté,
// qu'il dort, qu'il mange ou qu'une activité le mène.

import * as THREE from 'three';

import { claimGesture } from './idleGestures.js';

const NEAR = 7.5; // (m : il te suit du regard)
const LOOK_MAX = 0.95;
export const IDLE_MOVES = { shake: 1.15, flank: 3.4, nod: 1.3 };
const WAIT = [9, 22];
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

/** Montée, tenue et retour d'un geste : 0 → 1 → 0. */
const swell = (t, T, edge) => smooth(clamp(t / edge, 0, 1)) * smooth(clamp((T - t) / edge, 0, 1));

export class HorseIdle {
  constructor(model) {
    this.model = model;
    this.look = 0;
    this.move = null;
    this.t = 0;
    this.side = 1;
    this.wait = WAIT[0] + Math.random() * WAIT[1];
  }

  /** free : rien ne l'occupe ; graze : 0 tête haute, 1 à l'herbe ; to : cap (rad, repère du cheval) de la joueuse, ou null. */
  update(dt, { free, graze = 0, to = null, dist = Infinity }) {
    const want = free && to !== null && dist < NEAR && Math.abs(to) < 2.2 && graze < 0.4 ? clamp(to, -LOOK_MAX, LOOK_MAX) : 0;
    this.look += (want - this.look) * (1 - Math.exp(-dt * 2.6));
    this.plan(dt, free, graze);
    let yawN = this.look * 0.55;
    let yawH = this.look * 0.4;
    let pitchN = 0;
    let pitchH = 0;
    let rollN = 0;
    let rollH = 0;
    if (this.move === 'shake') {
      const k = swell(this.t, IDLE_MOVES.shake, 0.25);
      rollN = Math.sin(this.t * 24) * 0.09 * k;
      rollH = Math.sin(this.t * 24 - 0.8) * 0.26 * k;
      pitchN = 0.18 * k;
    } else if (this.move === 'flank') {
      const k = swell(this.t, IDLE_MOVES.flank, 0.8);
      yawN = yawN * (1 - k) + this.side * 0.85 * k;
      yawH = yawH * (1 - k) + this.side * 0.75 * k;
      pitchN = 0.28 * k;
      pitchH = Math.sin(this.t * 13) * 0.05 * k;
    } else if (this.move === 'nod') {
      const k = swell(this.t, IDLE_MOVES.nod, 0.3);
      pitchN = Math.sin(this.t * 9) * 0.1 * k;
      pitchH = Math.sin(this.t * 9 - 0.6) * 0.12 * k;
    }
    if (Math.abs(yawN) + Math.abs(pitchN) + Math.abs(rollN) > 1e-3) this.turn(this.model.neck, pitchN, yawN, rollN);
    if (Math.abs(yawH) + Math.abs(pitchH) + Math.abs(rollH) > 1e-3) this.turn(this.model.head, pitchH, yawH, rollH);
  }

  plan(dt, free, graze) {
    if (this.move) {
      this.t += dt;
      // (dérangé : il termine vite)
      if (!free) this.t += dt * 3;
      if (this.t >= IDLE_MOVES[this.move]) this.move = null;
      return;
    }
    if (!free || graze > 0.3) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = WAIT[0] + Math.random() * WAIT[1];
    const r = Math.random();
    const kind = r < 0.45 ? 'shake' : r < 0.75 ? 'flank' : 'nod';
    const at = this.model.root.matrixWorld.elements;
    if (!claimGesture(kind, this, { x: at[12], z: at[14] })) return; // (un voisin le fait déjà : une autre fois)
    this.move = kind;
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.t = 0;
  }

  turn(bone, x, y, z) {
    bone.quaternion.premultiply(_q.setFromEuler(_e.set(x, y, z)));
  }
}
