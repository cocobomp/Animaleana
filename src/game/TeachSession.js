// 🧑‍🏫 Le cours dans la carrière : l'élève tourne sur la piste avec son cheval ; l'enfant, au milieu, donne les
// consignes (au pas, au trot, stop, tourne) avec de gros boutons, quand le cheval arrive sur le repère qui brille.
// Une séance d'activité (src/game/Activities.js : HUD, compte à rebours, fin) inscrite dans SESSION_TYPES.teach.
// Logique : src/sim/ridingSchool.js ; l'élève qui arrive : src/game/RidingSchool.js.

import * as THREE from 'three';
import { ActivitySession, SESSION_TYPES } from './Activities.js';
import { VisitorEntity } from './Clients.js';
import { poseAvatar, animateAvatarRide } from './models/avatarModel.js';
import { stirrupFor } from './models/avatarMotion.js';
import { followHorse } from './models/avatarSeat.js';
import { SHOWGROUND } from '../sim/activities.js';
import {
  ORDERS, ordersFor, lessonPlan, judgeOrder, finalResult, lessonStars, applyLesson, trackAt, trackLength, SCHOOL,
} from '../sim/ridingSchool.js';
import { addStat, earn } from '../sim/profile.js';
import { showLessonResult } from '../ui/ridingSchool.js';
import { reducedMotion } from '../ui/dom.js';
import { t } from '../i18n.js';
import { studentOwner, studentScale } from './RidingSchool.js';

const ICONS = { walk: '🚶', trot: '🐎', halt: '✋', turn: '↩️' };
/** La piste : un stade à 4 m des barrières de la carrière. */
const TRACK = { L: SHOWGROUND.hw - SHOWGROUND.hd, r: SHOWGROUND.hd - 4 };
const GAIT_SPEED = { walk: 1.5, trot: 3.3, halt: 0 }; // m/s pour un cheval de taille 1
const ASK_TIME = 3.4; // s : le repère se remplit, le cheval y arrive à la fin
const PAUSE = 1.4; // s entre deux consignes
const JUDGE_SPEED = 2; // m/s : un écart de temps compté comme une distance au repère
const LATE = SCHOOL.goodWindow / JUDGE_SPEED; // s après le repère : trop tard
const TURN_RATE = 2.6; // rad/s : le cheval fait demi-tour
const ACCEL = 1.8; // part par seconde : il change d'allure en douceur
const RING_PULSE = 3; // rad/s
const SEAT = { back: 0.05, hip: 0.78, reinsY: 1.02, reinsZ: 0.36 };
const FEEDBACK_MS = 900;
const ENERGY_COST = 10;
const EXERCISE_GAIN = 20;
const OBEDIENCE_GAIN = 1;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class TeachSession extends ActivitySession {
  constructor(mgr, type, opts) {
    super(mgr, type, opts);
    const g = this.game;
    this.student = opts.student;
    this.school = opts.school;
    this.horse = opts.animal;
    const e = g.entities.get(this.horse.id);
    if (!e || !this.student) {
      this.ok = false;
      return;
    }
    if (g.player.mount) g.dismount({ card: false });
    this.e = e;
    this.script(e);
    document.body.classList.add('actv-nomove', 'rs-teaching');
    const titleEl = this.hud.root.querySelector('.actv-title span');
    if (titleEl) titleEl.textContent = `🧑‍🏫 ${t('rs_title')} · ${this.student.name}`;
    this.seatStudent();
    this.plan = lessonPlan(this.student);
    this.results = [];
    this.i = -1;
    this.s = 0; // distance le long de la piste
    this.dir = 1;
    this.gait = 'halt';
    this.speed = 0;
    this.heading = trackAt(0, TRACK).heading;
    this.turning = 0;
    this.ring = this.makeRing();
    this.placeHorse(0);
    this.teleportPlayer(SHOWGROUND.x, SHOWGROUND.z, this.lookAtHorse());
    this.hud.hint(t('rs_hintStart'), 9000);
  }

  // ------------------------------------------------------------ l'élève sur son cheval

  seatStudent() {
    const g = this.game;
    const e = this.e;
    this.npc = new VisitorEntity(g, studentOwner(this.student));
    g.scene.remove(this.npc.root);
    const avatar = this.npc.avatar;
    const s = studentScale(this.student);
    avatar.root.scale.setScalar(s);
    const md = e.model;
    const sc = e.scale;
    const look = this.horse.look;
    const R = ((md.dims?.R ?? look.bodyR * (look.fluff ?? 1)) * sc) / s;
    const foot = stirrupFor(R, true, {});
    e.root.add(avatar.root);
    avatar.root.rotation.set(0, 0, 0);
    this.ride = {
      gait: 0, phase: 0, bob: 0, posting: true, seatY: md.saddleY * sc - SEAT.hip * s, seatZ: -look.bodyLen * sc * SEAT.back,
      reinsY: SEAT.reinsY, reinsZ: SEAT.reinsZ, footX: foot.x, footY: foot.y, footZ: foot.z, kneeOut: foot.out,
    };
    poseAvatar(avatar, 'ride', this.ride);
  }

  makeRing() {
    const geo = new THREE.RingGeometry(0.9, 1.25, 40).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new THREE.Mesh(geo, mat);
    ring.visible = false;
    this.group.add(ring);
    return ring;
  }

  lookAtHorse() {
    const p = this.e.position;
    return Math.atan2(p.x - SHOWGROUND.x, p.z - SHOWGROUND.z);
  }

  /** Le cheval à la distance s de la piste (repère du monde). */
  trackPoint(s) {
    const q = trackAt(s, TRACK);
    return { x: SHOWGROUND.x + q.x, z: SHOWGROUND.z + q.z, heading: q.heading };
  }

  placeHorse(dt) {
    const e = this.e;
    const q = this.trackPoint(this.s);
    const want = this.dir > 0 ? q.heading : q.heading + Math.PI;
    const diff = wrap(want - this.heading);
    this.heading += Math.sign(diff) * Math.min(Math.abs(diff), TURN_RATE * Math.max(dt, 0.016));
    this.turning = Math.abs(diff);
    e.position.set(q.x, 0, q.z);
    e.heading = this.heading;
    e.speed = this.speed;
    e.snap(dt);
  }

  // ------------------------------------------------------------ les consignes

  onGo() {
    this.next();
  }

  next() {
    this.i += 1;
    if (this.i >= this.plan.length) return this.complete();
    this.want = this.plan[this.i];
    this.askT = -PAUSE;
    this.flags = { early: false, wrong: false };
    const choices = ordersFor(this.student.level).map((o) => ({ icon: ICONS[o], label: t(`rs_order_${o}`), onClick: () => this.press(o) }));
    this.hud.setChoices(choices, t('rs_prompt', { order: t(`rs_order_${this.want}`) }));
    this.hud.stats([['📋', t('rs_order', { i: this.i + 1, n: this.plan.length })], ['⭐', String(this.results.filter((r) => r === 'perfect').length)]]);
  }

  /** Un des gros boutons : la bonne consigne au bon moment ? */
  press(order) {
    if (this.state !== 'run' || this.askT < 0 || !this.want) return;
    const err = this.askT - ASK_TIME;
    if (order !== this.want) {
      this.flags.wrong = true;
      this.feedback(judgeOrder(this.want, order, 0), false);
      return;
    }
    const judged = judgeOrder(this.want, order, err * JUDGE_SPEED);
    if (judged === 'miss' && err < 0) {
      this.flags.early = true;
      this.feedback('early', false);
      return;
    }
    this.settle(finalResult(judged, this.flags));
  }

  settle(result) {
    this.results.push(result);
    this.feedback(result, true);
    this.execute(this.want);
    this.want = null;
    this.ring.visible = false;
    this.next();
  }

  feedback(kind, done) {
    const g = this.game;
    const good = kind === 'perfect' || kind === 'good';
    this.hud.big(t(`rs_${kind}`), FEEDBACK_MS, good ? 'good' : 'bad');
    g.audio?.minigame?.(good ? 'good' : 'bad');
    if (kind === 'perfect') this.burst('⭐', this.e.position.clone().setY(2.2), 4);
    if (done) this.npcSay(t(`rs_say_${this.want}`));
  }

  npcSay(text) {
    this.game.ui.toast(`🧑‍🏫 ${text}`, FEEDBACK_MS * 2);
  }

  /** Le cheval fait ce qu'on a demandé (même un peu tard : l'élève finit par comprendre). */
  execute(order) {
    if (order === 'turn') this.dir = -this.dir;
    else this.gait = order;
    if (order === 'turn' && this.gait === 'halt') this.gait = 'walk';
  }

  // ------------------------------------------------------------ chaque image

  update(dt) {
    this.updateCommon(dt);
    if (this.state === 'done') return;
    const g = this.game;
    const sc = this.e.scale ?? 1;
    const target = GAIT_SPEED[this.gait] * sc * (this.turning > 0.5 ? 0.5 : 1);
    this.speed += (target - this.speed) * Math.min(1, dt * ACCEL);
    this.s += this.dir * this.speed * dt;
    this.placeHorse(dt);
    this.animateStudent(dt);
    // L'enfant au milieu de la carrière regarde le cheval ; la caméra les montre tous les deux.
    const pl = g.player;
    pl.heading = this.lookAtHorse();
    g.rig.focus = { pair: this.e.position };
    if (this.state !== 'run' || !this.want) return;
    this.askT += dt;
    this.updateRing();
    // (la barre : la zone verte est le moment où le cheval passe sur le repère, « parfait » en son milieu)
    if (this.askT >= 0) this.hud.setChoiceProgress(Math.min(1, this.askT / (ASK_TIME + LATE)));
    if (this.askT > ASK_TIME + LATE) this.settle('miss');
  }

  animateStudent(dt) {
    const r = this.ride;
    r.gait = this.speed > GAIT_SPEED.walk * 1.4 ? 1 : 0;
    r.phase += dt * (1.5 + this.speed * 1.1);
    followHorse(r, this.e);
    animateAvatarRide(this.npc.avatar, r);
  }

  /** Le repère : là où sera le cheval quand le temps de la consigne est écoulé. */
  updateRing() {
    const left = Math.max(0, ASK_TIME - Math.max(0, this.askT));
    const ahead = this.dir * Math.max(this.speed, GAIT_SPEED.walk * 0.5) * left;
    const q = this.trackPoint(this.s + ahead);
    this.ring.position.set(q.x, this.y(q.x, q.z) + 0.06, q.z);
    this.ring.visible = this.askT >= 0;
    const pulse = reducedMotion() ? 1 : 1 + 0.12 * Math.sin(this.time * RING_PULSE);
    this.ring.scale.setScalar(pulse);
    this.ring.material.color.setHex(left < LATE ? 0x3fae62 : 0xffd23a);
  }

  // ------------------------------------------------------------ la fin

  complete() {
    const g = this.game;
    const p = g.profile;
    this.state = 'done';
    this.hud.setChoices(null);
    const stars = lessonStars(this.results);
    const r = applyLesson(p, this.student.id, { stars, horseId: this.horse.id }, { day: g.day, clock: p.clock, earn: (n) => earn(p, n) });
    const h = this.horse;
    h.needs.energy = Math.max(0, h.needs.energy - ENERGY_COST);
    h.needs.exercise = Math.min(100, (h.needs.exercise ?? 0) + EXERCISE_GAIN);
    h.skills.obedience = Math.min(100, (h.skills.obedience ?? 0) + OBEDIENCE_GAIN);
    addStat(p, 'actvTeach');
    g.xp?.('activity');
    if (r?.pay) g.audio?.ui?.('coin');
    g.save();
    g.ui.refresh();
    showLessonResult(g.ui, { student: this.student, stars, result: r, onClose: () => this.end(false) });
  }

  cleanup() {
    document.body.classList.remove('rs-teaching');
    const a = this.npc?.avatar;
    a?.root.parent?.remove(a.root);
    this.npc?.dispose();
    if (this.e) this.e.speed = 0;
    this.school?.endLesson();
  }
}

SESSION_TYPES.teach = { cls: TeachSession, icon: '🧑‍🏫', stat: 'actvTeach' };

export { TeachSession, ORDERS };
