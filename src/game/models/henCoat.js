// La robe blanche des poules (henReal.js) : repeinte une seule fois, dans le navigateur, à partir de la texture rousse
// du GLB (pas de fichier de plus à télécharger). Les plumes passent au blanc crème en gardant leur relief (le clair et
// l'obscur de chaque plume) ; la crête, les barbillons, le bec, l'œil, la peau rose du visage et les doigts restent
// comme ils sont.

import { repaintTexture } from './repaintTexture.js';

/**
 * Les zones de plumes de la texture de CDmir (en part de la largeur et de la hauteur, origine en haut à gauche) : le
 * corps déplié à gauche, les cuisses en bas à droite. Le reste (bec, crête, œil, barbillons, pattes) n'est pas touché.
 */
const FEATHERS = [
  { x0: 0, x1: 0.62, y0: 0, y1: 1 },
  { x0: 0.62, x1: 0.96, y0: 0.52, y1: 1 },
];
/** Le blanc crème des plumes (multiplié par le relief de chaque pixel). */
const CREAM = [1, 0.96, 0.88];
/** Relief : le plus sombre des plumes blanches, et la plage de clarté de la robe rousse qu'on étale dessus. */
const SHADE_MIN = 0.42;
const LUM_LOW = 0.05;
const LUM_SPAN = 0.4;
/** Dans la zone des cuisses, la peau écailleuse des pattes (claire) reste jaune : au-delà de cette clarté, pas touchée. */
const LEG_SKIN_LUM = 0.42;

/** Peau rose ou rouge (visage, crête) : on la garde. */
const isSkin = (r, g, b) => r > 150 && b >= g * 0.92;

/** Repeint les pixels de plumes d'une image RGBA (Uint8ClampedArray), sur place. */
export function whitenFeathers(data, w, h) {
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const zone = FEATHERS.findIndex((z) => u >= z.x0 && u < z.x1 && v >= z.y0 && v < z.y1);
      if (zone < 0) continue;
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (isSkin(r, g, b)) continue;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (zone === 1 && lum > LEG_SKIN_LUM) continue;
      const t = Math.min(1, Math.max(0, (lum - LUM_LOW) / LUM_SPAN));
      const k = SHADE_MIN + (1 - SHADE_MIN) * Math.sqrt(t);
      data[i] = 255 * CREAM[0] * k;
      data[i + 1] = 255 * CREAM[1] * k;
      data[i + 2] = 255 * CREAM[2] * k;
    }
  }
  return data;
}

/** La texture blanche tirée de cette texture rousse (une fois), ou null hors du navigateur ou si l'image manque. */
export const whiteHenTexture = (map) => repaintTexture(map, whitenFeathers);
