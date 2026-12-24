// Couleurs d'une robe, en nombres (0xrrggbb) : luminance et mélange. Sans three.js (règles de src/sim).

export const channels = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** Clarté d'une couleur, de 0 (noir) à 1 (blanc). */
export function luminance(c) {
  const [r, g, b] = channels(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Couleur entre a (t = 0) et b (t = 1). */
export function mixColors(a, b, t) {
  const [A, B] = [channels(a), channels(b)];
  const [r, g, bl] = A.map((x, i) => Math.round(x + (B[i] - x) * t));
  return (r << 16) | (g << 8) | bl;
}

const PALE = 0.62;
const TINTED = 0.13;

/** Du blanc (pas du crème, du doré ni du sable clair) : une robe qui n'a pas de couleur à donner. */
export function isWhiteCoat(c) {
  const rgb = channels(c);
  return luminance(c) > PALE && (Math.max(...rgb) - Math.min(...rgb)) / 255 < TINTED;
}

/** Écart entre deux couleurs (0 : la même ; environ 440 : noir et blanc). */
export function colourGap(a, b) {
  const B = channels(b);
  return Math.hypot(...channels(a).map((x, i) => x - B[i]));
}

/** Un poil n'est jamais noir pur, blanc pur ni d'une couleur vive : bornes de clarté et de vivacité. */
const FUR = { darkest: 0x14, lightest: 0xf4, vivid: 0.72 };

/** Couleur lue sur une photo, ramenée à celle d'un vrai pelage. */
export function toFurColour(c) {
  const rgb = channels(c).map((x) => Math.min(FUR.lightest, Math.max(FUR.darkest, x)));
  const floor = Math.max(...rgb) * (1 - FUR.vivid);
  const [r, g, b] = rgb.map((x) => Math.round(Math.max(x, floor)));
  return (r << 16) | (g << 8) | b;
}
