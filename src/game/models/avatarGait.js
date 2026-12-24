// Marche et course d'un personnage, pieds posés pour de vrai : la foulée vient de src/sim/humanGait.js ; ici, chaque pied
// en appui est tenu à sa place dans le monde (virage, départ, arrêt, pivot : il ne glisse pas), et à l'arrêt ou en
// tournant sur place, les pieds se replacent d'un petit pas, l'un après l'autre (avatarStance.js). Puis le reste du corps
// (avatarStride.js) : bassin, buste, bras, tête. La vie à l'arrêt et les gestes viennent ensuite (updateAvatarLife).
import * as THREE from 'three';

import { FOOT, SETTLE, footAt, footCycle, hipHeight, running, stanceShare } from '../../sim/humanGait.js';
import { pushFootfall } from '../footfalls.js';
import { LEG } from './avatarMotion.js';
import { newMomentum, updateMomentum } from './avatarMomentum.js';
import { clearHips, moveHips, plantFeet, turnPelvis } from './avatarPelvis.js';
import { carryPose, stridePose } from './avatarStride.js';
import { footHome, stepNeed, updateStance } from './avatarStance.js';

const WALKING = 0.12; // (m/s : en dessous, il est arrêté)
const HOLD_MAX = 0.5; // (m : pied resté plus loin derrière, on vient d'être déplacé ; il est reposé sous le corps)
const YAW_MAX = 0.9;
/** Écart d'un pied au milieu du corps (m) en marchant et en courant (presque sur une ligne), et pointe ouverte (rad). */
const TRACK = { walk: 0.062, run: 0.045, broad: 0.012 };
const TOE_OUT = { walk: 0.11, run: 0.05 };
/** Le pied levé contourne un peu la jambe d'appui (m). */
const SWING_OUT = 0.014;
/** Bras et buste finissent leur geste quand on s'arrête : ils ralentissent moins vite que les pieds (1/s). */
const FOLLOW = { up: 13, down: 4.5 };
const TAU = Math.PI * 2;
const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _f = { size: 1, foot: FOOT, duty: 0, out: {} };

const makeFoot = () => ({ x: 0, z: 0, yaw: 0, held: false, cx: 0, cz: 0, cyaw: 0, lx: 0, lz: 0, ly: FOOT.ankle, lyaw: 0, roll: 0, cyc: 0, left: 0, step: -1, fx: 0, fz: 0, fy: 0, fyaw: 0, froll: 0 });

function gaitState(a) {
  a.gait ??= { feet: [makeFoot(), makeFoot()], on: false, time: a.life?.t ?? 0, turn: 0, yaw: 0, off: 0, phase: 0, v: 0, mom: newMomentum() };
  return a.gait;
}

/** Le pied de ce personnage : celui d'un vrai corps est plus haut et plus long (avatarBody.js, a.foot). */
const footOf = (a) => a.foot ?? FOOT;

function setFoot(foot, x, y, z, yaw, roll) {
  foot.lx = x;
  foot.ly = y;
  foot.lz = z;
  foot.lyaw = yaw;
  foot.roll = roll;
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

/** Écart entre la place tenue dans le monde et (x, z, yaw), dans le repère du personnage. Faux si elle n'est plus à portée. */
function heldOffset(a, foot, home, bodyYaw) {
  _p.set(foot.x, a.root.matrixWorld.elements[13], foot.z).applyMatrix4(_inv);
  foot.cx = _p.x - home.x;
  foot.cz = _p.z - home.z;
  foot.cyaw = clamp(wrap(foot.yaw - bodyYaw - home.yaw), -YAW_MAX, YAW_MAX);
  return Math.hypot(foot.cx, foot.cz) < HOLD_MAX;
}

/** Avance du pied s'il restait à plat, sans le déroulé (rollAnkle, humanGait.js). */
function flatZ(f, ft) {
  const pivot = f.roll < 0 ? ft.heel : ft.ball;
  return f.z - (pivot - pivot * Math.cos(f.roll) + ft.ankle * Math.sin(f.roll));
}

const _home = { x: 0, z: 0, yaw: 0 };

/** Un pied en appui : tenu là où il s'est posé. */
function standOn(a, G, foot, f, ctx) {
  const flat = flatZ(f, ctx.ft);
  _home.z = flat;
  // (il part de là où il était posé ; sinon, il se pose à la place de la foulée)
  if (!G.on) holdFoot(a, foot, foot.lx || _home.x, foot.lz, foot.lyaw, ctx.bodyYaw);
  else if (!foot.held) {
    holdFoot(a, foot, _home.x, flat, _home.yaw, ctx.bodyYaw);
    announce(a, foot, ctx.speed);
  }
  if (!heldOffset(a, foot, _home, ctx.bodyYaw)) {
    foot.cx = foot.cz = foot.cyaw = 0;
    holdFoot(a, foot, _home.x, flat, _home.yaw, ctx.bodyYaw);
  }
  // (le pied roule dans son propre axe : tourné par rapport au corps, dans un virage, la pointe reste à sa place)
  const roll = f.z - flat;
  const yaw = _home.yaw + foot.cyaw;
  setFoot(foot, _home.x + foot.cx + Math.sin(yaw) * roll, f.y, flat + foot.cz + Math.cos(yaw) * roll, yaw, f.roll);
}

/** Un pied en l'air : il part d'où il était posé et rejoint sa foulée. */
function swingOver(G, foot, f, side, run) {
  if (!G.on) {
    foot.cx = (foot.lx || _home.x) - _home.x;
    foot.cz = foot.lz - f.z;
    foot.cyaw = foot.lyaw - _home.yaw;
  }
  foot.held = false;
  const k = 1 - smooth(Math.min(1, f.u * 1.15));
  const out = side * SWING_OUT * (1 - run) * Math.sin(Math.PI * f.u);
  setFoot(foot, _home.x + foot.cx * k + out, f.y, f.z + foot.cz * k, _home.yaw + foot.cyaw * k, f.roll);
}

/** Part de la foulée où ce pied quitte le sol, fixée quand il le quitte : si on freine alors, il ne revient pas en arrière. */
function leavesAt(foot, cyc, speed) {
  if (cyc < foot.cyc) foot.left = 0;
  foot.cyc = cyc;
  const duty = stanceShare(speed);
  if (foot.left === 0 && cyc >= duty) foot.left = cyc;
  return foot.left || duty;
}

/** Les pieds en marchant : ceux de la foulée, l'appui tenu à sa place. */
function walkFeet(a, G, phase, speed, bodyYaw) {
  const run = running(speed);
  const ctx = { ft: footOf(a), speed, bodyYaw };
  _f.size = a.root.scale.x;
  _f.foot = ctx.ft;
  G.feet.forEach((foot, i) => {
    const side = i === 0 ? 1 : -1;
    const cyc = footCycle(phase, i);
    if (!G.on) foot.cyc = foot.left = 0;
    _f.duty = leavesAt(foot, cyc, speed);
    const f = footAt(cyc, speed, _f);
    _home.x = side * (TRACK.walk + (TRACK.run - TRACK.walk) * run + (a.broad ? TRACK.broad : 0));
    _home.yaw = side * (TOE_OUT.walk + (TOE_OUT.run - TOE_OUT.walk) * run);
    if (f.stance) standOn(a, G, foot, f, ctx);
    else swingOver(G, foot, f, side, run);
    foot.step = -1;
  });
  G.on = true;
}

/** Il s'arrête : les pieds restent où ils sont, puis se replacent. */
function stopWalking(a, G) {
  G.on = false;
  for (const foot of G.feet) {
    foot.held = false;
    foot.step = -1;
  }
  if (a.stance) a.stance.next = -1;
}

/** Le pied qui a le plus besoin de bouger part d'un petit pas (un à la fois). */
function startStep(a, G, ankle, bodyYaw) {
  const isBusy = G.feet.some((f) => f.step >= 0);
  let worst = -1;
  let need = 1;
  G.feet.forEach((foot, i) => {
    const home = footHome(a, i);
    if (!foot.held) holdFoot(a, foot, foot.lx || home.x, foot.lz, foot.lyaw, bodyYaw);
    if (!heldOffset(a, foot, home, bodyYaw)) {
      holdFoot(a, foot, home.x, home.z, home.yaw, bodyYaw);
      foot.cx = foot.cz = foot.cyaw = 0;
      foot.ly = ankle;
    }
    // (un pied resté en l'air redescend en premier)
    const n = foot.ly > ankle + 0.02 ? 9 : stepNeed(a, i, foot);
    if (!isBusy && n > need) {
      need = n;
      worst = i;
    }
  });
  if (worst < 0) return;
  const foot = G.feet[worst];
  Object.assign(foot, { step: 0, fx: foot.cx, fz: foot.cz, fy: foot.ly, fyaw: foot.cyaw, froll: foot.roll });
  if (a.stance) a.stance.move[worst] = false;
}

/** Les pieds à l'arrêt : tenus où ils sont, replacés d'un pas quand le corps s'en est écarté ou a tourné. */
function stillFeet(a, G, dt, bodyYaw) {
  if (G.on) stopWalking(a, G);
  const { ankle } = footOf(a);
  startStep(a, G, ankle, bodyYaw);
  G.feet.forEach((foot, i) => {
    const home = footHome(a, i);
    let y = ankle;
    let roll = 0;
    if (foot.step >= 0) {
      foot.step = Math.min(1, foot.step + dt / SETTLE.time);
      const k = 1 - smooth(foot.step);
      foot.cx = foot.fx * k;
      foot.cz = foot.fz * k;
      // (il se pose un peu plus loin dans le sens où le corps tourne : moins de petits pas)
      foot.cyaw = foot.fyaw * k + clamp(G.turn * 0.12, -0.3, 0.3) * (1 - k);
      y += (foot.fy - ankle) * k + SETTLE.lift * Math.sin(Math.PI * foot.step);
      roll = foot.froll * k + 0.22 * Math.sin(Math.PI * foot.step);
      holdFoot(a, foot, home.x + foot.cx, home.z + foot.cz, home.yaw + foot.cyaw, bodyYaw);
      if (foot.step >= 1) {
        foot.step = -1;
        announce(a, foot, 0);
      }
    }
    setFoot(foot, home.x + foot.cx, y, home.z + foot.cz, home.yaw + foot.cyaw, roll);
  });
  if (a.stance) updateStance(a.stance, G.feet, dt);
}

/** En partant, la jambe déchargée avance d'abord : la foulée commence sur la jambe d'appui (d'un demi-tour au plus). */
function firstStep(a, G, phase) {
  if (!a.stance || G.on) return;
  const cyc = footCycle(phase, a.stance.load);
  G.off = cyc > 0.02 && cyc < 0.52 ? 0 : Math.PI;
}

/**
 * Une image de marche, de course ou d'arrêt. phase : avancée de stridePhase (src/sim/humanGait.js) ; speed : m/s.
 * Le temps écoulé vient de la vie du personnage (updateAvatarLife, appelé juste après à chaque image).
 */
export function animateGait(a, phase0, speed) {
  const G = gaitState(a);
  const now = a.life?.t ?? 0;
  const dt = clamp(now - G.time, 0, 0.1);
  G.time = now;
  if (speed > WALKING) firstStep(a, G, phase0);
  const phase = (phase0 + G.off) % TAU;
  G.phase = phase;
  // (un vrai pied est plus haut que celui du squelette du jeu : le corps monte d'autant, la semelle est sur le sol)
  const raise = footOf(a).ankle - LEG.foot;
  // (sans temps écoulé — les scènes qui posent le corps elles-mêmes —, tout suit la vitesse tout de suite)
  if (dt > 0) G.v += (speed - G.v) * Math.min(1, dt * (speed > G.v ? FOLLOW.up : FOLLOW.down));
  else G.v = speed;
  const stop = -0.12 * Math.min(0.1, Math.abs(G.mom.pitch));
  a.root.position.y = (raise + hipHeight(phase, G.v) + stop - (a.carry ? 0.014 : 0)) * a.root.scale.y;
  a.root.updateWorldMatrix(true, false);
  _inv.copy(a.root.matrixWorld).invert();
  const m = a.root.matrixWorld.elements;
  const bodyYaw = Math.atan2(m[8], m[10]);
  if (dt > 0) G.turn += (clamp(wrap(bodyYaw - G.yaw) / dt, -8, 8) - G.turn) * Math.min(1, dt * 9);
  G.yaw = bodyYaw;
  updateMomentum(G.mom, speed, G.turn, dt);
  if (speed > WALKING) walkFeet(a, G, phase, speed, bodyYaw);
  else stillFeet(a, G, dt, bodyYaw);
  clearHips(a);
  if (a.carry) carryPose(a, phase, G.v);
  else stridePose(a, phase, G);
  if (a.chest) a.chest.scale.set(1, 1, 1);
  moveHips(a);
  turnPelvis(a);
  plantFeet(a);
}
