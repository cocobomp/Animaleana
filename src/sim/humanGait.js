// La marche et la course d'une personne (logique pure, tests/humanGait.test.js) : longueur de foulée, part d'appui, et
// place de chaque pied au cours de la foulée. En appui, le pied recule sous le corps exactement comme le corps avance :
// posé au sol, il ne glisse pas. Il se pose par le talon, s'aplatit, puis se déroule sur la pointe avant de se lever.
// Repère du personnage de taille 1 (m) : z vers l'avant, y vers le haut ; la jambe, src/game/models/avatarGait.js.

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Le pied : talon et pointe autour desquels il roule (m, depuis la cheville), hauteur de la cheville. */
export const FOOT = { heel: -0.045, ball: 0.09, ankle: 0.06 };

/** Longueur d'une foulée (deux pas, m) à la vitesse v (m/s) : elle s'allonge, la cadence monte moins vite. */
export const strideLength = (v) => 0.72 + 0.42 * Math.max(0, v);

/** Part de la foulée où un pied est posé : les deux pieds ensemble au pas, jamais en courant. */
export const stanceShare = (v) => 0.62 - 0.12 * smooth(1.4, 3.1, v) - 0.19 * smooth(3.3, 5.6, v);

/** 0 en marchant, 1 en courant. */
export const running = (v) => smooth(3.4, 5.4, v);

/** Avance de la phase (radians, 2π par foulée) en dt secondes à la vitesse v. */
export const stridePhase = (v, dt) => (TAU * v * dt) / strideLength(v);

/** Position du pied i (0 gauche, 1 droit) dans sa foulée : 0 à la pose, 1 à la pose suivante. */
export function footCycle(phase, i) {
  const c = phase / TAU + i * 0.5;
  return c - Math.floor(c);
}

const STRIKE = 0.3; // (rad : pointe relevée à la pose)
const FLAT_AT = 0.16; // (part de l'appui : le pied est à plat)
const HEEL_OFF = 0.52; // (part de l'appui : le talon se lève)

/** Déroulé du pied en appui (rad, positif : talon levé) à la part u de l'appui. */
function stanceRoll(u, v) {
  const run = running(v);
  if (u < FLAT_AT) return -STRIKE * (1 - 0.75 * run) * (1 - u / FLAT_AT) ** 2;
  const k = clamp01((u - HEEL_OFF) / (1 - HEEL_OFF));
  return (0.75 + 0.2 * run) * smooth(0.4, 2.4, v) * k * k;
}

/** Cheville quand le pied, incliné de roll, roule autour du talon ou de la pointe sans glisser : ajoute à out.z, écrit out.y. */
function rollAnkle(out, roll) {
  const pivot = roll < 0 ? FOOT.heel : FOOT.ball;
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  out.z += pivot - pivot * c + FOOT.ankle * s;
  out.y = FOOT.ankle * c + pivot * s;
  out.roll = roll;
}

const _a = {};
const _b = {};
/**
 * Le pied à la part cyc de sa foulée, à la vitesse v ; size : taille du personnage (sa foulée au sol reste la même).
 * out : { z, y (cheville), roll (rad), stance, u (part de l'appui ou du soutien) }.
 */
export function footAt(cyc, v, size = 1, out = {}) {
  const duty = stanceShare(v);
  const S = (duty * strideLength(v)) / size;
  // (en courant, le pied se pose presque sous le corps et pousse derrière)
  const front = S * (0.5 - 0.1 * running(v));
  out.stance = cyc < duty;
  if (out.stance) {
    out.u = cyc / duty;
    out.z = front - S * out.u;
    rollAnkle(out, stanceRoll(out.u, v));
    return out;
  }
  const u = (cyc - duty) / (1 - duty);
  out.u = u;
  _a.z = front - S;
  rollAnkle(_a, stanceRoll(1, v));
  _b.z = front;
  rollAnkle(_b, stanceRoll(0, v));
  // Retour vers l'avant : au départ et à l'arrivée, le pied va encore à la vitesse du sol (courbe d'Hermite).
  const back = (-S * (1 - duty)) / duty;
  const u2 = u * u;
  const u3 = u2 * u;
  const h = 3 * u2 - 2 * u3;
  out.z = _a.z + (_b.z - _a.z) * h + back * 0.55 * (u3 - 2 * u2 + u) + back * 0.55 * (u3 - u2);
  const run = running(v);
  const lift = 0.06 * smooth(0, 0.8, v) + 0.03 * smooth(1.2, 3, v) + 0.2 * run;
  out.y = _a.y + (_b.y - _a.y) * h + lift * Math.sin(Math.PI * u ** (0.85 - 0.1 * run));
  // (la pointe pend après la poussée, puis se relève avant la pose)
  out.roll = _a.roll * (1 - smooth(0.05, 0.6, u)) + (0.5 * run) * Math.sin(Math.PI * Math.min(1, u * 1.3)) + _b.roll * smooth(0.55, 1, u);
  return out;
}

/** Hauteur du bassin (m, 0 debout) : au plus haut sur la jambe d'appui en marchant, au plus haut en l'air en courant. */
export function hipHeight(phase, v) {
  const mid = stanceShare(v) * 0.5 * TAU;
  const run = running(v);
  const walk = 1 - run;
  const go = smooth(0, 1.2, v);
  const brisk = smooth(1.2, 3, v);
  const amp = (0.014 + 0.026 * brisk) * walk - 0.036 * run;
  return go * ((-0.018 - 0.034 * brisk) * walk - 0.055 * run + amp * Math.cos(2 * (phase - mid)));
}

/** Un pas de replacement (à l'arrêt ou en pivotant) : durée (s), hauteur (m), écart qui le déclenche (m, rad). */
export const SETTLE = { time: 0.3, lift: 0.05, far: 0.09, yaw: 0.5 };
