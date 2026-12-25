// Relief et brillance tirés d'une image déjà dans le jeu (aucune source à télécharger) : ce qui est plus sombre que son
// voisinage est un creux (joint, fente, nœud). Une seule image par matière : rouge et vert, la pente (convention OpenGL) ;
// bleu, la rugosité (0,5 : celle de la matière).
//   node reliefs.mjs <public/textures>
// Lues par src/game/models/facadeSurface.js (BUILDING_TEX : isPacked).
import { statSync } from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('usage : node reliefs.mjs <public/textures>');

const N = 512;
const WEBP = { quality: 84, effort: 6 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const at = (x, y) => ((y + N) % N) * N + ((x + N) % N); // (l'image se répète)
const make = (value) => Float32Array.from({ length: N * N }, (_, i) => value(i));

/** Moyenne glissante de rayon r le long d'un axe (step : un pas de côté, ou d'une ligne). */
function smear(from, r, isAcross) {
  const to = new Float32Array(N * N);
  const read = (i, j) => from[isAcross ? at(i, j) : at(j, i)];
  for (let j = 0; j < N; j++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += read(i, j);
    for (let i = 0; i < N; i++) {
      to[isAcross ? at(i, j) : at(j, i)] = sum / (2 * r + 1);
      sum += read(i + r + 1, j) - read(i - r, j);
    }
  }
  return to;
}

/** Flou de rayon r (deux passes sur chaque axe). */
const blur = (map, r) => [true, true, false, false].reduce((m, isAcross) => smear(m, r, isAcross), map);

/** La clarté d'une photo (1 en moyenne), et ses verts (0 à 1 : la mousse des joints). */
async function readPhoto(file) {
  const rgb = await sharp(path.join(folder, file)).resize(N, N, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const light = make((i) => (0.3 * rgb[i * 3] + 0.59 * rgb[i * 3 + 1] + 0.11 * rgb[i * 3 + 2]) / 255);
  const mean = light.reduce((sum, v) => sum + v, 0) / light.length;
  const moss = make((i) => clamp(((rgb[i * 3 + 1] - Math.max(rgb[i * 3], rgb[i * 3 + 2])) / 255) * 8));
  return { light: light.map((v) => v / mean), moss };
}

/** Écrit l'image : la pente du champ de hauteurs height, et rough. */
async function writeRelief(name, height, rough) {
  const out = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const slope = [(height[at(x - 1, y)] - height[at(x + 1, y)]) / 2, (height[at(x, y + 1)] - height[at(x, y - 1)]) / 2];
      const flat = 1 / Math.hypot(...slope, 1);
      slope.forEach((v, c) => { out[at(x, y) * 3 + c] = Math.round((v * flat * 0.5 + 0.5) * 255); });
      out[at(x, y) * 3 + 2] = Math.round(clamp(rough[at(x, y)]) * 255);
    }
  }
  const file = path.join(folder, `${name}.webp`);
  await sharp(out, { raw: { width: N, height: N, channels: 3 } }).webp(WEBP).toFile(file);
  console.log(name, `${Math.round(statSync(file).size / 1024)} Ko`);
}

/** Des pavés : bombés et polis au milieu, les joints creux et mats. */
async function cobbles() {
  const { light, moss } = await readPhoto('bld-cobble.webp');
  const stone = make((i) => clamp((light[i] - 0.55) * 3) * (1 - moss[i]));
  const [edge, dome, around] = [blur(stone, 2), blur(stone, 5), blur(light, 3)];
  const height = make((i) => edge[i] * 5 + dome[i] * 9 + (light[i] - around[i]) * 3);
  await writeRelief('bld-cobble-nr', height, make((i) => 0.92 - 0.62 * clamp(dome[i] * 1.25 - 0.2)));
}

/** Du bois peint : les gerces et les écailles creusées, le fil léger ; les creux sont mats. */
async function paintedWood() {
  const { light } = await readPhoto('bld-bois-peint.webp');
  const around = blur(light, 5);
  const board = smear(smear(light, 24, true), 3, false);
  const height = make((i) => (light[i] - around[i]) * 34 - Math.min(0.5, Math.max(0, around[i] - light[i])) * 60);
  await writeRelief('bld-bois-peint-nr', blur(height, 1), make((i) => 0.5 + Math.min(0.4, Math.max(0, around[i] - light[i]) * 1.4) - (board[i] - 1) * 0.75));
}

await cobbles();
await paintedWood();
