// Une toile en flottants (couleurs linéaires, alpha prémultiplié), où l'on tamponne des rameaux et des feuilles tirés de
// photos à transparence (morceaux.mjs), à n'importe quelle taille et n'importe quel angle, sans crénelage.

export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Moitié d'une image (moyenne de 2 × 2). */
export function half({ w, h, px }) {
  const W = Math.max(1, w >> 1);
  const H = Math.max(1, h >> 1);
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let c = 0; c < 4; c++) {
        out[(y * W + x) * 4 + c] = (px[(2 * y * w + 2 * x) * 4 + c] + px[(2 * y * w + 2 * x + 1) * 4 + c]
          + px[((2 * y + 1) * w + 2 * x) * 4 + c] + px[((2 * y + 1) * w + 2 * x + 1) * 4 + c]) / 4;
      }
    }
  }
  return { w: W, h: H, px: out };
}

export class Toile {
  constructor(w, h, scale = 2) {
    this.scale = scale;
    this.w = w * scale;
    this.h = h * scale;
    this.px = new Float32Array(this.w * this.h * 4);
    this.frame = [0, 0, w, h];
  }

  /** Limite le dessin à une case (x, y, largeur, hauteur) ; le repère part de son coin. */
  cell(x, y, w, h) {
    this.frame = [x, y, w, h];
    return this;
  }

  over(i, r, g, b, a) {
    const k = 1 - a;
    const p = this.px;
    p[i] = p[i] * k + r; p[i + 1] = p[i + 1] * k + g; p[i + 2] = p[i + 2] * k + b; p[i + 3] = p[i + 3] * k + a;
  }

  /** Bords de la case : le dessin s'y efface (2 px), rien ne déborde chez la voisine. */
  edge(X, Y) {
    const [fx, fy, fw, fh] = this.frame;
    const s = this.scale;
    const d = Math.min(X / s - fx, Y / s - fy, fx + fw - X / s, fy + fh - Y / s) - 2;
    return Math.max(0, Math.min(1, d / 2));
  }

  /**
   * Tamponne un morceau : pied en (x, y) de la case, tourné de a (0 : vers le haut, sens horaire), long de l px ; wide :
   * part de sa largeur gardée (vu de biais) ; tone : couleur qui multiplie, du pied (tone) au bout (tip) ; flip : retourné.
   */
  stamp(piece, { x, y, a, l, wide = 1, tone = [1, 1, 1], tip = tone, flip = false }) {
    const s = this.scale;
    const [fx, fy] = this.frame;
    const k = (l * s) / piece.len; // agrandissement
    const level = Math.max(0, Math.min(piece.mips.length - 1, Math.round(-Math.log2(k * Math.max(0.5, wide)))));
    const { w, h, px } = piece.mips[level];
    const m = 1 / (1 << level);
    const [bx, by] = [(fx + x) * s, (fy + y) * s];
    const up = [Math.sin(a), -Math.cos(a)];
    const side = [Math.cos(a) * (flip ? -1 : 1), Math.sin(a) * (flip ? -1 : 1)];
    const [cd, sd] = [Math.cos(piece.dir), Math.sin(piece.dir)];
    const R = Math.hypot(piece.mips[0].w, piece.mips[0].h) * k;
    const X0 = Math.max(0, Math.floor(bx - R)); const X1 = Math.min(this.w - 1, Math.ceil(bx + R));
    const Y0 = Math.max(0, Math.floor(by - R)); const Y1 = Math.min(this.h - 1, Math.ceil(by + R));
    for (let Y = Y0; Y <= Y1; Y++) {
      for (let X = X0; X <= X1; X++) {
        const [dx, dy] = [X + 0.5 - bx, Y + 0.5 - by];
        const v = (dx * up[0] + dy * up[1]) / k;
        const u = (dx * side[0] + dy * side[1]) / (k * wide);
        const sx = (piece.base[0] + v * cd - u * sd) * m - 0.5;
        const sy = (piece.base[1] + v * sd + u * cd) * m - 0.5;
        const ix = Math.floor(sx); const iy = Math.floor(sy);
        if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= h - 1) continue;
        const [tx, ty] = [sx - ix, sy - iy];
        const o = (iy * w + ix) * 4;
        const at = (c) => (px[o + c] * (1 - tx) + px[o + 4 + c] * tx) * (1 - ty) + (px[o + w * 4 + c] * (1 - tx) + px[o + w * 4 + 4 + c] * tx) * ty;
        const e = this.edge(X, Y);
        const alpha = at(3) * e;
        if (alpha < 0.004) continue;
        const t = Math.max(0, Math.min(1, v / piece.len));
        this.over((Y * this.w + X) * 4, at(0) * e * (tone[0] + (tip[0] - tone[0]) * t), at(1) * e * (tone[1] + (tip[1] - tone[1]) * t), at(2) * e * (tone[2] + (tip[2] - tone[2]) * t), alpha);
      }
    }
  }

  /** Un trait de (x0, y0) à (x1, y1), d'épaisseur w0 à w1, de couleur c0 à c1. */
  line(x0, y0, x1, y1, w0, w1, c0, c1 = c0) {
    const s = this.scale;
    const [fx, fy] = this.frame;
    const [ax, ay, bx, by] = [(fx + x0) * s, (fy + y0) * s, (fx + x1) * s, (fy + y1) * s];
    const pad = Math.max(w0, w1) * s + 2;
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    for (let Y = Math.max(0, Math.floor(Math.min(ay, by) - pad)); Y <= Math.min(this.h - 1, Math.max(ay, by) + pad); Y++) {
      for (let X = Math.max(0, Math.floor(Math.min(ax, bx) - pad)); X <= Math.min(this.w - 1, Math.max(ax, bx) + pad); X++) {
        const t = Math.max(0, Math.min(1, ((X + 0.5 - ax) * (bx - ax) + (Y + 0.5 - ay) * (by - ay)) / L2));
        const d = Math.hypot(X + 0.5 - ax - t * (bx - ax), Y + 0.5 - ay - t * (by - ay));
        const r = ((w0 + (w1 - w0) * t) * s) / 2;
        const a = Math.max(0, Math.min(1, r - d + 0.5)) * Math.min(1, 2 * r) * this.edge(X, Y);
        if (a <= 0) continue;
        this.over((Y * this.w + X) * 4, (c0[0] + (c1[0] - c0[0]) * t) * a, (c0[1] + (c1[1] - c0[1]) * t) * a, (c0[2] + (c1[2] - c0[2]) * t) * a, a);
      }
    }
  }

  /** Une tache ronde ou ovale, plus claire en haut à gauche (fleur, pompon). */
  dot(x, y, r, col, { flat = 1, a = 0, shade = 0.35 } = {}) {
    const s = this.scale;
    const [fx, fy] = this.frame;
    const [cx, cy, R] = [(fx + x) * s, (fy + y) * s, r * s];
    for (let Y = Math.max(0, Math.floor(cy - R - 1)); Y <= Math.min(this.h - 1, cy + R + 1); Y++) {
      for (let X = Math.max(0, Math.floor(cx - R - 1)); X <= Math.min(this.w - 1, cx + R + 1); X++) {
        const [dx, dy] = [X + 0.5 - cx, Y + 0.5 - cy];
        const u = dx * Math.cos(a) + dy * Math.sin(a);
        const v = (-dx * Math.sin(a) + dy * Math.cos(a)) / flat;
        const al = Math.max(0, Math.min(1, R - Math.hypot(u, v) + 0.5)) * this.edge(X, Y);
        if (al <= 0) continue;
        const k = 1 - shade * (0.5 + (dx + dy) / (2.8 * R));
        this.over((Y * this.w + X) * 4, col[0] * k * al, col[1] * k * al, col[2] * k * al, al);
      }
    }
  }

  /** L'image finale (Uint8, sRGB, alpha droit) à l'échelle 1 ; la couleur déborde sous les pixels vides (pas de liseré). */
  bake(gain = 0.5) {
    const s = this.scale;
    const W = this.w / s;
    const H = this.h / s;
    const lin = new Float32Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        for (let c = 0; c < 4; c++) {
          let v = 0;
          for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) v += this.px[((y * s + j) * this.w + x * s + i) * 4 + c];
          lin[(y * W + x) * 4 + c] = v / (s * s);
        }
      }
    }
    const fill = bleed({ w: W, h: H, px: lin });
    const out = Buffer.alloc(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(255 * Math.min(1, toSrgb(Math.max(0, fill[i * 3 + c] * gain))));
      out[i * 4 + 3] = Math.round(255 * Math.min(1, lin[i * 4 + 3]));
    }
    return { data: out, width: W, height: H };
  }
}

/** Couleur droite partout : là où rien n'est peint, celle des réductions de l'image (la plus proche). */
function bleed(img) {
  const mips = [img];
  while (mips.at(-1).w > 1 && mips.at(-1).h > 1) mips.push(half(mips.at(-1)));
  const out = new Float32Array(img.w * img.h * 3);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      for (let l = 0; l < mips.length; l++) {
        const m = mips[l];
        const o = (Math.min(m.h - 1, y >> l) * m.w + Math.min(m.w - 1, x >> l)) * 4;
        if (m.px[o + 3] < 0.02) continue;
        for (let c = 0; c < 3; c++) out[(y * img.w + x) * 3 + c] = m.px[o + c] / m.px[o + 3];
        break;
      }
    }
  }
  return out;
}
