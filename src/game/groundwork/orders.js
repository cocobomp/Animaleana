// Tes ordres au cheval (travail à pied) : le geste et la voix partent tout de suite, lui répond tout de suite, ou après une
// petite hésitation (src/sim/groundwork.js reply). Jamais de punition : il finit toujours par le faire.
import { ta } from '../../i18n.js';
import { reply, starsFor, topGait } from '../../sim/groundwork.js';
import { GAITS } from '../../sim/groundworkGait.js';
import { isClearer } from '../../sim/groundworkGear.js';
import { canOrder, gaitAsked, order } from '../../sim/groundworkMove.js';
import { leadHold } from '../../sim/leading.js';
import { say } from './voice.js';

const VOICE = { change: 'change', come: 'come', join: 'come' };
/** Ces ordres le font quitter le cercle : pas au milieu des barres, ni juste devant l'obstacle. */
const LEAVE_CIRCLE = new Set(['change', 'come']);
/** Il tourne autour de toi (ou il est en train de changer de main). */
export const ROUND = new Set(['circle', 'change']);

export class Orders {
  constructor(pad, S) {
    this.pad = pad;
    this.S = S;
    this.pending = null;
  }

  /** L'allure vers laquelle il va (l'ordre donné compte déjà). */
  get gait() {
    const { move } = this.S;
    if (!ROUND.has(move.mode)) return this.pending?.cmd === 'faster' ? 'walk' : 'halt';
    const by = { faster: 1, slower: -1 }[this.pending?.cmd] ?? 0;
    return GAITS[Math.max(0, Math.min(GAITS.length - 1, GAITS.indexOf(gaitAsked(move)) + by))];
  }

  update(dt) {
    if (!this.pending) return false;
    this.pending.t -= dt;
    if (this.pending.t > 0 || this.mustWait(this.pending.cmd)) return false;
    this.obey();
    return true;
  }

  /** Il t'a entendu, mais il finit d'abord de passer les barres ou de sauter. */
  mustWait(cmd) {
    return !!this.S.hop.air || (LEAVE_CIRCLE.has(cmd) && this.S.props.isBusy);
  }

  /** Renvoie vrai si l'ordre est compris. */
  give(cmd) {
    const { S } = this;
    if (cmd === 'free') return this.toggleRope();
    if (this.pending && !this.mustWait(this.pending.cmd)) this.obey(); // (deux ordres à la suite : le premier part tout de suite)
    if (!canOrder(S.move, cmd)) return false;
    const now = gaitAsked(S.move);
    const next = GAITS[GAITS.indexOf(now) + 1];
    if (cmd === 'faster' && ROUND.has(S.move.mode) && GAITS.indexOf(topGait(S.a)) < GAITS.indexOf(next)) {
      S.manners.act('look');
      this.pad.say(ta(S.a.pregnant ? 'gw_noFaster' : 'gw_tiredFaster', S.a));
      return false;
    }
    const isStop = cmd === 'slower' && now === 'walk';
    S.handler.gesture(isStop ? 'halt' : cmd);
    this.speak(cmd, isStop, next);
    const known = cmd === 'faster' || cmd === 'slower' ? now : cmd;
    const r = reply(S.a, { isClear: isClearer(cmd, (id) => S.has(id)), stars: starsFor(S.a, known) });
    this.pending = { cmd, t: r.delay };
    S.manners.listen();
    if (r.antic) S.manners.act(r.antic);
    return true;
  }

  speak(cmd, isStop, next) {
    if (cmd === 'faster') say('faster', next === 'canter' ? 2 : 1);
    else if (cmd === 'slower') say(isStop ? 'halt' : 'slower');
    else say(VOICE[cmd] ?? 'soft');
  }

  obey() {
    const { S } = this;
    const { cmd } = this.pending;
    this.pending = null;
    if (order(S.move, cmd)) S.handler.handFor(S.ropeSide());
  }

  /** Avec ou sans longe. */
  toggleRope() {
    const { S } = this;
    if (leadHold(S.a) === null || S.move.mode !== 'near') return false;
    S.isFree = !S.isFree;
    say('soft');
    S.manners.act(S.isFree ? 'shake' : 'look');
    this.pad.say(ta(S.isFree ? 'gw_ropeOff' : 'gw_ropeOn', S.a));
    return true;
  }
}
