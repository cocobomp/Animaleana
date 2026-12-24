// Viser et lancer : on tient le bouton, la boucle tourne au-dessus de la tête ; le cercle sous le veau dit s'il est à
// portée ; on relâche, elle vole. Le cheval, lui, garde ses distances derrière le veau. Règles : src/sim/lasso.js.
import * as THREE from 'three';

import { t } from '../../i18n.js';
import { SHOWGROUND } from '../../sim/activities.js';
import { aimAt, aimHelp, flightTime, judgeThrow, missPoint, spinPower, THROW } from '../../sim/lasso.js';
import { wrapAngle } from '../../sim/western.js';
import { LASSO_ICON } from '../../ui/westernArt.js';
import { WesternHud } from '../../ui/westernHud.js';
import { AimRing } from './aimRing.js';
import { LassoRope } from './lassoRope.js';
import { RoperArm } from './roperArm.js';
import { ropeLands, ropeThrow, ropeWhirl } from './sounds.js';

const RATE = { ahead: 0.75, from: 11, keep: 3.7, body: 1.1, gain: 1.7 }; // (rad, m, m, m : il reste derrière le veau)
const NECK_AHEAD = 0.5; // (m du milieu du veau à son encolure)
const WHY = { far: 'we_missFar', close: 'we_missClose', side: 'we_missSide', spin: 'we_missSpin' };
const TENSION_EASE = 9;
const MAX_FLIGHT = 9; // (m)
const EDGE = 0.8; // (m de la barrière : la boucle ne tombe jamais dans la tribune)

const within = (v, half) => Math.max(EDGE - half, Math.min(half - EDGE, v));

export class LassoThrow {
  /** session : { game, group, arena, panel, scale, herd, isWanted(veau), caught(veau) } ; caught : veaux déjà attrapés un jour. */
  constructor(session, caught) {
    this.session = session;
    this.help = aimHelp(caught);
    this.count = 0;
    this.rope = new LassoRope(session.group);
    this.arm = new RoperArm(session.game.player);
    session.game.player.reinHand = 0; // (les rênes dans la main gauche)
    this.ring = new AimRing(session.arena.root);
    this.neck = { c: new THREE.Vector3(), axis: new THREE.Vector3(), r: 0.15 };
    this.button = session.panel.holdButton({
      art: LASSO_ICON, label: t('we_throwBtn'), key: '␣', onDown: () => this.beginSpin(), onUp: () => this.release(),
    });
    this.stopKeys = WesternHud.keyUp('Space', () => this.button.release());
  }

  /** Les veaux libres, vus de la selle : distance et angle de leur cou. */
  seen(h) {
    return this.session.herd.free.map((calf) => {
      const { sim } = calf;
      const x = sim.x + Math.sin(sim.heading) * NECK_AHEAD;
      const z = sim.z + Math.cos(sim.heading) * NECK_AHEAD;
      return { calf, dist: Math.hypot(x - h.x, z - h.z), angle: wrapAngle(Math.atan2(x - h.x, z - h.z) - h.heading) };
    });
  }

  /** Un cheval de bétail garde ses distances tout seul : derrière un veau, il prend son allure. */
  rate(seen) {
    const keep = RATE.keep + RATE.body * this.session.scale;
    const limits = seen.filter((c) => Math.abs(c.angle) < RATE.ahead && c.dist < RATE.from)
      .map((c) => c.calf.sim.speed + Math.max(0, c.dist - keep) * RATE.gain);
    this.session.handling.limit = Math.min(Infinity, ...limits);
  }

  /** isFree : aucun veau au bout de la corde. */
  aim(dt, h, isFree) {
    if (this.held !== undefined) this.held += dt;
    const seen = this.seen(h);
    this.rate(isFree ? seen : []);
    this.canThrow = isFree && !this.rope.isBusy;
    this.target = this.canThrow ? aimAt(seen, this.held ?? THROW.windUp, this.help) : null;
    if (!this.target) this.ring.hide();
    else this.ring.show(dt, this.target.calf.sim, this.ringLook());
    this.showButton(isFree);
  }

  showButton(isFree) {
    const isSpinning = this.held !== undefined;
    const isReady = !!this.target && this.ringLook() === 'ready';
    let label = 'we_throwBtn';
    if (isSpinning) label = isReady ? 'we_throwHeld' : 'we_throwWait';
    const power = spinPower(this.held ?? 0);
    this.button.set({ label: t(label), ready: isReady, disabled: !this.canThrow, hidden: !isFree, power });
    this.rope.power = power;
  }

  /** Vert : la boucle tourne assez vite et le veau est à portée, on peut lâcher. */
  ringLook() {
    const { calf, hit } = this.target;
    if (!this.session.isWanted(calf)) return 'wrong';
    return hit && this.held >= THROW.windUp ? 'ready' : 'wait';
  }

  beginSpin() {
    if (this.session.state !== 'run' || !this.canThrow) return;
    this.held = 0;
    this.rope.go('spin');
    this.arm.set('spin');
  }

  release() {
    if (this.held === undefined) return;
    const { held, target, session } = this;
    this.held = undefined;
    if (!target || held < THROW.windUp) {
      this.rope.go('idle');
      this.arm.set('idle');
      session.panel.say(t('we_missSpin'), '', 2000);
      return;
    }
    this.count += 1;
    const shot = judgeThrow({ dist: target.dist, angle: target.angle, held, help: this.help });
    this.shot = { ...shot, calf: target.calf };
    this.arm.set('throw');
    const time = flightTime(Math.min(target.dist, MAX_FLIGHT));
    this.rope.fly(this.landing(target, shot, time), time, shot.hit);
    ropeThrow(session.game.audio);
  }

  /** Où tombe la boucle après time secondes de vol : sur le cou, ou devant le cheval quand c'est raté. */
  landing(target, { hit, why }, time) {
    const { session } = this;
    if (hit) return session.herd.neckOf(target.calf, this.neck).c.clone();
    const h = session.horse();
    const { dist, angle } = missPoint(target, why, { help: this.help, speed: h.speed, time });
    const at = h.heading + angle;
    return session.toWorld({
      x: within(h.x + Math.sin(at) * dist, SHOWGROUND.hw),
      z: within(h.z + Math.cos(at) * dist, SHOWGROUND.hd),
    });
  }

  /** La corde et le bras, à chaque image. roped : le veau attrapé, ou null. */
  update(dt, h, roped) {
    const { session, rope } = this;
    this.arm.update(dt, rope.phi);
    const calf = roped ?? (rope.state === 'fly' ? this.shot.calf : null);
    if (calf) session.herd.neckOf(calf, this.neck);
    rope.tension += ((roped?.tension ?? 0) - rope.tension) * Math.min(1, dt * TENSION_EASE);
    const news = rope.update(dt, {
      hand: this.arm.hand, horn: this.arm.horn, heading: h.heading, scale: session.scale,
      floor: session.arena.root.position.y, neck: calf ? this.neck : null,
    });
    if (news === 'turn') ropeWhirl(session.game.audio, rope.power, rope.turnTime);
    else if (news === 'landed') this.landed();
  }

  landed() {
    const { session, shot: { calf, hit, why } } = this;
    if (hit && session.isWanted(calf)) {
      this.rope.go('neck');
      this.arm.set('hold');
      session.caught(calf);
      return;
    }
    this.rope.drop();
    ropeLands(session.game.audio);
    if (hit) session.panel.say(t('we_wrongNumber'), 'bad', 2200);
    else session.panel.say(t(WHY[why]), '', 2000);
  }

  /** On enlève la corde du veau : elle tombe et se rembobine. */
  letGo() {
    this.rope.drop();
    this.arm.set('idle');
  }

  end() {
    this.ring.hide();
    this.button.remove();
  }

  leave() {
    this.stopKeys();
    this.session.game.player.reinHand = undefined;
  }
}
