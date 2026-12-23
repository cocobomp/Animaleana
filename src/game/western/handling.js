// 🤠 Les commandes d'une épreuve western : celles de la balade (joystick, élan, foulées : src/game/Player.js), avec un
// cheval qui se rassemble et tourne serré (src/sim/western.js). Posé sur player.handling pendant l'épreuve.

import { collectedAids, collectedPace, collectedTurn, training, wrapAngle } from '../../sim/western.js';

const FOLLOW = 2.8; // (la caméra suit le cheval plus vite que dans les autres séances : il tourne court)
const PULLED = 2.2; // (rad : le joystick tiré vers soi)
const SPIN_AT = 0.5; // (rad : assez de côté pour demander un spin)
const SPIN_RATE = 3.6; // (rad/s)
const SPIN_EASE = 5;
const STANDING = 0.7; // (m/s)

export class WesternHandling {
  constructor(entity, type, gait = 'gallop') {
    this.scale = entity.scale;
    this.train = training(entity.data, type);
    this.gait = gait;
    this.aids = collectedAids(this.train);
    this.follow = FOLLOW;
    this.hold = false; // (il s'arrête et ne bouge plus tout seul)
    this.canBack = false; // (tirer le joystick vers soi le fait reculer)
    this.canSpin = false; // (à l'arrêt, le joystick de côté le fait pivoter sur place)
    this.pulling = false;
    this.spinning = 0;
    this.stick = null; // (écart entre le joystick et le cap, null : lâché)
    this.turn = this.turn.bind(this);
  }

  /** La vitesse (m/s) à cette image : max, celle de l'allure ; diff : écart entre le joystick et le cap (null : lâché). */
  pace(max, diff, speed) {
    this.stick = diff;
    this.pulling = diff !== null && Math.abs(diff) > PULLED && this.canBack;
    const wantsSpin = this.canSpin && diff !== null && Math.abs(diff) > SPIN_AT && speed < STANDING;
    if (!wantsSpin) this.spinning = 0;
    else if (!this.spinning) this.spinning = Math.sign(diff);
    if (this.hold || this.pulling || this.spinning) return 0;
    return diff === null ? max : collectedPace(max, diff, this);
  }

  turn(turn, diff, speed, scale, dt) {
    if (this.pulling || this.hold) return turn * Math.exp(-8 * dt);
    if (this.spinning) return turn + (this.spinning * SPIN_RATE - turn) * (1 - Math.exp(-SPIN_EASE * dt));
    return collectedTurn(turn, wrapAngle(diff), { speed, scale, train: this.train, dt });
  }
}
