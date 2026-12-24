// ⤴️ Sauter en balade (src/sim/freeJumps.js) : les troncs couchés le long du chemin de balade, à la ferme, et le saut
// au galop ; ⏱️ le cross : le premier tronc sauté lance le chrono, la flèche jaune montre le suivant. Le saut reprend celui des séances d'obstacles (src/game/Activities.js : poseJump, la bascule du cheval et
// le cavalier en suspension). Mis à jour après les activités (Game.frame).

import * as THREE from 'three';
import { getLang, t } from '../i18n.js';
import { crossTargets, finishCross, MEDALS, splitGap } from '../sim/crossCourse.js';
import { addStat } from '../sim/profile.js';
import { LOG, logSpots, logView, jumpAhead, jumpNow, logRefusal, crossJump, crossTick } from '../sim/freeJumps.js';
import { CrossHud } from '../ui/crossHud.js';
import { RIDE_TIP } from '../ui/toastQueue.js';
import { poseJump, resetPose } from './Activities.js';
import { contactShadows } from './contactShadows.js';
import { gfx } from './gfx.js';
import { fallenLog } from './models/fallenLog.js';

const POST = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.95 });
const GREAT = 0.7; // (qualité de l'appel : au-dessus, il est juste)
const KEEP = { good: 1, ok: 0.88, auto: 0.72 }; // (part de l'élan gardée à la réception)
const SWEET_SPOT = 1.8; // (m avant le tronc : l'appel idéal)
const INVITE_MS = 7000;
const SHADE = { count: 6, dark: 0.8 }; // (les taches d'ombre au pied d'un tronc)
/** « 1,8 » en français, « 1.8 » en anglais. */
const meters = (u) => Math.abs(u).toFixed(1).replace('.', getLang() === 'fr' ? ',' : '.');
const fwd = (h) => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Un tronc posé en travers du chemin, couché dans la pente, et l'herbe assombrie tout le long contre lui. */
function logOnGround(o, heightAt) {
  const across = { x: Math.cos(o.heading), z: -Math.sin(o.heading) };
  const at = (u) => ({ x: o.x + across.x * u, z: o.z + across.z * u });
  const ends = [-0.5, 0.5].map((k) => at(k * o.width)).map((p) => heightAt(p.x, p.z));
  const log = fallenLog(o);
  log.position.set(o.x, (ends[0] + ends[1] + heightAt(o.x, o.z)) / 3, o.z);
  log.rotation.set(0, o.heading, Math.atan2(ends[1] - ends[0], o.width));
  const spots = Array.from({ length: SHADE.count }, (_, i) => ({ ...at(((i + 0.5) / SHADE.count - 0.5) * o.width), radius: o.height * 1.4 }));
  const g = new THREE.Group();
  g.userData.standsStill = true; // (sur téléphone, il fait de l'ombre comme le décor : farmShadows.js)
  const shade = contactShadows(spots, heightAt);
  shade.onBeforeRender = () => { shade.material.opacity = SHADE.dark * (1 - 0.6 * gfx.snow.value); };
  g.add(log, shade);
  return { g, log };
}

/** Le piquet numéroté au bout du tronc (l'ordre du cross) : un petit poteau et son numéro, toujours lisible. */
function numberPost(o, n) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1, 8), POST);
  post.position.y = 0.5;
  post.castShadow = true;
  g.add(post);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = n === 1 ? '#bfe6a8' : '#f4e3b5'; // (le n° 1, départ du cross : vert)
  x.strokeStyle = n === 1 ? '#2f6b45' : '#6b4a2b';
  x.lineWidth = 6;
  x.beginPath();
  x.arc(32, 32, 27, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.fillStyle = '#3b2a17';
  x.font = 'bold 36px sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(n), 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sign.scale.set(0.42, 0.42, 1);
  sign.position.y = 1.12;
  g.add(sign);
  g.position.set(o.width / 2 + 0.35, 0, 0);
  return g;
}

export class FreeJumps {
  constructor(game) {
    this.game = game;
    this.logs = [];
    this.place = null;
    this.jump = null;
    this.wantAt = -99;
    this.time = 0;
    this.ahead = null; // (le tronc devant, au galop : le bouton « Sauter »)
    this.cross = null; // ⏱️ le cross en cours : { next, t }
    this.isInvited = false; // (choisi dans le menu, pas encore lancé : la flèche montre le tronc n° 1)
    this.run = null; // (ce cross-ci : { splits, clean })
    this.hud = game.ui?.root && typeof document !== 'undefined' ? new CrossHud(game.ui.root) : null;
  }

  /**
   * La flèche jaune vers le prochain tronc du cross (ou plus de flèche). Rendue : seulement si c'est encore la nôtre
   * (la flèche de la quête reprend sa place au tour suivant du guide).
   */
  pointNext() {
    const g = this.game;
    const o = this.cross || this.isInvited ? this.logs[this.cross?.next ?? 0] : null;
    if (!this.cross) this.hud?.stop();
    if (o) {
      this.shown = new THREE.Vector3(o.x, 0, o.z);
      g.marker?.show(this.shown, { hideNear: 3 });
      this.marked = true;
    } else if (this.marked) {
      if (g.marker?.target === this.shown) g.marker.hide();
      if (g.ui?.tutorial) g.ui.tutorial.markerKey = null;
      this.marked = false;
      this.shown = null;
    }
  }

  /** 🌲 Le cross choisi dans le menu (src/game/western/crossStart.js) : la flèche et un mot montrent le tronc n° 1. */
  invite(text) {
    this.stopCross();
    this.isInvited = true;
    this.pointNext();
    this.hud?.say(text, { ms: INVITE_MS });
  }

  stopCross() {
    if (!this.cross && !this.isInvited) return;
    this.cross = null;
    this.isInvited = false;
    this.pointNext();
  }

  /** Les troncs de la ferme (ailleurs : aucun). Refaits quand on change de lieu. */
  sync() {
    const g = this.game;
    // (une autre partie, ou un autre lieu : on refait les troncs, et le cross s'arrête)
    const key = g.profile ? `${g.profile.id}:${g.profile.place}` : null;
    if (key === this.place) return;
    this.place = key;
    this.stopCross();
    for (const o of this.logs) {
      o.model.removeFromParent();
      o.model.traverse((m) => {
        m.geometry?.dispose();
        if (m.isSprite) m.material.map?.dispose();
        if (m.isSprite || m.isInstancedMesh) m.material.dispose();
      });
    }
    this.logs = [];
    if (!g.profile || !g.isHome) return;
    for (const s of logSpots()) {
      if (g.world.isWater(s.x, s.z)) continue;
      const { g: model, log } = logOnGround(s, (x, z) => g.world.heightAt(x, z));
      log.add(numberPost(s, this.logs.length + 1));
      g.scene.add(model);
      this.logs.push({ ...s, model, prev: null });
    }
  }

  /** Espace ou le bouton : « saute ! » (compté un court moment, comme dans les séances). Trop loin : on le dit. */
  want() {
    this.wantAt = this.time;
    const o = this.ahead;
    const pl = this.game.player;
    if (!o || this.jump || !pl.mount) return;
    const view = logView(o, pl.root.position.x, pl.root.position.z, pl.heading);
    // (même en comptant le petit moment où l'appel reste valable, il serait encore trop loin)
    if (view.u + pl.speed * 0.45 < LOG.early && this.time - (this.earlyAt ?? -99) > 2) {
      this.earlyAt = this.time;
      this.hud?.say(t('fj_early', { m: Math.round(-view.u) }), { ms: 2200 });
    }
  }

  /** En balade libre, au galop, un tronc devant : le bouton « Sauter » est montré. */
  canJump() {
    return !!this.ahead && !this.jump;
  }

  /** Le bon moment pour appeler (le bouton devient vert) : entre LOG.early et LOG.late du tronc. */
  jumpNowWindow() {
    return this.canJump() && this.aheadU > LOG.early && this.aheadU < LOG.late;
  }

  update(dt) {
    this.time += dt;
    this.sync();
    const g = this.game;
    const pl = g.player;
    // (pendant une activité ou une balade guidée, qui ont leur propre chemin : pas de troncs)
    const hide = !!(g.activities.active || g.trailGuide?.session || g.valley?.run);
    if (hide !== !!this.hidden) {
      this.hidden = hide;
      for (const o of this.logs) o.model.visible = !hide;
    }
    if (this.jump) return this.updateJump(dt);
    if (this.cross) {
      this.cross = crossTick(this.cross, dt);
      if (!this.cross) {
        g.ui.toast(t('cross_timeout'), 5000);
        this.pointNext();
      } else this.hud?.tick(this.cross.t, this.cross.next, this.logs.length);
    }
    this.ahead = null;
    // (descendu, une activité, un voyage, un autre lieu : le cross et sa flèche s'arrêtent ; toucher le sol pour y
    // aller à cheval ne l'arrête pas)
    const off = !pl.mount || hide || !!g.tripFlow?.active || !this.logs.length || !g.isHome;
    if (off) this.stopCross();
    const free = !off && pl.gaitEnabled !== false && !pl.auto;
    if (!free) {
      for (const o of this.logs) o.prev = null;
      return;
    }
    const p = pl.root.position;
    const wanted = this.time - this.wantAt < 0.45;
    // (c'est l'allure qui compte, pas la vitesse : un shetland au galop va moins vite qu'un cheval de trait au trot ;
    // au galop lancé, il saute ; au trot ou au pas, il enjambe)
    // (un galop à peine poussé, presque sur place, ne saute pas : vitesse rapportée à sa taille)
    const canter = (pl.gaitNow === 'canter' || pl.gaitNow === 'gallop') && pl.speed / Math.max(0.3, pl.mount.scale ?? 1) > 2.4;
    const v = canter ? Math.max(LOG.minSpeed, pl.speed) : Math.min(pl.speed, LOG.minSpeed * 0.95);
    // (le premier galop à la ferme, sans avoir encore sauté : où sont les troncs)
    if (v >= LOG.minSpeed && !this.whereHint && !(g.profile.stats?.freeJumps > 0)) {
      this.whereHint = true;
      g.ui.toast(t('fj_where', { n: this.logs.length }), 7000, RIDE_TIP);
    }
    for (const o of this.logs) {
      const view = logView(o, p.x, p.z, pl.heading);
      if (jumpAhead(view, v)) {
        this.ahead = o;
        this.aheadU = view.u; // (le bouton passe au vert dans la fenêtre d'appel)
      }
      // (u de l'image d'avant, s'il était pris dans le même sens : un demi-tour près du tronc n'est pas un passage)
      const r = jumpNow(view, o.prevH === view.o.heading ? o.prev : null, v, wanted);
      o.prev = Math.abs(view.v) < o.width ? view.u : null;
      o.prevH = view.o.heading;
      if (r) {
        // (pas encore habitué à sauter : il pile devant le tronc)
        if (r.what !== 'step' && logRefusal(pl.mount.data.skills?.jump ?? 10, r.timing)) this.refuse(o, view.o.heading);
        else this.start(o, view.o.heading, { ...r, u: view.u });
        return;
      }
    }
  }

  /** Il pile devant le tronc : il s'arrête net et recule de quelques pas ; on reprend de l'élan. */
  refuse(o, heading) {
    const g = this.game;
    const pl = g.player;
    const e = pl.mount;
    pl.speed = 0;
    pl.accel = 0;
    if (this.run) this.run.clean = false;
    pl.root.position.addScaledVector(fwd(heading), -2.4);
    pl.root.position.y = g.world.heightAt(pl.root.position.x, pl.root.position.z);
    e.position.copy(pl.root.position);
    for (const x of this.logs) x.prev = null;
    this.wantAt = -99;
    e.emit('😨', 1.5);
    this.hud?.say(t('fj_refuse', { name: e.data.name, g: e.data.sex }), { ms: 4000 });
  }

  start(o, heading, r) {
    const pl = this.game.player;
    const step = r.what === 'step'; // (au trot : un petit bond par-dessus)
    const speed = step ? Math.max(1.5, pl.speed) : Math.max(4.5, pl.speed);
    const dur = step ? 0.5 : 0.62 + o.height * 0.22;
    this.wantAt = -99;
    this.ahead = null;
    pl.spookIn = Math.max(pl.spookIn ?? 0, 6); // (pas d'écart en plein saut)
    this.jump = {
      o, t: 0, dur, u: r.u, timing: r.timing, auto: r.what === 'auto', step,
      from: pl.root.position.clone(), heading, h0: pl.heading,
      dist: step ? Math.max(1.6, speed * dur) : Math.max(3.6, speed * dur),
      height: step ? o.height * 0.8 : o.height * 1.1 + 0.3 * (0.6 + 0.4 * r.timing), speed,
    };
  }

  updateJump(dt) {
    const j = this.jump;
    const g = this.game;
    const pl = g.player;
    const e = pl.mount;
    if (!e) {
      this.jump = null;
      pl.jumpPose = 0;
      return;
    }
    j.t = Math.min(1, j.t + dt / j.dur);
    const s = Math.sin(Math.PI * j.t);
    const pos = j.from.clone().addScaledVector(fwd(j.heading), j.dist * j.t);
    pl.root.position.set(pos.x, g.world.heightAt(pos.x, pos.z) + s * j.height, pos.z);
    pl.heading = j.h0 + wrap(j.heading - j.h0) * Math.min(1, j.t * 3);
    pl.root.rotation.y = pl.heading;
    pl.speed = j.speed;
    e.position.copy(pl.root.position);
    e.heading = pl.heading;
    e.root.rotation.y = pl.heading;
    poseJump(e, pl, j.t);
    if (j.t < 1) return;
    // Réception
    this.jump = null;
    resetPose(e);
    pl.avatar.root.rotation.x = 0;
    pl.jumpPose = 0;
    g.rideFeel?.landed(); // (les sabots frappent, la poussière vole)
    for (const o of this.logs) o.prev = null;
    if (j.step) return; // (enjambé au trot : rien à fêter)
    const a = e.data;
    const great = !j.auto && j.timing > GREAT;
    pl.speed *= KEEP[j.auto ? 'auto' : great ? 'good' : 'ok']; // (un appel juste garde l'élan : le chrono s'en ressent)
    if (j.auto && this.run) this.run.clean = false;
    a.skills.jump = Math.min(100, (a.skills.jump ?? 10) + (great ? 0.4 : 0.2)); // (il s'habitue à sauter)
    addStat(g.profile, 'freeJumps');
    if (great) addStat(g.profile, 'jumpPerfect'); // (projet d'écurie)
    g.remember?.(a, 'firstLog');
    e.emit(great ? '⭐' : '💨', 1.5);
    if (great) pl.openPraise?.('jump'); // (🤚 « Bravo ! » quelques secondes : src/sim/praise.js)
    this.sayTakeoff(j, great);
    const news = this.crossLanded(j);
    if (news) g.ui.toast(news, 5000);
    else if (!g.profile.freeJumpHint) {
      g.profile.freeJumpHint = true;
      g.ui.toast(t('fj_first', { name: a.name, g: a.sex }), 6000);
    }
  }

  /** La qualité de l'appel, en une ligne : juste, un peu loin, un peu près, ou laissé au cheval. */
  sayTakeoff(j, great) {
    if (j.auto) this.hud?.say(t('cx_auto'), { ms: 2600 });
    else {
      const key = great ? 'cx_good' : -j.u > SWEET_SPOT ? 'cx_early' : 'cx_late';
      this.hud?.say(t(key, { m: meters(j.u) }), { tone: great ? 'good' : '' });
    }
  }

  /** ⏱️ Un tronc sauté pendant (ou au début d'un) cross : le texte à dire en message, ou null. */
  crossLanded(j) {
    const g = this.game;
    const n = this.logs.length;
    const i = this.logs.indexOf(j.o);
    const r = crossJump(this.cross, i, n);
    if (!r.what) {
      // (pas de cross en cours, et pas le n° 1 : comment le lancer, une fois)
      if (i > 0 && !this.crossHow) {
        this.crossHow = true;
        return t('cross_how');
      }
      return null;
    }
    const was = this.cross;
    this.cross = r.cross;
    this.isInvited = false;
    this.pointNext();
    if (r.what === 'start') {
      this.run = { splits: [0], clean: !j.auto };
      this.hud?.start(crossTargets(g.player.mount.scale));
      // (comment ça marche : tant qu'on n'en a pas fini un)
      return g.profile.stats.crossDone ? null : t('cross_start', { n });
    }
    if (r.what === 'wrong') return t('cross_wrong', { i: was.next + 1 });
    const time = r.what === 'done' ? r.time : this.cross.t;
    this.hud?.split(splitGap(g.profile.cross, this.run.splits.length, time));
    this.run.splits.push(time);
    if (r.what === 'done') this.crossFinished(time);
    return null;
  }

  /** L'arrivée : le temps, la médaille de ce cheval, le record et le sans-faute. */
  crossFinished(time) {
    const g = this.game;
    const { data, scale } = g.player.mount;
    const { splits, clean } = this.run;
    this.run = null;
    const { medal, record, gap } = finishCross(g.profile, { time, splits, scale, horse: { id: data.id, name: data.name } });
    const s = g.profile.stats;
    s.crossBest = Math.min(s.crossBest ?? Infinity, Math.round(time));
    addStat(g.profile, 'crossDone');
    if (clean) addStat(g.profile, 'crossClean');
    if (medal === 'silver' || medal === 'gold') addStat(g.profile, 'crossSilver');
    if (medal === 'gold') addStat(g.profile, 'crossGold');
    g.remember?.(data, 'firstCross');
    const next = MEDALS[MEDALS.indexOf(medal) + 1];
    const missing = next ? { medal: next, seconds: time - crossTargets(scale)[next] } : null;
    this.hud?.finish({ time, medal, gap, record, clean, missing });
    g.audio?.ui?.('ok');
  }

  /** On descend, on change de lieu… : le cheval se remet droit (et le cross s'arrête). */
  cancel() {
    this.stopCross();
    if (!this.jump) return;
    const pl = this.game.player;
    if (pl.mount) resetPose(pl.mount);
    if (pl.avatar) pl.avatar.root.rotation.x = 0;
    pl.jumpPose = 0;
    this.jump = null;
  }
}

