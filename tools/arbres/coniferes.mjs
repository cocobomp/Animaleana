// Les conifères de l'atlas : branche d'épicéa (dessus et côté), bouquet de pin.
import { mulberry32 } from './toile.mjs';

const D = Math.PI / 180;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const grey = (v, warm = 0) => [v * (1 + warm), v, v * (1 - warm)];
// (les aiguilles mortes de la photo du pin : ramenées vers le vert)
const green = (v) => [v * 0.74, v * 1.08, v * 0.86];

/** Branche d'épicéa vue de dessus (tronc en bas) : rameaux en arête, sombres au cœur, pointes claires. */
export function spruceTop(T, { FIR }) {
  const rng = mulberry32(7);
  const [W, H] = [256, 512];
  T.cell(0, 0, W, H);
  const cx = W / 2;
  const axis = (t) => [cx + Math.sin(t * 5) * 4, H - 4 - t * (H - 60)];
  T.line(...axis(0), ...axis(0.5), 6, 4, [0.5, 0.34, 0.2]);
  T.line(...axis(0.5), ...axis(1), 4, 2, [0.5, 0.36, 0.2]);
  const N = 25;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const reach = (t < 0.2 ? 0.55 + t * 2.25 : 1 - (t - 0.2) * 0.8) * 122;
    for (const side of [-1, 1]) {
      if (rng() < 0.06) continue;
      const a = side * (66 - 30 * t + (rng() - 0.5) * 16) * D;
      const [x, y] = axis(Math.min(1, t + (rng() - 0.5) * 0.03));
      const l = reach * (0.78 + rng() * 0.4);
      const v = 0.5 + rng() * 0.14;
      // (le rameau, puis ses petits rameaux de côté et de bout)
      T.stamp(pick(rng, [FIR.fan, FIR.fork, FIR.three]), { x, y, a, l: l * 0.72, tone: grey(v * 0.55), tip: grey(v * 1.25, 0.03), flip: rng() < 0.5 });
      const mx = x + Math.sin(a) * l * 0.42;
      const my = y - Math.cos(a) * l * 0.42;
      T.stamp(pick(rng, [FIR.three, FIR.fork, FIR.star]), { x: mx, y: my, a: a * (0.72 + rng() * 0.4), l: l * 0.6, tone: grey(v * 0.9), tip: grey(v * 2.1, 0.08), flip: rng() < 0.5 });
    }
  }
  for (let i = 0; i < 16; i++) {
    const t = 0.06 + (i / 15) * 0.86;
    const [x, y] = axis(t);
    T.stamp(pick(rng, [FIR.star, FIR.pair, FIR.three]), { x, y, a: (rng() - 0.5) * 50 * D, l: 62 + rng() * 24, tone: grey(0.6), tip: grey(1.15, 0.05), flip: rng() < 0.5 });
  }
  const [x, y] = axis(0.9);
  T.stamp(FIR.three, { x, y, a: 0, l: 96, tone: grey(0.9), tip: grey(1.9, 0.1) });
}

/** La même branche vue de côté (tronc à gauche) : la nervure en haut, les rameaux qui pendent dessous en rideau. */
export function spruceSide(T, { FIR }) {
  const rng = mulberry32(21);
  const [W, H] = [512, 256];
  T.cell(256, 0, W, H);
  const axis = (t) => [4 + t * (W - 50), 40 + Math.sin(t * Math.PI) * 10];
  const N = 40;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const t = (i + rng() * 0.8) / N;
      const hang = (t < 0.3 ? 0.55 + t * 1.5 : 1 - (t - 0.3) * 0.95) * (0.45 + rng() * 0.62) * 205 * (pass ? 0.72 : 1);
      const [x, y] = axis(t);
      const v = (pass ? 0.75 : 0.42) * (0.85 + rng() * 0.3);
      let a = (180 - 12 - rng() * 26) * D;
      let [px, py] = [x, y - 4];
      let left = hang;
      while (left > 14) {
        const l = Math.min(left * 1.05, 58 + rng() * 26);
        T.stamp(pick(rng, [FIR.star, FIR.three, FIR.pair, FIR.tiny, FIR.three]), { x: px, y: py, a, l, wide: 0.62 + rng() * 0.3, tone: grey(v * 0.75), tip: grey(v * (1.1 + 0.5 * (1 - left / hang)), 0.05), flip: rng() < 0.5 });
        px += Math.sin(a) * l * 0.62;
        py -= Math.cos(a) * l * 0.62;
        a += (rng() - 0.5) * 20 * D;
        left -= l * 0.66;
      }
    }
  }
  T.line(...axis(0), ...axis(0.6), 7, 4, [0.4, 0.28, 0.17]);
  for (let i = 0; i < 24; i++) {
    const t = (i + rng()) / 24;
    const [x, y] = axis(t);
    T.stamp(pick(rng, [FIR.tiny, FIR.pair, FIR.star]), { x, y: y + 4, a: (62 + rng() * 40) * D, l: 34 + rng() * 26, wide: 0.7, tone: grey(0.7), tip: grey(1.7, 0.07), flip: rng() < 0.5 });
  }
  const [x, y] = axis(0.93);
  T.stamp(FIR.three, { x, y, a: 80 * D, l: 66, wide: 0.7, tone: grey(0.9), tip: grey(1.8, 0.08) });
}

/** Bouquet de pin : des touffes de longues aiguilles au bout de rameaux dressés, comme un coussin. */
export function pineTuft(T, { PINE }) {
  const rng = mulberry32(33);
  const S = 256;
  T.cell(768, 0, S, S);
  const foot = [128, 214];
  const twigs = [];
  for (let i = 0; i < 22; i++) {
    const a = (-84 + (i / 21) * 168 + (rng() - 0.5) * 12) * D;
    twigs.push({ a, r: (24 + rng() * 92) * (0.62 + 0.42 * Math.cos(a)), z: rng() });
  }
  twigs.sort((p, q) => p.z - q.z);
  for (const { a, r, z } of twigs) {
    const x = foot[0] + Math.sin(a) * r * 1.05;
    const y = foot[1] - Math.cos(a) * r - 6;
    T.line(...foot, x, y, 3.4, 2, [0.42, 0.27, 0.17]);
    const v = 0.4 + z * 0.75;
    for (let k = 0; k < 2; k++) {
      T.stamp(PINE[(k + Math.floor(rng() * 2)) % 2], { x: x - Math.sin(a) * 26, y: y + Math.cos(a) * 26, a: a * 0.9 + (k ? 0.3 : -0.3) + (rng() - 0.5) * 0.4, l: 62 + rng() * 30, wide: 0.85, tone: green(v * 0.5), tip: green(v * 1.25), flip: rng() < 0.5 });
    }
  }
}
