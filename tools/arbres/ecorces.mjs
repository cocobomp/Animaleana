// Les écorces de l'atlas : conifère, eucalyptus, bouleau, bambou.
import sharp from 'sharp';

import { mulberry32 } from './toile.mjs';

// Rangées de part et d'autre qui font la clarté moyenne d'une rangée.
const ROWS = 14;

/** Écorces (bandes de 64 px, le tronc dans la hauteur) : conifère, eucalyptus, bouleau, bambou. */
export async function barks(T, file) {
  const crop = await sharp(file).extract({ left: 1400, top: 700, width: 560, height: 1340 }).resize(64 * 2, 128 * 2, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const rng = mulberry32(121);
  const noise = Float32Array.from({ length: 64 * 64 }, () => rng());
  const n2 = (x, y) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const g = (i, j) => noise[(((iy + j) % 64) + 64) % 64 * 64 + ((((ix + i) % 64) + 64) % 64)];
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy;
  };
  // (le pied de la photo est plus sombre : chaque rangée ramenée à la même clarté, sinon le tronc a des anneaux)
  const rows = Array.from({ length: 256 }, (_, y) => {
    let sum = 0;
    for (let x = 0; x < 128; x++) sum += (crop[(y * 128 + x) * 3 + 1] / 255) ** 2.2;
    return sum / 128;
  });
  const meanAt = (y) => {
    const near = rows.slice(Math.max(0, y - ROWS), y + ROWS + 1);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  };
  for (let y = 0; y < 256; y++) {
    const mean = meanAt(y);
    for (let x = 0; x < 128; x++) {
      const o = (y * 128 + x) * 3;
      const l = ((crop[o + 1] / 255) ** 2.2) / mean;
      const put = (k, c) => {
        const i = ((768 * 2 + y) * T.w + (768 + k * 64) * 2 + x) * 4;
        T.px.set([...c, 1], i);
      };
      put(0, [0.3 * l, 0.21 * l, 0.15 * l]);
      // (eucalyptus : crème et gris, l'écorce s'en va par lambeaux)
      const peel = n2(x * 0.06, y * 0.012 + 9) * 0.7 + n2(x * 0.2, y * 0.05) * 0.3;
      const e = 0.85 + 0.2 * n2(x * 0.5, y * 0.03);
      put(1, peel > 0.6 ? [0.5 * e, 0.42 * e, 0.33 * e] : [1.12 * e, 1.02 * e, 0.86 * e]);
      // (bouleau : blanc, des traits noirs en travers)
      const mark = n2(x * 0.055 + 3, y * 0.22) * 0.75 + n2(x * 0.3, y * 0.6) * 0.25;
      const w = 0.95 + 0.3 * n2(x * 0.1, y * 0.05);
      put(2, mark > 0.7 ? [0.13, 0.11, 0.1] : [1.2 * w, 1.15 * w, 1.05 * w]);
      // (bambou : vert, un nœud clair tous les quarts)
      const knot = Math.abs(((y / 64) % 1) - 0.5) * 128;
      const g = 0.8 + 0.4 * n2(x * 0.2, y * 0.01);
      put(3, knot < 5 ? [0.62, 0.62, 0.36] : [0.24 * g, 0.42 * g, 0.1 * g]);
    }
  }
}
