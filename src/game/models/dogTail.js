// Queue de race des chiens réalistes : son rayon de la base à la pointe. Celle du shiba, déroulée, est un fuseau (mince à la
// base, renflée au milieu) : la loutre du labrador y perdait sa racine épaisse, le panache du golden finissait en massue.

/** Rayon voulu (m, chien de taille 1) à chaque part de la longueur, par port de queue. */
const PROFILES = {
  otter: [[0, 0.034], [0.2, 0.035], [0.5, 0.029], [0.8, 0.019], [1, 0.009]],
  plume: [[0, 0.03], [0.3, 0.05], [0.5, 0.05], [0.75, 0.035], [0.92, 0.017], [1, 0.006]],
};
/** Poil du panache : plus long dessous, plus court dessus (part du rayon), et queue plus étroite de face. */
const FRINGE = { plume: 0.4 };
const NARROW = 0.82;
/** Longueur selon le port : celle du shiba, déroulée, est trop courte pour un panache ou une queue de loutre. */
const LENGTHS = { otter: 1.15, plume: 1.2 };
const BINS = 16;
const SOFT = 3;

/** Longueur de la queue d'une race (1 : celle du modèle). Pas dans dogBuild : sa clé fixe la phase des franges des oreilles. */
export const tailLength = (B, kind) => B.tailLen * (kind === 'shiba' ? (LENGTHS[B.tail] ?? 1) : 1);

const mixAt = (rows, x) => {
  const k = Math.max(1, rows.findIndex(([at]) => at >= x));
  const [a, va] = rows[k - 1];
  const [b, vb] = rows[k];
  return va + (vb - va) * Math.min(1, Math.max(0, (x - a) / (b - a)));
};

/** Rayon moyen de la queue par tranche de sa longueur (tranche vide : celui de la précédente). */
function meanRadius(tail, frac, radius) {
  const sum = new Float32Array(BINS);
  const count = new Float32Array(BINS);
  for (let i = 0; i < tail.length; i++) {
    if (tail[i] < 0.6) continue;
    const k = Math.min(BINS - 1, Math.floor(frac[i] * BINS));
    sum[k] += radius(i);
    count[k]++;
  }
  const rows = [];
  for (let k = 0; k < BINS; k++) if (count[k]) rows.push([(k + 0.5) / BINS, sum[k] / count[k]]);
  // (peu de sommets par tranche : lissé, sinon la queue se bosselait)
  for (let pass = 0; pass < SOFT; pass++) {
    const last = rows.map(([, r]) => r);
    for (let k = 1; k < rows.length - 1; k++) rows[k][1] = (last[k - 1] + 2 * last[k] + last[k + 1]) / 4;
  }
  return rows;
}

/**
 * Donne à la queue (peau P au repos, poil compris) le profil de son port ; sa section garde sa forme. tail : part de
 * queue de chaque sommet ; frac, mid : place le long de la queue et ligne médiane (voir tailShape).
 */
export function shapeTail(B, P, tail, { frac, mid }) {
  const want = PROFILES[B.tail];
  if (!want) return;
  const radius = (i) => Math.hypot(P[i * 3] - mid[i * 3], P[i * 3 + 1] - mid[i * 3 + 1], P[i * 3 + 2] - mid[i * 3 + 2]);
  const mean = meanRadius(tail, frac, radius);
  if (mean.length < 2) return;
  const fringe = FRINGE[B.tail] ?? 0;
  for (let i = 0; i < tail.length; i++) {
    if (!(tail[i] > 0)) continue;
    const under = (mid[i * 3 + 1] - P[i * 3 + 1]) / Math.max(1e-4, radius(i));
    const hang = 1 + fringe * under * Math.sin(Math.PI * Math.min(1, frac[i] * 1.1));
    const gain = 1 + ((B.tailThick * mixAt(want, frac[i]) * hang) / mixAt(mean, frac[i]) - 1) * tail[i];
    const side = fringe ? 1 + (NARROW - 1) * tail[i] : 1;
    P[i * 3] = mid[i * 3] + (P[i * 3] - mid[i * 3]) * gain * side;
    for (let c = 1; c < 3; c++) P[i * 3 + c] = mid[i * 3 + c] + (P[i * 3 + c] - mid[i * 3 + c]) * gain;
  }
}
