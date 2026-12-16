// Peser et faire marcher, dans l'examen en 3D (src/game/care/vetScene.js, vetGestures.js) :
// - la balance : un petit animal saute sur place sur la table-balance (il s'écrase, s'étire, retombe), un grand reste
//   debout sur le plateau ; l'écran du mur s'allume et donne le poids ;
// - la marche : un petit animal saute de la table, marche par terre, revient et remonte d'un bond ; un grand sort du
//   travail, va, revient. La boiterie se voit : la tête qui plonge (devant), la hanche qui monte (derrière) ;
// - la question « il boite ? », avec les boutons du cadre.

import * as THREE from 'three';
import { t, getLang } from '../../i18n.js';
import { gaitBob } from './vetZones.js';
import { reducedMotion } from '../../ui/dom.js';

const WEIGH_TIME = 1.8;
const WEIGH_CLOSE = 0.9;
const HOP_SQUASH = 0.18;
const HOP_AIR = 0.62;
const HOP_LAND = 0.8;
const HOP_HEIGHT = 0.35;
const SQUASH = 0.09;
const STRETCH = 0.07;
const WALK_SPEED = 0.65; // longueurs de corps par seconde
const WALK_SPAN = 1.3; // longueurs de corps de chaque côté
const STRIDE = 0.45; // longueurs de corps par pas
const LAME_SLOW = 0.35;
const FRONT_TILT = 0.35;
const HIND_TILT = 0.06;
const JUMP_TIME = 0.55;
const JUMP_HEIGHT = 0.8;
const TURN_TIME = 0.4;
const TURN_HALF = 0.12;

const easeInOut = (k) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, k) => a + (b - a) * k;
const fmtKg = (v) => {
  const s = v >= 20 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1);
  return `${getLang() === 'fr' ? s.replace('.', ',') : s} kg`;
};

// ---------------------------------------------------------------- ⚖️ peser

const weigh = {
  start(sc) {
    const screen = sc.sc.decor?.screen;
    sc.frameWhole(false, screen?.at ? [screen.at] : []);
    screen?.setText('…', true);
    sc.hint(t('vx_h_weighing'));
    if (!sc.small) sc.sc.mood.nod = 1;
  },
  update(sc) {
    const g = sc.g;
    const k = sc.time - g.t0;
    if (sc.small && !reducedMotion()) hop(sc, k);
    const screen = sc.sc.decor?.screen;
    if (!g.done && screen) screen.setText(['·', '··', '···'][Math.floor(k * 4) % 3], true);
    if (!g.done && k >= WEIGH_TIME) {
      g.done = true;
      sc.sound('beep');
      const r = sc.measure('weight');
      if (r?.value) screen?.setText(fmtKg(r.value), true);
      if (screen?.at) sc.addFx(screen.at, { emoji: '✨', size: 26, vy: -30, life: 0.9, dy: -30 });
    }
    if (g.done && k >= WEIGH_TIME + WEIGH_CLOSE) sc.idle();
  },
};

/** Un petit saut sur place : il s'accroupit (anticipation), s'étire en l'air, s'écrase en retombant. */
function hop(sc, k) {
  const h = sc.sc.holder;
  const base = sc.home.scale;
  let sy = 1;
  let y = 0;
  if (k < HOP_SQUASH) sy = 1 - SQUASH * easeInOut(k / HOP_SQUASH);
  else if (k < HOP_AIR) {
    const u = (k - HOP_SQUASH) / (HOP_AIR - HOP_SQUASH);
    y = Math.sin(Math.PI * u) * sc.bh * HOP_HEIGHT;
    sy = 1 + STRETCH * Math.sin(Math.PI * u);
  } else if (k < HOP_LAND) sy = 1 - SQUASH * Math.sin(Math.PI * ((k - HOP_AIR) / (HOP_LAND - HOP_AIR)));
  h.position.y = sc.home.y + y;
  h.scale.set(base.x / Math.sqrt(sy), base.y * sy, base.z / Math.sqrt(sy));
}

// ---------------------------------------------------------------- 👣 marcher

/** Mène l'animal : sa place en x, sa vitesse (m/s) et vers où il regarde (dir : 1 vers +x, -1 vers -x). */
function drive(sc, x, speed, dir, dt) {
  const s = sc.sc;
  const heading = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (s.fit || s.species) {
    s.mood.drive = { x, z: sc.home.z, speed, heading };
    return;
  }
  // (le cheval : sa scène n'a pas de « drive » ; on le mène ici, son allure suit sa vitesse)
  s.holder.position.x = x;
  let dh = heading - s.holder.rotation.y;
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  s.holder.rotation.y += dh * Math.min(1, dt * 6);
  s.st.moving = speed > 0.02;
  s.st.v = speed / Math.max(0.15, s.double.scale);
}

const walk = {
  start(sc) {
    const L = sc.L;
    const len = Math.max(0.15, L.nose.x - L.tail.x);
    const x0 = sc.home.x;
    const span = len * WALK_SPAN;
    const g = sc.g;
    Object.assign(g, { len, speed: len * WALK_SPEED, phase: 0, lastSin: 0, x: x0, step: 0 });
    if (sc.small) {
      const xs = x0 + (sc.sc.decor?.tableHalf ?? len) + len * 0.7;
      g.steps = [
        { jump: { x0, y0: sc.home.y, x1: xs, y1: sc.home.y - sc.floorY, dir: 1 } },
        { to: xs + span, dir: 1 },
        { to: xs, dir: -1 },
        { jump: { x0: xs, y0: sc.home.y - sc.floorY, x1: x0, y1: sc.home.y, dir: -1 } },
        { turn: true },
      ];
    } else {
      g.steps = [{ to: x0 + span, dir: 1 }, { to: x0 - span * 0.8, dir: -1 }, { to: x0, dir: 1 }];
    }
    frameWalk(sc, g);
    sc.hint(t('vx_h_watchWalk'));
  },
  update(sc, dt) {
    const g = sc.g;
    const step = g.steps[g.step];
    if (!step) return askGait(sc);
    g.k = (g.k ?? 0) + dt;
    let done;
    if (step.jump) done = jumpStep(sc, step.jump, g.k);
    else if (step.turn) done = turnStep(sc, g.k);
    else done = walkStep(sc, step, dt);
    if (done) {
      g.step++;
      g.k = 0;
    }
  },
  stop(sc) {
    sc.tilt(0, 0);
  },
};

function frameWalk(sc, g) {
  const L = sc.L;
  const xs = g.steps.flatMap((s) => (s.jump ? [s.jump.x0, s.jump.x1] : s.to !== undefined ? [s.to] : []));
  const lo = Math.min(...xs) - g.len * 0.6;
  const hi = Math.max(...xs) + g.len * 0.6;
  const top = L.withers.y + sc.bh * 0.3;
  const pts = [new THREE.Vector3(lo, 0, 0), new THREE.Vector3(hi, 0, 0), new THREE.Vector3(lo, top, 0), new THREE.Vector3(hi, top, 0)];
  sc.sc.frame(pts, { dir: [0.1, 0.18, 1], pad: 1.05, half: sc.cameraHalf() });
}

/** Un bond de la table au sol (ou l'inverse), en arc. Renvoie true quand il a atterri. */
function jumpStep(sc, j, k) {
  const u = easeInOut(k / JUMP_TIME);
  const x = lerp(j.x0, j.x1, u);
  sc.sc.holder.position.y = lerp(j.y0, j.y1, u) + Math.sin(Math.PI * Math.min(1, k / JUMP_TIME)) * sc.bh * JUMP_HEIGHT;
  drive(sc, x, 0, j.dir, 0);
  sc.g.x = x;
  return k >= JUMP_TIME;
}

/** Il se retourne vers nous (de profil, la tête à droite) une fois remonté sur la table. */
function turnStep(sc, k) {
  const s = sc.sc;
  s.mood.drive = null;
  s.holder.rotation.y += (Math.PI / 2 - s.holder.rotation.y) * Math.min(1, k / TURN_HALF);
  return k >= TURN_TIME;
}

/** Quelques pas vers step.to ; la boiterie ralentit le pas et se voit. Renvoie true une fois arrivé. */
function walkStep(sc, step, dt) {
  const g = sc.g;
  const lame = sc.cs.lame;
  const sinp = Math.sin(g.phase);
  const slow = lame ? 1 - LAME_SLOW * Math.max(0, sinp) : 1;
  const d = step.to - g.x;
  const dx = Math.sign(d) * Math.min(Math.abs(d), g.speed * slow * dt);
  g.x += dx;
  g.phase += (Math.abs(dx) / (g.len * STRIDE)) * Math.PI;
  const arrived = Math.abs(step.to - g.x) < 1e-3;
  drive(sc, g.x, arrived ? 0 : g.speed * slow, step.dir, dt);
  const bob = gaitBob(g.phase, lame);
  if (lame === 'hind') sc.tilt(-bob.hip * HIND_TILT * step.dir, g.x + step.dir * g.len * 0.45);
  else sc.tilt(-bob.head * FRONT_TILT * step.dir, g.x - step.dir * g.len * 0.45);
  // La patte qui fait mal touche le sol : petite grimace.
  if (lame && g.lastSin < 0.95 && sinp >= 0.95) {
    sc.addFx(sc.spot(lame === 'front' ? 'legFront' : 'legHind'), { emoji: '😣', size: 22, vy: -24, life: 0.8 });
  }
  g.lastSin = sinp;
  return arrived;
}

// ---------------------------------------------------------------- la question

function askGait(sc) {
  sc.tilt(0, 0);
  drive(sc, sc.home.x, 0, 1, 0);
  sc.mode = 'ask';
  sc.hint(t('vx_q_walk', { g: sc.a.sex }));
  const answer = (v) => {
    if (sc.mode !== 'ask') return;
    const r = sc.measure('gait', { answer: v });
    if (r?.retry) {
      sc.hint(t(sc.cs.lame ? 'vx_h_walkWrongLame' : 'vx_h_walkWrongSound'), 'warn');
      return;
    }
    sc.idle();
  };
  sc.buttons([
    { label: t('vx_btn_sound', { g: sc.a.sex }), cls: 'ok', onTap: () => answer('sound') },
    { label: t('vx_btn_lame', { g: sc.a.sex }), cls: 'bad', onTap: () => answer('lame') },
    { label: '🔁', cls: 'replay', aria: t('vx_btn_replay'), onTap: () => replay(sc) },
  ]);
}

function replay(sc) {
  sc.cancel();
  sc.mode = 'walk';
  sc.g = { t0: sc.time };
  walk.start(sc);
}

/** Les gestes de ce module (sc.mode). */
export const WALK_GESTURES = { weigh, walk, ask: {} };
