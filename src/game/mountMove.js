// 🐎 Le geste de monter à cheval et d'en descendre. Pour le jeu, elle est en selle (ou à terre) tout de suite, comme
// avant : seul le dessin de son personnage prend le temps du geste (mountPath.js), à la fin de chaque image, par-dessus sa
// pose. Rien à attendre : le joystick répond aussitôt, le geste se dépêche. Il s'efface dès qu'une séance ou un voyage
// commence, si elle change de place d'un coup, et il n'y en a pas avec les mouvements réduits.
import * as THREE from 'three';

import { gfx } from './gfx.js';
import { updateAvatarBody } from './models/avatarBody.js';
import { moveHips, restHips, turnPelvis } from './models/avatarPelvis.js';
import { armIK, footTo, legReach, rootToTorso } from './models/avatarRig.js';
import { updateAvatarShadow } from './models/avatarShadow.js';
import { along, pathDown, pathUp } from './mountPath.js';

/** Plus loin du cheval (m), elle est en selle tout de suite : elle n'était pas à côté de lui. */
const REACH = 3.4;
/** Elle part d'au plus loin de lui (m, depuis son milieu) : un ou deux pas. */
const START = 1.9;
/** De ce côté-là s'il est à plus de ça (m) sur la droite du cheval ; sinon par la gauche, comme à la vraie écurie. */
const RIGHT_SIDE = 0.35;
/** À terre, elle arrive à côté de lui (m) : ailleurs (derrière ou devant, faute de place), pas de geste. */
const ARRIVAL = { min: 0.7, max: 2.2, aside: 1 };
/** Une image longue compte pour ça (s) ; dès qu'on avance (m/s), le geste va plus vite ; déplacée d'un coup (m) : fini. */
const STEP = 1 / 25;
const HURRY = { from: 0.4, rate: 2.2 };
const JUMP = 1.2;
/** Le geste se fond dans la pose de selle (ou debout) à partir de là, et part de la pose assise jusqu'ici (0 à 1). */
const ARRIVE = { up: 0.76, down: 0.8, full: 0.97 };
const LEAVE = 0.16;
const HIP_Y = 0.82;
/** Part du penché du buste prise par le bassin ; le buste et la tête reviennent d'autant quand il se couche. */
const PELVIS = { lean: 0.3, torso: 0.6, head: 0.3 };
/** Pied posé (rad : talon, pointe dehors) ; en l'air, la pointe tombe. */
const FOOT = { pitch: -0.08, out: 0.18 };
const POINTED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7);
/** Bras qui pend, coude. */
const ARM = { ahead: 0.06, elbow: -0.35 };
/** Son cheval l'attend, le temps qu'elle touche terre (s). */
const WAITS = 1.1;
/** Derrière la selle (m) : là où la jambe passe la croupe. */
const CROUP = [0.2, 0.32, 0.45, 0.58];

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _qTo = new THREE.Quaternion();
const _to = new THREE.Matrix4();
const _n = [];
const _now = [];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (k) => clamp01(k) ** 2 * (3 - 2 * clamp01(k));
const one = (keys, u) => along(keys, u, _n)[0];
const point = (keys, u, out) => out.fromArray(along(keys, u, _n));

// ------------------------------------------------------------------ la pose d'une image, gardée puis mélangée

const joints = (a) => [a.root, a.torso, a.head, ...a.arms, ...a.elbows, ...a.hands, ...a.legs, ...a.knees, ...a.ankles, a.pelvis, a.waist].filter(Boolean);

function takePose(a, out = []) {
  joints(a).forEach((o, i) => {
    out[i] ??= { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    out[i].p.copy(o.position);
    out[i].q.copy(o.quaternion);
  });
  return out;
}

/** Mélange la pose gardée à celle du moment ; to : du repère où elle était gardée à celui du personnage. */
function mixPose(a, pose, k, to = null) {
  if (k <= 0) return;
  joints(a).forEach((o, i) => {
    if (!pose[i]) return;
    _p.copy(pose[i].p);
    _q.copy(pose[i].q);
    if (to && i === 0) {
      _p.applyMatrix4(to);
      _q.premultiply(_qTo.setFromRotationMatrix(to));
    }
    o.position.lerp(_p, k);
    o.quaternion.slerp(_q, k);
  });
}

// ------------------------------------------------------------------ les mesures

/** Bassin, pieds et mains de la cavalière assise, et le haut de la croupe (repère du cheval, celui de player.root). */
function measureSeat(player) {
  const { avatar: a, root, mount } = player;
  root.updateWorldMatrix(true, true);
  const inHorse = (o) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const seat = inHorse(a.torso);
  const k = mount.scale ?? 1;
  const { backTop } = mount.model;
  const croup = backTop ? Math.max(...CROUP.map((back) => backTop((seat.z - back) / k) * k)) : seat.y - 0.1;
  return {
    seat, croup, feet: a.ankles.map(inHorse), hands: a.hands.map(inHorse), size: a.root.scale.y,
    stirrup: !player.bareback, isAside: !!player.sideSaddle,
  };
}

/** Un point du repère de player.root → repère du personnage (sur place). */
const inBody = (a, v) => v.sub(a.root.position).applyAxisAngle(UP, -a.root.rotation.y).divideScalar(a.root.scale.y);

/** Toute la pose à l'instant u du chemin ; to : du repère du cheval à celui de player.root, tourné de yaw. */
function poseAt(a, path, u, to, yaw) {
  const lean = one(path.lean, u);
  const roll = one(path.roll, u);
  a.root.rotation.set(0, one(path.yaw, u) + yaw, 0);
  a.root.position.copy(point(path.pelvis, u, _p).applyMatrix4(to));
  a.root.position.y -= HIP_Y * a.root.scale.y;
  restHips(a);
  a.hips.pitch = lean * PELVIS.lean;
  a.hips.roll = roll;
  a.torso.rotation.set(lean, 0, -roll * PELVIS.torso);
  a.head.rotation.set(one(path.look, u), 0, roll * PELVIS.head);
  moveHips(a);
  turnPelvis(a);
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1;
    point(path.knees[i], u, _pole);
    _pole.x *= s;
    legReach(a, i, inBody(a, point(path.feet[i], u, _p).applyMatrix4(to)), _pole);
    footTo(a, i, _q.setFromEuler(_e.set(FOOT.pitch, s * FOOT.out, 0)));
    a.ankles[i].quaternion.slerp(POINTED, 1 - clamp01(one(path.flat[i], u)));
    a.arms[i].rotation.set(-ARM.ahead, 0, s * one(path.spread, u));
    a.elbows[i].rotation.set(ARM.elbow, 0, 0);
    a.hands[i].rotation.set(0, 0, 0);
    rootToTorso(a, inBody(a, point(path.hands[i], u, _p).applyMatrix4(to)));
    armIK(a, i, _p, _pole.set(s * 0.55, -1, -0.45), clamp01(one(path.hold[i], u)));
  }
}

// ------------------------------------------------------------------ le geste

export class MountMove {
  constructor(player, { isUp, plan, from = null }) {
    this.isUp = isUp;
    this.horse = player.mount;
    this.plan = plan; // (le chemin, mesuré à la première image dessinée : le cheval et sa pente sont en place)
    this.from = from;
    this.t = 0;
    this.last = player.position.clone();
    this.isLive = true; // (une image du jeu a passé depuis le dernier dessin : sinon, le jeu montre autre chose)
  }

  /** Pas encore assise : ses mains la hissent, personne ne tient les rênes (Player.updateReins). */
  get isClimbing() {
    return this.isUp && !!this.path && this.t / this.path.time < ARRIVE.up;
  }

  /** Avant l'image : le personnage retrouve sa place, le temps avance ; le geste s'efface si quelqu'un d'autre décide. */
  step(dt, player) {
    this.undo(player.avatar);
    const isLed = player.gaitEnabled === false || player.postAuto || player.scripted || !!player.carried;
    const isOther = this.isUp ? player.mount !== this.horse : !!player.mount;
    if (isLed || isOther || this.last.distanceTo(player.position) > JUMP) {
      player.mountMove = null;
      return;
    }
    this.last.copy(player.position);
    this.t += Math.min(dt, STEP) * (player.speed > HURRY.from ? HURRY.rate : 1);
    this.isLive = true;
  }

  undo(a) {
    a.root.rotation.set(0, 0, 0);
    if (!this.isUp) a.root.position.setX(0).setZ(0);
    a.root.updateWorldMatrix(true, false);
  }

  /** Après l'image (Player.afterSessions) : le geste, par-dessus la pose du moment, où il se fond à la fin. */
  draw(player) {
    const a = player.avatar;
    this.path ??= this.plan(player);
    const u = this.path ? this.t / this.path.time : 1;
    if (u >= 1 || !this.isLive) {
      player.mountMove = null;
      return;
    }
    this.isLive = false;
    const to = this.isUp ? _to.identity() : _to.copy(player.root.matrixWorld).invert().multiply(this.from.horse);
    const yaw = this.isUp ? 0 : this.from.heading - player.heading;
    const rest = takePose(a, _now);
    poseAt(a, this.path, u, to, yaw);
    if (!this.isUp) mixPose(a, this.from.pose, 1 - ease(u / LEAVE), to);
    const start = this.isUp ? ARRIVE.up : ARRIVE.down;
    mixPose(a, rest, ease((u - start) / (ARRIVE.full - start)));
    updateAvatarBody(a);
    updateAvatarShadow(a, this.isUp === u > 0.5);
    a.root.updateMatrixWorld(true); // (son ombre au sol suit ses os : castBlobs.js)
  }
}

/** Elle monte : from, où elle était à pied, { at, heading } (Player.ride). null : en selle tout de suite. */
export function mountUp(player, from) {
  const far = Math.hypot(from.at.x - player.position.x, from.at.z - player.position.z);
  if (gfx.calm || far > REACH) return null;
  const plan = (pl) => {
    const M = measureSeat(pl);
    const place = pl.root.worldToLocal(from.at.clone());
    const near = Math.min(1, START / Math.max(0.01, Math.hypot(place.x, place.z)));
    const isRight = place.x < -RIGHT_SIDE;
    if (isRight && M.isAside) return null; // (en amazone, on monte à gauche : elle passerait à travers lui)
    const side = isRight ? -1 : 1;
    return pathUp({ ...M, side, place: { x: place.x * near, y: place.y, z: place.z * near, yaw: from.heading - pl.heading } });
  };
  return new MountMove(player, { isUp: true, plan });
}

/** Avant de descendre : la cavalière en selle, telle qu'elle est (son personnage est parfois refait en descendant). */
export function leaveSeat(player) {
  if (gfx.calm) return null;
  const { mount } = player;
  mount.stillUntil = mount.time + WAITS;
  const measures = measureSeat(player);
  return { measures, pose: takePose(player.avatar), horse: player.root.matrixWorld.clone(), heading: player.heading };
}

/** Elle descend : from, ce que leaveSeat a gardé. null : à terre tout de suite. */
export function mountDown(player, from) {
  player.root.rotation.y = player.heading;
  player.root.updateWorldMatrix(true, false);
  const place = player.position.clone().applyMatrix4(new THREE.Matrix4().copy(from.horse).invert());
  const { x, y, z } = place;
  const out = Math.abs(x);
  if (out < ARRIVAL.min || out > ARRIVAL.max || Math.abs(z) > ARRIVAL.aside) return null;
  if (x < 0 && from.measures.isAside) return null; // (en amazone, les jambes sont à gauche)
  const plan = () => pathDown({ ...from.measures, side: Math.sign(x), place: { x, y, z, yaw: 0 } });
  return new MountMove(player, { isUp: false, plan, from });
}
