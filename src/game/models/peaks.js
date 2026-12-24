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

/** Le profil du Cervin, du sommet au pied : [distance (0 à 1), hauteur (0 à 1)] — la tête presque droite, l'épaule, puis les flancs qui s'évasent. */
const HORN = [[0, 1], [0.05, 0.9], [0.1, 0.81], [0.15, 0.76], [0.34, 0.45], [0.6, 0.2], [1, 0]];

/** La hauteur d'un profil à la distance t (de 0, le sommet, à 1, le pied). */
function profileAt(profile, t) {
  const k = profile.findIndex(([at]) => at >= t);
  if (k < 0) return 0;
  if (k === 0) return 1;
  const [[t0, h0], [t1, h1]] = [profile[k - 1], profile[k]];
  return h0 + ((h1 - h0) * (t - t0)) / (t1 - t0);
}

/** Le Cervin vu de la ferme : quatre arêtes, l'une vers nous, et la pointe penchée à droite ; h de 0 à 1. */
function cervin(u, v) {
  const lean = 0.11 * Math.max(0, 1 - Math.hypot(u, v) * 2.6) ** 1.4;
  const x = u - lean;
  const ridges = Math.abs(x) * (x > 0 ? 1.12 : 0.92) + Math.abs(v + x * 0.18) * 0.94;
  const t = ridges * 0.9 + Math.hypot(x, v) * 0.1;
  return profileAt(HORN, t);
}

/** Un volcan : pentes douces qui se redressent, cratère au sommet. */
function volcano(u, v) {
  const t = Math.hypot(u, v);
  if (t >= 1) return 0;
  const cone = (1 - t) ** 1.85;
  const rim = 0.8;
  return cone > rim ? rim - (cone - rim) * 0.75 : cone;
}

/** Une dalle de calcaire, de la crête au pied : falaise, vire, falaise, puis les éboulis qui s'évasent. */
const SLAB = [[0, 1], [0.05, 0.94], [0.13, 0.8], [0.2, 0.75], [0.31, 0.54], [0.39, 0.49], [0.64, 0.22], [1, 0]];
/** Sa seconde dent, plus basse, sur la longue pente : où (u, v), hauteur (part du sommet), largeur (part). */
const TOOTH = { u: -0.36, v: 0.1, h: 0.66, w: 0.62 };

/** Distance au sommet d'une dalle penchée : longue pente à gauche, falaise à droite, des éperons tout autour. */
function slabDistance(u, v, seed) {
  const far = Math.hypot(u, v);
  // (la crête se tord : tout droits, ses flancs faisaient une pyramide)
  const x = u + v * 0.24 + (valueNoise(v * 2.6 + seed, seed * 1.7) - 0.5) * 0.4 * smooth(0, 0.35, far);
  const [along, across] = [x < 0 ? -x * 0.92 : x * 1.7, Math.abs(v) * 0.9];
  const spur = valueNoise(Math.atan2(v, x) * 1.9 + seed * 3, far * 2.4 + seed) - 0.5;
  return (Math.max(along, across) * 0.55 + (along + across) * 0.4) * (1 - spur * 0.62 * smooth(0.02, 0.3, far));
}

/** Une des Trois Sœurs, chacune la sienne (seed). */
const sister = (seed) => (u, v) => Math.max(
  profileAt(SLAB, slabDistance(u, v, seed)),
  TOOTH.h * profileAt(SLAB, slabDistance((u - TOOTH.u) / TOOTH.w, (v - TOOTH.v) / TOOTH.w, seed + 5)),
);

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
 * Les montagnes de chaque pays (les sommets pointus sont sur une colonne du maillage, tous les 1,4° : leur pointe n'est pas
 * rabotée). chain : hauteur (m) des chaînes, finesse (par m) ; summits : { shape, x, z, w (demi-largeur, m), h (m) } ;
 * open : une vallée s'ouvre vers lui, on le voit de la ferme ; ice : une calotte et sa langue, tournées vers la ferme ; snowLine : hauteur (m) de la neige éternelle.
 */
export const RANGES = {
  alps: {
    chain: { height: 118, scale: 0.0088 }, snowLine: 84, foot: 30,
    summits: [{ shape: cervin, x: 84.3, z: -423.6, w: 168, h: 138, open: true }, { shape: sister(2.3), x: -330, z: 90, w: 130, h: 128 }],
  },
  // (au-dessus de la petite ville : des croupes boisées, et une large dent de calcaire au bout des alpages)
  prealps: {
    chain: { height: 72, scale: 0.0068 }, snowLine: 98, foot: 26,
    summits: [{ shape: sister(7.1), x: 46, z: -352, w: 176, h: 104, open: true }, { shape: sister(4.6), x: 338, z: -60, w: 128, h: 82 }],
  },
  iceland: {
    chain: { height: 58, scale: 0.0075 }, snowLine: 66, foot: 12,
    summits: [{ shape: volcano, x: -92, z: -335, w: 250, h: 128, open: true }, { shape: volcano, x: 60, z: 360, w: 210, h: 84 }],
    ice: { x: 420, z: -30, w: 250, h: 70, tongue: 24 },
  },
  rockies: {
    chain: { height: 86, scale: 0.0084 }, snowLine: 76, foot: 22,
    summits: [
      { shape: sister(1.4), x: -103.1, z: -312.3, w: 108, h: 90 }, { shape: sister(8.8), x: 16.2, z: -329.9, w: 116, h: 96 }, { shape: sister(5.2), x: 118, z: -306, w: 98, h: 82 },
    ],
  },
};

/** Où est la glace : (x, z) → 0 à 1. Une calotte, et sa langue qui descend vers la ferme en serpentant. */
function iceMap(ice, size) {
  if (!ice) return () => 0;
  return (x, z) => {
    const [u, v] = [(x / size - ice.x) / ice.w, (z / size - ice.z) / ice.w];
    const dome = smooth(1, 0.86, Math.hypot(u, v));
    const along = (x / size - 190) / (ice.x - 190);
    const mid = ice.z + Math.sin(x / size * 0.03) * 16;
    const wide = ice.tongue * (0.7 + along * 0.9);
    const tongue = along > 0.06 ? smooth(1, 0.8, Math.abs(z / size - mid) / wide) * smooth(0.06, 0.14, along) * smooth(1.5, 1, along) : 0;
    return Math.max(dome, tongue);
  };
}

/**
 * Le relief d'un pays : { heightAt(x, z), iceAt(x, z) (0 à 1) }. r0, reach : l'anneau (m) ; size : échelle des distances
 * (1 : l'anneau des lieux). seed : tirage des chaînes.
 */
export function mountainRelief(name, { r0, reach, seed, size = 1 }) {
  const { chain, foot, summits, ice } = RANGES[name] ?? RANGES.alps;
  const iceAt = iceMap(ice, size);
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
      const far = Math.hypot(cx, cz);
      // (tourné vers la ferme : u à droite, v vers nous)
      const s = shape(((sx - cx) * -cz + (sz - cz) * cx) / far / w, ((sx - cx) * -cx + (sz - cz) * -cz) / far / w);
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
