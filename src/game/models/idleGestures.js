// Gestes d'une bête à l'arrêt, par-dessus sa pose : elle s'ébroue (tête et oreilles secouées), relève la tête et écoute,
// se tourne vers son flanc pour chasser une mouche, flaire l'herbe. Jamais le même geste que sa voisine au même moment :
// chaque geste note qui le fait (claimGesture, aussi pour les chevaux, horseIdle.js).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';

/** Durée (s) de chaque geste. */
export const GESTURE_TIME = { shake: 1.05, flank: 2.8, listen: 2.7, sniff: 2.4 };
/** Attente entre deux gestes (s). */
const WAIT = [3, 9];
/** Distance (m) sous laquelle deux bêtes ne font pas le même geste ensemble. */
const APART = 14;
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (k) => k * k * (3 - 2 * k);
/** Montée, tenue et retour d'un geste : 0 → 1 → 0. */
const swell = (t, T, edge) => smooth(clamp01(t / edge)) * smooth(clamp01((T - t) / edge));

/** Tirages des gestes, à part de ceux des déplacements : une tête secouée ne change pas où va le troupeau. */
const chance = mulberry32(0x9e57);

/** Dernière bête à avoir fait chaque geste : { who, x, z } (who.move : son geste en cours). */
const last = new Map();

/** who (qui porte move, le geste en cours) peut-elle faire ce geste ici ? Non si une voisine le fait déjà. */
export function claimGesture(kind, who, { x, z }) {
  const other = last.get(kind);
  if (other && other.who !== who && other.who.move === kind && Math.hypot(other.x - x, other.z - z) < APART) {
    last.delete(kind); // (une bête partie au milieu de son geste ne le garde pas pour toujours)
    return false;
  }
  last.set(kind, { who, x, z });
  return true;
}

export class IdleGestures {
  constructor(kinds = Object.keys(GESTURE_TIME), random = chance) {
    this.kinds = kinds;
    this.random = random;
    this.move = null;
    this.t = 0;
    this.side = 1;
    this.wait = this.nextWait() * random();
  }

  nextWait() {
    return WAIT[0] + this.random() * (WAIT[1] - WAIT[0]);
  }

  /** Avance le geste en cours, ou en choisit un. isFree : rien ne l'occupe ; at : où elle est (monde). */
  plan(dt, isFree, at) {
    if (this.move) {
      this.t += isFree ? dt : dt * 4; // (dérangée : elle termine vite)
      if (this.t >= GESTURE_TIME[this.move]) this.move = null;
      return;
    }
    this.wait -= dt; // (le temps passe aussi quand elle broute : la tête relevée, elle s'ébroue)
    if (!isFree || this.wait > 0) return;
    this.wait = this.nextWait();
    const kind = this.kinds[Math.floor(this.random() * this.kinds.length)];
    if (!claimGesture(kind, this, at)) return;
    this.move = kind;
    this.side = this.random() < 0.5 ? 1 : -1;
    this.t = 0;
  }

  /** Pose le geste sur l'encolure, la tête et les oreilles d'une bête (anim : RealSheepAnim et ses filles). */
  apply(anim, dt, isFree) {
    const { neck, head, ears, root } = anim.model;
    const m = root.matrixWorld.elements;
    this.plan(dt, isFree && !gfx.calm, { x: m[12], z: m[14] });
    if (!this.move) return;
    const { t, side } = this;
    const T = GESTURE_TIME[this.move];
    if (this.move === 'shake') {
      const k = swell(t, T, 0.22);
      anim.turn(neck, AZ, Math.sin(t * 24) * 0.08 * k);
      anim.turn(neck, AX, 0.12 * k);
      anim.turn(head, AZ, Math.sin(t * 24 - 0.8) * 0.24 * k);
      ears.forEach((ear, i) => anim.turn(ear, AX, Math.sin(t * 24 - 1.6 + i) * 0.45 * k));
    } else if (this.move === 'flank') {
      const k = swell(t, T, 0.7);
      anim.turn(neck, AY, side * 0.75 * k);
      anim.turn(neck, AX, 0.18 * k);
      anim.turn(head, AY, side * 0.6 * k);
      anim.turn(head, AX, Math.sin(t * 12) * 0.05 * k);
    } else if (this.move === 'listen') {
      const k = swell(t, T, 0.35);
      anim.turn(neck, AX, -0.2 * k);
      anim.turn(head, AY, side * 0.35 * k);
      ears.forEach((ear) => anim.turn(ear, AX, 0.3 * k));
    } else {
      const k = swell(t, T, 0.6);
      anim.turn(neck, AX, (0.45 + Math.sin(t * 5) * 0.04) * k);
      anim.turn(head, AX, Math.sin(t * 10) * 0.03 * k);
    }
  }
}
