// Bruit 3D qui se répète, pour la robe vue de loin (farCoat.js) : une texture de 32³ texels (175 Ko avec ses mipmaps),
// calculée au premier animal. Rouge : touffes ; vert : plages (deux échelles) ; bleu : grappes de laine, bombées, un creux
// entre elles ; alpha : brins, deux fois plus fins. Chaque canal est étalé (autant de clair que de foncé, de 0 à 1).

import * as THREE from 'three';

export const FAR_NOISE_SIZE = 32;
const MASK = 255;

const smooth = (t) => t * t * (3 - 2 * t);

/** Hasard fixe (0 à 1), une suite par graine. */
function randomFrom(seed) {
  let a = seed * 0x9e3779b1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Étire de cells à size valeurs l'axe de pas stride d'un volume (dims : ses trois côtés), en lissant et en bouclant. */
function stretch(values, { dims, axis, size }) {
  const cells = dims[axis];
  const out = dims.map((n, k) => (k === axis ? size : n));
  const result = new Float32Array(out[0] * out[1] * out[2]);
  const at = [0, 0, 0];
  for (let i = 0; i < result.length; i++) {
    at[0] = i % out[0];
    at[1] = Math.floor(i / out[0]) % out[1];
    at[2] = Math.floor(i / out[0] / out[1]);
    const u = (at[axis] * cells) / size;
    const low = Math.floor(u);
    const read = (c) => {
      at[axis] = c % cells;
      return values[(at[2] * dims[1] + at[1]) * dims[0] + at[0]];
    };
    const a = read(low);
    result[i] = a + (read(low + 1) - a) * smooth(u - low);
  }
  return { values: result, dims: out };
}

/** Bruit de valeurs lissé, de cells cellules par période : Float32Array(size³). */
export function tileNoise(cells, seed, size = FAR_NOISE_SIZE) {
  const random = randomFrom(seed);
  let v = { values: Float32Array.from({ length: cells ** 3 }, random), dims: [cells, cells, cells] };
  for (const axis of [0, 1, 2]) v = stretch(v.values, { dims: v.dims, axis, size });
  return v.values;
}

/** Grappes : une bosse par cellule (1 en son centre, tiré au hasard), un creux là où deux bosses se touchent. */
export function tileClumps(cells, seed, size = FAR_NOISE_SIZE) {
  const random = randomFrom(seed);
  const centre = Float32Array.from({ length: cells ** 3 * 3 }, () => 0.15 + 0.7 * random());
  const near = [-1, 0, 1];
  const wrap = (i) => (i + cells) % cells;
  return Float32Array.from({ length: size ** 3 }, (_, i) => {
    const p = [i % size, Math.floor(i / size) % size, Math.floor(i / size / size)].map((v) => (v * cells) / size);
    const cell = p.map(Math.floor);
    let best = 9;
    for (const c of near) {
      for (const b of near) {
        for (const a of near) {
          const o = ((wrap(cell[2] + c) * cells + wrap(cell[1] + b)) * cells + wrap(cell[0] + a)) * 3;
          const x = cell[0] + a + centre[o] - p[0];
          const y = cell[1] + b + centre[o + 1] - p[1];
          const z = cell[2] + c + centre[o + 2] - p[2];
          best = Math.min(best, x * x + y * y + z * z);
        }
      }
    }
    return 1 - best;
  });
}

/** Étale des valeurs : chacune devient son rang, de 0 à 1. */
function spread(values) {
  const order = Float32Array.from(values).sort();
  const last = order.length - 1;
  return values.map((v) => {
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (order[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo / last;
  });
}

const blend = (a, b, k) => a.map((v, i) => v * k + b[i] * (1 - k));

/** Texels (RGBA, octets) de la texture. */
export function farNoiseData() {
  const channels = [
    blend(tileNoise(8, 1), tileNoise(16, 2), 0.75),
    blend(tileNoise(4, 3), tileNoise(8, 4), 0.6),
    tileClumps(6, 5),
    tileNoise(16, 6),
  ];
  const data = new Uint8Array(FAR_NOISE_SIZE ** 3 * 4);
  channels.forEach((values, k) => spread(values).forEach((v, i) => { data[i * 4 + k] = Math.round(v * MASK); }));
  return data;
}

let texture = null;

/** La texture, partagée par tous les animaux. */
export function farNoiseTexture() {
  if (texture) return texture;
  texture = new THREE.Data3DTexture(farNoiseData(), FAR_NOISE_SIZE, FAR_NOISE_SIZE, FAR_NOISE_SIZE);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.name = 'far_noise';
  texture.userData.shared = true;
  texture.needsUpdate = true;
  return texture;
}
