// Les écorces de l'atlas : commune (gris-brun), eucalyptus, bouleau, bambou.
import sharp from 'sharp';

import { mulberry32 } from './toile.mjs';

// Une bande d'écorce sur la toile (deux fois la taille de l'atlas), et sa place.
const [WIDE, HIGH] = [128, 256];
const CORNER = [768 * 2, 768 * 2];
// Rangées de part et d'autre qui font la clarté moyenne d'une rangée.
const ROWS = 14;

/** Un bruit doux (0 à 1), toujours le même. */
function softNoise(seed) {
  const rng = mulberry32(seed);
  const noise = Float32Array.from({ length: 64 * 64 }, () => rng());
  return (x, y) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const g = (i, j) => noise[(((iy + j) % 64) + 64) % 64 * 64 + ((((ix + i) % 64) + 64) % 64)];
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy;
  };
}

/**
 * Le tronc de la photo, en clarté (moyenne 1). Son pied est plus sombre : chaque rangée est ramenée à la même clarté,
 * sinon l'image répétée le long du tronc y ferait des anneaux.
 */
async function photoBark(file) {
  const crop = await sharp(file).extract({ left: 1400, top: 700, width: 560, height: 1340 }).resize(WIDE, HIGH, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const lightAt = (x, y) => (crop[(y * WIDE + x) * 3 + 1] / 255) ** 2.2;
  const rows = Array.from({ length: HIGH }, (_, y) => {
    let sum = 0;
    for (let x = 0; x < WIDE; x++) sum += lightAt(x, y);
    return sum / WIDE;
  });
  const means = rows.map((_, y) => {
    const near = rows.slice(Math.max(0, y - ROWS), y + ROWS + 1);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  });
  return (x, y) => lightAt(x, y) / means[y];
}

/** Écorces (bandes de 64 px, le tronc dans la hauteur) : commune, eucalyptus, bouleau, bambou. */
export async function barks(T, file) {
  const photo = await photoBark(file);
  const noise = softNoise(121);
  const kinds = [
    (x, y) => [0.25, 0.212, 0.165].map((v) => v * photo(x, y)),
    // (eucalyptus : crème et gris, l'écorce s'en va par lambeaux)
    (x, y) => {
      const peel = noise(x * 0.06, y * 0.012 + 9) * 0.7 + noise(x * 0.2, y * 0.05) * 0.3;
      const light = 0.85 + 0.2 * noise(x * 0.5, y * 0.03);
      return (peel > 0.6 ? [0.5, 0.42, 0.33] : [1.12, 1.02, 0.86]).map((v) => v * light);
    },
    // (bouleau : blanc, des traits noirs en travers)
    (x, y) => {
      const mark = noise(x * 0.055 + 3, y * 0.22) * 0.75 + noise(x * 0.3, y * 0.6) * 0.25;
      const light = 0.95 + 0.3 * noise(x * 0.1, y * 0.05);
      return mark > 0.7 ? [0.13, 0.11, 0.1] : [1.2, 1.15, 1.05].map((v) => v * light);
    },
    // (bambou : vert, un nœud clair tous les quarts)
    (x, y) => {
      const knot = Math.abs(((y / 64) % 1) - 0.5) * 128;
      const light = 0.8 + 0.4 * noise(x * 0.2, y * 0.01);
      return knot < 5 ? [0.62, 0.62, 0.36] : [0.24, 0.42, 0.1].map((v) => v * light);
    },
  ];
  kinds.forEach((colorAt, k) => {
    for (let y = 0; y < HIGH; y++) {
      for (let x = 0; x < WIDE; x++) T.px.set([...colorAt(x, y), 1], ((CORNER[1] + y) * T.w + CORNER[0] + k * WIDE + x) * 4);
    }
  });
}
