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

/**
 * Longueur d'une foulée (deux pas, m) à la vitesse v (m/s) : elle s'allonge, la cadence monte moins vite (110 pas à la
 * minute en flânant, 180 en trottinant, 205 en courant vite).
 */
export const strideLength = (v) => 0.58 + 0.48 * Math.max(0, v);

/** Part de la foulée où un pied est posé : les deux pieds ensemble au pas, jamais en courant. */
export const stanceShare = (v) => 0.615 - 0.285 * smooth(1.7, 3, v) - 0.115 * smooth(3.3, 6, v);

/** 0 en marchant, 1 en trottinant : au-delà de 2 m/s, une personne ne marche plus (la jambe n'y suffit pas). */
export const running = (v) => smooth(1.8, 2.9, v);

/** 0 en trottinant, 1 en pleine course. */
export const sprinting = (v) => smooth(3.5, 6, v);

/** Avance de la phase (radians, 2π par foulée) en dt secondes à la vitesse v. */
export const stridePhase = (v, dt) => (TAU * v * dt) / strideLength(v);

/** Position du pied i (0 gauche, 1 droit) dans sa foulée : 0 à la pose, 1 à la pose suivante. */
export function footCycle(phase, i) {
  const c = phase / TAU + i * 0.5;
  return c - Math.floor(c);
}

const STRIKE = 0.3; // (rad : pointe relevée à la pose)
const FLAT_AT = 0.16; // (part de l'appui : le pied est à plat)
const HEEL_OFF = { walk: 0.5, run: 0.3 }; // (part de l'appui : le talon se lève)
const PUSH = { walk: 2, run: 1.35 }; // (exposant : en courant, il se déroule d'un trait, sans claquer à la fin)

/** Déroulé du pied en appui (rad, positif : talon levé) à la part u de l'appui. */
function stanceRoll(u, v) {
  const run = running(v);
  if (u < FLAT_AT) return -STRIKE * (1 - 0.7 * run) * smooth(0.2, 1, v) * (1 - u / FLAT_AT) ** 2;
  const from = HEEL_OFF.walk + (HEEL_OFF.run - HEEL_OFF.walk) * run;
  const k = clamp01((u - from) / (1 - from));
  return (0.92 + 0.1 * run + 0.13 * sprinting(v)) * smooth(0.2, 1.3, v) * k ** (PUSH.walk + (PUSH.run - PUSH.walk) * run);
}

/** Hauteur du pied levé (0 à 1) : il quitte le sol sans à-coup, culmine tôt, et se pose en douceur. */
function liftCurve(u, run) {
  const a = 1.12;
  const b = 1.5 + 0.35 * run;
  const top = a / (a + b);
  return (u / top) ** a * ((1 - u) / (1 - top)) ** b;
}

/** Cheville quand le pied, incliné de roll, roule autour du talon ou de la pointe sans glisser : ajoute à out.z, écrit out.y. */
function rollAnkle(out, roll, foot) {
  const pivot = roll < 0 ? foot.heel : foot.ball;
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  out.z += pivot - pivot * c + foot.ankle * s;
  out.y = foot.ankle * c + pivot * s;
  out.roll = roll;
}

const _a = {};
const _b = {};
/**
 * Le pied à la part cyc de sa foulée, à la vitesse v ; size : taille du personnage (sa foulée au sol reste la même) ;
 * foot : son pied (FOOT, ou celui d'un vrai corps, plus long et plus haut) ; duty : part de la foulée où il a quitté le
 * sol (si la vitesse a changé depuis, il ne le retrouve pas en l'air).
 * out : { z, y (cheville), roll (rad), stance, u (part de l'appui ou du soutien) }.
 */
export function footAt(cyc, v, { size = 1, out = {}, foot = FOOT, duty = stanceShare(v) } = {}) {
  const stride = strideLength(v) / size;
  const S = stanceShare(v) * stride;
  // (le pied se pose devant, mais pousse surtout derrière ; en courant, il se pose presque sous le corps)
  const front = S * (0.41 - 0.11 * running(v));
  out.stance = cyc < duty;
  if (out.stance) {
    out.u = cyc / duty;
    out.z = front - S * out.u;
    rollAnkle(out, stanceRoll(out.u, v), foot);
    return out;
  }
  const u = (cyc - duty) / (1 - duty);
  out.u = u;
  _a.z = front - S;
  rollAnkle(_a, stanceRoll(1, v), foot);
  _b.z = front;
  rollAnkle(_b, stanceRoll(0, v), foot);
  // Retour vers l'avant : au départ et à l'arrivée, le pied va encore à la vitesse du sol (courbe d'Hermite).
  const back = -stride * (1 - duty);
  const u2 = u * u;
  const u3 = u2 * u;
  const h = 3 * u2 - 2 * u3;
  out.z = _a.z + (_b.z - _a.z) * h + back * 0.55 * (u3 - 2 * u2 + u) + back * 0.55 * (u3 - u2);
  const run = running(v);
  const fast = sprinting(v);
  // (le talon monte vite derrière en courant, puis le genou passe devant et le pied redescend)
  const lift = 0.045 * smooth(0, 0.8, v) + 0.17 * run + 0.13 * fast;
  out.y = _a.y + (_b.y - _a.y) * h + lift * liftCurve(u, run);
  // (la pointe pend après la poussée, la semelle se montre derrière en courant, puis la pointe se relève avant la pose)
  const kick = (0.75 * run + 0.25 * fast) * Math.sin(Math.PI * Math.min(1, u * 1.45)) ** 1.3;
  out.roll = _a.roll * (1 - smooth(0.02, 0.62, u)) + kick + _b.roll * smooth(0.55, 1, u);
  return out;
}

/**
 * Hauteur du bassin (m, 0 debout) : en marchant, au plus haut sur la jambe d'appui ; en courant, au plus bas (elle amortit)
 * et au plus haut en l'air.
 */
export function hipHeight(phase, v) {
  const mid = stanceShare(v) * 0.5 * TAU;
  const run = running(v);
  const fast = sprinting(v);
  const walk = 1 - run;
  const go = smooth(0, 1.2, v);
  const brisk = smooth(1, 1.8, v);
  const mean = (-0.031 - 0.014 * brisk) * walk - (0.038 + 0.014 * fast) * run;
  const amp = (0.02 + 0.006 * brisk) * walk - (0.023 + 0.006 * fast) * run;
  return go * (mean + amp * Math.cos(2 * (phase - mid)));
}

/** Un pas de replacement (à l'arrêt ou en pivotant) : durée (s), hauteur (m), écart qui le déclenche (m, rad). */
export const SETTLE = { time: 0.34, lift: 0.035, far: 0.09, yaw: 0.5 };
