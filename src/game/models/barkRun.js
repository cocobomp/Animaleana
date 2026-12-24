// Marge aux deux bouts de l'image : au loin, ses voisines dans l'atlas y débordent.
const MARGIN = 0.08;

/**
 * Place (0 à 1) de chaque anneau d'un tronc, le long d'une image d'écorce qui ne se répète pas ; along : images par mètre.
 * L'image se retourne aux anneaux, jamais entre deux : elle ne s'étire nulle part.
 */
export function barkRun(points, along) {
  let [at, way] = [0, 1];
  return points.map((p, i) => {
    if (!i) return MARGIN;
    const step = Math.min(1, p.distanceTo(points[i - 1]) * along);
    if (at + way * step > 1 || at + way * step < 0) way = -way;
    at = Math.min(1, Math.max(0, at + way * step));
    return MARGIN + at * (1 - 2 * MARGIN);
  });
}
