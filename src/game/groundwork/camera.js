// La caméra du travail à pied : celle du jeu, derrière toi. Sans toucher à la vue, elle tourne avec le cheval, un peu en
// avance sur lui (il a de la place devant le nez) ; quand il vient à toi, elle passe sur le côté pour voir la caresse. Dès
// que tu regardes ailleurs ou que tu marches, elle te laisse faire.
import { wrapAngle } from '../../sim/groundworkCircle.js';

const WAIT = 1.2; // (s) sans toucher la vue
const STIFF = 2.6; // (1/s) ressort sans rebond
const LEAD = 0.1; // (rad) devant le cheval
const BESIDE = 1; // (rad) face à face : on vous voit de côté, ton dos ne cache pas ses naseaux
const EASE = 3;

export class GroundworkCamera {
  constructor(game) {
    this.game = game;
    this.speed = 0; // (rad/s) du lacet
    this.flow = 0; // (rad/s) du cheval autour de toi, lissé
    this.last = null;
    this.side = 0; // (-1, 1 : de quel côté elle passe quand il est devant toi)
  }

  /** L'angle entre la vue et la ligne qui va de toi à lui. */
  leadOf(move, to, yaw) {
    if (move.mode === 'circle') {
      this.side = 0;
      return move.dir * LEAD;
    }
    const isFacing = move.mode === 'near' || (move.mode === 'come' && move.phase === 'walk');
    if (!isFacing) return 0;
    if (!this.side) this.side = Math.sign(wrapAngle(yaw - to)) || 1;
    return this.side * BESIDE;
  }

  update(dt, S, isWalking) {
    const { rig, player } = this.game;
    if (rig.mode !== 'third') return;
    rig.focus = S.move.mode === 'join' || this.side ? { pair: S.e.position, side: true, scale: S.e.scale ?? 1 } : { pair: S.e.position };
    const to = Math.atan2(S.e.position.x - player.position.x, S.e.position.z - player.position.z);
    const flow = this.last === null ? 0 : wrapAngle(to - this.last) / dt;
    this.last = to;
    this.flow += (flow - this.flow) * Math.min(1, dt * EASE);
    if (isWalking || S.move.mode === 'join' || (rig.idleLook ?? 0) < WAIT) {
      this.speed = 0;
      return;
    }
    const off = wrapAngle(to + this.leadOf(S.move, to, rig.yaw) - rig.yaw);
    this.speed += (off * STIFF * STIFF + 2 * STIFF * (this.flow - this.speed)) * dt;
    rig.yaw += this.speed * dt;
  }
}
