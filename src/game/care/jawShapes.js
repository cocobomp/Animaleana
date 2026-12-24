// Les dents et la gencive de chaque animal, vues dans la loupe du vétérinaire (gumLens.js). Unité : le rayon du verre ;
// +x vers le nez, +y vers la lèvre soulevée. Vache, mouton et chèvre n'ont d'incisives qu'en bas : on baisse leur lèvre.

import * as THREE from 'three';

/** Une dent : [où elle est (x), largeur, longueur, forme]. fang : le croc, courbé ; point : une prémolaire ; flat : une incisive. */
const DOG = [[0.8, 0.13, 0.17, 'flat'], [0.66, 0.14, 0.2, 'flat'], [0.5, 0.16, 0.25, 'flat'], [0.22, 0.27, 0.68, 'fang'], [-0.1, 0.18, 0.18, 'point'], [-0.34, 0.27, 0.28, 'point'], [-0.68, 0.4, 0.4, 'point']];
const CAT = [[0.74, 0.09, 0.1, 'flat'], [0.64, 0.09, 0.11, 'flat'], [0.53, 0.1, 0.13, 'flat'], [0.24, 0.2, 0.62, 'fang'], [-0.14, 0.13, 0.12, 'point'], [-0.38, 0.25, 0.27, 'point'], [-0.72, 0.36, 0.36, 'point']];
const HORSE = [[0.7, 0.33, 0.52, 'flat'], [0.35, 0.36, 0.6, 'flat'], [-0.02, 0.36, 0.6, 'flat'], [-0.37, 0.33, 0.54, 'flat'], [-0.68, 0.28, 0.44, 'flat']];
const RABBIT = [[0.18, 0.33, 0.7, 'flat'], [-0.17, 0.33, 0.7, 'flat']];
const RUMINANT = [[0.7, 0.24, 0.3, 'spade'], [0.44, 0.27, 0.36, 'spade'], [0.15, 0.28, 0.4, 'spade'], [-0.14, 0.28, 0.4, 'spade'], [-0.43, 0.27, 0.36, 'spade'], [-0.69, 0.24, 0.3, 'spade']];

/** La mâchoire de chaque espèce : ses dents, et leur ivoire (celui des herbivores est plus jaune). */
export const JAWS = {
  dog: { teeth: DOG, ivory: 0xf4ecd8 },
  cat: { teeth: CAT, ivory: 0xf6f0e0 },
  rabbit: { teeth: RABBIT, ivory: 0xf1ead6 },
  horse: { teeth: HORSE, ivory: 0xeee3c4 },
  cow: { teeth: RUMINANT, ivory: 0xeee4c8, isLower: true },
  sheep: { teeth: RUMINANT, ivory: 0xeee4c8, isLower: true },
  goat: { teeth: RUMINANT, ivory: 0xeee4c8, isLower: true },
};

const ROOT = 0.16; // (la racine, cachée dans la gencive)
const ROWS = 14;
const SEGS = 18;
/** Le bord de la gencive : il monte au milieu de chaque dent, et descend en pointe entre deux. */
const MARGIN = { low: -0.05, rise: 0.13, narrow: 0.36 };
const SWELL = { out: 0.085, narrow: 0.42, high: 0.3, tall: 0.34 };
const ARCH = 0.34;

const bell = (x, narrow) => Math.exp(-((x / narrow) ** 2));
/** La mâchoire est ronde : les côtés s'éloignent de nous. */
export const archZ = (x) => -ARCH * Math.abs(x) ** 2.4;

export function gumEdge(teeth, x) {
  return MARGIN.low + teeth.reduce((up, [at, w]) => Math.max(up, MARGIN.rise * bell(x - at, w * MARGIN.narrow)), 0);
}

/** La gencive au-dessus du bord : elle gonfle sur chaque racine. */
export function gumZ(teeth, x, y) {
  const swell = teeth.reduce((sum, [at, w]) => Math.max(sum, bell(x - at, w * SWELL.narrow)), 0) * bell(y - SWELL.high, SWELL.tall);
  return archZ(x) + SWELL.out * swell;
}

/** Le rayon d'une dent le long d'elle-même : k 0 (à la gencive) → 1 (la pointe). */
const PROFILES = {
  fang: (k) => (1 - k) ** 0.62,
  point: (k) => (1 - k ** 1.5) ** 0.8,
  flat: (k) => (1 - k ** 9) ** 0.5,
  spade: (k) => (0.72 + 0.34 * k) * (1 - k ** 10) ** 0.5,
};
const THICK = { fang: 0.86, point: 0.5, flat: 0.5, spade: 0.4 };
const CURVE = { fang: -0.13, point: -0.02, flat: 0, spade: 0 };

/** Une dent, la racine en haut (y > 0), posée à sa place sur la mâchoire. */
export function toothGeometry([at, w, h, kind]) {
  const pos = [];
  const index = [];
  for (let j = 0; j <= ROWS; j++) {
    const y = ROOT - ((h + ROOT) * j) / ROWS;
    const k = Math.min(1, Math.max(0, -y / h));
    const r = Math.max(1e-3, PROFILES[kind](Math.min(k, 0.9999)));
    for (let i = 0; i <= SEGS; i++) {
      const a = (i / SEGS) * Math.PI * 2;
      pos.push(at + (Math.cos(a) * w * r) / 2 + CURVE[kind] * k * k, y, archZ(at) + (Math.sin(a) * w * THICK[kind] * r) / 2);
      if (i === SEGS || j === ROWS) continue;
      const p = j * (SEGS + 1) + i;
      index.push(p, p + 1, p + SEGS + 1, p + 1, p + SEGS + 2, p + SEGS + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
