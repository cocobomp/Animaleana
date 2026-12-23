// Marche et course d'un personnage, pieds posés pour de vrai : la foulée vient de src/sim/humanGait.js ; ici, chaque pied
// en appui est tenu à sa place dans le monde (virage, départ, arrêt, pivot : il ne glisse pas), et à l'arrêt ou en
// tournant sur place, les pieds se replacent d'un petit pas, l'un après l'autre. Puis le reste du corps : bassin, buste,
// bras, tête. Les vies à l'arrêt et les gestes viennent ensuite (avatarRig.js, updateAvatarLife).

import * as THREE from 'three';

import { FOOT, SETTLE, footAt, footCycle, hipHeight, running } from '../../sim/humanGait.js';
import { pushFootfall } from '../footfalls.js';
import { carryHold, footTo, legReach } from './avatarRig.js';

const HIP_X = 0.095;
const WALKING = 0.12; // (m/s : en dessous, il est arrêté)
const HOLD_MAX = 0.5; // (m : pied resté plus loin derrière, on vient d'être déplacé ; il est reposé sous le corps)
const YAW_MAX = 0.9;
const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _q = new THREE.Quaternion();
const _f = {};

const makeFoot = () => ({ x: 0, z: 0, yaw: 0, held: false, cx: 0, cz: 0, cyaw: 0, lx: 0, lz: 0, ly: FOOT.ankle, lyaw: 0, step: -1, fx: 0, fz: 0, fy: 0, fyaw: 0 });

function gaitState(a) {
  a.gait ??= { feet: [makeFoot(), makeFoot()], on: false, time: a.life?.t ?? 0, dx: 0, turn: 0, yaw: 0 };
  return a.gait;
}

/** Pose le pied (repère du personnage) : cheville, déroulé, cap ; le genou suit le cap à moitié. */
function placeFoot(a, i, foot, x, y, z, yaw, roll) {
  foot.lx = x;
  foot.lz = z;
  foot.ly = y;
  foot.lyaw = yaw;
  _p.set(x, y - a.root.position.y / a.root.scale.y, z);
  _pole.set(Math.sin(yaw * 0.5) + (i === 0 ? 0.06 : -0.06), 0, Math.cos(yaw * 0.5));
  legReach(a, i, _p, _pole);
  footTo(a, i, _q.setFromEuler(_e.set(roll, yaw, 0)));
}

/** Retient où le pied est posé dans le monde. */
function holdFoot(a, foot, x, z, yaw, bodyYaw) {
  _p.set(x, 0, z).applyMatrix4(a.root.matrixWorld);
  foot.x = _p.x;
  foot.z = _p.z;
  foot.yaw = bodyYaw + yaw;
  foot.held = true;
}

/** Un pied vient de se poser : une trace, si ce personnage marche dans la ferme (a.tracks). */
function announce(a, foot, speed) {
  if (!a.tracks) return;
  const ahead = 0.04 * a.root.scale.z; // (du milieu de la cheville au milieu de la semelle)
  pushFootfall(foot.x + Math.sin(foot.yaw) * ahead, foot.z + Math.cos(foot.yaw) * ahead, foot.yaw, a.root.scale.x, speed);
}

/** Écart entre la place tenue dans le monde et (x, z), dans le repère du personnage. Faux si elle n'est plus à portée. */
function heldOffset(a, foot, x, z, bodyYaw) {
  _p.set(foot.x, a.root.matrixWorld.elements[13], foot.z).applyMatrix4(_inv);
  foot.cx = _p.x - x;
  foot.cz = _p.z - z;
  foot.cyaw = clamp(wrap(foot.yaw - bodyYaw), -YAW_MAX, YAW_MAX);
  return Math.hypot(foot.cx, foot.cz) < HOLD_MAX;
}

/** Avance du pied s'il restait à plat, sans le déroulé (rollAnkle, humanGait.js). */
function flatZ(f) {
  const pivot = f.roll < 0 ? FOOT.heel : FOOT.ball;
  return f.z - (pivot - pivot * Math.cos(f.roll) + FOOT.ankle * Math.sin(f.roll));
}

/** Les pieds en marchant : ceux de la foulée, l'appui tenu à sa place. */
function walkFeet(a, G, phase, speed, size, bodyYaw) {
  for (let i = 0; i < 2; i++) {
    const foot = G.feet[i];
    const side = i === 0 ? 1 : -1;
    const f = footAt(footCycle(phase, i), speed, size, _f);
    // (en courant, les pieds se posent presque sur une ligne)
    const x = side * (HIP_X - 0.045 * Math.min(1, speed / 5));
    if (f.stance) {
      // (place du pied à plat, sans son déroulé : le point qui ne bouge pas au sol)
      const flat = flatZ(f);
      if (!G.on) holdFoot(a, foot, foot.lx || x, foot.lz, foot.lyaw, bodyYaw); // (il part de là où il était posé)
      else if (!foot.held) {
        holdFoot(a, foot, x, flat, 0, bodyYaw);
        announce(a, foot, speed);
      }
      if (!heldOffset(a, foot, x, flat, bodyYaw)) {
        foot.cx = foot.cz = foot.cyaw = 0;
        holdFoot(a, foot, x, flat, 0, bodyYaw);
      }
      // (le pied roule dans son propre axe : tourné par rapport au corps, dans un virage, la pointe reste à sa place)
      const roll = f.z - flat;
      placeFoot(a, i, foot, x + foot.cx + Math.sin(foot.cyaw) * roll, f.y, flat + foot.cz + Math.cos(foot.cyaw) * roll, foot.cyaw, f.roll);
    } else {
      if (!G.on) {
        foot.cx = (foot.lx || x) - x;
        foot.cz = foot.lz - f.z;
        foot.cyaw = foot.lyaw;
      }
      foot.held = false;
      const k = 1 - smooth(Math.min(1, f.u * 1.15));
      placeFoot(a, i, foot, x + foot.cx * k, f.y, f.z + foot.cz * k, foot.cyaw * k, f.roll);
    }
    foot.step = -1;
  }
  G.on = true;
}

/** Les pieds à l'arrêt : tenus où ils sont, replacés d'un pas quand le corps s'en est écarté ou a tourné. */
function stillFeet(a, G, dt, bodyYaw) {
  if (G.on) {
    G.on = false;
    for (const foot of G.feet) {
      foot.held = false;
      foot.step = -1;
    }
  }
  const busy = G.feet.some((f) => f.step >= 0);
  let worst = -1;
  let need = 1;
  G.feet.forEach((foot, i) => {
    const home = i === 0 ? HIP_X : -HIP_X;
    if (!foot.held) holdFoot(a, foot, foot.lx || home, foot.lz, foot.lyaw, bodyYaw);
    if (!heldOffset(a, foot, home, 0, bodyYaw)) {
      holdFoot(a, foot, home, 0, 0, bodyYaw);
      foot.cx = foot.cz = foot.cyaw = 0;
      foot.ly = FOOT.ankle;
    }
    // (un pied resté en l'air redescend en premier)
    const n = Math.max(Math.hypot(foot.cx, foot.cz) / SETTLE.far, Math.abs(foot.cyaw) / SETTLE.yaw, foot.ly > FOOT.ankle + 0.02 ? 9 : 0);
    if (!busy && n > need) {
      need = n;
      worst = i;
    }
  });
  if (worst >= 0) {
    const foot = G.feet[worst];
    Object.assign(foot, { step: 0, fx: foot.cx, fz: foot.cz, fy: foot.ly, fyaw: foot.cyaw });
  }
  G.feet.forEach((foot, i) => {
    const home = i === 0 ? HIP_X : -HIP_X;
    let y = FOOT.ankle;
    if (foot.step >= 0) {
      foot.step = Math.min(1, foot.step + dt / SETTLE.time);
      const k = 1 - smooth(foot.step);
      foot.cx = foot.fx * k;
      foot.cz = foot.fz * k;
      // (il se pose un peu plus loin dans le sens où le corps tourne : moins de petits pas)
      foot.cyaw = foot.fyaw * k + clamp(G.turn * 0.12, -0.3, 0.3) * (1 - k);
      y += (foot.fy - FOOT.ankle) * k + SETTLE.lift * Math.sin(Math.PI * foot.step);
      holdFoot(a, foot, home + foot.cx, foot.cz, foot.cyaw, bodyYaw);
      if (foot.step >= 1) {
        foot.step = -1;
        announce(a, foot, 0);
      }
    }
    placeFoot(a, i, foot, home + foot.cx, y, foot.cz, foot.cyaw, 0);
  });
}

/** Bras, buste et tête d'une marche ou d'une course à la phase donnée. */
function upperBody(a, phase, speed, G) {
  const go = Math.min(1, speed / 1.2);
  const run = running(speed);
  const amp = go * (0.2 + 0.16 * Math.min(1, speed / 3) + 0.24 * run);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    // (le bras est en avant quand l'autre pied se pose ; il va plus loin en arrière, coude qui s'ouvre avec retard)
    const back = Math.cos(phase + i * Math.PI);
    const late = Math.cos(phase + i * Math.PI - 0.45);
    a.arms[i].rotation.set(back * amp + amp * 0.12 + run * 0.12, 0, side * (0.08 + run * 0.08));
    a.elbows?.[i].rotation.set(-(0.18 + 0.12 * go + run * 1.15) + late * (0.16 * go + run * 0.22), 0, -side * run * 0.25);
    a.hands?.[i].rotation.set(0.05 * go * late, 0, 0);
  }
  const twist = Math.cos(phase);
  const lean = clamp(G.turn * speed * 0.012, -0.12, 0.12); // (il se penche dans le virage)
  // Les épaules tournent à l'inverse du bassin, le buste s'incline sur l'appui ; la tête reste droite et regarde devant.
  a.torso.rotation.set(0.035 * go + run * 0.17, -twist * (0.07 * go + run * 0.07), -lean + Math.sin(phase - 0.9) * 0.018 * go);
  const look = clamp(G.turn * 0.09, -0.35, 0.35);
  a.head.rotation.set(-(0.03 * go + run * 0.14), twist * (0.05 * go + run * 0.05) + look, lean * 0.7 - Math.sin(phase - 0.9) * 0.012 * go);
}

function carryBody(a, phase, go) {
  a.torso.rotation.set(-0.11, Math.sin(phase) * 0.02 * go, Math.sin(phase) * 0.045 * go);
  a.head.rotation.set(0.1, 0, -Math.sin(phase) * 0.03 * go);
  carryHold(a, a.carry.size, a.carry.pos);
}

/**
 * Une image de marche, de course ou d'arrêt. phase : avancée de stridePhase (src/sim/humanGait.js) ; speed : m/s.
 * Le temps écoulé vient de la vie du personnage (updateAvatarLife, appelé juste après à chaque image).
 */
export function animateGait(a, phase, speed) {
  const G = gaitState(a);
  const now = a.life?.t ?? 0;
  const dt = clamp(now - G.time, 0, 0.1);
  G.time = now;
  const go = Math.min(1, speed / 1.2);
  a.root.position.y = (hipHeight(phase, speed) - (a.carry ? 0.014 : 0)) * a.root.scale.y;
  // Le poids passe d'un pied à l'autre (décalage relatif : la place de base reste à qui la règle).
  const sway = -Math.cos(phase - 1.0) * 0.016 * go * (1 - 0.6 * running(speed)) * a.root.scale.x;
  a.root.position.x += sway - G.dx;
  G.dx = sway;
  a.root.updateWorldMatrix(true, false);
  _inv.copy(a.root.matrixWorld).invert();
  const m = a.root.matrixWorld.elements;
  const bodyYaw = Math.atan2(m[8], m[10]);
  if (dt > 0) G.turn += (clamp(wrap(bodyYaw - G.yaw) / dt, -8, 8) - G.turn) * Math.min(1, dt * 9);
  G.yaw = bodyYaw;
  if (speed > WALKING) walkFeet(a, G, phase, speed, a.root.scale.x, bodyYaw);
  else stillFeet(a, G, dt, bodyYaw);
  if (a.carry) carryBody(a, phase, go);
  else upperBody(a, phase, speed, G);
  if (a.chest) a.chest.scale.set(1, 1, 1);
}
