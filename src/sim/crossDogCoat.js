// Robe peinte d'un chien croisé : les masques de coatPlan (src/game/models/dogCoat.js) de ses deux races, mélangés.
// Le dessin vient d'un parent (main), des éléments de l'autre (other) s'y posent quand ils existent chez de vrais
// croisés : le blanc du border collie, le merle du berger australien, le masque du carlin, les taches du dalmatien, le
// feu du teckel… Règles pures : P est un simple objet de nombres.
import { isWhiteCoat, luminance, mixColors } from './coatColors.js';

const DARK_BASE = 0.2;
const WHITE_KEYS = ['reach', 'legLevel', 'face', 'blaze', 'tailTip', 'collar', 'cheek'];
/** Ce qui reste du blanc d'un parent sur un petit dont l'autre parent n'en a pas. */
const PASSED = { reach: 0.8, legLevel: 0.7, face: 0.75, blaze: 0.8, tailTip: 1, collar: 0.6, cheek: 0.85 };
const KEPT = { reach: 0.85, legLevel: 0.75, face: 0.7, blaze: 0.85, tailTip: 1, collar: 0.6, cheek: 0.7 };

const isWhiteBased = (P) => !P.merle && isWhiteCoat(P.base);
const hasPatches = (P) => P.spots > 0 || P.blobs > 0 || P.headPatch > 0 || P.saddle > 0;
const hasWhite = (P) => P.under >= 0.9 && luminance(P.underColor) > 0.7;
const isDark = (P) => luminance(P.base) < DARK_BASE;
const scaled = (P, k) => Object.fromEntries(WHITE_KEYS.map((key) => [key, P[key] * k[key]]));

/** Couleur d'un chien (celle de ses taches s'il est blanc). */
const colorOf = (P) => {
  if (!isWhiteBased(P)) return P.base;
  if (P.spots > 0) return P.spotsColor;
  return P.saddle > 0 ? P.saddleColor : P.patchColor;
};

/** Blanc du dessous (collier, liste, poitrail, pattes) : moyenne des deux, ou un peu moins si un seul en a. */
function mixWhite(P, main, other) {
  if (hasWhite(main) && hasWhite(other)) {
    for (const k of WHITE_KEYS) P[k] = (main[k] + other[k]) / 2;
    return;
  }
  if (hasWhite(other)) Object.assign(P, { under: 1, underColor: other.underColor }, scaled(other, PASSED));
  else if (hasWhite(main)) Object.assign(P, scaled(main, KEPT));
}

/** Merle, bringé, feux, masque, charbonné, selle : ce que l'autre parent ajoute, si la robe le permet. */
function addMarks(P, other, luck) {
  const dark = isDark(P);
  if (other.merle && !P.merle && luck < 0.5) {
    Object.assign(P, { merle: 1, merleColor: dark ? P.base : mixColors(P.base, 0x2a1a12, 0.55), base: dark ? other.base : mixColors(P.base, 0xffffff, 0.3) });
  }
  if (other.points && !P.points && (dark || P.merle)) Object.assign(P, { points: other.points, pointsColor: other.pointsColor, pointsHead: 0 });
  if (dark && !P.points && !P.merle && !hasWhite(P) && luminance(colorOf(other)) > 0.25 && luck > 0.35) {
    // (noir × fauve : souvent un noir et feu)
    Object.assign(P, { points: 0.85, pointsColor: mixColors(colorOf(other), 0xb0702e, 0.4) });
  }
  if (dark) return;
  if (other.brindle && !P.brindle && luck < 0.6) Object.assign(P, { brindle: 0.85, brindleColor: other.brindleColor });
  if (other.mask && !P.mask && P.face < 0.4) Object.assign(P, { mask: other.mask * 0.85, maskColor: other.maskColor, maskEars: other.maskEars * 0.7 });
  if (other.saddle && !P.saddle && luminance(other.saddleColor) < DARK_BASE) {
    Object.assign(P, { saddle: 0.8, saddleColor: other.saddleColor, saddleLevel: Math.min(0.5, other.saddleLevel + 0.15) });
  }
  P.sable = Math.max(P.sable, other.sable * 0.7);
  if (other.sable > P.sable) P.sableColor = other.sableColor;
  // (deux robes claires : une couleur entre les deux ; un parent noir charbonne un peu le poil)
  if (!isWhiteBased(other) && !isDark(other)) P.base = mixColors(P.base, other.base, 0.3);
  else if (isDark(other)) P.sable = Math.max(P.sable, 0.3);
}

/** Deux robes de couleur. */
function coloured(main, other, luck) {
  const P = { ...main };
  mixWhite(P, main, other);
  addMarks(P, other, luck);
  return P;
}

/** Blanc à taches (dalmatien, jack russell, épagneul…) × couleur : des taches de cette couleur, ou l'inverse. */
function patched(white, color, isWhiteMain, luck) {
  const tint = colorOf(color);
  if (isWhiteMain) {
    const P = { ...white, patchColor: tint, blobColor: tint, spotsColor: tint, tickColor: tint, saddleColor: tint };
    // (les taches du dalmatien, et une ou deux plaques de l'autre parent)
    if (white.spots) Object.assign(P, { headPatch: 0.7, blobs: 0.35 });
    if (color.points && luminance(tint) < DARK_BASE) Object.assign(P, { points: 0.8, pointsColor: color.pointsColor, pointsHead: 1 });
    return P;
  }
  const P = { ...color };
  if (!hasWhite(color)) {
    Object.assign(P, { under: 1, underColor: white.base, reach: 0.34, legLevel: 0.4, face: 0.45, blaze: 0.5 + luck * 0.4, tailTip: 1, collar: 0.3, cheek: 0 });
  }
  if (white.spots || white.tick) Object.assign(P, { tick: white.spots ? 0.8 : 0.5, tickColor: tint });
  if (P.mask && P.face >= 0.4) P.mask *= 0.6;
  return P;
}

/** Tout blanc (samoyède, berger blanc…) × couleur : crème aux oreilles colorées, ou couleur éclaircie. */
function paled(white, color, isWhiteMain) {
  const tint = colorOf(color);
  if (isWhiteMain) {
    return { ...white, base: mixColors(white.base, tint, 0.16), headPatch: 0.4, patchColor: mixColors(tint, white.base, 0.45), sable: 0, light: 0.5, lightColor: white.base };
  }
  // (robe foncée : elle l'emporte, avec une tache blanche au poitrail et le bout des pattes blanc)
  if (isDark(color)) {
    return hasWhite(color) ? { ...color } : { ...color, under: 1, underColor: white.base, reach: 0.2, legLevel: 0.12, face: 0, chestOnly: 1 };
  }
  const P = { ...color, base: mixColors(color.base, white.base, 0.3) };
  if (!hasWhite(color)) Object.assign(P, { under: 0.95, underColor: white.base, reach: 0.4, legLevel: 0.45, face: 0.55, cheek: 0.7, blaze: 0.3, tailTip: 0.6 });
  return P;
}

/** Deux chiens blancs à taches : le dessin de l'un, une couleur de chacun. */
function bothWhite(main, other) {
  const P = { ...main };
  if (!hasPatches(main) && hasPatches(other)) return { ...other, blobs: other.blobs * 0.6 };
  if (hasPatches(main) && hasPatches(other)) {
    P.blobColor = colorOf(other);
    P.tick = Math.max(main.tick, other.spots ? 0.6 : other.tick);
    P.tickColor = other.spots ? other.spotsColor : main.tickColor;
  }
  return P;
}

/**
 * Masques d'un chien croisé. plans : [plan A, plan B] (coatPlan de chaque côté) ; genes : drawGenes. seed : graine des
 * taches. L'appelant recalcule ce qui dépend de la couleur finale (dark, sheen).
 */
export function crossDogPlan(plans, genes, seed) {
  const main = plans[genes.coat];
  const other = plans[1 - genes.coat];
  const [w, o] = [isWhiteBased(main), isWhiteBased(other)];
  let P;
  if (w && o) P = bothWhite(main, other);
  else if (!w && !o) P = coloured(main, other, genes.luck);
  else {
    const [white, color] = w ? [main, other] : [other, main];
    P = hasPatches(white) ? patched(white, color, w, genes.luck) : paled(white, color, w);
  }
  return { ...P, seed, iris: plans[genes.eyes].iris };
}
