// Ce que dit le cheval, au travail à pied : une oreille tournée vers toi, l'encolure un peu vers le dedans du cercle, un
// regard, et ses petites hésitations (il renifle le sol, il secoue la tête). Ajouté à sa pose, juste après son animation.
import * as THREE from 'three';

import { wrapAngle } from '../../sim/groundworkCircle.js';

const LISTEN = { y: 1.05, x: -0.2 }; // (rad) le pavillon tourne vers toi
const EAR_REST = 0.55; // (part) une oreille sur toi, tout le temps
const EAR_EASE = 8;
const INWARD = 0.13; // (rad) l'encolure suit la courbe du cercle
const LOOK = 0.5; // (rad) il tourne la tête vers toi
const BESIDE = [0.75, 1.15]; // (rad) à son épaule, il garde la tête droite : ses naseaux ne passent pas sur ton visage
const ACTS = {
  look: { dur: 1.1, emoji: '❓' },
  sniff: { dur: 1.3 },
  shake: { dur: 0.9 },
  face: { dur: 0.8 },
};
const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const swell = (k) => Math.sin(Math.PI * clamp(k, 0, 1)) ** 0.7;

export class Manners {
  constructor(e) {
    this.e = e;
    this.kind = null;
    this.t = 0;
    this.ear = 0;
    this.earT = 0;
    this.neck = 0;
  }

  /** Il t'a entendu : l'oreille pivote tout de suite. */
  listen() {
    this.earT = 1.1;
  }

  act(kind) {
    this.kind = kind;
    this.t = 0;
    const { emoji } = ACTS[kind];
    if (emoji) this.e.emit(emoji, 1);
  }

  /** Après son animation. move : son mouvement (groundworkMove.js) ; you : ta place. */
  update(dt, move, you) {
    const md = this.e.model;
    if (!md?.neck || !md.head) return;
    const act = ACTS[this.kind];
    if (act && (this.t += dt) > act.dur) this.kind = null;
    const k = this.kind ? swell(this.t / act.dur) : 0;
    const to = wrapAngle(Math.atan2(you.x - this.e.position.x, you.z - this.e.position.z) - this.e.heading);
    this.bend(dt, move, { to, k, md });
    this.listenTo(dt, you, md);
  }

  bend(dt, move, { to, k, md }) {
    const isRound = move.mode === 'circle';
    const isFront = isRound ? 1 : clamp((BESIDE[1] - Math.abs(to)) / (BESIDE[1] - BESIDE[0]), 0, 1);
    let want = isRound ? Math.sign(to) * INWARD : clamp(to, -0.35, 0.35) * 0.6 * isFront;
    if (this.kind === 'look' || this.kind === 'face') want += Math.sign(to) * LOOK * k * (isRound ? 1 : 0.4 * isFront);
    this.neck += (want - this.neck) * Math.min(1, dt * 5);
    md.neck.quaternion.premultiply(_q.setFromAxisAngle(_up, this.neck));
    md.head.quaternion.premultiply(_q.setFromAxisAngle(_up, this.neck * 0.4));
    if (this.kind === 'sniff') {
      md.neck.rotateX(0.75 * k);
      md.head.rotateX(-0.2 * k);
    }
    if (this.kind === 'shake') md.head.rotateZ(Math.sin(this.t * 26) * 0.22 * k);
  }

  listenTo(dt, you, md) {
    if (!md.ears?.length) return;
    this.earT = Math.max(0, this.earT - dt);
    this.ear += ((this.earT > 0 ? 1 : EAR_REST) - this.ear) * Math.min(1, dt * EAR_EASE);
    const isLeft = Math.sin(wrapAngle(Math.atan2(you.x - this.e.position.x, you.z - this.e.position.z) - this.e.heading)) > 0;
    const ear = md.ears.find((o) => (o.userData.side ?? 1) > 0 === isLeft) ?? md.ears[0];
    const s = ear.userData.side ?? 1;
    ear.rotateY(s * LISTEN.y * this.ear);
    ear.rotateX(LISTEN.x * this.ear);
  }
}
