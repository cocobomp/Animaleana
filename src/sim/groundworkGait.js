// Les allures du cheval travaillé à pied, comment il passe de l'une à l'autre et comment il tourne (logique pure).
// Voir groundworkMove.js.

export const GAITS = ['halt', 'walk', 'trot', 'canter'];
/** Vitesse de chaque allure (m/s pour une foulée de 1) : bien au milieu de ses clips, jamais au bord de la suivante. */
export const PACE = { halt: 0, walk: 1.35, trot: 2.75, canter: 4.35 };
const GAIT_FROM = { walk: 0.12, trot: 2, canter: 3.7 };
export const CHANGE = {
  up: 1.5, // (m/s²) il accélère, il ralentit : en douceur
  down: 1.9,
  ease: 2.4, // (1/s) la fin d'une transition s'arrondit
};
const STOPPED = 0.06; // (m/s) en dessous, il est arrêté
const TURN = { ease: 7, still: 1.25, move: 1.6, rest: 0.004 }; // (1/s) sa rotation ne part pas d'un coup ; (rad/s) au plus, sur place et en marchant

export const still = (m) => Math.abs(m.speed) < 0.03;

/** L'allure d'une vitesse (stride : m/s pour une foulée de 1). */
export function gaitOf(speed, stride = 1) {
  const u = Math.abs(speed) / stride;
  if (u < GAIT_FROM.walk) return 'halt';
  if (u < GAIT_FROM.trot) return 'walk';
  return u < GAIT_FROM.canter ? 'trot' : 'canter';
}

/** Sa vitesse va vers want, sans à-coup. m : le cheval (m.speed change). */
export function pace(m, want, stride, dt) {
  const a = Math.max(-CHANGE.down * stride, Math.min(CHANGE.up * stride, (want - m.speed) * CHANGE.ease));
  m.speed += a * dt;
  if (want === 0 && Math.abs(m.speed) < STOPPED) m.speed = 0;
}

/** (m) Le chemin qu'il fait encore si on lui demande l'arrêt maintenant. */
export function stopLength(speed, stride = 1) {
  const v = Math.abs(speed);
  const { down, ease } = CHANGE;
  const round = (down * stride) / ease; // (en dessous de cette vitesse, la fin est arrondie)
  if (v <= round) return Math.max(0, v - STOPPED) / ease;
  return (v * v - round * round) / (2 * down * stride) + (round - STOPPED) / ease;
}

/** Sa rotation va vers want (rad/s), sans à-coup. m : le cheval (m.turn change). */
export function spin(m, want, dt) {
  const max = still(m) ? TURN.still : TURN.move;
  m.turn += (Math.max(-max, Math.min(max, want)) - m.turn) * Math.min(1, dt * TURN.ease);
  if (Math.abs(m.turn) < TURN.rest && Math.abs(want) < TURN.rest) m.turn = 0;
}
