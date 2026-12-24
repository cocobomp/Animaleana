// Debout : où sont les pieds. Une jambe porte, l'autre se repose, un peu devant et ouverte ; de temps en temps, le poids
// change de côté : le pied libre se rapproche, le bassin passe dessus, et l'autre s'écarte à son tour (deux petits pas).
// Un pied posé reste à sa place dans le monde ; s'il est resté trop loin (on vient de s'arrêter, de pivoter), il se replace.
import { SETTLE } from '../../sim/humanGait.js';

/** Place de chaque pied (repère du personnage, m et rad) : celui qui porte, celui qui se repose, et à égalité. */
const HOME = {
  load: { x: 0.08, z: -0.016, yaw: 0.12 },
  free: { x: 0.122, z: 0.068, yaw: 0.46 },
  even: { x: 0.1, z: 0, yaw: 0.14 },
};
/** Sans vie propre (squelette d'essai) : pieds sous les hanches. */
const PLAIN = { x: 0.095, z: 0, yaw: 0 };
/** Un homme se tient les pieds plus écartés. */
const BROAD_EXTRA = 0.022;
/** Passage du poids d'une jambe à l'autre : ressort sans dépassement, ≈ 1,1 s. */
const SHIFT_SPRING = 4.2;
/** Le poids passé de cette part de l'autre côté, la jambe déchargée s'écarte. */
const UNLOADED = 0.45;

/** load : le pied qui porte (0 gauche, 1 droit) ; w : où est le poids (1 à gauche, -1 à droite). */
export function initStance(rand) {
  const load = rand() < 0.5 ? 0 : 1;
  return { load, next: -1, w: load === 0 ? 1 : -1, v: 0, roles: load === 0 ? ['load', 'free'] : ['free', 'load'], move: [false, false], even: false };
}

const _home = { x: 0, z: 0, yaw: 0 };
/** Place voulue du pied i. */
export function footHome(a, i) {
  const side = i === 0 ? 1 : -1;
  const S = a.stance;
  const role = S?.even ? 'even' : S?.roles[i];
  const h = role ? HOME[role] : PLAIN;
  _home.x = side * (h.x + (S && a.broad ? BROAD_EXTRA : 0));
  _home.z = h.z;
  _home.yaw = side * h.yaw;
  return _home;
}

/** Écart (en part du seuil) à partir duquel le pied i doit bouger : tout de suite si le poids change de jambe. */
export function stepNeed(a, i, foot) {
  if (a.stance?.move[i]) return 5;
  return Math.max(Math.hypot(foot.cx, foot.cz) / SETTLE.far, Math.abs(foot.cyaw) / SETTLE.yaw);
}

/** Change de jambe d'appui : le pied libre revient d'abord sous le corps. */
export function changeLegs(S) {
  if (S.next >= 0) return;
  S.next = 1 - S.load;
  S.roles[S.next] = 'load';
  S.move[S.next] = true;
}

/** Une image debout : le poids suit la jambe d'appui, la jambe déchargée s'écarte. */
export function updateStance(S, feet, dt) {
  if (S.next >= 0 && !S.move[S.next] && feet[S.next].step < 0) {
    S.load = S.next;
    S.next = -1;
  }
  const target = S.load === 0 ? 1 : -1;
  const k = SHIFT_SPRING;
  S.v += ((target - S.w) * k * k - 2 * k * S.v) * dt;
  S.w += S.v * dt;
  const other = 1 - S.load;
  if (S.next < 0 && S.roles[other] === 'load' && S.w * target > UNLOADED) {
    S.roles[other] = 'free';
    S.move[other] = true;
  }
}
