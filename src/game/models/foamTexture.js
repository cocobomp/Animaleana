// L'écume de la mer (sea.js) : une dentelle de bulles, tirée une fois en code. R la dentelle (1 sur les fils, 0 dans les
// trous), G un bruit doux, B de fines bulles. La tuile se répète sans couture.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const SIZE = 128;
const CELLS = 7;
const FINE = 19;
const THREAD = 0.42; // (épaisseur des fils, en part de cellule)

/** Distances aux deux points les plus proches d'une grille n × n de points au hasard, qui se répète. */
function cellular(n, seed) {
  const rng = mulberry32(seed);
  const pts = Array.from({ length: n * n }, () => [rng(), rng()]);
  return (u, v) => {
    const [cx, cy] = [Math.floor(u * n), Math.floor(v * n)];
    let [near, next] = [9, 9];
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const p = pts[((cy + j + n) % n) * n + ((cx + i + n) % n)];
        const d = Math.hypot(cx + i + p[0] - u * n, cy + j + p[1] - v * n);
        if (d < near) [near, next] = [d, near];
        else if (d < next) next = d;
      }
    }
    return [near, next];
  };
}

let foam = null;

/** La tuile d'écume (partagée : jamais libérée avec un lieu). */
export function foamTexture() {
  if (foam) return foam;
  const [wide, fine] = [cellular(CELLS, 11), cellular(FINE, 23)];
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [u, v] = [x / SIZE, y / SIZE];
      // (des fils tordus : la grille est lue de travers)
      const wu = (u + 0.035 * Math.sin(v * Math.PI * 4) + 1) % 1;
      const wv = (v + 0.035 * Math.sin(u * Math.PI * 6) + 1) % 1;
      const [a, b] = wide(wu, wv);
      const [c, d] = fine(wu, wv);
      const thread = Math.max(0, 1 - (b - a) / THREAD);
      const lace = Math.min(1, thread * 0.8 + Math.max(0, 1 - (d - c) / 0.5) * 0.35);
      data.set([lace * 255, Math.min(1, a) * 255, Math.max(0, 1 - c * 1.3) * 255, 255], (y * SIZE + x) * 4);
    }
  }
  foam = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  foam.wrapS = THREE.RepeatWrapping;
  foam.wrapT = THREE.RepeatWrapping;
  foam.minFilter = THREE.LinearMipmapLinearFilter;
  foam.magFilter = THREE.LinearFilter;
  foam.generateMipmaps = true;
  foam.userData.shared = true;
  foam.needsUpdate = true;
  return foam;
}
