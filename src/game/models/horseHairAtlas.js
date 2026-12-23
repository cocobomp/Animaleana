// Atlas des crins du cheval réaliste, peint en code (graines fixes, une fois par partie) : bande des cartes de crins
// (six rangées : quatre touffes pleines, deux de crins épars pour la couche du dessus) et bande de la masse.
//
// u le long des crins (0 racine, 1 pointe), v en travers. Canaux (données, pas une couleur) : R ton et profondeur (les
// crins du dessous plus sombres, un trait d'ombre au bord de chaque crin posé sur les autres), G tirage propre à chaque
// crin (reflet, nuance), B pente en travers (relief du crin et de sa mèche), A couverture. Les niveaux réduits gardent la
// même part de pixels opaques que l'image pleine : sans cela, les crins fondent au loin.

import * as THREE from 'three';
import { gfx } from '../gfx.js';

/**
 * Bande des cartes : largeur (le long des crins), hauteur, rangées ; dense : rangées de touffes pleines (les suivantes, de
 * crins épars) ; root : u à partir duquel les racines sont pleines (avant, chaque crin commence à sa place : une carte
 * posée au milieu des crins s'y fond au lieu d'y poser un bord droit).
 */
export const HAIR_TEX = { w: 512, h: 384, rows: 6, dense: 4, root: 0.17 };
/**
 * Bande de la masse des crins (crinière, toupet et queue « en volume »), sous celle des cartes : la couche du dessous,
 * presque toute couverte par les cartes. clumps : mèches par bande ; root : u où commencent la queue et le toupet (après
 * les pointes du bord gauche de la crinière).
 */
export const HAIR_MASS = { h: 128, clumps: 13, root: 0.1 };
/** Part de la hauteur de la texture prise par la bande des cartes (v des cartes × HAIR_V). */
export const HAIR_V = HAIR_TEX.h / (HAIR_TEX.h + HAIR_MASS.h);
/** Rangées de la bande des cartes : [v du milieu, demi-hauteur] (part de la bande). */
export const HAIR_ROWS = Array.from({ length: HAIR_TEX.rows }, (_, k) => [(k + 0.5) / HAIR_TEX.rows, 0.47 / HAIR_TEX.rows]);
/** Seuil de découpe des crins (et de couverture des niveaux réduits). */
export const HAIR_CUT = 0.5;
/** Ombre posée par un crin sur ceux qu'il couvre, à son bord (part du ton retirée). */
const EDGE_SHADE = 0.3;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Un crin, de sa racine (s.u0) à sa pointe (s.len), par-dessus ceux déjà peints. s : path(x) → ligne du crin (px), hw demi-
 * largeur, tone, id, clump [ligne du milieu de sa mèche, demi-largeur] pour le relief. band : [première ligne, dernière,
 * hauteur de repli (bande périodique) ou 0].
 */
function drawStrand(rgba, [ylo, yhi, wrap], s) {
  const W = HAIR_TEX.w;
  const { u0, len, hw, tone, id, line, mid, half } = s;
  const x1 = Math.min(W, Math.ceil(len * W));
  for (let x = Math.floor(u0 * W); x < x1; x++) {
    const u = (x + 0.5) / W;
    // (le crin sort peu à peu et s'affine sur son dernier quart)
    const thin = smooth(len - 0.28, len, u);
    const fade = smooth(u0, u0 + 0.03, u) * (1 - smooth(len - 0.07, len, u));
    const wt = hw * (1 - 0.6 * thin);
    const vc = line[x];
    const relief = Math.max(-1, Math.min(1, (vc - mid[x]) / half));
    const reach = wt + 1.7;
    for (let yy = Math.floor(vc - reach); yy <= vc + reach; yy++) {
      if (!wrap && (yy < ylo || yy > yhi)) continue;
      const y = wrap ? ylo + ((((yy - ylo) % wrap) + wrap) % wrap) : yy;
      const dy = yy + 0.5 - vc;
      const d = Math.abs(dy);
      const i = (y * W + x) * 4;
      const cov = Math.min(1, Math.max(0, wt + 0.5 - d)) * Math.min(1, wt * 2) * fade;
      // (ombre du crin sur ceux d'en dessous, juste à son bord)
      const shade = 1 - EDGE_SHADE * fade * Math.max(0, 1 - Math.max(0, d - wt) / 1.4) * (1 - cov);
      rgba[i] *= shade;
      if (cov <= 0) continue;
      const a0 = rgba[i + 3];
      const a = cov + a0 * (1 - cov);
      const k0 = (a0 * (1 - cov)) / a;
      const k1 = cov / a;
      const round = Math.max(-1, Math.min(1, dy / Math.max(0.7, wt)));
      rgba[i] = rgba[i] * k0 + tone * k1;
      rgba[i + 1] = rgba[i + 1] * k0 + id * k1;
      rgba[i + 2] = rgba[i + 2] * k0 + (0.5 + 0.22 * round + 0.26 * relief) * k1;
      rgba[i + 3] = a;
    }
  }
}

/** Pixels vides ou à demi couverts : couleur neutre, sinon le filtrage mêle du noir au bord des crins. */
function fillEmpty(rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a >= 0.999) continue;
    rgba[i] = rgba[i] * a + 0.8 * (1 - a);
    rgba[i + 1] = rgba[i + 1] * a + 0.5 * (1 - a);
    rgba[i + 2] = rgba[i + 2] * a + 0.5 * (1 - a);
  }
  return rgba;
}

/**
 * Peint des mèches de crins : chacune ondule d'un bloc, ses crins s'y resserrent vers la pointe et chacun ondule un peu
 * pour lui. clumps : [{ cy, half, n, len, conv, z, tone, id }] du fond vers le dessus ; o : { rng, band, wave, start(rng, e),
 * end(rng, e), thick }, e : place du crin dans sa mèche (0 milieu, 1 bord).
 */
function drawClumps(rgba, clumps, { rng, band, wave, start, end, thick }) {
  const W = HAIR_TEX.w;
  const mid = new Float64Array(W);
  const line = new Float64Array(W);
  for (const c of clumps) {
    const f1 = 0.5 + rng() * 0.9;
    const p1 = rng() * 6.283;
    const amp = wave * (0.5 + rng());
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      mid[x] = c.cy + amp * smooth(0.05, 0.5, u) * (Math.sin(u * 6.283 * f1 + p1) - Math.sin(p1)) * 0.6;
    }
    for (let k = 0; k < c.n; k++) {
      // (serrés au cœur de la mèche, du dessous vers le dessus : les derniers peints sont les plus clairs)
      const r = rng() * 2 - 1;
      const o = Math.sign(r) * Math.abs(r) ** 1.25;
      const e = Math.abs(o);
      const top = k / Math.max(1, c.n - 1);
      const conv = c.conv * (0.75 + 0.5 * rng());
      const f2 = 0.8 + rng() * 1.6;
      const p2 = rng() * 6.283;
      const a2 = 0.5 + rng() * 0.9;
      // (un crin sur neuf quitte sa mèche vers la pointe)
      const drift = rng() < 0.11 ? (rng() - 0.5) * c.half * 2.2 : 0;
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        const g = smooth(0.3, 1, u);
        line[x] = mid[x] + o * c.half * (1 - conv * g) + drift * g * u + a2 * smooth(0, 0.3, u) * Math.sin(u * 6.283 * f2 + p2);
      }
      drawStrand(rgba, band, {
        u0: start(rng, e), len: Math.min(1, c.len * end(rng, e)), hw: thick * (0.7 + 0.6 * rng()), line, mid, half: c.half,
        tone: Math.min(1, c.tone * (0.62 + 0.3 * top * (1 - 0.35 * e * e) + 0.2 * rng())), id: Math.min(1, Math.max(0, c.id + (rng() - 0.5) * 0.7)),
      });
    }
  }
}

/**
 * Pixels de la bande des cartes (flottants 0-1, RGBA). Une touffe pleine : un fond de crins sombres sur toute la largeur,
 * puis cinq à sept mèches fines qui se couchent dessus ; une rangée éparse : deux ou trois mèches fines et des crins seuls,
 * du jour entre eux.
 */
export function hairStrandPixels() {
  const { w: W, h: H, rows: ROWS, dense } = HAIR_TEX;
  const RH = H / ROWS;
  const rgba = new Float32Array(W * H * 4);
  const rng = mulberry(9157);
  // (chaque crin commence à sa place avant la racine pleine, et finit à la sienne ; plus court au bord de sa mèche)
  const start = (r, e) => HAIR_TEX.root * (0.05 + 0.9 * r()) * (0.8 + 0.2 * e);
  const end = (r, e) => (0.62 + 0.38 * Math.sqrt(r())) * (1 - 0.12 * e * e);
  for (let k = 0; k < ROWS; k++) {
    const y0 = k * RH;
    const band = [y0 + 1, y0 + RH - 2, 0]; // (1 px vide entre deux rangées : pas de mélange au filtrage)
    const full = k < dense;
    const half = RH / 2 - 2;
    const yc = y0 + RH / 2;
    const clumps = [];
    if (full) clumps.push({ cy: yc, half: half * 0.97, n: 95, len: 0.86, conv: 0.12, tone: 0.72, id: 0.5 });
    const nc = full ? 5 + Math.floor(rng() * 3) : 3;
    const mids = Array.from({ length: nc }, (_, c) => ((c + 0.5 + (rng() - 0.5) * 0.7) / nc) * 2 - 1);
    // (mêlées : une mèche se couche sur sa voisine, pas toutes dans le même sens)
    mids.sort((a, b) => Math.sin(a * 91.7) - Math.sin(b * 91.7));
    for (const m of mids) {
      const chw = full ? (half / nc) * (0.75 + 0.5 * rng()) : half * (0.1 + 0.08 * rng());
      clumps.push({ cy: yc + m * (half - chw), half: chw, n: full ? 17 : 12, len: (full ? 0.84 : 0.8) + 0.16 * rng() - 0.08 * Math.abs(m), conv: full ? 0.45 : 0.3, tone: 0.86 + 0.14 * rng(), id: rng() });
    }
    drawClumps(rgba, clumps, { rng, band, wave: full ? 2.6 : 4.5, start, end, thick: full ? 0.62 : 0.55 });
    // Crins seuls, par-dessus.
    const lone = Array.from({ length: full ? 7 : 16 }, () => ({ cy: yc + (rng() * 2 - 1) * half * 0.9, half: 1, n: 1, len: 1, conv: 0, tone: 1, id: rng() }));
    drawClumps(rgba, lone, { rng, band, wave: 6, start, end, thick: 0.5 });
  }
  return fillEmpty(rgba);
}

/**
 * Pixels de la bande de la masse (flottants 0-1, RGBA), la couche de crins du dessous : opaque de u = 0,09 à u = 0,78 (le cou
 * ne se voit jamais au travers), un peu plus sombre que les cartes, périodique en v. Ses deux bouts sont faits de crins qui
 * finissent chacun à sa place : en u < 0,09, le bord gauche de la crinière ; au-delà de 0,78, le bas de la nappe, le bout de
 * la queue et du toupet.
 */
export function hairMassPixels() {
  const W = HAIR_TEX.w;
  const { h: H, clumps: NC } = HAIR_MASS;
  const rgba = new Float32Array(W * H * 4);
  const rng = mulberry(7717);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const i = (y * W + x) * 4;
      rgba[i] = 0.6;
      rgba[i + 1] = 0.5;
      rgba[i + 2] = 0.5;
      rgba[i + 3] = smooth(0.06, 0.09, u) * (1 - smooth(0.74, 0.79, u));
    }
  }
  const step = H / NC;
  const clumps = [{ cy: 0, half: H / 2, n: 150, len: 1, conv: 0, tone: 0.8, id: 0.5 }];
  const order = Array.from({ length: NC }, (_, k) => k).sort((a, b) => Math.sin(a * 77.7) - Math.sin(b * 77.7));
  for (const k of order) clumps.push({ cy: (k + rng() * 0.6) * step, half: step * (0.5 + 0.4 * rng()), n: 24, len: 1, conv: 0.2, tone: 0.86 + 0.1 * rng(), id: rng() });
  drawClumps(rgba, clumps, {
    rng, band: [0, H - 1, H], wave: 2, thick: 0.62,
    start: (r) => 0.085 * r(), end: (r, e) => 0.81 + 0.19 * r() * (1 - 0.4 * e * e),
  });
  return fillEmpty(rgba);
}

/** Part des pixels dont l'alpha (× k) atteint le seuil. */
function coverage(rgba, k = 1, cut = HAIR_CUT) {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] * k >= cut) n++;
  return n / (rgba.length / 4);
}

/**
 * Niveaux réduits (mipmaps) de la bande de crins jusqu'à 1 × 1 : moyenne 2 × 2 (couleur pondérée par l'alpha),
 * puis l'alpha est multiplié par le facteur qui redonne la même part de pixels au-dessus du seuil qu'au niveau
 * plein (recherche par dichotomie). Renvoie [{ data: Float32Array, width, height, coverage }].
 */
export function hairMipLevels(rgba, W = HAIR_TEX.w, H = HAIR_TEX.h) {
  const levels = [{ data: rgba, width: W, height: H, coverage: coverage(rgba) }];
  const c0 = levels[0].coverage;
  let src = rgba;
  let w = W;
  let h = H;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const out = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let n = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const sx = Math.min(w - 1, x * 2 + dx);
            const sy = Math.min(h - 1, y * 2 + dy);
            const i = (sy * w + sx) * 4;
            const sa = src[i + 3] + 1e-4;
            r += src[i] * sa;
            g += src[i + 1] * sa;
            b += src[i + 2] * sa;
            a += sa;
            n++;
          }
        }
        const o = (y * nw + x) * 4;
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
        out[o + 3] = Math.max(0, a / n - 1e-4);
      }
    }
    // (dichotomie sur le facteur d'alpha : même couverture qu'au niveau plein)
    let lo = 1;
    let hi = 4;
    for (let it = 0; it < 14; it++) {
      const mid = (lo + hi) / 2;
      if (coverage(out, mid) < c0) lo = mid;
      else hi = mid;
    }
    const k = (lo + hi) / 2;
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(1, out[i] * k);
    levels.push({ data: out, width: nw, height: nh, coverage: coverage(out) });
    src = out;
    w = nw;
    h = nh;
  }
  return levels;
}

let hairTex = null;

/** Texture de crins droits (partagée par tous les chevaux, jamais libérée avec l'un d'eux). */
export function hairTexture() {
  if (hairTex) return hairTex;
  // (deux bandes réduites chacune de son côté — les pointes des cartes ne se mêlent pas à la masse au loin —,
  // puis l'une sur l'autre ; les deux derniers niveaux, plus bas qu'une bande, sont des moyennes)
  const cardL = hairMipLevels(hairStrandPixels());
  const massL = hairMipLevels(hairMassPixels(), HAIR_TEX.w, HAIR_MASS.h);
  const levels = [];
  for (let k = 0; k < cardL.length; k++) {
    const a = cardL[k];
    const b = massL[k];
    if (a.height + b.height === (HAIR_TEX.h + HAIR_MASS.h) >> k && a.width === b.width) {
      const data = new Float32Array(a.data.length + b.data.length);
      data.set(a.data);
      data.set(b.data, a.data.length);
      levels.push({ data, width: a.width, height: a.height + b.height });
    } else {
      const prev = levels[levels.length - 1];
      if (prev.width === 1 && prev.height === 1) break;
      const nw = Math.max(1, prev.width >> 1);
      const nh = Math.max(1, prev.height >> 1);
      const data = new Float32Array(nw * nh * 4);
      for (let y = 0; y < nh; y++) {
        for (let x = 0; x < nw; x++) {
          for (let c = 0; c < 4; c++) {
            let sum = 0;
            for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
              sum += prev.data[(Math.min(prev.height - 1, y * 2 + dy) * prev.width + Math.min(prev.width - 1, x * 2 + dx)) * 4 + c];
            }
            data[(y * nw + x) * 4 + c] = sum / 4;
          }
        }
      }
      levels.push({ data, width: nw, height: nh });
    }
  }
  const bytes = levels.map((l) => {
    // (tableau « bridé » : arrondi et borné à 0-255 par l'affectation)
    const d = new Uint8ClampedArray(l.data.length);
    for (let i = 0; i < d.length; i++) d[i] = l.data[i] * 255;
    return { data: new Uint8Array(d.buffer), width: l.width, height: l.height };
  });
  const tex = new THREE.DataTexture(bytes[0].data, bytes[0].width, bytes[0].height, THREE.RGBAFormat);
  tex.mipmaps = bytes;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace; // (données : ton, reflet, relief, couverture)
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = gfx.quality === 'high' ? 8 : 1;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  hairTex = tex;
  return tex;
}
