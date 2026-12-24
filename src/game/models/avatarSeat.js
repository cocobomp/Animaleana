// L'assise du cavalier : le bassin suit le dos du cheval, le buste absorbe, la tête reste stable. Au pas, une hanche
// puis l'autre avance et descend avec le dos (deux vagues par foulée) ; au trot assis, de petits rebonds ; au trot
// enlevé, il bascule vers l'avant en montant ; au galop, il balaie la selle d'arrière en avant, une fois par foulée.
// Avant, le cavalier était d'un seul bloc, posé sur la selle.
import { Matrix4, Vector3 } from 'three';

import { gaitWeights } from './avatarMotion.js';
import { moveHips } from './avatarPelvis.js';

/** Par allure : [pas, trot assis, trot enlevé, galop], en rad (side : m). */
const PELVIS = { pitch: [0.075, 0.06, 0, 0.12], roll: [0.062, 0.034, 0.02, 0.022], yaw: [0.06, 0.028, 0.012, 0.03], side: [0.014, 0.006, 0, 0.004] };
/** En s'enlevant, le bassin bascule de ça vers l'avant. */
const POST_TILT = 0.14;
/** Ce que le buste rend de chaque mouvement du bassin : il reste au-dessus de lui, presque immobile. */
const TORSO_BACK = { pitch: 0.4, roll: 0.45, yaw: 0.7 };
/** Le buste s'incline vers l'intérieur du virage, le bassin tourne avec les épaules (rad par rad/s). */
const TURN_HIPS = 0.05;
/** En dessous de cette vitesse (m/s), le dos ne bouge presque plus : l'assise revient au milieu. */
const FULL_SEAT_SPEED = 0.8;

const _w = {};
const _k = [0, 0, 0, 0];
const dot = (row) => row[0] * _k[0] + row[1] * _k[1] + row[2] * _k[2] + row[3] * _k[3];

/** Mouvement du bassin et réponse du buste ; phase : 2π par foulée du cheval. */
export function seatMotion(gait, phase, posting, out = {}) {
  const w = gaitWeights(gait, _w);
  _k[0] = w.walk;
  _k[1] = posting ? 0 : w.trot;
  _k[2] = posting ? w.trot : 0;
  _k[3] = w.gallop;
  const rise = 0.5 - 0.5 * Math.cos(phase);
  // (au pas et au trot, le dos fait deux vagues par foulée ; au galop, une)
  const twice = Math.sin(2 * phase - 0.5);
  const wave = twice * (PELVIS.pitch[0] * _k[0] + PELVIS.pitch[1] * _k[1]) + Math.sin(phase - 0.7) * PELVIS.pitch[3] * _k[3];
  out.pitch = wave + POST_TILT * rise * _k[2];
  out.roll = Math.sin(phase) * dot(PELVIS.roll);
  out.yaw = Math.cos(phase) * dot(PELVIS.yaw);
  out.x = Math.sin(phase) * dot(PELVIS.side);
  out.torsoPitch = -wave * TORSO_BACK.pitch;
  out.torsoRoll = -out.roll * TORSO_BACK.roll;
  out.torsoYaw = -out.yaw * TORSO_BACK.yaw;
  return out;
}

const _s = {};
/** Pose le bassin (avant les jambes : les pieds restent aux étriers). Renvoie le mouvement, pour le buste. */
export function sitDeep(a, st, posting) {
  const s = seatMotion(st.gait, st.phase, posting, _s);
  const go = Math.min(1, (st.speed ?? FULL_SEAT_SPEED) / FULL_SEAT_SPEED);
  if (go < 1) for (const k in s) s[k] *= go;
  const h = a.hips;
  h.pitch = s.pitch;
  h.roll = s.roll;
  h.yaw = s.yaw + Math.max(-2, Math.min(2, st.turn ?? 0)) * TURN_HIPS;
  h.x = s.x;
  moveHips(a);
  return s;
}

/** Hauteur du bassin assis au-dessus du repère du cavalier (m). */
const HIP_HEIGHT = 0.78;
const _seat = new Vector3();
const _m = new Matrix4();
const _inv = new Matrix4();

/** Du tronc du cheval au repère de sa racine (transformations locales du moment). */
function bodyToRoot(e) {
  _m.identity();
  for (let o = e.model.body; o && o !== e.root; o = o.parent) {
    if (o.matrixAutoUpdate) o.updateMatrix();
    _m.premultiply(o.matrix);
  }
  return _m;
}

/** Le dos monte, descend et avance sous la selle, le cavalier avec lui (sa place est prise à la première image). */
function sitOnBack(ride, e) {
  if (!e.model.body || !e.root) return;
  const m = bodyToRoot(e);
  const y = ride.seatY + HIP_HEIGHT;
  ride.inBody ??= new Vector3(0, y, ride.seatZ).applyMatrix4(_inv.copy(m).invert());
  _seat.copy(ride.inBody).applyMatrix4(m);
  ride.bob = _seat.y - y;
  ride.seatZ = _seat.z;
}

/**
 * Le cavalier d'un autre cheval (balade, leçon) prend l'allure, la foulée et le mouvement du dos de ce cheval e : à
 * l'arrêt, il ne bouge plus.
 */
export function followHorse(ride, e) {
  ride.speed = e.speed;
  if (e.gait === undefined || !Number.isFinite(e.phase) || e.model?.gltf) return;
  ride.gait = e.gait;
  ride.phase = e.phase;
  if (e.model) sitOnBack(ride, e);
}
