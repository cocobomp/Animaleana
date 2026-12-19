// Feuillages peints par le code : un rameau de feuillu (des dizaines de petites feuilles ovales le long de brindilles)
// et une palme de sapin (nervure, rameaux, aiguilles). En gris clair : la teinte vient de l'arbre et de la saison.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const SIZE = 512;
const textures = new Map();

/** Une feuille ovale en (x, y), tournée de a, longue de l, de clarté v (0 à 255), avec sa nervure. */
function leaf(ctx, { x, y, a, l, v }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = `rgb(${v * 0.97},${v},${v * 0.86})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(l * 0.45, -l * 0.36, l, 0);
  ctx.quadraticCurveTo(l * 0.45, l * 0.36, 0, 0);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,235,0.22)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(l * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

/** Grappe de feuillu : des brindilles qui partent du centre, couvertes de petites feuilles, trouées vers le bord. */
function paintBroad(ctx, rng) {
  const c = SIZE / 2;
  const TWIGS = 17;
  for (let pass = 0; pass < 2; pass++) {
    for (let b = 0; b < TWIGS; b++) {
      const a = (b / TWIGS) * Math.PI * 2 + rng() * 0.5 + pass * 0.2;
      const reach = SIZE * (0.3 + rng() * 0.17) * (pass ? 0.78 : 1);
      ctx.strokeStyle = 'rgb(92,80,66)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + Math.cos(a) * reach, c + Math.sin(a) * reach);
      ctx.stroke();
      for (let d = 14; d < reach; d += 8) {
        const side = rng() < 0.5 ? -1 : 1;
        // (dessous : des feuilles à l'ombre ; dessus : plus claires)
        const v = (pass ? 168 : 112) + rng() * 78;
        leaf(ctx, {
          x: c + Math.cos(a) * d + (rng() - 0.5) * 26, y: c + Math.sin(a) * d + (rng() - 0.5) * 26,
          a: a + side * (0.5 + rng() * 0.9), l: 22 + rng() * 17, v,
        });
      }
    }
  }
}

/** Palme de sapin : le pied en bas au milieu, la pointe en haut ; des rameaux en arête, des aiguilles serrées. */
function paintFir(ctx, rng) {
  const c = SIZE / 2;
  ctx.strokeStyle = 'rgb(96,82,66)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(c, SIZE);
  ctx.lineTo(c, 24);
  ctx.stroke();
  const needles = (x0, y0, x1, y1, len) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 2.6;
    const dir = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const v = 105 + rng() * 85 + t * 55;
      ctx.strokeStyle = `rgb(${v * 0.92},${v},${v * 0.9})`;
      ctx.lineWidth = 2.6;
      for (const s of [-1, 1]) {
        const a = dir + s * (0.55 + rng() * 0.45);
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    }
  };
  const ROWS = 15;
  for (let i = 0; i < ROWS; i++) {
    const t = i / ROWS;
    const y = SIZE * (0.97 - t * 0.88);
    const w = SIZE * 0.45 * (1 - t * 0.82) * (0.8 + rng() * 0.25) * Math.min(1, 0.55 + t * 3);
    for (const s of [-1, 1]) needles(c, y, c + s * w, y - w * 0.62, 17);
  }
  needles(c, SIZE, c, 10, 17);
}

const PAINT = { broad: paintBroad, fir: paintFir };

/** Texture partagée d'un feuillage (kind : 'broad' ou 'fir'). */
export function foliageTexture(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);
  PAINT[kind](ctx, mulberry32(kind.length * 31 + 5));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  textures.set(kind, tex);
  return tex;
}
