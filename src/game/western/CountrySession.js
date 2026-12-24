// 🎶 Le parcours country : sept figures en musique (règles et notes : src/sim/countryCourse.js), rênes dans une main. Un
// chemin doré montre où aller ; on ouvre le portail depuis la selle, on passe le pont, on slalome, on recule, on fait un
// cercle, un spin et l'arrêt glissé.
import { getLang, t } from '../../i18n.js';
import { bridgeHeight, countryResult, countryTick, FIGURES, figureNow, newCountryRun } from '../../sim/countryCourse.js';
import { westernRecord, wrapAngle } from '../../sim/western.js';
import { isDesk } from '../../ui/dom.js';
import { WesternHud } from '../../ui/westernHud.js';
import { pitchAbout, resetPose, SESSION_TYPES } from '../Activities.js';
import { assist, secondWay, wantsSlide, wayTo } from './countryAssist.js';
import { CountryMusic } from './countryMusic.js';
import { CountryProps } from './countryProps.js';
import { GuidePath } from './guidePath.js';
import { RoperArm } from './roperArm.js';
import { SlidingStop } from './slidingStop.js';
import { SpinRing } from './spinRing.js';
import { gateLatch } from './sounds.js';
import { WesternSession } from './WesternSession.js';

const NEXT_AFTER = 0.9; // (s : le temps de lire la note)
const REACH_TIME = 0.75; // (s : la main au loquet)
const BACK_SPEED = 1.15; // (m/s, taille 1)
const GOOD = 7.5;
const ALMOST = 5; // (en dessous : « Presque ! »)
const HALF = 0.75; // (m : du milieu du cheval à ses pieds, taille 1)
const BY_KEYS = ['back', 'spin']; // (au clavier, l'aide parle de touches et pas du joystick)
const VIEWS = { back: { back: 1.2, pitch: 0.2 }, spin: { back: 1.4, pitch: 0.24 }, bridge: { az: 0.35, back: 0.4, pitch: 0.05 }, gate: { az: 0.2, back: 0.2, pitch: 0.06 } };

export class CountrySession extends WesternSession {
  startSpot() {
    return { x: 16.6, z: -8.6, heading: -Math.PI / 2 };
  }

  setup() {
    this.run = newCountryRun();
    this.panel = new WesternHud(this.hud);
    this.panel.hideClock();
    this.props = new CountryProps(this.arena);
    this.guide = new GuidePath(this.arena.root);
    this.ring = new SpinRing(this.arena.root);
    this.stop = new SlidingStop(this);
    this.arm = new RoperArm(this.game.player);
    this.game.player.reinHand = 0;
    this.music = new CountryMusic(this.game.audio);
    this.music.start();
    this.lastHeading = this.horse().heading;
    this.begin();
  }

  /** La figure de maintenant : son nom, son chemin, son allure. */
  begin() {
    const figure = figureNow(this.run);
    this.handling.hold = false;
    this.handling.gait = figure.gait;
    this.handling.look = VIEWS[figure.id] ?? {};
    this.guide.show(wayTo(figure, this.horse()));
    this.onSpot = false;
    this.pausing = false;
    this.panel.setGoal(t(`we_fig_${figure.id}`));
    this.showSteps();
    this.tip(`we_how_${figure.id}${isDesk() && BY_KEYS.includes(figure.id) ? '_desk' : ''}`, {}, 8000);
  }

  showSteps() {
    const { marks, i } = this.run;
    this.panel.setSteps(FIGURES.map((_, k) => {
      if (marks[k]) return marks[k].mark >= GOOD ? 'done' : 'bad';
      return k === i ? 'now' : '';
    }));
  }

  play(dt) {
    this.music.update();
    const h = this.senses(dt);
    const figure = figureNow(this.run);
    if (this.state === 'run' && figure && !this.pausing) this.ride(dt, figure, h);
    this.guide.update(dt);
    this.props.update(dt);
    this.arm.update(dt, 0);
    this.spraySand(this.game.player.turn ?? 0, h.speed);
    this.stop.update(dt);
    this.onBridge(h);
  }

  /** Le cheval vu par les règles : sa place, et ce qu'il fait (recule, pivote, glisse, portail ouvert). */
  senses(dt) {
    const h = this.horse();
    const { handling } = this;
    const spun = handling.spinning ? wrapAngle(h.heading - this.lastHeading) : 0;
    this.lastHeading = h.heading;
    const isBacking = this.state === 'run' && handling.pulling && h.speed < 0.6;
    if (isBacking) this.backUp(dt, BACK_SPEED * Math.max(0.7, this.scale));
    return { ...h, spun, backing: isBacking, opened: this.isOpened, sliding: this.stop.active };
  }

  ride(dt, figure, h) {
    const { state } = this.run;
    assist(figure, state, h, this.handling);
    if (figure.id === 'gate') this.atGate(figure, state, h);
    if (figure.id === 'stop' && !this.stop.active && wantsSlide(h, this.handling.stick)) this.stop.begin();
    this.showSecondWay(figure, state, h);
    this.ring.update(dt, figure.id === 'spin' ? state.turned : 0, h);
    const news = countryTick(this.run, h, dt);
    if (news) this.marked(news);
  }

  /** Sur place (entre les barres, dans le cercle) : le chemin montre la suite du geste. */
  showSecondWay(figure, state, h) {
    const isThere = figure.id === 'back' ? state.ready && h.speed < 0.4 : figure.id === 'spin' && this.handling.canSpin;
    if (this.onSpot || !isThere) return;
    this.onSpot = true;
    this.guide.show(secondWay(figure, h));
  }

  // ---------------------------------------------------------------- le portail

  atGate(figure, state, h) {
    const canOpen = figure.canOpen(state, h) && !this.isOpening;
    if (canOpen === !!this.openButton) return;
    this.openButton = canOpen;
    this.hud.setMain(canOpen ? { icon: '✋', label: t('we_open'), key: '␣', onClick: () => this.openGate() } : null);
    this.hud.mainEl.firstElementChild?.classList.add('we-pop');
  }

  /** Il s'arrête, elle attrape le loquet et pousse le portail. */
  openGate() {
    if (this.isOpening || this.state !== 'run') return;
    this.isOpening = true;
    this.openButton = false;
    this.hud.setMain(null);
    this.handling.hold = true;
    this.arm.reachFor(this.toWorld(this.props.latch).setY(this.arena.root.position.y + this.props.latch.y));
    this.later(REACH_TIME * 0.6, () => {
      gateLatch(this.game.audio);
      this.props.swing(true);
    });
    this.later(REACH_TIME, () => {
      this.arm.set('idle');
      this.isOpened = true;
      this.handling.hold = false;
    });
  }

  onKeyDown(e) {
    if (e.code === 'Space' && this.openButton) this.openGate();
  }

  // ---------------------------------------------------------------- le pont

  /** Sur les planches : le cheval monte, le nez d'abord, et ses pas sonnent sur le bois. */
  onBridge(h) {
    const at = (d) => bridgeHeight(h.x + Math.sin(h.heading) * d * this.scale, h.z + Math.cos(h.heading) * d * this.scale);
    const [front, hind] = [at(HALF), at(-HALF)];
    this.handling.surface = front + hind > 0 ? 'wood' : null;
    if (this.stop.k > 0) return;
    if (front + hind === 0) {
      if (this.isRaised) resetPose(this.mount);
      this.isRaised = false;
      return;
    }
    this.isRaised = true;
    const root = this.game.player.avatar?.root;
    pitchAbout(this.mount, -Math.atan2(front - hind, HALF * 2 * this.scale), 0, 0, root);
    const lift = (front + hind) / 2;
    this.mount.scaleGroup.position.y += lift;
    if (root) root.position.y += lift;
  }

  // ---------------------------------------------------------------- les notes

  /** Sa note, avec un encouragement quand elle est petite. */
  wordFor(mark, passed) {
    if (passed) return t('we_passed');
    return t(mark < ALMOST ? 'we_almost' : 'we_mark', { mark: mark.toLocaleString(getLang(), { maximumFractionDigits: 1 }) });
  }

  marked({ id, mark, passed, last }) {
    const { audio, player } = this.game;
    const isGood = mark >= GOOD;
    this.pausing = true;
    this.guide.show(null);
    this.ring.hide();
    this.hud.setMain(null);
    this.openButton = false;
    Object.assign(this.handling, { limit: Infinity, canBack: false, canSpin: false });
    this.showSteps();
    this.panel.say(this.wordFor(mark, passed), isGood ? 'good' : '', 1700);
    audio?.ui?.(isGood ? 'ok' : 'tap');
    if (isGood) this.burst('⭐', player.root.position.clone().setY(player.root.position.y + 2.3 * this.scale + 0.3), 3, 0.9);
    this.applause(mark / 12);
    if (id === 'gate') this.later(1.1, () => this.props.swing(false));
    if (last) this.later(0.5, () => this.finish());
    else this.later(NEXT_AFTER, () => this.begin());
  }

  /** (pas « ended » : c'est le drapeau de Session.end) */
  finish() {
    const { percent, stars, best, worst } = countryResult(this.run.marks);
    const before = westernRecord(this.game.profile, 'country').percent ?? 0;
    this.music.stop();
    this.complete({ stars, extra: { percent: Math.max(before, percent) } }, {
      title: t(stars ? 'we_countryDone' : 'we_countryTried'), main: t('we_percent', { n: percent }),
      lines: [
        { good: true, text: t('we_bestFig', { fig: t(`we_fig_${best.id}`) }) },
        worst.mark < GOOD ? t('we_worstFig', { fig: t(`we_fig_${worst.id}`) }) : null,
      ],
    });
  }

  leave() {
    this.music?.stop();
    this.stop?.cancel();
    this.game.player.reinHand = undefined;
    this.panel?.remove();
  }
}

SESSION_TYPES.country = { cls: CountrySession, icon: '🤠', stat: 'actvWestern' };
