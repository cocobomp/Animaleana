// 🐮 Attraper les veaux au lasso (règles : src/sim/lasso.js, veaux : src/sim/calves.js). On galope derrière, on tient le
// bouton pour faire tourner la boucle, on relâche quand le cercle est vert : la corde se tend, le cheval s'arrête et la
// garde tendue tout seul, le veau fait face, et on le ramène au parc ; là, on lui enlève la corde.
import { t, ta } from '../../i18n.js';
import { SHOWGROUND } from '../../sim/activities.js';
import { calfTopSpeed } from '../../sim/calves.js';
import { callNumbers, LASSO_LEVELS, lassoStars, LEVEL_KEYS, suggestedLevel } from '../../sim/lasso.js';
import { westernRecord } from '../../sim/western.js';
import { WesternHud } from '../../ui/westernHud.js';
import { SESSION_TYPES } from '../Activities.js';
import { guideArrow } from '../models/course.js';
import { CalfHerd } from './calfHerd.js';
import { CalfLead } from './calfLead.js';
import { CalfPen, PEN, PEN_GATE } from './calfPen.js';
import { LassoThrow } from './lassoThrow.js';
import { SlidingStop } from './slidingStop.js';
import { cheers, gateLatch, ropeTight } from './sounds.js';
import { WesternSession } from './WesternSession.js';

const SPOTS = [{ x: -3, z: 3.5 }, { x: -5.2, z: 5.4 }, { x: -1.4, z: 6 }, { x: -6.6, z: 2.6 }, { x: -3.6, z: 7.6 }];
const INSIDE = [[-15.4, -11], [-17.6, -8.4], [-15.2, -7.9], [-18, -10.8], [-16.6, -9.4]];
const GALLOP = 8; // (m/s, cheval de taille 1)
const PAT_TIME = 1.5; // (s : la caresse, avant de repartir)
const LAST_WAIT = 4.5; // (s au plus, le temps de voir rentrer le dernier)
const CHASE = { az: 0.2, back: 0.8, pitch: 0.12 }; // (la caméra de poursuite, un peu plus haute : le veau dépasse du chapeau)

export class LassoSession extends WesternSession {
  defaultLevel() {
    return suggestedLevel(westernRecord(this.game.profile, 'lasso').levels);
  }

  /** Les veaux : leur ombre au sol sur téléphone (castBlobs.js). */
  get lentAnimals() {
    return this.herd?.calves.map((c) => c.e) ?? [];
  }

  startSpot() {
    return { x: SHOWGROUND.hw - 4, z: 1.5, heading: -Math.PI / 2 };
  }

  setup() {
    this.def = LASSO_LEVELS[this.level];
    this.record = westernRecord(this.game.profile, 'lasso');
    this.left = this.def.pick;
    this.panel = new WesternHud(this.hud);
    this.stop = new SlidingStop(this);
    this.pen = new CalfPen(this.arena);
    this.lead = new CalfLead(this);
    this.box = { hw: SHOWGROUND.hw, hd: SHOWGROUND.hd, keep: [{ x: (PEN.x0 + PEN.x1) / 2, z: (PEN.z0 + PEN.z1) / 2, r: 4.2 }] };
    this.addCalves();
    this.lasso = new LassoThrow(this, this.record.caught ?? 0);
    this.arrow = this.arena.add(guideArrow());
    this.arrow.scale.setScalar(0.62);
    this.handling.look = CHASE;
    this.showGoal();
    if (this.numbers) this.panel.say(this.goalText(), 'good', 3600);
    this.tip(this.numbers ? 'we_tipNumbers' : 'we_tipLasso', { n: this.numbers ? this.called.join(' + ') : '' });
  }

  addCalves() {
    const { calves, pick, nerve } = this.def;
    this.numbers = this.def.numbers ? callNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9], calves, Math.random) : null;
    this.called = this.numbers ? callNumbers(this.numbers, pick, Math.random) : [];
    const spots = SPOTS.slice(0, calves).map((s, i) => ({ ...s, heading: Math.PI / 2 + i * 0.9 }));
    this.herd = new CalfHerd(this, { spots, nerve, numbers: this.numbers, called: this.called });
    const gallop = GALLOP * this.scale;
    this.pace = { box: this.box, top: (n) => calfTopSpeed(gallop, n) };
  }

  onKeyDown(e) {
    if (e.code === 'Space') this.lasso.button.press();
  }

  goalText() {
    if (this.left === 0) return '';
    return this.numbers ? t('we_numbers', { n: this.called.join(' + ') }) : t('we_left', { n: this.left });
  }

  showGoal() {
    this.panel.setGoal(this.goalText());
    this.panel.setSteps(Array.from({ length: this.def.pick }, (_, i) => (i < this.def.pick - this.left ? 'done' : '')));
  }

  play(dt) {
    const h = this.horse();
    this.herd.update(dt, h, this.pace);
    this.pen.update(dt);
    if (this.state === 'run') {
      this.panel.time(this.clock);
      this.lasso.aim(dt, h, !this.lead.calf && !this.resting);
      this.leading(dt, h);
    }
    this.pointArrow();
    this.lasso.update(dt, h, this.lead.calf);
    this.spraySand(this.game.player.turn ?? 0, h.speed);
    this.stop.update(dt);
  }

  isWanted(calf) {
    return !this.numbers || this.called.includes(calf.number);
  }

  /** Attrapé : la corde se tend, le cheval s'arrête tout seul et la garde tendue. */
  caught(calf) {
    const { player, audio } = this.game;
    this.lead.take(calf);
    this.stop.begin();
    ropeTight(audio);
    cheers(audio, 0.35);
    this.applause(0.6);
    this.panel.say(t('we_caught'), 'good');
    this.burst('✨', calf.e.position.clone().setY(calf.e.position.y + 1.1), 4, 1.2);
    player.mount.emit?.('💛', 1);
  }

  // ---------------------------------------------------------------- ramener

  leading(dt, h) {
    if (!this.lead.calf) return;
    const news = this.lead.update(dt, h);
    if (news === 'led') {
      this.pen.swing(true);
      gateLatch(this.game.audio);
      this.tip('we_tipLead');
    } else if (news === 'gate') this.deliver(h);
  }

  /** Au portillon : on lui enlève la corde, il rentre tout seul ; caresse au cheval, et on repart. */
  deliver(h) {
    const { player } = this.game;
    const { calf } = this.lead;
    const { way, speed } = this.lead.wayIn(h, INSIDE[this.def.pick - this.left]);
    this.herd.send(calf, way, speed);
    this.lead.calf = null;
    this.resting = true;
    this.handling.hold = true;
    this.lasso.letGo();
    this.left -= 1;
    this.showGoal();
    this.panel.say(this.goodWord(), 'good', 2200);
    this.applause(0.7);
    this.burst('❤️', player.root.position.clone().setY(player.root.position.y + 2.2), 3, 0.9);
    this.later(0.3, () => this.pat());
    if (this.left > 0) this.later(PAT_TIME, () => this.goAgain());
    else this.finish();
  }

  pat() {
    const { player } = this.game;
    this.lasso.arm.set('free');
    player.careGesture('pet', player.mount, { withers: true });
  }

  goodWord() {
    if (this.left > 0) return t('we_penned', { n: this.left });
    return t(this.def.pick > 1 ? 'we_allPenned' : 'we_onePenned');
  }

  goAgain() {
    this.resting = false;
    this.lasso.arm.set('idle');
    this.handling.hold = false;
    this.handling.gait = 'gallop';
    this.handling.look = CHASE;
  }

  /** Un veau est rentré : le portillon se referme derrière lui. */
  penned() {
    if (!this.lead.isLeading) this.pen.swing(false);
    if (this.state === 'finishing') this.showEnd?.();
  }

  /** Le dernier : le temps s'arrête, on le regarde rentrer. */
  finish() {
    this.state = 'finishing';
    this.panel.time(this.clock);
    this.lasso.end();
    this.showEnd = () => {
      this.showEnd = null;
      this.allPenned();
    };
    this.later(LAST_WAIT, () => this.showEnd?.());
  }

  allPenned() {
    const { pick } = this.def;
    const stars = lassoStars(this.level, this.clock, this.scale);
    const [fast] = this.def.times;
    let throws = t('we_throws_n', { n: this.lasso.count });
    if (this.lasso.count === pick) throws = { good: true, text: t(pick === 1 ? 'we_throws' : 'we_throwsClean') };
    this.complete({ stars, key: this.level, tier: Number(this.level), extra: { caught: (this.record.caught ?? 0) + pick } }, {
      title: ta('we_level', this.animal, { n: this.level }), main: this.goodWord(),
      next: LEVEL_KEYS[LEVEL_KEYS.indexOf(this.level) + 1] ?? null,
      lines: [t('we_lassoTime', { time: Math.round(this.clock) }), throws, stars < 3 ? t('we_lassoFast', { n: Math.round(fast) }) : null],
    });
  }

  /** La flèche : au-dessus du portillon quand on ramène un veau. */
  pointArrow() {
    this.arrow.visible = this.lead.isLeading;
    if (!this.arrow.visible) return;
    this.arrow.position.set(PEN_GATE.x + 0.2, 2.2 + Math.sin(this.time * 4.2) * 0.12, PEN_GATE.z);
    this.arrow.rotation.y = this.time * 1.6;
  }

  leave() {
    this.lasso?.leave();
    this.stop?.cancel();
    this.herd?.dispose();
    this.panel?.remove();
  }
}

SESSION_TYPES.lasso = { cls: LassoSession, icon: '🐮', stat: 'actvWestern' };
