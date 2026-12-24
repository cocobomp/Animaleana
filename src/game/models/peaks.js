// La forme des montagnes : des chaînes à arêtes vives et couloirs (bruit de crêtes), et par pays le sommet qu'on
// reconnaît — le Cervin et son bec, le volcan d'Islande et son glacier, les Trois Sœurs penchées des Rocheuses.
// Des hauteurs seulement, en mètres dans le repère du lieu ; la roche et la neige : mountains.js.

import { valueNoise } from '../valueNoise.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const [TURN_C, TURN_S] = [Math.cos(0.9), Math.sin(0.9)];

/** Crêtes (0 à 1,3 environ) : chaque échelle ne se creuse que là où la précédente est haute — arêtes vives, vallées lisses. */
export function crests(x, z, octaves = 5) {
  let [px, pz] = [x, z];
  let [sum, amp, keep] = [0, 0.62, 1];
  for (let o = 0; o < octaves; o++) {
    const n = (1 - Math.abs(valueNoise(px + o * 41.7, pz + o * 13.1) * 2 - 1)) ** 2;
    sum += n * amp * keep;
    keep = clamp01(n * 1.7);
    amp *= 0.52;
    [px, pz] = [(px * TURN_C - pz * TURN_S) * 2.05, (px * TURN_S + pz * TURN_C) * 2.05];
  }
  return sum;
}

/** Le Cervin : une pyramide à quatre arêtes, l'une tournée vers la ferme, le sommet penché ; h de 0 à 1. */
function cervin(u, v) {
  const [a, b] = [u * 0.78 - v * 0.63, u * 0.63 + v * 0.78];
  const lean = 0.09 * Math.max(0, 1 - Math.hypot(u, v) * 2.4);
  const [p, q] = [Math.abs(a - lean * 0.8), Math.abs(b - lean * 0.6)];
  const t = Math.max(p, q) * 0.8 + Math.hypot(p, q) * 0.2;
  if (t >= 1) return 0;
  return t < 0.3 ? 1 - t * 1.75 : 0.475 * ((1 - t) / 0.7) ** 1.55;
}

/** Un volcan : pentes douces qui se redressent, cratère au sommet. */
function volcano(u, v) {
  const t = Math.hypot(u, v);
  if (t >= 1) return 0;
  const cone = (1 - t) ** 1.85;
  const rim = 0.8;
  return cone > rim ? rim - (cone - rim) * 0.75 : cone;
}

/** Une des Trois Sœurs : une dalle penchée, longue pente d'un côté, falaise de l'autre. */
function sister(u, v) {
  return Math.max(0, 1 - (u < 0 ? -u * 1.02 : u * 1.9) - Math.abs(v) * 0.8) ** 0.92;
}

/** Une calotte de glace : un dôme lisse. */
function iceCap(u, v) {
  const t = Math.hypot(u, v);
  return t < 1 ? (1 - t * t) ** 1.4 : 0;
}

/** La vallée qui s'ouvre vers un grand sommet : la part gardée des chaînes qui le cacheraient, vu de la ferme (0 à 1). */
const VALLEY = { keep: 0.24, wide: 0.8, narrow: 0.3 };
function valleyTo(x, z, { x: cx, z: cz, w }) {
  const far = Math.hypot(cx, cz);
  const along = (x * cx + z * cz) / (far * far);
  if (along <= 0) return 1;
  const off = Math.abs(x * cz - z * cx) / far / Math.max(along, 0.3);
  return 1 - (1 - VALLEY.keep) * smooth(w * VALLEY.wide, w * VALLEY.narrow, off);
}

/**
 * Les montagnes de chaque pays. chain : hauteur (m) des chaînes, finesse (par m) ; summits : { shape, x, z, w (demi-largeur, m), h (m) } ;
 * open : une vallée s'ouvre vers lui, on le voit de la ferme ; ice : une calotte et sa langue, tournées vers la ferme ; snowLine : hauteur (m) de la neige éternelle.
 */
export const RANGES = {
  alps: {
    chain: { height: 118, scale: 0.0088 }, snowLine: 84, foot: 30,
    summits: [{ shape: cervin, x: 82, z: -424, w: 180, h: 160, open: true }, { shape: cervin, x: -330, z: 90, w: 130, h: 128 }],
  },
  iceland: {
    chain: { height: 58, scale: 0.0075 }, snowLine: 66, foot: 12,
    summits: [{ shape: volcano, x: -92, z: -335, w: 250, h: 128, open: true }, { shape: volcano, x: 60, z: 360, w: 210, h: 84 }],
    ice: { x: 420, z: -30, w: 250, h: 70, tongue: 24 },
  },
  rockies: {
    chain: { height: 104, scale: 0.0084 }, snowLine: 88, foot: 24,
    summits: [
      { shape: sister, x: -104, z: -312, w: 118, h: 132 }, { shape: sister, x: 14, z: -330, w: 124, h: 130 }, { shape: sister, x: 118, z: -306, w: 104, h: 122 },
    ],
  },
};

/**
 * Le relief d'un pays : { heightAt(x, z), iceAt(x, z) (0 à 1) }. r0, reach : l'anneau (m) ; size : échelle des distances
 * (1 : l'anneau des lieux). seed : tirage des chaînes.
 */
export function mountainRelief(name, { r0, reach, seed, size = 1 }) {
  const { chain, foot, summits, ice } = RANGES[name] ?? RANGES.alps;
  const iceAt = (x, z) => {
    if (!ice) return 0;
    const [u, v] = [(x / size - ice.x) / ice.w, (z / size - ice.z) / ice.w];
    const dome = smooth(1, 0.86, Math.hypot(u, v));
    // (la langue descend vers la ferme en serpentant)
    const along = (x / size - 190) / (ice.x - 190);
    const mid = ice.z + Math.sin(x / size * 0.03) * 16;
    const wide = ice.tongue * (0.7 + along * 0.9);
    const tongue = along > 0.06 ? smooth(1, 0.8, Math.abs(z / size - mid) / wide) * smooth(0.06, 0.14, along) * smooth(1.5, 1, along) : 0;
    return Math.max(dome, tongue);
  };
  const heightAt = (x, z) => {
    const r = Math.hypot(x, z);
    const t = clamp01((r - r0) / (reach - r0));
    const [sx, sz] = [x / size, z / size];
    const hills = foot * smooth(-0.02, 0.2, t) * (0.45 + 0.9 * valueNoise(sx * 0.017 + seed, sz * 0.017)) + 8 * smooth(0, 0.1, t) * valueNoise(sx * 0.06, sz * 0.06 + seed);
    const belt = smooth(0.1, 0.46, t) * (1 - smooth(0.78, 1, t));
    const tall = chain.height * (0.6 + 0.65 * valueNoise(sx * 0.0062 + seed * 3, sz * 0.0062));
    const jag = crests(sx * chain.scale + seed, sz * chain.scale + seed * 0.7);
    const open = summits.reduce((k, s) => (s.open ? Math.min(k, valleyTo(sx, sz, s)) : k), 1);
    let h = hills * (0.4 + 0.6 * open) + tall * jag * belt * open;
    for (const { shape, x: cx, z: cz, w, h: top } of summits) {
      const s = shape((sx - cx) / w, (sz - cz) / w);
      if (s <= 0) continue;
      // (arêtes et couloirs creusés dans le sommet lui-même, moins vers la pointe)
      const carved = top * s * (1 - 0.3 * (1 - s) * (1 - crests(sx * 0.021 + 7, sz * 0.021, 4))) + hills * 0.6;
      h = Math.max(h * (1 - s * 0.75), carved);
    }
    if (ice) {
      const frozen = iceAt(x, z);
      if (frozen > 0) {
        const bed = 5 + clamp01((sx - 190) / (ice.x - 190)) ** 1.25 * ice.h * iceCap((sx - ice.x) / (ice.w * 2.6), (sz - ice.z) / (ice.w * 1.2));
        h += (bed + valueNoise(sx * 0.1, sz * 0.05) * 1.6 - h) * frozen;
      }
    }
    return h * size;
  };
  return { heightAt, iceAt };
}
