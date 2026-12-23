// Le petit saut sur le cercle (travail à pied) : il prend un peu d'élan, s'envole au-dessus de la barre et retombe en
// douceur. Sa pose est celle des séances d'obstacles (src/game/Activities.js poseJump).
import { HOP, hopHeight, planHop } from '../../sim/groundworkProps.js';
import { poseJump, resetPose } from '../Activities.js';

export class Hop {
  constructor(S) {
    this.S = S;
    this.air = null; // { k, time, speed, length, up }
    this.push = 0; // (m/s) l'élan qu'il prend tout seul avant l'obstacle
  }

  get height() {
    return this.air ? hopHeight(this.air.k, this.air.up) : 0;
  }

  /** Avant les animations. Renvoie vrai quand il vient de retomber. */
  step(dt) {
    const { props, move, body, e } = this.S;
    const scale = e.scale ?? 1;
    const s = props.main?.kind === 'jump' ? props.s : null;
    this.push = 0;
    if (this.air) return this.fly(dt);
    if (s === null || move.gait === 'halt' || s > 0) return false;
    if (s > -HOP.run * scale) this.push = HOP.pace * body.stride;
    const plan = planHop(move.speed, { stride: body.stride, scale });
    if (s < -plan.length / 2) return false;
    this.air = { ...plan, k: 0 };
    move.speed = plan.speed;
    return false;
  }

  fly(dt) {
    this.air.k += dt / this.air.time;
    if (this.air.k < 1) return false;
    this.air = null;
    resetPose(this.S.e);
    return true;
  }

  /** Après les animations : il se ramasse, passe, retombe. */
  pose() {
    if (!this.air) return;
    const { e } = this.S;
    e.model?.steps?.release();
    if (e.model?.steps) e.model.steps.landed.length = 0;
    poseJump(e, {}, this.air.k);
  }

  dispose() {
    if (this.air) resetPose(this.S.e);
    this.air = null;
  }
}
