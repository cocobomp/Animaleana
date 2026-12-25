// Les lignes de lumière au fond de l'eau (src/game/caustics.js), calculées sans aucune photo :
//   node tools/decor/caustiques.mjs [public/textures]
// Des vaguelettes (une somme de sinus à fréquences entières : l'image se répète sans couture) plient la lumière d'un
// soleil haut ; on compte les rayons là où ils touchent le fond. Le filet est ensuite adouci : net, il grésillait sur un
// écran de téléphone. Écrit caustiques-douces.webp (256 × 256, gris, environ 3 Ko). Le script a besoin d'ImageMagick.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const out = path.join(process.argv[2] ?? 'public/textures', 'caustiques-douces.webp');

const SIZE = 256;
const RAYS = 5; // (par pixel et par côté)
const WAVES = { count: 22, slowest: 2, spread: 5.5, falloff: 1.35 };
const DEPTH = 0.0042; // de combien une pente écarte un rayon (part de l'image)
const BRIGHTEST = 0.995; // (rang du point le plus clair gardé : quelques nœuds éblouissent)
const SOFT = { tone: 0.75, blur: 1.6, gamma: 1.7, quality: 60 };
const TAU = Math.PI * 2;

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** Les vaguelettes : fréquences entières, phase, hauteur (les plus longues sont les plus hautes). */
function makeWaves() {
  const all = Array.from({ length: WAVES.count }, () => {
    const angle = random() * TAU;
    const pitch = WAVES.slowest + random() * WAVES.spread;
    const [kx, ky] = [Math.round(Math.cos(angle) * pitch), Math.round(Math.sin(angle) * pitch)];
    return { kx, ky, phase: random() * TAU, height: 1 / Math.max(1, Math.hypot(kx, ky)) ** WAVES.falloff };
  });
  return all.filter((w) => w.kx || w.ky);
}

const wrap = (v) => ((v % 1) + 1) % 1;

/** Un rayon arrive entre quatre pixels : chacun en reçoit sa part. */
function land(map, x, y) {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  for (const [dx, dy, share] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    map[((y0 + dy) % SIZE) * SIZE + ((x0 + dx) % SIZE)] += share;
  }
}

/** Combien de rayons touchent chaque point du fond. */
function traceRays() {
  const waves = makeWaves();
  const map = new Float32Array(SIZE * SIZE);
  const side = SIZE * RAYS;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const [u, v] = [i / side, j / side];
      let [slopeX, slopeY] = [0, 0];
      for (const w of waves) {
        const slope = Math.cos(TAU * (w.kx * u + w.ky * v) + w.phase) * w.height * TAU;
        slopeX += slope * w.kx;
        slopeY += slope * w.ky;
      }
      land(map, wrap(u - slopeX * DEPTH) * SIZE, wrap(v - slopeY * DEPTH) * SIZE);
    }
  }
  return map;
}

/** Un flou gaussien qui fait le tour de l'image (elle se répète), un sens après l'autre. */
function blur(map, sigma) {
  const reach = Math.ceil(sigma * 3);
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const total = weights.reduce((a, b) => a + b, 0);
  const pass = (from, step) => from.map((_, at) => {
    const [x, y] = [at % SIZE, Math.floor(at / SIZE)];
    let sum = 0;
    weights.forEach((w, i) => {
      const d = i - reach + SIZE;
      sum += w * from[((y + d * step[1]) % SIZE) * SIZE + ((x + d * step[0]) % SIZE)];
    });
    return sum / total;
  });
  return pass(pass(map, [1, 0]), [0, 1]);
}

/** De la carte des rayons à l'image : tons, flou, puis étirée de 0 à 1. */
function soften(map) {
  const top = [...map].sort((a, b) => a - b)[Math.floor(map.length * BRIGHTEST)];
  const soft = blur(map.map((v) => Math.min(1, v / top) ** SOFT.tone), SOFT.blur);
  const [least, most] = [Math.min(...soft), Math.max(...soft)];
  return soft.map((v) => ((v - least) / (most - least)) ** (1 / SOFT.gamma));
}

const image = soften(traceRays());
const mean = image.reduce((a, b) => a + b, 0) / image.length;
execFileSync('magick', ['-size', `${SIZE}x${SIZE}`, '-depth', '8', 'gray:-', '-quality', `${SOFT.quality}`, out], { input: Buffer.from(Uint8Array.from(image, (v) => Math.round(v * 255))) });
console.log(`${out} : clarté moyenne ${mean.toFixed(3)}`);
