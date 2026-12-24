// 🧭 Le coin que chacun a choisi pour contourner un enclos (src/game/nav.js) : il le garde jusqu'à l'avoir atteint. Sans
// cette mémoire, il changeait d'avis en marchant et faisait des allers-retours entre deux coins, sans fin.

/** Un coin est atteint à cette distance (m). */
export const REACHED = 1;
/** Au-delà de cet écart (m), ce n'est plus le même but. */
const SAME_GOAL = 0.5;
/** Écarté de son chemin (poussé, déplacé) de tant de mètres, il choisit de nouveau. */
const ASTRAY = 2;
/** Bloqué : tant d'appels de suite sans s'approcher d'autant de mètres, et il choisit de nouveau. */
const STUCK = { calls: 180, gain: 0.3 };

const choices = new WeakMap(); // (clé : la position de celui qui marche, toujours le même objet)

/** Retient le coin choisi par celui qui est en pos pour aller à goal. */
export function keepCorner(pos, goal, corner) {
  const nearest = Math.hypot(corner.x - pos.x, corner.z - pos.z);
  choices.set(pos, { x: corner.x, z: corner.z, goal: { x: goal.x, z: goal.z }, nearest, calls: 0 });
}

/** Le coin que celui qui est en pos avait choisi pour aller à goal, s'il vaut encore ; sinon null. */
export function keptCorner(pos, goal) {
  const kept = choices.get(pos);
  if (!kept) return null;
  const left = Math.hypot(kept.x - pos.x, kept.z - pos.z);
  kept.calls += 1;
  if (left < kept.nearest - STUCK.gain) Object.assign(kept, { nearest: left, calls: 0 });
  const isSameGoal = Math.hypot(kept.goal.x - goal.x, kept.goal.z - goal.z) <= SAME_GOAL;
  if (isSameGoal && left >= REACHED && left < kept.nearest + ASTRAY && kept.calls < STUCK.calls) return kept;
  choices.delete(pos);
  return null;
}
