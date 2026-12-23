// Finesse de l'image dans les scènes de soin. Sur un téléphone, le jeu se dessine à 1,25 pixel par point de l'écran :
// de tout près, les poils, les yeux et le bord de l'animal y perdaient leur finesse. Un soin peut faire mieux, à mémoire
// égale : la scène se peint dans la cible de la profondeur de champ (lens.js), qui porte seule l'anticrénelage et dont
// les couleurs tiennent en 4 octets par point au lieu de 8 ; l'image affichée n'a donc plus besoin du sien. Téléphone à
// la peine : pixelEase.js baisse la définition pendant le soin.

/** Pixels par point de l'écran visés pour un soin sur téléphone. */
export const PHONE_CARE_RATIO = 1.75;
const SAMPLES = 4;

/** Cette carte graphique sait-elle peindre des couleurs compactes (R11F_G11F_B10F), avec anticrénelage ? */
export function hasCompactColor(renderer) {
  const gl = renderer?.getContext?.();
  if (!gl?.getInternalformatParameter || !renderer.extensions.has('EXT_color_buffer_float')) return false;
  const counts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES);
  return !!counts && Math.max(0, ...counts) >= SAMPLES;
}

/**
 * Réglage d'un soin : { ratio (pixels par point), msaa (anticrénelage de l'image affichée) }. hasHighQuality : qualité
 * haute ; dpr : pixels par point de l'écran ; game : le rendu du jeu ({ ratio, msaa, isCompact }), ou null (aperçus).
 */
export function careSharpness({ hasHighQuality, dpr, game }) {
  if (!game) return { ratio: Math.min(dpr, hasHighQuality ? 2 : 1.5), msaa: true };
  // (msaa du jeu coupé : appareil déjà trouvé trop lent, il garde l'image du jeu)
  if (!hasHighQuality && game.msaa && game.isCompact) return { ratio: Math.min(dpr, PHONE_CARE_RATIO), msaa: false };
  return { ratio: Math.min(dpr, 2, Math.max(1, game.ratio)), msaa: game.msaa || hasHighQuality };
}
