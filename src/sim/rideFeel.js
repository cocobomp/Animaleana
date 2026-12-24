// La sensation à cheval : l'élan (on n'est plus au galop d'un coup, on ne s'arrête plus net), les virages plus larges
// quand on va vite, la caméra qui respire avec la foulée et s'ouvre au galop, les battues des sabots et la poussière
// qu'elles soulèvent. Logique pure (tests/rideFeel.test.js) ; le jeu : src/game/rideFeel.js, src/game/Player.js.

import { GAITS } from './horseGait.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const smooth = (v, from, to) => {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
/** Part du chemin faite en dt secondes par un lissage de vitesse rate (le même à 30 et à 120 images par seconde). */
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export const INERTIA = {
  gain: 2.8, // (accélération voulue, par m/s d'écart)
  push: 3.2, // (m/s² : accélération la plus forte)
  brake: 5.5, // (m/s² : freinage le plus fort)
  jerk: 8, // (à quelle vitesse l'accélération s'installe)
  rest: 0.04, // (m/s : presque arrêté, il s'arrête)
};

/**
 * L'élan du cheval, une image : { speed, accel } suivants. target : la vitesse de l'allure demandée (m/s) ; aids : à
 * quel point il est à l'écoute (src/sim/horseStars.js responsiveness, 1 sans étoile de dressage).
 */
export function rideInertia({ speed, accel }, target, dt, aids = 1) {
  const want = clamp((target - speed) * INERTIA.gain * aids, -INERTIA.brake * aids, INERTIA.push * aids);
  const a = accel + (want - accel) * ease(INERTIA.jerk, dt);
  const next = speed + a * dt;
  const passed = (target - speed) * (target - next) < 0;
  if (passed || (target === 0 && next < INERTIA.rest)) return { speed: target, accel: 0 };
  return { speed: Math.max(0, next), accel: a };
}

export const TURN = { slow: 1.7, fast: 1.5, from: 2, to: 8, gain: 6, ease: 9 };

/** Vitesse de rotation (rad/s) la plus forte à cette vitesse : au grand galop, il tourne large. */
export const turnLimit = (speed, scale = 1) => TURN.slow + (TURN.fast - TURN.slow) * smooth(speed / Math.max(0.3, scale), TURN.from, TURN.to);

/** La rotation suivante (rad/s) pour rejoindre un cap à diff radians : elle s'installe et s'éteint en douceur. */
export function rideTurn(turn, diff, speed, scale, dt) {
  const max = turnLimit(speed, scale);
  return turn + (clamp(diff * TURN.gain, -max, max) - turn) * ease(TURN.ease, dt);
}

// Rebond de la caméra (m) : beats = montées par foulée.
const BREATH = {
  walk: { amp: 0.008, beats: 2 },
  trot: { amp: 0.016, beats: 2 },
  canter: { amp: 0.04, beats: 1 },
  gallop: { amp: 0.055, beats: 1 },
};

/** De combien la caméra monte (m) à ce moment de la foulée (stride : foulées entières + fraction). */
export function cameraBreath(gait, stride) {
  const b = BREATH[gait];
  return b ? b.amp * Math.sin(stride * b.beats * Math.PI * 2) : 0;
}

export const LENS = { from: 4.2, to: 7.6, fov: 9, pull: 0.35, lean: 0.05 };

/** 0 jusqu'au petit galop, 1 au grand galop lancé : le champ qui s'ouvre, la caméra qui se laisse distancer. */
export const galloping = (speed, scale = 1) => smooth(speed / Math.max(0.3, scale), LENS.from, LENS.to);

/** L'inclinaison de la caméra dans un virage (rad) : rien au pas, au plus LENS.lean au galop. */
export const cameraLean = (turn, speed, scale = 1) => clamp(turn / TURN.fast, -1, 1) * LENS.lean * smooth(speed / Math.max(0.3, scale), 2.5, LENS.to);

export const SPRING = { stiff: 130, damp: 15, max: 0.22 };

/** Le ressort de la réception d'un saut : { x (m), v } suivants (la caméra s'enfonce puis remonte). */
export function landingSpring({ x, v }, dt) {
  const nv = v + (-SPRING.stiff * x - SPRING.damp * v) * dt;
  const nx = clamp(x + nv * dt, -SPRING.max, SPRING.max);
  return Math.abs(nx) < 1e-4 && Math.abs(nv) < 1e-3 ? { x: 0, v: 0 } : { x: nx, v: nv };
}

const MAX_FALLS = 8; // (après une image très longue : pas une rafale)

/**
 * Les sabots qui se posent entre deux moments de la foulée : les numéros des membres (0 et 1 : antérieurs, 2 et 3 :
 * postérieurs), aux mêmes instants que l'animation (src/sim/horseGait.js).
 */
export function hoofFalls(gait, from, to) {
  const g = GAITS[gait === 'canter' ? 'gallop' : gait];
  if (!g || !(to > from)) return [];
  const out = [];
  g.touchdown.forEach((at, leg) => {
    if (Math.floor(to - at) > Math.floor(from - at)) out.push(leg);
  });
  return out.slice(0, MAX_FALLS);
}

const DUST = { sand: 1, dirt: 0.8, snow: 0.9, grass: 0.35 };
// Dans l'eau du bord, chaque sabot (ou chaque pied) fait jaillir des gouttes, même au pas.
const SPLASHES = { walk: 2, trot: 5, canter: 7, gallop: 9 };

/** Combien de nuages de poussière pour un sabot qui se pose (0 au pas ; le sol mouillé n'en fait pas, sauf la neige), ou de gerbes d'eau. */
export function dustPuffs(gait, surface, wet = false) {
  if (surface === 'water') return SPLASHES[gait] ?? 0;
  const base = { trot: 1, canter: 2, gallop: 3 }[gait] ?? 0;
  if (wet && surface !== 'snow') return 0;
  return Math.round(base * (DUST[surface] ?? 0));
}
