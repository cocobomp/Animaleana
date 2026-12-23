// Les tapis tissés du western : cinq dessins originaux, posés case par case comme sur un métier (64 × 64 cases), puis
// peints avec leurs fils (256 pixels : une seule image par dessin, faite la première fois qu'on le voit). Les trois
// couleurs viennent du catalogue (src/sim/westernGear.js). Dans l'image : x du bord du tapis (0) à l'échine, y de
// l'arrière à l'avant ; le tapis entier est l'image et son reflet (WovenRepeat).

import * as THREE from 'three';

import { COLORS, SECOND_COLORS, THIRD_COLORS } from '../../sim/gear.js';
import { cachedMat, canvasTex } from './tackModels.js';

const N = 64;
const PX = 4;
const near = (v, step) => Math.abs((((v % step) + step) % step) - Math.floor(step / 2));

/** Losanges à degrés emboîtés, le long du bord, entre des rayures. */
function sunset(x, y) {
  if (x < 3) return 2;
  if (x < 5) return 1;
  const d = Math.floor((Math.abs(x - 19) + near(y, 21)) / 2) * 2;
  if (x < 33) return d < 4 ? 2 : d < 8 ? 1 : d < 10 ? 0 : d < 12 ? 2 : 0;
  if (x < 35 || (x > 38 && x < 40)) return 1;
  if (x < 39) return 2;
  const e = Math.abs(x - 50) + near(y + 10, 21);
  return e < 3 ? 1 : e < 6 ? 2 : 0;
}

/** Petits sapins en rang, et des chevrons vers l'échine. */
function forest(x, y) {
  if (x < 4) return x % 4 < 2 ? 1 : 2;
  if (x < 32) {
    const w = near(y, 16);
    const h = x - 7;
    if (h < 0 || h > 21) return 0;
    if (h < 4) return w < 1 ? 2 : 0;
    const tier = (h - 4) % 6;
    return w <= Math.max(0, 6 - tier - Math.floor((h - 4) / 6)) ? 1 : 0;
  }
  const c = (x + near(y, 16)) % 12;
  return c < 2 ? 2 : c < 4 ? 1 : 0;
}

/** Étoiles à huit branches, et des étoiles filantes d'un point. */
function night(x, y) {
  if (x < 3) return 1;
  if (x < 5) return 2;
  const star = (cx, dy, r) => {
    const a = Math.abs(x - cx);
    const [hi, lo] = a > dy ? [a, dy] : [dy, a];
    if (hi > r) return false;
    return lo <= Math.max(0, Math.floor((r - hi) / 3)) || (hi - lo < 2 && hi < r * 0.68);
  };
  if (star(20, near(y, 32), 11)) return near(y, 32) + Math.abs(x - 20) < 3 ? 1 : 2;
  if (star(20, near(y + 16, 32), 6)) return 1;
  if (star(45, near(y + 16, 32), 9)) return 2;
  if (star(45, near(y, 32), 5)) return 1;
  return (x * 7 + y * 11) % 61 === 0 ? 2 : 0;
}

/** Zigzags de trois couleurs, comme des dunes, et des petites croix. */
function desert(x, y) {
  const z = x - Math.floor(near(y, 16) * 1.2);
  if (x < 3) return 2;
  if (z < 8) return 0;
  if (z < 11) return 1;
  if (z < 14) return 2;
  if (z < 16) return 0;
  if (z < 18) return 1;
  const cx = Math.abs(x - 42);
  const cy = near(y + 8, 16);
  if ((cx < 1 && cy < 5) || (cy < 1 && cx < 5)) return 2;
  return x > 56 && x < 59 ? 1 : 0;
}

const HEART = ['011000110', '111101111', '111111111', '111111111', '011111110', '001111100', '000111000', '000010000'];
/** Rangs de cœurs entre des rayures fines. */
function berry(x, y) {
  if (x < 2 || (x > 27 && x < 30) || (x > 52 && x < 55)) return 1;
  if ((x > 3 && x < 5) || x === 26 || x === 31) return 2;
  const row = (x0, shift) => {
    const line = 7 - Math.floor((x - x0) / 2);
    const col = Math.floor(((y + shift) % 21) / 2);
    return line >= 0 && line < 8 && HEART[line][col] === '1';
  };
  if (x >= 8 && x < 24 && row(8, 0)) return 2;
  if (x >= 34 && x < 50 && row(34, 10)) return 1;
  return 0;
}

const DESIGN = { wovenSunset: sunset, wovenForest: forest, wovenNight: night, wovenDesert: desert, wovenBerry: berry };

/** Couleur d'une case du dessin : 0 le fond, 1 et 2 les motifs. */
export const wovenCell = (key, x, y) => DESIGN[key](x, y);

/** Les trois couleurs d'un dessin (hex). */
export const wovenColors = (key) => [COLORS[key], SECOND_COLORS[key], THIRD_COLORS[key]];

/** Peint les fils : chaque case est une bouclette de laine, un rang sur deux décalé. */
function paint(ctx, key) {
  const n = N * PX;
  const img = ctx.createImageData?.(n, n);
  if (!img?.data) return; // (toile factice des tests)
  const rgb = wovenColors(key).map((hex) => [hex >> 16, (hex >> 8) & 255, hex & 255]);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [cx, cy] = [Math.floor(x / PX), Math.floor(y / PX)];
      const c = rgb[wovenCell(key, cx, cy)];
      const lock = Math.sin((Math.PI * ((y + (cx % 2) * (PX / 2)) % PX + 0.5)) / PX);
      const rib = Math.sin((Math.PI * ((x % PX) + 0.5)) / PX);
      const k = 0.66 + 0.24 * lock + 0.12 * rib + (((x * 31 + y * 17) % 7) - 3) * 0.012;
      const i = (y * n + x) * 4;
      for (let j = 0; j < 3; j++) img.data[i + j] = Math.min(255, c[j] * k * 1.12);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * La laine tissée d'un dessin. repeat : combien de fois l'image sur les UV [u, v] ([2, 1] : le tapis porté, l'image et
 * son reflet de part et d'autre de l'échine).
 */
export const wovenMat = (key, repeat = [2, 1]) => cachedMat(`woven:${key}:${repeat}`, () => {
  const src = canvasTex(`woven:${key}`, N * PX, (ctx) => paint(ctx, key));
  src.colorSpace = THREE.SRGBColorSpace;
  const map = src.clone();
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.MirroredRepeatWrapping;
  map.repeat.set(...repeat);
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.96, bumpMap: map, bumpScale: 1.8, side: THREE.DoubleSide });
});
