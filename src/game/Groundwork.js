// 🐴 Le travail à pied, dans la ferme : ton cheval tourne autour de toi, à la longe ou en liberté, là où vous êtes. Tu lui
// parles (plus vite, doucement, change de main, viens), et des exercices se débloquent avec lui.
// Règles : src/sim/groundwork.js (exercices, réponse) et groundworkMove.js (mouvement) ; la séance : groundwork/session.js ;
// les boutons : src/ui/groundworkPad.js. Deux appels par image (Game.frame) : step avant les animations, update après.
import { Session } from './groundwork/session.js';
import { ta } from '../i18n.js';
import { canWork } from '../sim/groundwork.js';
import { GAITS } from '../sim/groundworkGait.js';
import { GroundworkPad, ORDER_KEYS } from '../ui/groundworkPad.js';

const NEAR = 6; // (m) en liberté : assez près pour commencer
const BUTTON_EVERY = 0.25; // (s)
const STICK_FROM = 0.05; // (joystick : tu marches)
/** Au clavier : comme en selle (0 arrêt, 1 pas, 2 trot, 3 galop), et une lettre par ordre. */
const ACTION_KEYS = new Set(['KeyE', 'Enter', 'NumpadEnter']); // (le gros bouton d'action est caché : elles se taisent aussi)
const GAIT_KEYS = { Digit0: 0, Numpad0: 0, Digit1: 1, Digit2: 2, Digit3: 3 };
const ORDERS = Object.fromEntries(Object.entries(ORDER_KEYS).map(([cmd, code]) => [code, cmd]));

export class Groundwork {
  constructor(game) {
    this.game = game;
    this.session = null;
    this.buttonT = 0;
    this.pad = new GroundworkPad({
      onOrder: (cmd) => this.order(cmd), onExit: () => this.session?.leave(), onStart: () => this.start(), onPick: (id) => this.choose(id),
    });
  }

  get active() {
    return !!this.session;
  }

  /** On fait autre chose (en selle, une activité, un voyage, la gestion…) : pas de travail à pied. */
  isElsewhere() {
    const g = this.game;
    return !!(g.player.mount || g.activities.active || g.tripFlow?.active || g.mgmt?.active || g.interiors?.inside || g.photoMode?.active);
  }

  /** Le cheval avec qui on peut commencer : celui que tu mènes, ou celui qui te suit en liberté. */
  candidate() {
    const g = this.game;
    if (this.isElsewhere() || g.profile.tutorial?.done === false) return null;
    const p = g.player.position;
    const isWithMe = (e) => e.data.species === 'horse' && e.data.following && !e.scripted && !e.inside
      && Math.hypot(e.position.x - p.x, e.position.z - p.z) < NEAR;
    return g.leading.led()[0] ?? [...g.entities.values()].find(isWithMe) ?? null;
  }

  /** Commence avec ce cheval. Renvoie vrai si la séance démarre. */
  start(e = this.candidate()) {
    if (!e || this.session) return false;
    const can = canWork(e.data);
    if (!can.ok) {
      this.game.ui.toast(ta(`gw_no_${can.reason}`, e.data), 4500);
      return false;
    }
    this.session = new Session(this.game, this.pad, e);
    this.pad.open();
    this.pad.render(this.session.view());
    return true;
  }

  /** Fini, tout de suite : le cheval redevient celui que tu mènes (ou qui te suit). */
  stop() {
    this.session?.dispose();
    this.session = null;
    this.pad.close();
  }

  dispose() {
    this.stop();
    this.pad.hideStart();
  }

  order(cmd) {
    const S = this.session;
    if (!S || S.isLeaving || this.game.paused) return false;
    const isHeard = S.orders.give(cmd);
    this.pad.render(S.view());
    return isHeard;
  }

  /** Un exercice choisi dans la liste. */
  choose(id) {
    const S = this.session;
    if (!S || S.isLeaving) return;
    S.lesson.choose(id);
    this.pad.render(S.view());
  }

  onKey(code) {
    const S = this.session;
    if (!S) return false;
    if (ACTION_KEYS.has(code)) return true;
    if (ORDERS[code]) {
      this.order(ORDERS[code]);
      return true;
    }
    const want = GAIT_KEYS[code];
    if (want === undefined) return false;
    const at = S.isTurning ? GAITS.indexOf(S.orders.gait) : 0;
    if (want !== at) this.order(want > at ? 'faster' : 'slower');
    return true;
  }

  /** Avant les animations de l'image. */
  step(dt, ctrl) {
    const S = this.session;
    if (!S || dt <= 0) return;
    const g = this.game;
    if (this.isElsewhere() || !S.a.following || g.entities.get(S.a.id) !== S.e) {
      this.stop();
      return;
    }
    const isWalking = Math.hypot(ctrl.move?.x ?? 0, ctrl.move?.y ?? 0) > STICK_FROM || !!g.player.auto;
    const { isOver, isNew } = S.step(dt, isWalking);
    if (isOver) this.stop();
    else if (isNew && !S.isLeaving) this.pad.render(S.view());
  }

  /** Après les animations. */
  update(dt) {
    if (this.session) {
      this.session.pose(dt);
      return;
    }
    this.buttonT -= dt;
    if (this.buttonT > 0) return;
    this.buttonT = BUTTON_EVERY;
    if (this.candidate()) this.pad.showStart();
    else this.pad.hideStart();
  }
}
