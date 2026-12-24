// Les plantes en fleur et les herbes de l'atlas, peintes à leurs vraies couleurs.
import { mulberry32 } from './toile.mjs';

const D = Math.PI / 180;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Ajonc : des rameaux piquants vert sombre, couverts de fleurs jaune d'or en haut (vraies couleurs). */
export function gorse(T, { FIR }) {
  const rng = mulberry32(81);
  T.cell(0, 768, 256, 256);
  const tips = [];
  for (let i = 0; i < 46; i++) {
    const a = (-82 + rng() * 164) * D;
    const r = 26 + rng() * 118;
    const x = 128 + Math.sin(a) * r * 0.86;
    const y = 236 - Math.cos(a) * r;
    const v = 0.12 + (i / 46) * 0.2;
    T.stamp(pick(rng, [FIR.tiny, FIR.star, FIR.pair]), { x, y, a: a * 0.6, l: 52 + rng() * 26, tone: [v * 0.5, v * 0.66, v * 0.22], tip: [v * 0.9, v * 1.1, v * 0.4], flip: rng() < 0.5 });
    tips.push([x + Math.sin(a * 0.6) * 34, y - Math.cos(a * 0.6) * 34, i / 46]);
  }
  for (const [x, y, z] of tips) {
    for (let k = 0; k < 7; k++) {
      const v = 0.75 + z * 0.75 + rng() * 0.3;
      T.dot(x + (rng() - 0.5) * 22, y + (rng() - 0.5) * 40, 2.4 + rng() * 2, [v * 1.12, v * 0.72, v * 0.04], { flat: 0.7, a: rng() * 3 });
    }
  }
}

/** Mimosa : feuilles en plumes vert argenté et pompons jaunes (vraies couleurs). */
export function mimosa(T, { FROND }) {
  const rng = mulberry32(91);
  T.cell(256, 768, 256, 256);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.28 * 2.4;
    const r = 8 + rng() * 34;
    const v = 0.15 + (i / 18) * 0.24;
    T.stamp(FROND[i % 3], { x: 128 + Math.cos(a) * r, y: 128 + Math.sin(a) * r, a: a + 1.57 + (rng() - 0.5) * 0.6, l: 78 + rng() * 38, wide: 0.7 + rng() * 0.4, tone: [v * 0.62, v * 0.85, v * 0.5], tip: [v * 0.85, v * 1.1, v * 0.66], flip: rng() < 0.5 });
  }
  for (let b = 0; b < 26; b++) {
    const a = rng() * 6.28;
    const r = 30 + Math.sqrt(rng()) * 74;
    const turn = rng() * 6.28;
    for (let k = 0; k < 10; k++) {
      const v = 0.85 + rng() * 0.7;
      T.dot(128 + Math.cos(a) * r + Math.cos(turn) * k * 3.4 + (rng() - 0.5) * 9, 128 + Math.sin(a) * r + Math.sin(turn) * k * 3.4 + (rng() - 0.5) * 9, 3.1 + rng() * 1.5, [v * 1.15, v * 0.78, v * 0.07], { shade: 0.5 });
    }
  }
}

/** Laurier-rose : longues feuilles dressées et bouquets de fleurs roses (vraies couleurs). */
export function oleander(T, { LONG }) {
  const rng = mulberry32(101);
  T.cell(512, 768, 128, 128);
  for (let i = 0; i < 46; i++) {
    const a = (-80 + rng() * 160) * D;
    const r = rng() * 46;
    const v = 0.14 + (i / 46) * 0.22;
    T.stamp(pick(rng, LONG), { x: 64 + Math.sin(a) * r, y: 118 - Math.cos(a) * r, a: a * 0.9 + (rng() - 0.5) * 0.5, l: 34 + rng() * 14, wide: 0.62, tone: [v * 0.6, v * 0.95, v * 0.5], tip: [v * 0.8, v * 1.2, v * 0.6] });
  }
  for (let i = 0; i < 11; i++) {
    const a = (-70 + rng() * 140) * D;
    const r = 52 + rng() * 40;
    for (let k = 0; k < 6; k++) T.dot(64 + Math.sin(a) * r * 0.8 + (rng() - 0.5) * 14, 112 - Math.cos(a) * r + (rng() - 0.5) * 12, 2.8 + rng() * 1.5, [1.5, 0.34 + rng() * 0.3, 0.62 + rng() * 0.3]);
  }
}

/** Bruyère : des épis de petites cloches rose violacé sur un coussin sombre (vraies couleurs). */
export function heather(T) {
  const rng = mulberry32(111);
  T.cell(640, 768, 128, 128);
  for (let i = 0; i < 60; i++) {
    const a = (-60 + rng() * 120) * D;
    const x = 64 + Math.sin(a) * rng() * 40;
    const l = 46 + rng() * 60;
    const z = i / 60;
    for (let d = 0; d < l; d += 2.6) {
      const t = d / l;
      const [px, py] = [x + Math.sin(a) * d, 124 - Math.cos(a) * d];
      const v = (0.45 + z * 0.7) * (0.8 + rng() * 0.4);
      const col = t < 0.42 ? [v * 0.16, v * 0.2, v * 0.07] : [v * 0.82, v * 0.22, v * 0.56];
      T.dot(px + (rng() - 0.5) * 5, py, 1.5 + rng() * 1.2, col);
    }
  }
}

/** Plumeau d'herbe de la pampa, et touffe d'herbes hautes (vraies couleurs, claires). */
export function plume(T) {
  const rng = mulberry32(131);
  T.cell(512, 896, 128, 128);
  T.line(64, 127, 64, 70, 2.4, 2, [0.5, 0.45, 0.22]);
  for (let i = 0; i < 700; i++) {
    const t = rng();
    const y0 = 100 - t * 88;
    const side = rng() < 0.5 ? -1 : 1;
    const l = (8 + 22 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))) * (0.6 + rng() * 0.6);
    const v = 0.75 + rng() * 0.75;
    const c = [v, v * 0.88, v * 0.66];
    const up = 0.5 + rng() * 0.6;
    const [mx, my] = [64 + side * l * (0.35 + rng() * 0.35), y0 - l * up];
    T.line(64 + (rng() - 0.5) * 8, y0, mx, my, 1.4, 0.9, c);
    T.line(mx, my, 64 + side * l * (0.75 + rng() * 0.35), y0 - l * (up - 0.15 - rng() * 0.45), 0.9, 0.4, c);
  }
}

/** Une touffe d'herbes hautes montées en graines. */
export function tallGrass(T) {
  const rng = mulberry32(141);
  T.cell(640, 896, 128, 128);
  for (let i = 0; i < 95; i++) {
    const x = 64 + (rng() - 0.5) * 66;
    const lean = (x - 64) / 60 + (rng() - 0.5) * 0.7;
    const l = 62 + rng() * 58;
    const v = 0.35 + (i / 95) * 0.6 + rng() * 0.15;
    const head = rng() < 0.34;
    const c = head ? [v * 1.25, v * 1.05, v * 0.6] : [v * 0.95, v, v * 0.62];
    const [mx, my] = [x + lean * l * 0.3, 126 - l * 0.62];
    const [tx, ty] = [x + lean * l * 0.75, 126 - l * (1 - Math.abs(lean) * 0.18)];
    T.line(x, 127, mx, my, head ? 1.3 : 2.4, head ? 1.1 : 1.9, c.map((q) => q * 0.6), c);
    T.line(mx, my, tx, ty, head ? 1.1 : 1.9, 0.6, c, c.map((q) => q * 1.15));
    if (head) for (let k = 0; k < 9; k++) T.dot(tx - (tx - mx) * k * 0.05 + (rng() - 0.5) * 3, ty - (ty - my) * k * 0.05, 1.5, c.map((q) => q * 1.1));
  }
}

/** Une touffe de fleurs des champs (vraies couleurs) : tiges, brins d'herbe et fleurs à toutes hauteurs. */
export function flowers(T, [x0, y0], seed, kinds) {
  const rng = mulberry32(seed);
  T.cell(x0, y0, 128, 128);
  for (let i = 0; i < 46; i++) {
    const x = 64 + (rng() - 0.5) * 84;
    const l = 30 + rng() * 52;
    const v = 0.14 + rng() * 0.16;
    T.line(x, 127, x + (rng() - 0.5) * l * 0.7, 127 - l, 2, 0.7, [v * 0.6, v * 0.85, v * 0.3], [v * 0.95, v * 1.25, v * 0.45]);
  }
  const list = Array.from({ length: 19 }, (_, i) => ({ x: 14 + ((i * 61) % 100) + rng() * 8, y: 14 + (i / 19) * 62 + rng() * 10, k: kinds[i % kinds.length] })).sort((a, b) => a.y - b.y);
  for (const f of list) T.line(64 + (f.x - 64) * 0.55, 127, f.x, f.y, 1.5, 1, [0.11, 0.17, 0.05], [0.16, 0.25, 0.08]);
  for (const f of list) {
    const { petal, heart, n, r } = f.k;
    const flat = 0.45 + rng() * 0.45;
    const lit = 0.85 + rng() * 0.3;
    for (let p = 0; p < n; p++) {
      const a = (p / n) * Math.PI * 2 + rng() * 0.25;
      T.dot(f.x + Math.cos(a) * r * 0.62, f.y + Math.sin(a) * r * 0.62 * flat, r * 0.44, petal.map((c) => c * lit * (Math.sin(a) > 0 ? 0.88 : 1.05)), { shade: 0.2 });
    }
    T.dot(f.x, f.y - 0.5, r * 0.36, heart, { shade: 0.25 });
  }
}
