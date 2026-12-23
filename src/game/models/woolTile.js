// Boucles de laine des moutons (sheepCoat.js) : une petite image qui se répète, calculée une fois au premier mouton.
//
// La toison était dessinée par des cellules rondes et un relief tiré des dérivées d'écran : de près, des craquelures et
// des carrés de deux pixels. Ici, la toison est faite de mèches enroulées en colimaçon, posées les unes sur les autres ;
// l'image donne leur pente (R, G), leur hauteur (B) et l'ombre des creux entre elles (A). Une lecture d'image remplace
// deux fois vingt-sept cellules par pixel. Rien n'est téléchargé.

import * as THREE from 'three';

const SIZE = 512;
const LOCKS = 330;
const RADIUS = [21, 34]; // (pixels)
const SLOPE = 3.2;
const HOLLOW_BLUR = 7;

let shared = null;

/** Suite de hasards fixe (même toison partout). */
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Hauteur de la toison (0 à 1), bords raccordés. */
function woolHeight() {
  const h = new Float32Array(SIZE * SIZE);
  const rnd = seeded(4177);
  for (let q = 0; q < LOCKS; q++) {
    const cx = rnd() * SIZE;
    const cy = rnd() * SIZE;
    const r = RADIUS[0] + (RADIUS[1] - RADIUS[0]) * rnd();
    const level = 0.32 + 0.5 * rnd();
    const spin = rnd() < 0.5 ? -1 : 1;
    const phase = rnd() * Math.PI * 2;
    const stretch = 0.72 + 0.28 * rnd();
    const lean = rnd() * Math.PI;
    const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
    const R = Math.ceil(r / stretch);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = (dx * cl + dy * sl) * stretch;
        const y = -dx * sl + dy * cl;
        const rho = Math.hypot(x, y) / r;
        if (rho >= 1) continue;
        const turn = Math.atan2(y, x) * spin;
        // (deux brins enroulés : la mèche se lit comme une boucle, pas comme un caillou)
        const coil = 0.5 + 0.5 * Math.cos(turn * 2 + phase - rho * 9.5);
        const fibre = 0.5 + 0.5 * Math.cos(turn * 14 + rho * 26 + phase * 3);
        const dome = Math.sqrt(1 - rho * rho);
        const z = level * dome + 0.2 * coil * dome + 0.035 * fibre * dome;
        const k = ((Math.floor(cy) + dy + SIZE * 2) % SIZE) * SIZE + ((Math.floor(cx) + dx + SIZE * 2) % SIZE);
        if (z > h[k]) h[k] = z;
      }
    }
  }
  return h;
}

/** Moyenne glissante, bords raccordés. */
function blur(src, r) {
  let from = src;
  for (const [sx, sy] of [[1, 0], [0, 1]]) {
    const to = new Float32Array(from.length);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += from[((y + k * sy + SIZE) % SIZE) * SIZE + ((x + k * sx + SIZE) % SIZE)];
        to[y * SIZE + x] = s / (2 * r + 1);
      }
    }
    from = to;
  }
  return from;
}

/** Image des boucles de laine, partagée par tous les moutons : jamais libérée par disposeModel. */
export function woolTile() {
  if (shared) return shared;
  const h = blur(woolHeight(), 1);
  const around = blur(h, HOLLOW_BLUR);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const gx = -(at(x + 1, y) - at(x - 1, y)) * SLOPE;
      const gy = -(at(x, y + 1) - at(x, y - 1)) * SLOPE;
      const l = Math.hypot(gx, gy, 1);
      data[i * 4] = byte(gx / l * 0.5 + 0.5);
      data[i * 4 + 1] = byte(gy / l * 0.5 + 0.5);
      data[i * 4 + 2] = byte(h[i]);
      data[i * 4 + 3] = byte(1 - Math.max(0, around[i] - h[i]) * 3.2);
    }
  }
  shared = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  shared.userData.shared = true;
  return shared;
}
