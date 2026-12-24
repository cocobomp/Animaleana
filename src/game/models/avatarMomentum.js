// L'élan d'un personnage : il se penche en partant, se redresse en freinant (et revient un peu trop loin, comme on se
// rattrape), et s'incline vers l'intérieur d'un virage. Deux ressorts amortis, jamais un angle posé d'un coup.

/** Penché (rad) par m/s² d'accélération, borné ; et vers l'intérieur du virage, par m/s × rad/s. */
const PITCH_PER_ACC = 0.013;
const PITCH_BACK = -0.12;
const PITCH_AHEAD = 0.17;
const LEAN_PER_TURN = 0.03;
const LEAN_MAX = 0.24;
/** Ressorts : raideur (rad/s) et amortissement (1 = sans dépassement). */
const PITCH_SPRING = { w: 10, z: 0.55 };
const LEAN_SPRING = { w: 9, z: 0.75 };
const ACC_SMOOTH = 11;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const newMomentum = () => ({ v: 0, acc: 0, pitch: 0, pitchV: 0, lean: 0, leanV: 0 });

function spring(M, key, target, { w, z }, dt) {
  const vel = `${key}V`;
  M[vel] += ((target - M[key]) * w * w - 2 * z * w * M[vel]) * dt;
  M[key] += M[vel] * dt;
}

/** Une image : speed (m/s), turn (rad/s, > 0 vers la gauche). M.pitch : penché en avant ; M.lean : vers la gauche. */
export function updateMomentum(M, speed, turn, dt) {
  if (dt <= 0) return M;
  M.acc += ((speed - M.v) / dt - M.acc) * Math.min(1, dt * ACC_SMOOTH);
  M.v = speed;
  spring(M, 'pitch', clamp(M.acc * PITCH_PER_ACC, PITCH_BACK, PITCH_AHEAD), PITCH_SPRING, Math.min(dt, 0.04));
  spring(M, 'lean', clamp(turn * speed * LEAN_PER_TURN, -LEAN_MAX, LEAN_MAX), LEAN_SPRING, Math.min(dt, 0.04));
  return M;
}
