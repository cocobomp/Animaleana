// Silhouettes des arbres lointains (farHills.js), peintes par le code en gris clair (la teinte vient de l'arbre) :
// un sapin, un feuillu en feuilles, un feuillu nu et sa brume de rameaux. Vues de 300 m : la masse compte, pas la feuille.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const SIZE = 128;
const textures = new Map();

function paintFir(ctx, rng) {
  const ROWS = 17;
  for (let i = 0; i < ROWS; i++) {
    const t = i / (ROWS - 1);
    const y = SIZE * (0.97 - t * 0.93);
    const half = SIZE * 0.36 * (1 - t) ** 0.9 * (0.78 + rng() * 0.4) + 1.5;
    for (let k = 0; k < 16; k++) {
      const x = SIZE / 2 + (rng() * 2 - 1) * half;
      const v = 70 + rng() * 80 + t * 60 + (x > SIZE / 2 ? 22 : 0);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.ellipse(x, y + Math.abs(x - SIZE / 2) * 0.35, 6.5 - t * 3.5, 4.2 - t * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintLeafy(ctx, rng) {
  ctx.fillStyle = 'rgb(70,64,58)';
  ctx.fillRect(SIZE * 0.47, SIZE * 0.6, SIZE * 0.06, SIZE * 0.4);
  // (des bouquets irréguliers, chacun clair dessus et sombre dessous, peints de l'arrière vers l'avant)
  const BUNCHES = 15;
  for (let b = 0; b < BUNCHES; b++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.29;
    const bx = 0.5 + Math.cos(a) * r;
    const by = 0.4 + Math.sin(a) * r * 1.05;
    const size = 0.09 + rng() * 0.075;
    for (let k = 0; k < 85; k++) {
      const t = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * size * (0.8 + rng() * 0.45);
      const y = Math.sin(t) * d;
      const v = 105 - (y / size) * 48 + (0.45 - by) * 90 + rng() * 45;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.ellipse(SIZE * (bx + Math.cos(t) * d), SIZE * (by + y), 1.2 + rng() * 1.8, 0.9 + rng() * 1.2, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintBare(ctx, rng) {
  ctx.lineCap = 'round';
  const grow = (x, y, a, len, w) => {
    const x1 = x + Math.cos(a) * len;
    const y1 = y + Math.sin(a) * len;
    const v = 105 + (5 - w) * 22 + rng() * 20;
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    if (len < 7) return;
    const n = w > 3 ? 4 : 2 + Math.round(rng());
    for (let k = 0; k < n; k++) grow(x1, y1, a + (k / (n - 1) - 0.5) * 1.25 + (rng() - 0.5) * 0.4, len * (0.62 + rng() * 0.16), Math.max(1.2, w * 0.6));
  };
  grow(SIZE / 2, SIZE, -Math.PI / 2, SIZE * 0.26, 5);
}

const PAINT = { fir: paintFir, leafy: paintLeafy, bare: paintBare };

/** Texture partagée d'une silhouette (kind : 'fir', 'leafy' ou 'bare'). */
export function farTreeTexture(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  PAINT[kind](canvas.getContext('2d'), mulberry32(kind.length * 17 + 3));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  textures.set(kind, tex);
  return tex;
}
