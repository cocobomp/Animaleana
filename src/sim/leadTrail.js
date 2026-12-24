// 🐴 Le chemin de celui qui mène un cheval en main (logique pure, tests/leadTrail.test.js) : quand un mur ou une barrière
// sépare le cheval de sa place, il passe par où l'on est passé, au lieu de tirer tout droit contre elle.

/** (m) Un point tous les tant ; (points) de quoi remonter plus loin que la longe ; (m) plus loin d'un coup : un autre chemin. */
const TRAIL = { step: 0.4, points: 32, jump: 2 };

/** Le coin à tourner entre deux points (un poteau de portail), ou rien s'il n'y a pas la place. */
const cornerOf = (a, b, isBarred) => [{ x: a.x, z: b.z }, { x: b.x, z: a.z }].filter((c) => !isBarred(a, c) && !isBarred(c, b)).slice(0, 1);

/**
 * Note le point où est celui qui mène, s'il a assez avancé : là où un cheval tient (settle : il est plus large), et le coin
 * qu'il doit tourner pour y aller. trail : [{ x, z }], by étant l'endroit d'origine du dernier point. Renvoie le même tableau.
 */
export function growTrail(trail, { x, z }, { settle, isBarred }) {
  const last = trail.at(-1);
  const walked = last ? Math.hypot(x - last.by.x, z - last.by.z) : TRAIL.step;
  if (walked < TRAIL.step) return trail;
  if (walked > TRAIL.jump) trail.length = 0;
  const point = { ...settle({ x, z }), by: { x, z } };
  if (trail.length && isBarred(last, point)) trail.push(...cornerOf(last, point, isBarred));
  trail.push(point);
  if (trail.length > TRAIL.points) trail.splice(0, trail.length - TRAIL.points);
  return trail;
}

/** Où aller depuis pos pour reprendre le chemin : le point le plus récent en ligne droite, sinon le coin à tourner, ou null. */
export function nextOnTrail(trail, pos, isBarred) {
  const recent = [...trail].reverse();
  const point = recent.find((p) => !isBarred(pos, p));
  if (point) return point;
  for (const p of recent) {
    const [corner] = cornerOf(pos, p, isBarred);
    if (corner) return corner;
  }
  return null;
}
