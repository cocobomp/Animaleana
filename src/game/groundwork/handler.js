// Toi, au milieu du cercle (travail à pied) : tu pivotes avec ton cheval, le regard et les épaules vers lui, le bras de
// devant ouvert vers sa tête (la longe), l'autre main (ou le stick) vers ses hanches. Chaque ordre a son geste : la main
// qui se lève, le stick qui monte, un petit pas accroupi pour l'inviter à venir. Écrit après l'animation de la marche.
import * as THREE from 'three';

import { wrapAngle } from '../../sim/groundworkCircle.js';
import { AvatarGrip } from '../models/avatarGrip.js';
import { armIK, avatarBusy, rootToTorso, startAvatarGesture } from '../models/avatarRig.js';
import { squatPose } from '../models/avatarMotion.js';

const TURN_MAX = 2.6; // (rad/s) tu pivotes
const TURN_EASE = 7;
const DRIVE = 0.07; // (rad) tu te places un peu derrière son épaule : c'est ce qui le fait avancer
const HAND_EASE = 9;
const SWAP_TIME = 0.42; // (s) la longe passe d'une main à l'autre
const IDLE_LATER = 4; // (s) pas de petit geste d'attente (se gratter…) pendant le travail
const RISE = 0.16; // (part du geste) : vif au départ, puis il revient en douceur
const FALL = 0.55;

/**
 * Les gestes : dur (s) ; rope, stick : la main se déplace de [côté, haut, avant] (m, torse) ; tip : le stick se lève (rad) ;
 * crouch : accroupi (0 à 1) ; lean : le buste (rad, + vers l'avant) ; wave : la main ondule.
 */
const CUES = {
  faster: { dur: 1, rope: [0.12, 0.17, 0.05], stick: [0.06, 0.2, 0.1], tip: 0.62, lean: 0.06 },
  slower: { dur: 1, rope: [0.02, 0.2, 0.06], stick: [0, -0.1, -0.06], tip: -0.4, lean: -0.04 },
  halt: { dur: 1.5, rope: [-0.02, 0.28, 0.08], stick: [0, -0.12, -0.08], tip: -0.6, lean: -0.07 },
  change: { dur: 1.5, rope: [-0.06, 0.04, 0.05], stick: [-0.04, 0.05, 0.05], tip: 0.25, crouch: 0.12, lean: 0.06 },
  come: { dur: 2.4, rope: [-0.16, -0.16, -0.02], stick: [0, -0.1, -0.1], tip: -0.7, crouch: 0.45, lean: 0.2 },
  back: { dur: 1.9, rope: [-0.06, 0.08, 0.08], stick: [-0.12, 0.16, 0.1], tip: 0.5, lean: 0.05, wave: 0.035 },
  hips: { dur: 3, rope: [-0.02, 0.05, 0.02], stick: [0.03, 0.02, 0.12], tip: 0.1, crouch: 0.24, lean: 0.15 },
  join: { dur: 1.2, rope: [0.1, 0.02, 0.05], stick: [0, -0.1, -0.1], tip: -0.7, lean: 0.02 },
};
const POLE = [new THREE.Vector3(0.7, -1, -0.35), new THREE.Vector3(-0.7, -1, -0.35)];
const TIP = { drive: -0.3, near: -1.05, tucked: -0.75 }; // (rad) le stick baissé au repos ; devant lui, il pend ; rangé
const TUCK = 6; // (1/s) pour le caresser, tu passes le stick dans l'autre main, vers l'arrière
const REACH = 0.38;
const HOLD = { rope: 0.72, stick: 0.38, ease: 9 }; // (rad) l'angle entre la main et ce qu'elle tient
const STROKE = { time: 2.2, along: 0.8, up: 0.05 }; // (s) une caresse sur le chanfrein, juste au-dessus des naseaux (part de sa tête, m)

const _t = new THREE.Vector3();
const _g = new THREE.Vector3();
const _d = new THREE.Vector3();
const _sq = {};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (k) => k * k * (3 - 2 * k);
const wave = (k) => {
  if (k <= 0 || k >= 1) return 0;
  if (k < RISE) return smooth(k / RISE);
  return k < FALL ? 1 : smooth(1 - (k - FALL) / (1 - FALL));
};

export class Handler {
  constructor(player) {
    this.pl = player;
    this.turn = 0;
    this.tip = TIP.near;
    this.at = [null, null]; // (les mains, repère du torse, lissées)
    this.ropeHand = 1; // (0 : gauche ; tu le menais de la main droite)
    this.swap = 1;
    this.cue = null;
    this.cueT = 0;
    this.stroked = null; // (celui qu'elle caresse)
    this.tuck = 0;
    this.stickDir = new THREE.Vector3(0, -1, 0);
    this.ropeDir = new THREE.Vector3(0, 0, 1);
    this.grip = new AvatarGrip(player.avatar);
    // Chaque main : fermée (0 à 1), sur quoi (l'angle avec la main), et vers où ça pointe (monde).
    this.fists = [HOLD.stick, HOLD.rope].map((angle) => ({ k: 0, angle, dir: new THREE.Vector3(0, -1, 0) }));
    this.ropeEnd = new THREE.Vector3();
    this.stickEnd = new THREE.Vector3();
  }

  /** Un ordre : le geste part tout de suite (le cheval, lui, peut hésiter). */
  gesture(kind) {
    if (!CUES[kind]) return;
    this.cue = kind;
    this.cueT = 0;
  }

  /** Une caresse sur son chanfrein, de là où tu es (il est venu jusqu'à ta main). */
  stroke(e) {
    if (!e.model?.head) return;
    this.stroked = e;
    startAvatarGesture(this.pl.avatar, 'pet', { duration: STROKE.time });
    this.onFace(this.pl.avatar);
  }

  /** La main reste sur lui, même s'il bouge un peu la tête. */
  onFace(a) {
    const { model, scale } = this.stroked;
    _t.copy(model.mouth ?? _g.set(0, -0.1, 0.4)).multiplyScalar(STROKE.along);
    model.head.localToWorld(_t).y += STROKE.up * (scale ?? 1);
    a.life?.act.target.copy(this.pl.root.worldToLocal(_t));
  }

  /** Avant l'animation de la marche : ton cap suit le cheval (sauf si tu marches au joystick). */
  face(dt, target, dir) {
    const pl = this.pl;
    const p = pl.position;
    const want = Math.atan2(target.x - p.x, target.z - p.z) - dir * DRIVE;
    const goal = clamp(wrapAngle(want - pl.heading) * 5, -TURN_MAX, TURN_MAX);
    this.turn += (goal - this.turn) * Math.min(1, dt * TURN_EASE);
    pl.heading += this.turn * dt;
  }

  /** La main qui tient la longe : celle du côté où il va. */
  handFor(dir) {
    const hand = dir > 0 ? 0 : 1;
    if (hand === this.ropeHand) return;
    this.ropeHand = hand;
    this.swap = 0;
  }

  /** Après l'animation : buste, tête, bras, doigts. view : { ring, rump (monde), isNear, holds : { rope, stick } }. */
  pose(dt, { ring, rump, isNear, holds }) {
    const a = this.pl.avatar;
    if (!a?.arms) return;
    if (a.life) a.life.gestureIn = Math.max(a.life.gestureIn, IDLE_LATER);
    const c = CUES[this.cue];
    if (c) {
      this.cueT += dt;
      if (this.cueT > c.dur) this.cue = null;
    }
    const k = c ? wave(this.cueT / c.dur) : 0;
    this.swap = Math.min(1, this.swap + dt / SWAP_TIME);
    this.body(a, ring, c, k);
    const isBusy = avatarBusy(a);
    if (!isBusy) this.stroked = null;
    else if (this.stroked) this.onFace(a);
    for (let i = 0; i < 2; i++) {
      if (isBusy && i === 1) {
        this.at[i] = null; // (la main droite caresse)
        continue;
      }
      this.arm(a, i, { dt, to: i === this.ropeHand ? ring : rump, c, k, isNear });
    }
    this.close(dt, holds, isBusy);
    a.root.updateWorldMatrix(true, true);
    this.ropeDir.subVectors(ring, this.ropeEnd).normalize();
    this.ends(a, dt, { rump, isNear, lift: (c?.tip ?? 0) * k });
  }

  /** Le buste et la tête vers lui ; accroupi pour l'inviter. */
  body(a, ring, c, k) {
    _t.copy(ring);
    a.root.worldToLocal(_t);
    const yaw = Math.atan2(_t.x, _t.z);
    const twist = clamp(yaw, -0.5, 0.5) * 0.55;
    a.torso.rotation.y += twist;
    a.torso.rotation.x += (c?.lean ?? 0) * k;
    a.head.rotation.y += clamp(yaw - twist, -0.95, 0.95) * 0.85;
    a.head.rotation.x -= (c?.lean ?? 0) * k * 0.8; // (il garde les yeux sur lui)
    if (c?.crouch) crouch(a, c.crouch * k);
  }

  arm(a, i, { dt, to, c, k, isNear }) {
    const side = i === 0 ? 1 : -1;
    const isRope = i === this.ropeHand;
    const sh = a.arms[i].position;
    _t.copy(to);
    a.root.worldToLocal(_t);
    rootToTorso(a, _t);
    _d.subVectors(_t, sh).normalize();
    const reach = isRope ? REACH : REACH * 0.8;
    // Au repos : l'avant-bras dans l'axe de la longe, la main à hauteur de taille ; devant lui, les mains au calme.
    _g.copy(sh).addScaledVector(_d, isNear ? reach * 0.72 : reach);
    _g.y = sh.y - (isRope ? 0.17 : 0.27) - (isNear ? 0.06 : 0);
    if (!isRope) _g.x = sh.x + clamp(_d.x, -0.4, 0.4) * 0.3 + side * 0.06;
    const move = isRope ? c?.rope : c?.stick;
    if (move) _g.set(_g.x + side * move[0] * k, _g.y + move[1] * k, _g.z + move[2] * k);
    if (c?.wave) _g.y += Math.sin(this.cueT * 13) * c.wave * k;
    // Les deux mains se rejoignent devant le ventre quand la longe change de main.
    if (this.swap < 1) _g.lerp(_d.set(side * 0.03, sh.y - 0.24, 0.32), Math.sin(Math.PI * this.swap) * 0.95);
    if (!this.at[i]) this.at[i] = _g.clone();
    else this.at[i].lerp(_g, 1 - Math.exp(-dt * HAND_EASE));
    armIK(a, i, this.at[i], POLE[i], 1);
  }

  /** Les doigts se ferment sur la longe et sur le stick ; la main vide, ou qui caresse, reste ouverte. */
  close(dt, holds, isBusy) {
    const ease = Math.min(1, dt * HOLD.ease);
    this.fists.forEach((f, i) => {
      const isRope = i === this.ropeHand;
      const isFull = isRope ? holds.rope || (holds.stick && isBusy) : holds.stick && !isBusy;
      f.k += ((isFull ? 1 : 0) - f.k) * ease;
      f.angle += ((isRope ? HOLD.rope : HOLD.stick) - f.angle) * ease;
      f.dir.lerp(isRope && holds.rope ? this.ropeDir : this.stickDir, ease * 1.5).normalize();
      this.grip.hold(i, f);
    });
  }

  /** Les mains se rouvrent (la séance est finie). */
  release() {
    this.grip.release();
  }

  /** Où sont le bout de la longe et le stick (monde), pendant le changement de main aussi. */
  ends(a, dt, { rump, isNear, lift }) {
    const hand = (i, out) => this.grip.center(i, out);
    const s = smooth(this.swap);
    hand(this.ropeHand, this.ropeEnd);
    hand(1 - this.ropeHand, this.stickEnd);
    if (s < 1) {
      hand(1 - this.ropeHand, _t);
      hand(this.ropeHand, _g);
      this.ropeEnd.lerpVectors(_t, _g, s);
      this.stickEnd.lerpVectors(_g, _t, s);
    }
    this.tuck += ((avatarBusy(a) ? 1 : 0) - this.tuck) * Math.min(1, dt * TUCK);
    this.stickEnd.lerp(this.ropeEnd, this.tuck);
    const rest = isNear ? TIP.near : TIP.drive;
    this.tip += (rest + (TIP.tucked - rest) * this.tuck + lift - this.tip) * Math.min(1, dt * 11);
    _d.subVectors(rump, this.stickEnd).setY(0).normalize();
    if (this.tuck > 0.5) _d.negate(); // (loin de lui)
    const cos = Math.cos(this.tip);
    _d.set(_d.x * cos, Math.sin(this.tip), _d.z * cos);
    this.stickDir.lerp(_d, Math.min(1, dt * 12)).normalize();
  }
}

/** S'accroupir un peu : les pieds restent à plat, le bassin descend. */
function crouch(a, depth) {
  const s = squatPose(depth, _sq);
  const w = Math.min(1, depth * 12);
  for (let i = 0; i < 2; i++) {
    a.legs[i].rotation.x += (s.hip - a.legs[i].rotation.x) * w;
    a.knees[i].rotation.x += (s.knee - a.knees[i].rotation.x) * w;
    if (a.ankles) a.ankles[i].rotation.x += (s.ankle - a.ankles[i].rotation.x) * w;
  }
  a.root.position.y -= s.drop * w;
}
