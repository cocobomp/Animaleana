// Petits gestes d'attente d'un personnage, rares et lisibles de dos : regarder autour, replacer une mèche, les mains dans
// les poches, une main sur la hanche, se gratter la tête, s'étirer. Chacun arrive et repart en douceur (envelope).
import * as THREE from 'three';

import { IDLE_GESTURES, envelope, keyframes, nextIdleDelay, pickIdleGesture } from './avatarMotion.js';
import { RIG, armIK, headToTorso, rootToTorso } from './avatarRig.js';

const _t = new THREE.Vector3();
const _pole = new THREE.Vector3();
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sideOf = (i) => (i === 0 ? 1 : -1);

// Images clés (créées une fois : pas d'allocation par image). Les temps sont des parts du geste, sauf LOOK_KEYS (s).
const LOOK_KEYS = [[0, 0], [0.5, 0.62], [1.3, 0.62], [2.0, -0.58], [2.8, -0.58], [3.4, 0]];
/** La main monte à la tempe, passe derrière l'oreille, puis lisse les cheveux jusqu'à la nuque (repère de la tête). */
const STRAND = {
  x: [[0, 0.13], [0.3, 0.122], [0.55, 0.124], [0.8, 0.115], [1, 0.14]],
  y: [[0, 0.02], [0.3, 0.07], [0.55, 0.03], [0.8, -0.09], [1, -0.16]],
  z: [[0, 0.08], [0.3, 0.05], [0.55, -0.01], [0.8, -0.045], [1, 0.02]],
};
/** S'étirer : les mains montent devant soi (par les côtés, on voyait une pose en T), au-dessus de la tête, et redescendent. */
const STRETCH = {
  x: [[0, 0.16], [0.28, 0.1], [0.5, 0.09], [0.76, 0.1], [1, 0.2]],
  y: [[0, 0.1], [0.26, 0.55], [0.48, 0.97], [0.76, 0.97], [1, 0.12]],
  z: [[0, 0.2], [0.26, 0.34], [0.48, 0.02], [0.76, -0.02], [1, 0.22]],
};

/** Lance un geste quand il est temps, l'arrête s'il n'est plus libre. */
export function nextGesture(a, L, dt, { isFree, isAllowed }) {
  const g = L.gesture;
  if (g.kind) {
    g.t += dt;
    g.k += ((isFree ? 1 : 0) - g.k) * Math.min(1, dt * (isFree ? 6 : 9));
    if (g.t < g.dur && (isFree || g.k >= 0.02)) return;
    L.lastGesture = g.kind;
    g.kind = null;
    L.gestureIn = nextIdleDelay(L.rand, L.calm);
    return;
  }
  if (!isFree || !isAllowed || L.stillFor < 1.2) return;
  L.gestureIn -= dt;
  if (L.gestureIn > 0) return;
  g.kind = pickIdleGesture(L.rand, L.lastGesture);
  g.t = 0;
  g.dur = IDLE_GESTURES[g.kind] * (0.9 + L.rand() * 0.25);
  g.k = 0;
  // (la main libre est du côté de la jambe qui porte ; replacer une mèche : d'un côté ou de l'autre)
  g.hand = L.rand() < 0.5 ? 0 : 1;
}

/**
 * Main droite sur le haut de la tête, petits allers-retours ; la tête se penche vers la main. Avec un chapeau, la main se
 * pose dessus (on l'ajuste) au lieu d'entrer dedans ; sinon elle reste à la surface de la coiffure.
 */
function scratch(a, { u, dur, w }) {
  a.head.rotation.z += 0.13 * w;
  a.head.rotation.x += 0.07 * w;
  const sc = clamp01((u - 0.5) * 3) * clamp01((dur - u - 0.5) * 3);
  if (a.hat) {
    const [cx, cy, cz] = a.hat.c;
    const r = a.hat.r + 0.024;
    _t.set(cx - 0.86 * r, cy + 0.42 * r, cz + 0.06 * r);
  } else {
    const k = 1 + Math.max(0, (a.hairBulk ?? 0.03) - 0.03) * 4.5; // le long du rayon depuis le centre du crâne
    _t.set(-0.122 * k, 0.075 + 0.093 * k, -0.005 + 0.01 * k);
  }
  _t.x += 0.006 * Math.sin(u * 15) * sc;
  _t.y += 0.012 * Math.sin(u * 15 + 1) * sc;
  _t.z += 0.014 * Math.sin(u * 7.5) * sc;
  headToTorso(a, _t);
  armIK(a, 1, _t, _pole.set(-1, 0.25, 0.45), w);
  a.hands[1].rotation.z += 0.5 * w;
}

/** Tête à gauche, puis à droite ; les yeux devancent, le buste et le bassin suivent un peu. */
function look(a, { u, dur, k }, L) {
  const s = 3.4 / dur;
  const yaw = keyframes(u * s, LOOK_KEYS) * k;
  a.head.rotation.y += yaw * 0.78;
  a.torso.rotation.y += yaw * 0.26;
  if (a.hips) a.hips.yaw += yaw * 0.08;
  L.lookYaw = keyframes((u + 0.15) * s, LOOK_KEYS) * k;
}

/** Une main sur la hanche qui porte (les deux sans jambe d'appui), le coude vers l'extérieur. */
function hips(a, { w }) {
  a.torso.rotation.x -= 0.03 * w;
  a.head.rotation.z += 0.05 * w;
  for (let i = 0; i < 2; i++) {
    if (a.stance && a.stance.load !== i) continue;
    const s = sideOf(i);
    _t.set(s * 0.178 + (a.hips?.x ?? 0), RIG.hipY + 0.11, 0.035);
    rootToTorso(a, _t);
    armIK(a, i, _t, _pole.set(s, -0.05, -0.55), w);
    a.hands[i].rotation.x += 0.35 * w;
  }
}

/** Les mains dans les poches de devant : de dos, les coudes sortent un peu et les épaules montent. */
function pockets(a, { w }, L) {
  L.girdle = (L.girdle ?? 0) + 0.05 * w;
  a.torso.rotation.x += 0.025 * w;
  for (let i = 0; i < 2; i++) {
    const s = sideOf(i);
    _t.set(s * 0.148 + (a.hips?.x ?? 0), RIG.hipY + 0.005, 0.088);
    rootToTorso(a, _t);
    armIK(a, i, _t, _pole.set(s * 0.95, -0.15, -0.75), w);
    a.hands[i].rotation.x -= 0.2 * w;
    a.hands[i].rotation.z -= s * 0.25 * w;
  }
}

/** Replacer une mèche derrière l'oreille ; la tête se penche vers la main. */
function strand(a, { u, dur, w, hand }) {
  const s = sideOf(hand);
  const t = u / dur;
  const wide = Math.max(0, (a.hairBulk ?? 0.03) - 0.03);
  _t.set(s * (keyframes(t, STRAND.x) + wide), keyframes(t, STRAND.y), keyframes(t, STRAND.z));
  a.head.rotation.z -= s * 0.09 * w;
  a.head.rotation.y -= s * 0.12 * w;
  headToTorso(a, _t);
  armIK(a, hand, _t, _pole.set(s, -0.45, 0.3), w);
  a.hands[hand].rotation.x += 0.3 * w;
}

/** S'étirer : les bras tendus au-dessus de la tête, le buste à peine cambré, le regard levé. */
function stretch(a, { u, dur, w }) {
  const t = u / dur;
  const up = keyframes(t, STRETCH.y);
  a.torso.rotation.x -= 0.07 * w;
  a.head.rotation.x -= 0.12 * w;
  const wide = (a.hairBulk ?? 0.03) * 1.2 * clamp01((up - 0.5) * 3);
  for (let i = 0; i < 2; i++) {
    const s = sideOf(i);
    _t.set(s * (keyframes(t, STRETCH.x) + wide), up, keyframes(t, STRETCH.z));
    armIK(a, i, _t, _pole.set(s, -0.25, -0.3), w);
    // Poignets dans l'axe des bras, doigts vers le ciel (pas repliés vers la tête).
    a.hands[i].rotation.x += 0.25 * w;
  }
}

const GESTURES = { scratch, look, hips, pockets, strand, stretch };

/** Le geste en cours, par-dessus l'attente (idleW : 1 immobile). */
export function idleGesture(a, L, idleW) {
  const g = L.gesture;
  const w = envelope(g.t, g.dur, 0.5, 0.6) * g.k * idleW;
  if (w <= 0.001) return;
  GESTURES[g.kind]?.(a, { u: g.t, dur: g.dur, w, k: g.k * idleW, hand: g.hand ?? 1 }, L);
}
