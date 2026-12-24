// Le corps au-dessus des jambes, en marchant et en courant : le bassin tourne et bascule avec la jambe qui avance, les
// épaules et les bras font l'inverse, l'avant-bras suit avec un temps de retard, et la tête reste droite et regarde devant.
// phase : 0 quand le pied gauche se pose devant. Angles d'une vraie marche (le bassin 6°, les bras 35° en tout), un peu
// appuyés : le personnage est vu de dos, à sept mètres, sur un téléphone.
import { running, sprinting } from '../../sim/humanGait.js';
import { carryHold } from './avatarRig.js';

/** Par allure (marche, trot, plus en pleine course) : rad, sauf sway (m). */
const PELVIS = { yaw: [0.105, 0.1, 0.03], roll: [0.082, 0.06, 0.01], sway: [0.026, 0.012, 0], pitch: [0.02, 0.07, 0.04] };
const TORSO = { yaw: [0.075, 0.13, 0.05], roll: [0.03, 0.03, 0], pitch: [0.025, 0.1, 0.1] };
const ARM = { swing: [0.33, 0.56, 0.2], back: [0.05, 0.2, 0.06], out: [0.1, 0.15, 0.03], turn: [0.16, 0.34, 0] };
const ELBOW = { bend: [0.3, 1.5, 0.12], swing: [0.17, 0.2, 0.05] };
/** Appui au milieu de la foulée (rad) : bassin au plus haut d'un côté, puis poids au-dessus du pied. */
const ROLL_AT = 1.15;
const SWAY_AT = 1.85;
/** Retard de l'avant-bras, puis de la main (rad de foulée). */
const ELBOW_LATE = 0.55;
const HAND_LATE = 1;
/** La main passe vers le milieu du corps en allant devant ; derrière, elle reste le long de la hanche. */
const INWARD = 0.7;
/** Bras pendants, coudes souples. */
const REST_ARM = { out: 0.1, elbow: 0.2 };
/** Hauteur des hanches (m) : penché dans un virage, le bassin passe à l'intérieur de l'appui. */
const HIP_Y = 0.82;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _k = { walk: 0, run: 0, fast: 0 };

/** Part de marche, de course et de pleine course à la vitesse v. */
function weights(v) {
  const go = Math.min(1, v / 1.1);
  const run = running(v);
  _k.walk = go * (1 - run);
  _k.run = run;
  _k.fast = sprinting(v);
  return _k;
}

const mix = (k, [walk, run, fast]) => walk * k.walk + run * k.run + fast * k.fast;

/** Bassin et buste. */
function trunk(a, phase, k, mom) {
  const h = a.hips;
  // (les hanches d'un homme bougent moins)
  const hip = a.broad ? 0.75 : 1.1;
  const swing = Math.cos(phase);
  const load = Math.cos(phase - ROLL_AT);
  const lean = mom.lean;
  h.yaw = -swing * mix(k, PELVIS.yaw) * hip;
  h.roll = load * mix(k, PELVIS.roll) * hip - lean * 0.75;
  h.x = Math.cos(phase - SWAY_AT) * mix(k, PELVIS.sway) + Math.tan(lean) * HIP_Y;
  h.pitch = mix(k, PELVIS.pitch) + mom.pitch * 0.3;
  h.z = mom.pitch * 0.16;
  const nod = 0.014 * (k.walk + k.run) * Math.cos(2 * phase - 0.5);
  a.torso.rotation.set(mix(k, TORSO.pitch) + mom.pitch + nod, swing * mix(k, TORSO.yaw), -load * mix(k, TORSO.roll) - lean);
}

/** Bras : en avant quand l'autre pied se pose, plus loin derrière que devant, le coude qui s'ouvre avec retard. */
function arms(a, phase, k, mom) {
  const swing = mix(k, ARM.swing);
  const rest = Math.max(0, 1 - k.walk - k.run);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const at = phase + i * Math.PI;
    const back = Math.cos(at - 0.12);
    const late = Math.cos(at - ELBOW_LATE);
    const bend = REST_ARM.elbow * rest + mix(k, ELBOW.bend);
    // (en partant, les bras traînent ; en freinant, ils passent devant)
    const drag = mom.pitch * 0.9;
    const inward = mix(k, ARM.turn) * INWARD * (1 - back);
    a.arms[i].rotation.set(back * swing + mix(k, ARM.back) + drag, -side * inward, side * (REST_ARM.out * rest + mix(k, ARM.out)));
    a.elbows?.[i].rotation.set(-bend + late * mix(k, ELBOW.swing), 0, 0);
    a.hands?.[i].rotation.set(0.12 * (k.walk + k.run) * Math.cos(at - HAND_LATE), 0, 0);
  }
}

/** La tête : elle retire ce que fait le buste, et va voir où tourne le chemin. */
function gaze(a, G) {
  const t = a.torso.rotation;
  const look = clamp(G.turn * 0.09, -0.35, 0.35);
  a.head.rotation.set(-t.x * 0.86, -t.y * 0.92 + look, -t.z * 0.8);
}

/** Une image de marche ou de course (G : l'état de la marche, avatarGait.js ; G.v : la vitesse que suivent les bras). */
export function stridePose(a, phase, G) {
  const k = weights(G.v);
  trunk(a, phase, k, G.mom);
  arms(a, phase, k, G.mom);
  gaze(a, G);
}

/** Une caisse dans les bras : le buste en arrière, le poids qui passe d'une jambe à l'autre. */
export function carryPose(a, phase, v) {
  const go = Math.min(1, v / 1.2);
  const h = a.hips;
  h.yaw = -Math.cos(phase) * 0.06 * go;
  h.roll = Math.cos(phase - ROLL_AT) * 0.06 * go;
  h.x = Math.cos(phase - SWAY_AT) * 0.03 * go;
  h.z = 0.02;
  a.torso.rotation.set(-0.11, Math.cos(phase) * 0.02 * go, -Math.cos(phase - ROLL_AT) * 0.03 * go);
  a.head.rotation.set(0.1, 0, Math.cos(phase - ROLL_AT) * 0.02 * go);
  a.torso.position.set(h.x, HIP_Y, h.z);
  carryHold(a, a.carry.size, a.carry.pos);
}
