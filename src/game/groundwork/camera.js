// La caméra du travail à pied : celle du jeu, derrière toi. Sans toucher à la vue, elle tourne avec le cheval, un peu en
// avance sur lui (il a de la place devant le nez) ; dès que tu regardes ailleurs ou que tu marches, elle te laisse faire.
import { wrapAngle } from '../../sim/groundworkCircle.js';

const WAIT = 1.2; // (s) sans toucher la vue
const STIFF = 2.6; // (1/s) ressort sans rebond
const LEAD = 0.1; // (rad) devant le cheval
const EASE = 3;

export class GroundworkCamera {
  constructor(game) {
    this.game = game;
    this.speed = 0; // (rad/s) du lacet
    this.flow = 0; // (rad/s) du cheval autour de toi, lissé
    this.last = null;
  }

  update(dt, S, isWalking) {
    const { rig, player } = this.game;
    if (rig.mode !== 'third') return;
    rig.focus = S.move.mode === 'join' ? { pair: S.e.position, side: true, scale: S.e.scale ?? 1 } : { pair: S.e.position };
    const to = Math.atan2(S.e.position.x - player.position.x, S.e.position.z - player.position.z);
    const flow = this.last === null ? 0 : wrapAngle(to - this.last) / dt;
    this.last = to;
    this.flow += (flow - this.flow) * Math.min(1, dt * EASE);
    if (isWalking || S.move.mode === 'join' || (rig.idleLook ?? 0) < WAIT) {
      this.speed = 0;
      return;
    }
    const lead = S.move.mode === 'circle' ? S.move.dir * LEAD : 0;
    const off = wrapAngle(to + lead - rig.yaw);
    this.speed += (off * STIFF * STIFF + 2 * STIFF * (this.flow - this.speed)) * dt;
    rig.yaw += this.speed * dt;
  }
}
