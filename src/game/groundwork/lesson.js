// L'exercice du moment (travail à pied) : le but, son avancée, les étoiles, le bravo, et ce que le cheval y gagne.
// Règles : src/sim/groundwork.js.
import { audio } from '../audio.js';
import { t, ta } from '../../i18n.js';
import {
  GROUNDWORK, exercise, finishExercise, newGoal, nextExercise, starsEarned, topGait, trackGoal, weakestExercise,
} from '../../sim/groundwork.js';
import { GAITS } from '../../sim/groundworkGait.js';
import { gearBonus } from '../../sim/groundworkGear.js';

const NEXT_AFTER = 2.6; // (s) le bravo, puis l'exercice suivant
const PET_AFTER = 250; // (ms)
const PET_NEED = 3; // (points de tendresse)
const SAY_AGAIN = 5; // (s) « pas la place ici » : pas à chaque image
const WOBBLE_MAX = 0.6; // (m) un écart au cercle compte au plus pour ça
const WOBBLE_GAIN = 2.5; // 0,4 m d'écart en moyenne : plus du tout régulier

export class Lesson {
  constructor(game, pad, S) {
    this.game = game;
    this.pad = pad;
    this.S = S;
    this.saidT = 0;
    this.next();
  }

  /** L'exercice suivant avec ce cheval (ou celui où il manque des étoiles ; il sait tout : tu joues librement). */
  next(id = nextExercise(this.S.a) ?? weakestExercise(this.S.a)) {
    this.goal = id ? newGoal(id) : null;
    this.kept = null;
    this.wait = null;
    this.wobble = 0;
    this.wobbleT = 0;
  }

  get exercise() {
    return this.goal && exercise(this.goal.id);
  }

  /** Ce qui doit être posé autour de toi : pour l'exercice, et encore un instant quand il vient d'être réussi. */
  get props() {
    return this.goal ? this.exercise.props ?? null : this.kept;
  }

  /** Une image. frame : comme trackGoal ; renvoie vrai si l'exercice affiché a changé. */
  update(dt, frame) {
    this.saidT -= dt;
    this.steady(dt, frame.gait);
    if (this.goal) return this.advance(dt, frame);
    if (this.wait === null) return false;
    this.wait -= dt;
    if (this.wait > 0) return false;
    this.next();
    return true;
  }

  /** Il garde bien le cercle ? (écart moyen, pour les étoiles) */
  steady(dt, gait) {
    const { move, room } = this.S;
    if (move.mode !== 'circle' || gait === 'halt') return;
    const d = Math.hypot(move.x - room.circle.x, move.z - room.circle.z);
    this.wobble += Math.min(WOBBLE_MAX, Math.abs(d - move.r)) * dt;
    this.wobbleT += dt;
  }

  advance(dt, frame) {
    const r = trackGoal(this.goal, frame, dt);
    this.pad.progress(r.value, r.need);
    if (r.done) {
      this.win();
      return true;
    }
    if (r.isUp) {
      audio.minigame('good');
      this.S.e.emit('💚', 1);
    }
    return false;
  }

  /** Réussi : étoiles, gains, bravo. */
  win() {
    const g = this.game;
    const { a, e } = this.S;
    const { id } = this.goal;
    const steady = this.wobbleT ? Math.max(0, 1 - (this.wobble / this.wobbleT) * WOBBLE_GAIN) : 1;
    const bonus = gearBonus(id, (item) => this.S.has(item));
    const r = finishExercise(a, id, starsEarned(a, this.goal, { steady, bonus }), g.day);
    this.kept = this.props;
    this.goal = null;
    this.wait = NEXT_AFTER;
    e.emit('⭐', r.stars);
    audio.ui('levelUp');
    this.pad.win({ title: t(`gw_ex_${id}`), stars: r.stars, isFirst: r.isFirst, badge: r.badge ? t(`gw_badge_${r.badge}`) : null });
    if (r.isFirst) g.xp('trick');
  }

  /** Il est venu : une caresse, et il est content. isStillHere : la séance continue, il est toujours devant toi. */
  praise(isStillHere) {
    const { a, e } = this.S;
    a.needs.affection = Math.min(100, (a.needs.affection ?? 50) + PET_NEED);
    setTimeout(() => {
      if (!isStillHere()) return;
      this.S.handler.stroke(e);
      e.emit('💕', 3);
      audio.animal('horse', 'happy', a.id);
    }, PET_AFTER);
  }

  /** Pas la place, ou fatigué : dit gentiment. Renvoie vrai s'il faut arrêter (il est épuisé). */
  advise() {
    const { a, move, room } = this.S;
    if ((a.needs?.energy ?? 100) < GROUNDWORK.minEnergy) {
      this.game.ui.toast(ta('gw_tired', a), 5000);
      return true;
    }
    if (move.mode !== 'circle' || move.gait === 'halt') return false;
    if (GAITS.indexOf(move.gait) > GAITS.indexOf(topGait(a))) move.gait = topGait(a);
    if (!room.circle.ok && this.saidT <= 0) {
      this.saidT = SAY_AGAIN;
      this.pad.say(t('gw_noRoom'));
    }
    return false;
  }
}
