// 🎥 Une vue dégagée : aucun bâtiment entre la caméra et ce qu'elle regarde (l'embarquement, le retour dans la cour).

const STEPS = 12;
const NEAR = 0.7; // (part du regard vérifiée : tout près de ce qu'on regarde, c'est la voiture elle-même)
const EAVES = 0.7; // (m) : un toit dépasse de ses murs
const AROUND = [[0, 0], [EAVES, 0], [-EAVES, 0], [0, EAVES], [0, -EAVES]];

/** Combien de points du regard, de eye vers target ({ x, y, z }), tombent dans un bâtiment ou sous l'avancée de son toit. */
export function wallsBetween(world, eye, target) {
  let n = 0;
  for (let i = 0; i <= STEPS; i++) {
    const k = (i / STEPS) * NEAR;
    const [x, y, z] = ['x', 'y', 'z'].map((axis) => eye[axis] + (target[axis] - eye[axis]) * k);
    for (const [dx, dz] of AROUND) if (world.insideBuilding(x + dx, y, z + dz)) n += 1;
  }
  return n;
}

/** Le premier choix à la vue la plus dégagée ; view(choix) : { eye, targets }. */
export function clearest(world, choices, view) {
  let best = null;
  let fewest = Infinity;
  for (const choice of choices) {
    const { eye, targets } = view(choice);
    const walls = targets.reduce((n, target) => n + wallsBetween(world, eye, target), 0);
    if (walls < fewest) [best, fewest] = [choice, walls];
    if (!walls) break;
  }
  return best;
}
