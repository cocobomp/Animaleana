// La hauteur de l'eau d'un ruisseau, d'amont en aval : elle ne remonte jamais de façon visible, elle couvre le sol au
// milieu du lit et ne flotte pas au-dessus. Là où le terrain l'exigerait, le ruisseau s'arrête. Fonctions pures.

export const LIFT = 0.07; // (m d'eau au-dessus du sol, au milieu du lit)
export const RISE = 0.012; // (pente vers l'amont que l'œil ne voit pas)
export const FLOAT = 0.24; // (m au-dessus du sol, au plus ; une rive de galets rattrape la différence)
export const LEAN = 0.07; // (pente en travers de l'eau, au plus : à peine visible)
const KEPT = 5; // (m gardés de chaque côté du gué, quoi qu'il arrive)
const COVER = 0.45; // (part de la demi-largeur que l'eau couvre du côté haut)

const clamp = (v, max) => Math.min(max, Math.max(-max, v));

/** Chaque point du tracé avec sa travers (nx, nz : vers la droite du courant), son sol et sa pente en travers. */
function crossings(points, heightAt) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(b.z - a.z) / length, -(b.x - a.x) / length];
    const [left, right] = [-1, 1].map((side) => heightAt(p.x + nx * side * p.half, p.z + nz * side * p.half));
    return { ...p, nx, nz, ground: heightAt(p.x, p.z), cross: (right - left) / (2 * p.half) };
  });
}

/** L'eau penche un peu avec le sol ; need : la hauteur qu'il lui faut pour couvrir le lit. */
function wants(row, i, rows) {
  const near = rows.slice(Math.max(0, i - 2), i + 3);
  const cross = near.reduce((sum, r) => sum + r.cross, 0) / near.length;
  const lean = clamp(cross, LEAN);
  return { ...row, lean, need: row.ground + Math.abs(cross - lean) * row.half * COVER + LIFT };
}

/** Les niveaux de rows (d'amont en aval) : au moins need, et jamais plus bas que l'aval (à RISE près). */
function levels(rows) {
  const out = rows.map((r) => r.need);
  for (let i = rows.length - 2; i >= 0; i--) {
    out[i] = Math.max(out[i], out[i + 1] - RISE * (rows[i + 1].s - rows[i].s));
  }
  return out;
}

/** Raccourcit le ruisseau tant que son eau flotte quelque part : au creux en aval, après le creux en amont. */
function trim(rows) {
  let kept = rows;
  for (;;) {
    const level = levels(kept);
    const bad = kept.map((r, i) => ({ i, away: Math.abs(r.away), float: level[i] - r.need })).filter((r) => r.float > FLOAT && r.away > KEPT);
    if (!bad.length) return kept.map((r, i) => ({ ...r, level: level[i] }));
    const { i } = bad.reduce((a, b) => (b.away < a.away ? b : a));
    const ford = kept.findIndex((r) => r.away === 0);
    kept = i < ford ? kept.slice(i + 1) : kept.slice(0, i);
  }
}

/**
 * L'eau du tracé points (brookPath.js, d'amont en aval) : [{ x, z, half, away, s (m depuis l'amont), nx, nz, level (m),
 * lean (pente en travers) }].
 */
export function brookLevel(points, heightAt) {
  const rows = trim(crossings(points, heightAt).map(wants));
  return rows.map(({ need, ground, cross, ...row }) => ({ ...row, s: row.s - rows[0].s }));
}
