// Le rouge-gorge, en attendant un vrai modèle : le moineau de Rocketbox (smallBirdReal.js) repeint dans le navigateur.
// Visage et plastron orange bordés de gris-bleu, ventre blanc, dessus brun olive (les ailes rousses et la calotte
// grise du moineau perdent leurs couleurs, gardent le dessin de leurs plumes). Pas de fichier de plus à télécharger.

import { repaintTexture } from './repaintTexture.js';

/**
 * Le plastron dans la texture du moineau (part de la largeur et de la hauteur, origine en haut à gauche) : la face
 * avant du corps est dépliée au milieu, le bec en haut, la queue en bas.
 */
const BREAST = { cx: 0.5, cy: 0.405, rx: 0.155, ry: 0.15 };
/** Largeur (en rayon de l'ellipse) du liseré gris-bleu et du fondu vers le ventre. */
const RIM = 0.22;
/** Au-dessus du plastron : le bec, la bouche et le dessus de la tête restent du moineau (bande du haut). */
const BEAK_TOP = 0.255;
const ORANGE = [0.9, 0.44, 0.17];
const RIM_GREY = [0.62, 0.65, 0.68];
const OLIVE = [0.52, 0.44, 0.3];
/** Les yeux (centre, rayon) : ce qui y est sombre reste tel quel (le reste du plastron, bavette noire comprise, rougit). */
const EYES = [[0.405, 0.287], [0.595, 0.287]];
const EYE_R = 0.035;
const DARK_LUM = 0.16;
/** Les pattes dépliées (de part et d'autre du corps) : pas touchées. */
const FEET = [{ x0: 0.02, x1: 0.22, y0: 0.32, y1: 0.52 }, { x0: 0.78, x1: 0.98, y0: 0.32, y1: 0.52 }];

const lumOf = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** La calotte (gris chez le moineau, brun olive chez le rouge-gorge), au-dessus des yeux. */
const CROWN = { x0: 0.34, x1: 0.66, y0: 0.15, y1: 0.31, inner: 0.9 };
/** Le dessus des ailes (en bas, de part et d'autre de la queue) : les barres blanches du moineau s'effacent. */
const WING_TOP = { y0: 0.55, xIn: 0.35 };

/**
 * Un pixel coloré (brun, roux) prend la teinte olive ; le gris et le blanc restent, sauf forcés (la calotte, les
 * barres blanches des ailes : force 1, clarté ramenée à celle des plumes brunes).
 */
function olive(data, i, lum, force = 0) {
  const r = data[i] / 255;
  const g = data[i + 1] / 255;
  const b = data[i + 2] / 255;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  const t = Math.max(force, smooth(0.06, 0.2, sat));
  const k = force ? Math.min(lum, 0.42) / 0.4 : lum / 0.4;
  data[i] = 255 * mix(r, Math.min(1, OLIVE[0] * k), t);
  data[i + 1] = 255 * mix(g, Math.min(1, OLIVE[1] * k), t);
  data[i + 2] = 255 * mix(b, Math.min(1, OLIVE[2] * k), t);
}

/** Repeint une image RGBA du moineau (Uint8ClampedArray) en rouge-gorge, sur place. */
export function robinize(data, w, h) {
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = (y * w + x) * 4;
      const lum = lumOf(data[i], data[i + 1], data[i + 2]);
      if (FEET.some((f) => u > f.x0 && u < f.x1 && v > f.y0 && v < f.y1)) continue;
      const eye = lum < DARK_LUM && EYES.some(([ex, ey]) => Math.hypot(u - ex, v - ey) < EYE_R);
      const d = Math.hypot((u - BREAST.cx) / BREAST.rx, (v - BREAST.cy) / BREAST.ry);
      // (au-dessus des yeux, hors du visage : la calotte et la nuque, brun olive, sans liseré gris)
      const crown = v > CROWN.y0 && v < CROWN.y1 && u > CROWN.x0 && u < CROWN.x1 && (v < BEAK_TOP || d > CROWN.inner) && !eye
        && lum > DARK_LUM;
      if (d > 1 + RIM || v < BEAK_TOP || eye || crown) {
        const bar = v > WING_TOP.y0 && (u < WING_TOP.xIn || u > 1 - WING_TOP.xIn) && lum > 0.5;
        olive(data, i, lum, crown || bar ? 1 : 0);
        continue;
      }
      // (orange au cœur, gris-bleu sur le bord, le relief des plumes gardé par la clarté)
      const k = 0.5 + 0.62 * Math.min(1, Math.max(0, (lum - 0.15) / 0.65));
      const rim = smooth(0.86, 1.02, d);
      const fade = smooth(1.0, 1 + RIM, d);
      for (let c = 0; c < 3; c++) {
        const col = mix(ORANGE[c], RIM_GREY[c], rim) * k;
        data[i + c] = 255 * Math.min(1, mix(col, data[i + c] / 255, fade));
      }
    }
  }
  return data;
}

/** La texture du rouge-gorge tirée de celle du moineau (une fois), ou null hors du navigateur. */
export const robinTexture = (map) => repaintTexture(map, robinize);
