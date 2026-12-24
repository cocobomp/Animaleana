// Les morceaux (rameaux, feuilles) détourés dans les photos à transparence.
import sharp from 'sharp';

import { half, toLinear } from './toile.mjs';

const LIN = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));

/** Une photo (couleur + transparence) en flottants linéaires prémultipliés. */
export async function photo(diff, alpha, size = 2048) {
  const rgb = await sharp(diff).resize(size, size).removeAlpha().raw().toBuffer();
  const a = await sharp(alpha).resize(size, size).toColourspace('b-w').raw().toBuffer();
  return { size, rgb, a };
}

/** Tous les pixels reliés au point (x, y) (repère de 1024) : leur liste, et le cadre qui les contient. */
function flood(p, [x, y]) {
  const N = p.size;
  const k = N / 1024;
  let start = -1;
  for (let r = 0; r < 60 && start < 0; r++) {
    for (let t = 0; t < 24 && start < 0; t++) {
      const X = Math.round(x * k + Math.cos(t) * r);
      const Y = Math.round(y * k + Math.sin(t) * r);
      if (X >= 0 && Y >= 0 && X < N && Y < N && p.a[Y * N + X] > 140) start = Y * N + X;
    }
  }
  if (start < 0) throw new Error(`rien en ${x},${y}`);
  const seen = new Uint8Array(N * N);
  const stack = [start];
  seen[start] = 1;
  const list = [];
  let [x0, x1, y0, y1] = [N, 0, N, 0];
  while (stack.length) {
    const i = stack.pop();
    list.push(i);
    const X = i % N;
    const Y = (i / N) | 0;
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [X + dx, Y + dy];
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const j = b * N + a;
      if (!seen[j] && p.a[j] > 60) { seen[j] = 1; stack.push(j); }
    }
  }
  return { list, x0, y0, w: x1 - x0 + 5, h: y1 - y0 + 5 };
}

/** Le pied et la direction d'une feuille : son grand axe, depuis le bout le plus reculé (at(i) : pixel i, dans le cadre). */
function axisOf(list, at, [mx, my]) {
  let [xx, xy, yy] = [0, 0, 0];
  for (const i of list) {
    const [dx, dy] = [at(i)[0] - mx, at(i)[1] - my];
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  const dir = 0.5 * Math.atan2(2 * xy, xx - yy);
  let min = 0;
  for (const i of list) min = Math.min(min, (at(i)[0] - mx) * Math.cos(dir) + (at(i)[1] - my) * Math.sin(dir));
  return { base: [mx + Math.cos(dir) * min, my + Math.sin(dir) * min], dir };
}

/** Le morceau relié au point (x, y) (repère de 1024) d'une photo ; foot : son pied (même repère), sinon le grand axe. */
export function piece(p, from, foot = null) {
  const N = p.size;
  const k = N / 1024;
  const { list, x0, y0, w, h } = flood(p, from);
  const at = (i) => [(i % N) - x0 + 2, ((i / N) | 0) - y0 + 2];
  const px = new Float32Array(w * h * 4);
  let [mx, my] = [0, 0];
  for (const i of list) {
    const [X, Y] = at(i);
    const a = p.a[i] / 255;
    const o = (Y * w + X) * 4;
    for (let c = 0; c < 3; c++) px[o + c] = LIN[p.rgb[i * 3 + c]] * a;
    px[o + 3] = a;
    mx += X; my += Y;
  }
  mx /= list.length; my /= list.length;
  let { base, dir } = axisOf(list, at, [mx, my]);
  if (foot) {
    base = [foot[0] * k - x0 + 2, foot[1] * k - y0 + 2];
    dir = Math.atan2(my - base[1], mx - base[0]);
  }
  let len = 0;
  for (const i of list) len = Math.max(len, (at(i)[0] - base[0]) * Math.cos(dir) + (at(i)[1] - base[1]) * Math.sin(dir));
  return pyramid({ w, h, px }, base, dir, len);
}

/** Les réductions d'un morceau, et sa teinte ramenée à une clarté moyenne de 1 (il garde ses écarts de couleur). */
function pyramid(img, base, dir, len) {
  let [sum, area] = [0, 0];
  for (let i = 0; i < img.px.length; i += 4) {
    sum += img.px[i] * 0.2126 + img.px[i + 1] * 0.7152 + img.px[i + 2] * 0.0722;
    area += img.px[i + 3];
  }
  const mean = sum / area;
  for (let i = 0; i < img.px.length; i += 4) for (let c = 0; c < 3; c++) img.px[i + c] /= mean;
  const mips = [img];
  while (mips.at(-1).w > 8 && mips.at(-1).h > 8) mips.push(half(mips.at(-1)));
  return { mips, base, dir, len };
}
