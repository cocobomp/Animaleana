// Les feuillus de l'atlas : grappes de feuilles, érable, cerisier en fleur, rameaux nus de l'hiver.
import { mulberry32 } from './toile.mjs';

const D = Math.PI / 180;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Une grappe de feuilles : des brindilles qui rayonnent (spread : ouverture ; down : pendantes), couvertes de feuilles. */
export function leaves(T, [cx, cy, w, h], seed, o) {
  const rng = mulberry32(seed);
  T.cell(cx, cy, w, h);
  const foot = o.foot ?? [w / 2, h / 2];
  const list = [];
  for (let b = 0; b < o.twigs; b++) {
    const a = o.around ? (b / o.twigs) * Math.PI * 2 + rng() * 0.6 : ((b / (o.twigs - 1) - 0.5) * o.spread + (rng() - 0.5) * 14) * D + (o.down ? Math.PI : 0);
    const reach = o.reach * (o.around ? 0.42 + rng() * 0.4 : 0.62 + rng() * 0.45);
    let [x, y] = foot;
    if (o.around) {
      const off = rng() * o.reach * 0.42;
      const at = rng() * Math.PI * 2;
      [x, y] = [x + Math.cos(at) * off, y + Math.sin(at) * off];
    }
    let dir = a;
    for (let d = 0; d < reach; d += o.step) {
      const [px, py] = [x, y];
      x += Math.sin(dir) * o.step; y -= Math.cos(dir) * o.step;
      dir += (rng() - 0.5) * 0.25 + (o.sag ?? 0) * Math.sin(dir) * 0.12;
      list.push({ z: (b / o.twigs) * 0.5 + rng() * 0.2 - 0.3, twig: [px, py, x, y, d / reach] });
      if (d < reach * (o.bareFoot ?? 0.12)) continue;
      for (let k = 0; k < o.per; k++) {
        const side = rng() < 0.5 ? -1 : 1;
        const open = o.open[0] + rng() * (o.open[1] - o.open[0]);
        const la = o.hang ? Math.PI + (rng() - 0.5) * 1.1 : dir + side * open;
        list.push({ z: (b / o.twigs) * 0.55 + rng() * 0.45 + (d / reach) * 0.12, x: x + (rng() - 0.5) * o.jitter, y: y + (rng() - 0.5) * o.jitter, a: la, l: o.leaf * (0.7 + rng() * 0.55), wide: o.wide * (0.45 + rng() * 0.6), flip: rng() < 0.5, h: rng(), t: d / reach });
      }
    }
  }
  list.sort((p, q) => p.z - q.z);
  for (const f of list) {
    if (f.twig) {
      T.line(...f.twig.slice(0, 4), 3.2 * (1 - f.twig[4] * 0.7), 3 * (1 - f.twig[4] * 0.7), o.wood ?? [0.42, 0.33, 0.24]);
      continue;
    }
    const v = 0.36 + 0.86 * Math.max(0, Math.min(1, f.z)) + (f.h - 0.5) * 0.24;
    const c = [v * (1 + (f.h - 0.4) * 0.16), v, v * (1 - (f.h - 0.4) * 0.22)];
    T.stamp(pick(rng, o.from), { x: f.x, y: f.y, a: f.a, l: f.l, wide: f.wide, tone: c, tip: c.map((q) => q * 1.12), flip: f.flip });
  }
}

/** Une feuille d'érable : cinq lobes tirés d'une feuille longue. */
function mapleLeaf(T, long, { x, y, a, l, c }) {
  for (const [k, s] of [[-1.35, 0.55], [1.35, 0.55], [-0.68, 0.85], [0.68, 0.85], [0, 1]]) {
    T.stamp(long, { x, y, a: a + k, l: l * s, wide: 1.25, tone: c.map((q) => q * 0.85), tip: c.map((q) => q * 1.12) });
  }
}

/** Feuillage d'érable. */
export function maple(T, { LONG }) {
  const rng = mulberry32(57);
  T.cell(256, 512, 256, 256);
  const list = Array.from({ length: 210 }, () => {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 104;
    return { x: 128 + Math.cos(a) * r, y: 128 + Math.sin(a) * r, a: rng() * 6.28, l: 19 + rng() * 10, z: rng() };
  }).sort((p, q) => p.z - q.z);
  for (let b = 0; b < 9; b++) T.line(128, 128, 128 + Math.cos(b * 0.7) * 100, 128 + Math.sin(b * 0.7) * 100, 3, 1.4, [0.4, 0.3, 0.22]);
  for (const f of list) {
    const v = 0.4 + f.z * 0.8 + (rng() - 0.5) * 0.2;
    mapleLeaf(T, LONG[1], { ...f, c: [v * (1 + (rng() - 0.5) * 0.12), v, v * (0.9 + rng() * 0.2)] });
  }
}

/** Fleurs de cerisier : des bouquets de cinq pétales, presque blancs, cœur plus rose (la teinte rose vient de l'arbre). */
export function blossom(T) {
  const rng = mulberry32(61);
  T.cell(512, 512, 256, 256);
  for (let b = 0; b < 11; b++) {
    const a = (b / 11) * 6.28 + rng() * 0.4;
    T.line(128, 128, 128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106, 3.6, 1.6, [0.3, 0.2, 0.17]);
  }
  const list = [];
  for (let k = 0; k < 74; k++) {
    const a = rng() * 6.28;
    const r = Math.sqrt(rng()) * 96;
    for (let f = 0; f < 8; f++) list.push({ x: 128 + Math.cos(a) * r + (rng() - 0.5) * 30, y: 128 + Math.sin(a) * r + (rng() - 0.5) * 30, z: rng() * 0.6 + k / 185, s: 5.4 + rng() * 2.6 });
  }
  list.sort((p, q) => p.z - q.z);
  for (const f of list) {
    const v = 0.85 + f.z * 0.95 + (rng() - 0.5) * 0.25;
    const turn = rng() * 6.28;
    const flat = 0.6 + rng() * 0.4;
    for (let p = 0; p < 5; p++) {
      const a = turn + p * 1.2566;
      T.dot(f.x + Math.cos(a) * f.s * 0.62, f.y + Math.sin(a) * f.s * 0.62 * flat, f.s * 0.56, [v, v * 0.93, v * 0.96], { shade: 0.22 });
    }
    T.dot(f.x, f.y, f.s * 0.24, [v * 0.8, v * 0.32, v * 0.42]);
  }
}

/** Rameaux nus de l'hiver : des brindilles photographiées, en éventail, de plus en plus fines. */
export function twigs(T, { DRY }) {
  const rng = mulberry32(71);
  T.cell(768, 512, 256, 256);
  for (let i = 0; i < 22; i++) {
    const a = (-70 + (((i * 7) % 22) / 21) * 140 + (rng() - 0.5) * 16) * D;
    const r = i < 7 ? 0 : 30 + rng() * 85;
    const v = 0.75 + rng() * 0.5;
    T.stamp(DRY[i < 7 ? 1 + (i % 4) : i % DRY.length], { x: 128 + Math.sin(a) * r, y: 250 - Math.cos(a) * r, a: a * (1 + rng() * 0.3), l: (i < 7 ? 190 : 125) * (0.8 + rng() * 0.35), wide: 1.1, tone: [v * 0.115, v * 0.125, v * 0.15], tip: [v * 0.17, v * 0.185, v * 0.21], flip: rng() < 0.5 });
  }
}
