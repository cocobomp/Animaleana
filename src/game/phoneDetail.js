// Le détail du décor d'un téléphone (sceneryDetail.js), avec sa mémoire : la partie suivante repart du palier tenu la dernière fois,
// avec toute son herbe et son image nette, au lieu de remonter depuis le bas.
import { FULL_SCENERY, SceneryDetail, SHARP_RATIOS } from './sceneryDetail.js';
import { isQualityAuto } from './webgl.js';

const KEY = 'animaleana.detail';
const FIRST_LEVEL = 1; // (un téléphone inconnu, ou « Économie » dans les réglages)

function recallLevel() {
  try {
    const level = Number.parseInt(localStorage.getItem(KEY), 10);
    return level >= 0 ? level : FIRST_LEVEL;
  } catch {
    return FIRST_LEVEL;
  }
}

/** Le palier tenu, retenu pour la partie suivante. */
export function keepLevel(level) {
  try {
    localStorage.setItem(KEY, String(level));
  } catch {
    /* (pas de stockage : on remontera depuis le bas) */
  }
}

/** pixelsPerPoint : ceux de l'écran (l'image n'est jamais plus fine que lui). */
export function phoneDetail(pixelsPerPoint = globalThis.devicePixelRatio ?? 1) {
  const isAuto = isQualityAuto();
  return new SceneryDetail({
    level: isAuto ? recallLevel() : FIRST_LEVEL,
    isAuto,
    sharpRatios: SHARP_RATIOS.filter((ratio) => ratio <= pixelsPerPoint),
  });
}

/** Ce téléphone a déjà tenu tout le décor : ses premières secondes ne sont plus surveillées (phoneSharpness.js). */
export const isProven = (detail) => detail.level >= FULL_SCENERY;
