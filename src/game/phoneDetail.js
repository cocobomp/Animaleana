// Le détail du décor d'un téléphone (sceneryDetail.js), avec sa mémoire : la partie suivante repart du palier tenu la dernière fois,
// avec toute son herbe et son image nette. Un téléphone inconnu, lui, montre d'abord ce qu'il sait faire (phoneTrial.js).
import { FULL_SCENERY, RICH_SHARES, SceneryDetail, SHARP_RATIOS } from './sceneryDetail.js';
import { isQualityAuto } from './webgl.js';

const KEY = 'animaleana.scenery';
// L'ancienne mémoire : ses paliers après le décor complet affinaient l'image, sans herbe plus drue.
const OLD_KEY = 'animaleana.detail';
const FIRST_LEVEL = 1; // (un téléphone inconnu, ou « Économie » dans les réglages)

const parse = (text) => {
  const level = Number.parseInt(text, 10);
  return level >= 0 ? level : null;
};

/** Le palier retenu, ou null : téléphone inconnu. */
function recallLevel() {
  try {
    const old = parse(localStorage.getItem(OLD_KEY));
    const level = old > FULL_SCENERY ? old + RICH_SHARES.length : old;
    return parse(localStorage.getItem(KEY)) ?? level;
  } catch {
    return null;
  }
}

/** Le palier tenu, retenu pour la partie suivante. */
export function keepLevel(level) {
  try {
    localStorage.setItem(KEY, String(level));
    localStorage.removeItem(OLD_KEY);
  } catch {
    /* (pas de stockage : le prochain essai redira ce qu'il sait faire) */
  }
}

/** pixelsPerPoint : ceux de l'écran (l'image n'est jamais plus fine que lui). isUnknown : aucun palier retenu, ni choisi. */
export function phoneDetail(pixelsPerPoint = globalThis.devicePixelRatio ?? 1) {
  const isAuto = isQualityAuto();
  const known = isAuto ? recallLevel() : FIRST_LEVEL;
  const detail = new SceneryDetail({
    level: known ?? FIRST_LEVEL,
    isAuto,
    richShares: RICH_SHARES,
    sharpRatios: SHARP_RATIOS.filter((ratio) => ratio <= pixelsPerPoint),
  });
  detail.isUnknown = known === null;
  return detail;
}

/** Ce téléphone a déjà tenu tout le décor : ses premières secondes ne sont plus surveillées (phoneSharpness.js). */
export const isProven = (detail) => detail.level >= FULL_SCENERY;
