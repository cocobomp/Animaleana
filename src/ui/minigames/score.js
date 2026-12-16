// « Juste ce qu'il faut » : la règle de score commune à tous les mini-jeux.
//
// Dans chaque mini-jeu, il y a une quantité idéale (nourriture versée, temps de brossage,
// coups de marteau, paille étalée…). Si l'enfant tombe dans la zone juste [lo, hi], il a
// tous les points (qualité 1 : trois étoiles). S'il fait un peu moins OU un peu trop, il
// perd des points progressivement, de la même façon des deux côtés, jusqu'à un plancher
// (0,4 : une étoile, parce qu'il a quand même fini). Pas de couperet : jamais de chute
// brutale d'un côté ou de l'autre.
//
// Ce module est pur (pas de DOM) : il est testé dans tests/score.test.js.

/** Plancher par défaut : la qualité la plus basse quand l'enfant a fini quand même. */
export const JUST_FLOOR = 0.4;

/**
 * Qualité (plancher à 1) d'une valeur par rapport à la zone juste [lo, hi].
 * - 1 si lo ≤ value ≤ hi ;
 * - décroît linéairement jusqu'au plancher (opts.floor ?? 0,4) quand value atteint
 *   lo − slack ou hi + slack ;
 * - plancher au-delà.
 * slack = opts.slack ?? (hi − lo), mais jamais 0 : au minimum 0,15 × hi, pour qu'une zone
 * très étroite (ou réduite à un point) laisse quand même une pente douce.
 */
export function justRight(value, lo, hi, opts = {}) {
  const floor = clamp01(opts.floor ?? JUST_FLOOR);
  if (lo > hi) [lo, hi] = [hi, lo];
  if (!Number.isFinite(value)) return floor;
  if (value >= lo && value <= hi) return 1;
  const slack = Math.max(opts.slack ?? (hi - lo), 0.15 * Math.abs(hi));
  if (!(slack > 0)) return floor; // zone [0, 0] sans mou possible : tout ce qui sort est au plancher
  const dist = value < lo ? lo - value : value - hi;
  const k = Math.min(1, dist / slack); // 0 au bord de la zone, 1 à slack de distance
  return floor + (1 - floor) * (1 - k);
}

/** 'just' si la valeur est dans la zone, 'low' en dessous, 'high' au-dessus. */
export function verdict(value, lo, hi) {
  if (lo > hi) [lo, hi] = [hi, lo];
  if (value < lo) return 'low';
  if (value > hi) return 'high';
  return 'just';
}

/**
 * Note de fin d'un jeu « juste ce qu'il faut » : { q, verdict }, toujours d'accord entre eux.
 * La note est arrondie au centième (comme dans le cadre) : à un cheveu du bord de la zone, elle
 * fait 1,00 et le verdict devient « juste » (sinon « Bravo ! ★★★ » avec « Un peu trop ! »).
 * À l'inverse, hors de la zone, q reste sous 1. opts : { floor, slack } de justRight.
 */
export function justOutcome(value, lo, hi, opts = {}) {
  let q = justRight(value, lo, hi, opts);
  let v = verdict(value, lo, hi);
  if (Math.round(q * 100) >= 100) {
    q = 1;
    v = 'just';
  }
  return { q, verdict: v };
}

/**
 * Étoiles de la carte de fin (1 à 3) pour une qualité 0–1 (arrondie au centième par le cadre).
 * Trois étoiles veut dire « juste ce qu'il fallait » : seulement si la note vaut 1 et que le
 * verdict (s'il y en a un) est « juste ». Hors de la zone : 2 étoiles si la note reste bonne
 * (≥ 0,6), 1 sinon (l'enfant a quand même fini).
 */
export function starsFor(quality, why = null) {
  const q = Math.round((Number.isFinite(quality) ? quality : 0) * 100) / 100;
  if (q >= 1 && (why === null || why === undefined || why === 'just')) return 3;
  return q >= 0.6 ? 2 : 1;
}

/** Zone juste autour d'une cible : ± pct (12 % par défaut) de la cible. */
export function zoneAround(target, pct = 0.12) {
  const d = Math.abs(target) * pct;
  return { lo: target - d, hi: target + d };
}

/** Marge (fraction de la jauge) sous le bord de la zone : à un cheveu, le bouton est déjà prêt. */
export const STOP_MARGIN = 0.002;

/**
 * Le bouton « ✅ C'est bon » attend-il encore ? Oui tant que la jauge (0–1) n'est pas arrivée dans la zone verte
 * zone = { lo, hi } (fractions 0–1 de la jauge) : il reste grisé, pour qu'un petit qui le tape tout de suite ne
 * finisse pas à une étoile. Sans zone (ou une zone qui part de 0), il est prêt tout de suite. Au-delà de la zone
 * (« un peu trop »), il reste prêt : il faut bien pouvoir s'arrêter.
 */
export function stopWaits(progress, zone) {
  if (!zone || !Number.isFinite(zone.lo) || zone.lo <= 0) return false;
  const p = Number.isFinite(progress) ? progress : 0;
  return p < Math.min(zone.lo, zone.hi ?? zone.lo) - STOP_MARGIN;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
