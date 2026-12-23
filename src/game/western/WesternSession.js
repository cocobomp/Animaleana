// 🤠 La base des trois épreuves western : en selle sur son cheval, dans l'arène montée pour l'occasion, avec les vraies
// commandes de la balade (handling.js), la selle et le chapeau prêtés, le public, les récompenses et la fenêtre de fin.
// Chaque épreuve (BarrelSession, LassoSession, CountrySession) écrit setup() et play(dt).
import * as THREE from 'three';

import { t, ta } from '../../i18n.js';
import { addAward, SHOWGROUND } from '../../sim/activities.js';
import { addStat, isSandbox } from '../../sim/profile.js';
import { finishWestern, firstTime, westernBlock, westernProgress } from '../../sim/western.js';
import { keepTogether } from '../../ui/westernHud.js';
import { showWesternResults } from '../../ui/westernResults.js';
import { ActivitySession, resetPose } from '../Activities.js';
import { WesternHandling } from './handling.js';
import { WesternOutfit } from './outfit.js';
import { SandSpray } from './sandSpray.js';
import { WesternArena } from './WesternArena.js';

const CROWD = 0.6;
const RESULT_DELAY = 1.5; // (s entre l'arrivée et la fenêtre de fin)
const CALM = 6; // (s : jamais d'écart pendant l'épreuve)

export class WesternSession extends ActivitySession {
  constructor(mgr, type, opts) {
    super(mgr, type, opts);
    const g = this.game;
    this.animal = opts.animal ?? g.mainHorse();
    const e = this.animal && g.entities.get(this.animal.id);
    const why = e ? westernBlock(g.profile, this.animal) : 'notRideable';
    if (why) {
      if (this.animal) g.ui.toast(ta(`actv_why_${why}`, this.animal), 5000);
      this.ok = false;
      return;
    }
    this.level = opts.level ?? this.defaultLevel();
    this.isFirst = firstTime(g.profile, type, this.level);
    this.arena = new WesternArena(g);
    if (!this.saddleUp(e)) return;
    this.spray = new SandSpray(this.arena.root);
    this.addCrowd(CROWD);
    this.state = 'run';
    this.wait = [];
    this.setup();
  }

  /** Le niveau de départ (lasso), ou null. */
  defaultLevel() {
    return null;
  }

  /** Départ de l'épreuve : { x, z, heading } dans le repère de la carrière. */
  startSpot() {
    return { x: SHOWGROUND.hw - 2.6, z: 0, heading: -Math.PI / 2 };
  }

  saddleUp(e) {
    const g = this.game;
    const st = this.startSpot();
    const at = this.toWorld(st);
    document.body.classList.add('we-on'); // (les petits messages du jeu attendent la fin : UI.toast)
    if (g.player.mount && g.player.mount !== e) g.dismount();
    if (!g.player.mount) {
      e.position.set(at.x, 0, at.z);
      if (!g.ride(this.animal)) {
        this.ok = false;
        return false;
      }
      this.dropRideHints();
    }
    this.mount = e;
    this.scale = e.scale;
    this.outfit = new WesternOutfit(g, e);
    this.handling = new WesternHandling(e, this.type);
    g.player.handling = this.handling;
    this.teleportPlayer(at.x, at.z, st.heading);
    return true;
  }

  /** « Tu montes à cru… Choisis l'allure » : faux ici (selle prêtée, l'épreuve choisit). */
  dropRideHints() {
    const { ui } = this.game;
    const { name, sex } = this.animal;
    const hints = ['ridingBareback', 'ridingHint'].map((k) => t(k, { name, g: sex }));
    ui.toastWait = (ui.toastWait ?? []).filter(([msg]) => !hints.includes(msg));
  }

  toWorld({ x, z }) {
    return new THREE.Vector3(x + SHOWGROUND.x, this.arena.root.position.y, z + SHOWGROUND.z);
  }

  /** Le cheval dans le repère de la carrière. */
  horse() {
    const { player } = this.game;
    const p = player.root.position;
    return { x: p.x - SHOWGROUND.x, z: p.z - SHOWGROUND.z, heading: player.heading, speed: player.speed, scale: this.scale };
  }

  /** Il recule d'un pas (dt), à speed m/s. */
  backUp(dt, speed) {
    const { player } = this.game;
    const p = player.root.position;
    player.speed = 0;
    p.x -= Math.sin(player.heading) * speed * dt;
    p.z -= Math.cos(player.heading) * speed * dt;
    this.mount.position.copy(p);
    this.mount.speed = 1; // (ses jambes bougent)
  }

  /** La phrase d'aide : au premier essai seulement. */
  tip(key, params = {}, ms = 6500) {
    if (this.isFirst) this.hud.hint(keepTogether(ta(key, this.animal, params)), ms);
  }

  /** Fait fn dans s secondes (rien si l'épreuve est quittée avant). */
  later(s, fn) {
    this.wait.push({ s, fn });
  }

  runWaits(dt) {
    for (const w of this.wait) w.s -= dt;
    const due = this.wait.filter((w) => w.s <= 0);
    this.wait = this.wait.filter((w) => w.s > 0);
    for (const w of due) w.fn();
  }

  update(dt) {
    this.dt = dt;
    this.updateCommon(dt);
    const pl = this.game.player;
    if (pl.mount !== this.mount) {
      this.game.ui.toast(t('actv_dismounted'));
      this.end(true);
      return;
    }
    pl.spookIn = Math.max(pl.spookIn ?? 0, CALM);
    this.arena.update(dt);
    this.outfit.update();
    this.handling.update(dt);
    if (this.state !== 'done') this.play(dt);
    this.spray.update(dt, this.arena.glow);
    this.runWaits(dt);
  }

  /** Le sable part vers l'extérieur du virage quand il tourne court. */
  spraySand(turn, speed) {
    if (Math.abs(turn) * speed < 5.5) return;
    const h = this.horse();
    const out = h.heading - Math.sign(turn) * 1.9;
    const back = -0.55 * this.scale;
    this.spray.throw({ x: h.x + Math.sin(h.heading) * back, y: 0, z: h.z + Math.cos(h.heading) * back }, out, { n: 2, speed: 2.6 });
  }

  /**
   * Fin de l'épreuve. r : { stars, tier (étage du trophée), key (niveau), extra (record) } ; view : ce que montre la
   * fenêtre (src/ui/westernResults.js).
   */
  complete(r, view) {
    this.state = 'finishing';
    this.handling.hold = true;
    this.hud.setMain(null);
    this.applause(r.stars / 3);
    this.later(RESULT_DELAY, () => this.reward(r, view));
  }

  reward(r, view) {
    const g = this.game;
    const { profile } = g;
    const a = this.animal;
    this.state = 'done';
    const { coins, trophy } = finishWestern(profile, a, this.type, r);
    const gains = westernProgress(a, this.type);
    if (trophy) addAward(profile, { kind: 'trophy', tier: trophy }, { type: this.type, day: g.day, place: profile.place, animal: a.name, animalId: a.id, species: a.species });
    addStat(profile, 'actvWestern');
    if (r.stars === 3) addStat(profile, 'actvWesternGold');
    g.xp('activity');
    g.markHorseDay?.(a, 'activity');
    g.audio?.ui?.(trophy ? 'levelUp' : 'coin');
    g.save();
    g.ui.refresh();
    showWesternResults(g.ui, {
      ...view, type: this.type, animal: a, stars: r.stars, coins: isSandbox(profile) ? 0 : coins, trophy, gains,
      onAgain: () => this.again(), onClose: () => this.end(false), onNext: view.next ? () => this.next(view.next) : null,
    });
  }

  /** Le niveau suivant (lasso). */
  next(level) {
    const { type, opts } = this;
    this.end(false);
    this.mgr.start(type, { ...opts, level });
  }

  cleanup() {
    const { player } = this.game;
    player.handling = null;
    player.jumpPose = 0;
    this.outfit?.remove();
    this.leave?.();
    if (this.mount) {
      resetPose(this.mount);
      this.mount.scaleGroup.rotation.set(0, 0, 0);
    }
    this.arena?.dispose();
    document.body.classList.remove('we-on');
    this.game.ui.nextToast?.();
  }
}
