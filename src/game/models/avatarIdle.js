// L'attente d'un personnage : le poids sur une jambe, la hanche sortie, les épaules qui penchent de l'autre côté, un genou
// souple, les bras un peu écartés et pliés ; il respire, change de jambe (avatarStance.js), tourne un peu la tête et, de
// temps en temps, fait un petit geste (avatarGestures.js). Tout passe par L.idleW : 0 en marchant, 1 immobile.
import { gfx } from '../gfx.js';
import { changeLegs } from './avatarStance.js';
import { idleGesture, nextGesture } from './avatarGestures.js';
import { nextShiftDelay } from './avatarMotion.js';

/** La hanche sortie (rad ; m) : bassin et épaules opposés. */
const HIP = { roll: 0.105, yaw: 0.08, drop: 0.0125 };
const SHOULDERS = { roll: 0.055, yaw: 0.06 };
/** Part du poids sur la jambe d'appui au plus fort de la pose : le bassin est presque au-dessus d'elle. */
const LOADED = 0.28;
/** Une caisse dans les bras : on se tient plus droit. */
const CARRY_SHARE = 0.4;
/** Respiration : cage qui s'ouvre (part de sa taille), épaules et bras qui montent (rad), buste qui se redresse. */
const BREATH = { x: 0.012, y: 0.006, z: 0.026, arms: 0.022, spine: 0.011, girdle: 0.045 };

/** Sans vie propre du corps (squelette d'essai, sans bassin ni pieds posés) : seulement la respiration. */
const canLean = (a) => !!(a.hips && a.stance && a.gait);

function breathe(a, L, dt, w, carry) {
  // (plus rapide et plus ample après avoir couru)
  L.breath += dt * (L.breathRate + L.exert * 2.4);
  const br = Math.sin(L.breath) * (0.5 + 0.5 * w) * (1 + L.exert * 1.2);
  if (a.chest) a.chest.scale.set(1 + BREATH.x * br, 1 + BREATH.y * br, 1 + BREATH.z * br);
  a.torso.rotation.x -= BREATH.spine * br * w;
  a.head.rotation.x += BREATH.spine * 0.85 * br * w;
  L.girdle = BREATH.girdle * (0.5 + 0.5 * br) * w; // (les épaules montent : clavicules, avatarBody.js)
  if (carry) return;
  a.arms[0].rotation.z += BREATH.arms * br * w;
  a.arms[1].rotation.z -= BREATH.arms * br * w;
}

/** Le bassin au-dessus des pieds, là où ils sont vraiment. */
function hipsOverFeet(a, k, s) {
  const [l, r] = a.gait.feet;
  const left = 0.5 + LOADED * s;
  const h = a.hips;
  h.x += (l.lx * left + r.lx * (1 - left)) * k;
  h.z += (l.lz * left + r.lz * (1 - left)) * k * 0.8;
  h.y -= HIP.drop * Math.abs(s) * k;
  h.roll += HIP.roll * s * k * (a.broad ? 0.75 : 1.05);
  h.yaw += HIP.yaw * s * k;
}

/** Le buste et la tête rattrapent la hanche ; les bras pendent d'aplomb, celui de la hanche sortie un peu plus loin. */
function torsoOverHips(a, k, s, carry) {
  a.torso.rotation.z -= SHOULDERS.roll * s * k;
  a.torso.rotation.y -= SHOULDERS.yaw * s * k;
  a.torso.rotation.x += 0.03 * k;
  a.head.rotation.z += 0.035 * s * k;
  a.head.rotation.x -= 0.02 * k;
  a.head.rotation.y += SHOULDERS.yaw * 0.6 * s * k;
  if (carry) return;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const loaded = side * s;
    const arm = a.arms[i].rotation;
    arm.x += (-0.03 + 0.07 * loaded) * k;
    arm.y -= side * 0.2 * k;
    arm.z += (side * (0.075 + 0.03 * loaded) + SHOULDERS.roll * s) * k;
    a.elbows[i].rotation.x -= (0.13 + 0.12 * loaded) * k;
    a.hands[i].rotation.x -= 0.06 * k;
  }
}

/** Le poids change de jambe, de temps en temps (jamais si les animations sont réduites). */
function weight(a, L, dt, k, carry) {
  a.stance.even = carry;
  if (k <= 0.001) return;
  if (!gfx.calm && !carry && !L.gesture.kind && L.stillFor > 1) {
    L.shiftIn -= dt;
    if (L.shiftIn <= 0) {
      changeLegs(a.stance);
      L.shiftIn = nextShiftDelay(L.rand) * L.calm;
    }
  }
  const share = k * (carry ? CARRY_SHARE : 1);
  hipsOverFeet(a, k, a.stance.w * (carry ? CARRY_SHARE : 1));
  torsoOverHips(a, share, a.stance.w, carry);
}

/** Petits mouvements de tête, lents (pas de tremblement). */
function drift(a, L, w) {
  const t = L.t;
  const p = L.ph;
  const hw = 0.3 + 0.7 * w;
  a.head.rotation.y += (0.1 * Math.sin(t * 0.31 + p[0]) + 0.04 * Math.sin(t * 0.73 + p[1])) * hw;
  a.head.rotation.x += (0.03 * Math.sin(t * 0.23 + p[2]) + 0.012 * Math.sin(t * 0.59 + p[3])) * hw;
  a.head.rotation.z += 0.022 * Math.sin(t * 0.37 + p[4]) * hw;
  a.torso.rotation.y += 0.02 * Math.sin(t * 0.27 + p[1]) * w;
}

/** Une image d'attente, par-dessus la marche (o : options de updateAvatarLife). */
export function idle(a, L, dt, o) {
  const w = L.idleW;
  const carry = !!o.carry;
  breathe(a, L, dt, w, carry);
  if (canLean(a)) weight(a, L, dt, w, carry);
  drift(a, L, w);
  // Gestes d'attente : seulement immobile depuis un moment, mains libres.
  const isFree = !carry && !o.busy && !L.act.kind && w > 0.97;
  nextGesture(a, L, dt, { isFree, isAllowed: !o.noGestures && !gfx.calm });
  L.lookYaw = 0;
  if (L.gesture.kind) idleGesture(a, L, w);
}
