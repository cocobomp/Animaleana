// 🛢️ Les tonneaux, en vrai : on se lance, le chrono part à la ligne, on tourne autour des trois tonneaux et on rentre au
// grand galop (règles : src/sim/barrelRace.js). Un tonneau touché bascule (5 s de plus) ; effleuré, il se balance.
import { t } from '../../i18n.js';
import {
  BARREL_IDS, BARRELS, barrelBest, barrelResult, barrelTargets, barrelTick, barrelTouch, cloverTrack, ghostRecord, knock, newBarrelRun, nextBarrel, runTime,
} from '../../sim/barrelRace.js';
import { MEDALS } from '../../sim/crossCourse.js';
import { westernRecord } from '../../sim/western.js';
import { fmtGap, fmtHundredths, keepTogether, medalWord, WesternHud } from '../../ui/westernHud.js';
import { SESSION_TYPES } from '../Activities.js';
import { guideArrow } from '../models/course.js';
import { Barrel, barrelKit } from './barrelModel.js';
import { GhostRider } from './ghostRider.js';
import { chalkLine, trackGroove } from './ground.js';
import { SlidingStop } from './slidingStop.js';
import { cheers, drumHit, drumLands, startBell } from './sounds.js';
import { WesternSession } from './WesternSession.js';

const ARROW_Y = 1.35;
const LINE_HALF = 6.5; // (la ligne de départ, d'une botte de paille à l'autre)
const CLOSE_EVERY = 1.8; // (s entre deux « Ouf ! »)
const GHOST_TIP_MS = 6000;

export class BarrelSession extends WesternSession {
  setup() {
    this.run = newBarrelRun();
    this.record = westernRecord(this.game.profile, 'barrels');
    this.targets = barrelTargets(this.scale);
    this.track = [];
    this.panel = new WesternHud(this.hud);
    this.stop = new SlidingStop(this);
    this.buildCourse();
    const h = this.horse();
    this.last = { x: h.x, z: h.z };
    this.showGoal();
    this.tip('we_tipBarrels');
    if (this.ghost && this.record.runs === 1) this.hud.hint(keepTogether(t('we_tipGhost')), GHOST_TIP_MS);
  }

  buildCourse() {
    this.arena.add(chalkLine([{ x: BARRELS.line, z: -LINE_HALF }, { x: BARRELS.line, z: LINE_HALF }], { width: 0.22 }));
    this.arena.add(trackGroove(cloverTrack(1.8)));
    this.kit = barrelKit();
    this.barrels = BARREL_IDS.map((id) => new Barrel(this.kit, id, BARRELS.spots[id]));
    for (const b of this.barrels) this.arena.add(b.root);
    this.arrow = this.arena.add(guideArrow());
    this.arrow.scale.setScalar(0.62);
    this.ghost = this.record.ghost ? new GhostRider(this.game, this.record.ghost, (p) => this.toWorld(p)) : null;
  }

  /** Le temps à battre : le record s'il existe, sinon la prochaine médaille. */
  showGoal() {
    const best = this.record.time;
    this.panel.setGoal(best ? t('we_best', { time: fmtHundredths(best) }) : t('we_goal', { medal: medalWord('bronze'), time: fmtHundredths(this.targets.bronze) }));
    this.showSteps();
  }

  showSteps() {
    const { order, step, fallen } = this.run;
    this.panel.setSteps(order.map((id, i) => {
      if (fallen.includes(id)) return 'bad';
      if (i < step) return 'done';
      return i === step ? 'now' : '';
    }));
  }

  play(dt) {
    const h = this.horse();
    if (this.state === 'run') {
      const news = barrelTick(this.run, this.last, h, dt);
      if (news) this.tell(news);
      if (this.run.phase === 'run') this.racing(h);
    } else this.ghost?.fade(dt);
    this.last = { x: h.x, z: h.z };
    this.touchBarrels(h);
    for (const b of this.barrels) if (b.update(dt) === 'land') drumLands(this.game.audio);
    this.pointArrow();
    this.spraySand(this.game.player.turn ?? 0, h.speed);
    this.stop.update(dt);
  }

  racing(h) {
    ghostRecord(this.track, this.run.t, h);
    this.ghost?.at(this.run.t);
    this.panel.time(runTime(this.run));
  }

  /** La flèche au-dessus du tonneau suivant, puis de la ligne d'arrivée. */
  pointArrow() {
    const id = nextBarrel(this.run);
    const at = id ? BARRELS.spots[id] : { x: BARRELS.line, z: 0 };
    this.arrow.visible = this.state === 'run';
    this.arrow.position.set(at.x, ARROW_Y + (id ? 0 : 0.4) + Math.sin(this.time * 4.2) * 0.12, at.z);
    this.arrow.rotation.y = this.time * 1.6;
  }

  tell(news) {
    const { audio } = this.game;
    if (news.what === 'start') {
      startBell(audio);
      this.panel.say(t('we_go'), 'good', 900);
    } else if (news.what === 'turned') {
      const gap = this.record.splits ? this.run.splits[news.step - 1] - this.record.splits[news.step - 1] : null;
      const text = news.step === 3 ? t('we_home') : t('we_turned', { n: news.step });
      this.panel.say(gap === null ? text : `${text} ${fmtGap(gap)}`, gap > 0 ? '' : 'good');
      audio?.ui?.('ok');
      this.applause(news.step === 3 ? 0.8 : 0.35);
    } else if (news.what === 'early') this.panel.say(t('we_early'), '', 2200);
    else if (news.what === 'done') this.finishRun(news.time);
    else this.giveUp();
    this.showSteps();
  }

  touchBarrels(h) {
    for (const b of this.barrels) {
      if (b.state !== 'up') continue;
      const touch = barrelTouch({ x: b.x, z: b.z }, h);
      if (!touch) continue;
      if (touch.what === 'brush') {
        if (b.brush(touch.away)) this.closeCall();
        continue;
      }
      b.fall(touch.away, Math.min(1, h.speed / (7 * this.scale)));
      drumHit(this.game.audio);
      if (this.run.phase !== 'run' || !knock(this.run, b.id)) continue;
      this.panel.say(t('we_knocked', { n: BARRELS.penalty }), 'bad', 2000);
      this.showSteps();
    }
  }

  closeCall() {
    if (this.run.phase !== 'run' || this.time - (this.closeAt ?? -9) < CLOSE_EVERY) return;
    this.closeAt = this.time;
    this.panel.say(t('we_close'), 'good', 900);
    this.applause(0.3);
  }

  finishRun(time) {
    const { profile, audio } = this.game;
    this.panel.time(time);
    this.stop.begin();
    const { medal, stars } = barrelResult(time, this.scale);
    const { record, gap, extra } = barrelBest(this.record, this.run, { time, horse: this.animal.name, track: this.track });
    cheers(audio);
    this.burst('⭐', this.game.player.root.position.clone().setY(this.game.player.root.position.y + 2.6), 2 + stars * 2, 2);
    this.panel.say(medal ? t(`we_medal_${medal}`) : t('we_finished'), 'good', 2400);
    const next = MEDALS[stars] ? { medal: MEDALS[stars], seconds: time - this.targets[MEDALS[stars]] } : null;
    const clean = !this.run.fallen.length;
    this.complete({ stars, extra: { ...extra, clean: (westernRecord(profile, 'barrels').clean ?? 0) + (clean ? 1 : 0) } }, {
      title: t(medal ? `we_medal_${medal}` : 'we_finished'), main: `${fmtHundredths(time)} s`, medal,
      lines: [
        clean ? { good: true, text: t('we_clean') } : t('we_penalty', { n: this.run.fallen.length, s: this.run.fallen.length * BARRELS.penalty }),
        this.recordLine(record, gap),
        next ? t('we_missing', { medal: medalWord(next.medal), gap: fmtHundredths(next.seconds) }) : null,
      ],
    });
  }

  recordLine(record, gap) {
    if (gap === null) return { good: true, text: t('we_firstTime') };
    return record ? { good: true, text: t('we_record', { gap: fmtGap(gap) }) } : t('we_behind', { gap: fmtGap(gap) });
  }

  giveUp() {
    this.game.ui.toast(t('we_timeout'), 4000);
    this.later(0.5, () => this.end(true));
  }

  leave() {
    this.stop?.cancel();
    this.ghost?.dispose();
    this.panel?.remove();
  }
}

SESSION_TYPES.barrels = { cls: BarrelSession, icon: '🛢️', stat: 'actvWestern' };
