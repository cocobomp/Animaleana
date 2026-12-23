// Sols de la cour et du sable de la ferme, à partir de matières Poly Haven (CC0) en 1K-JPG :
//   node sols.mjs <dossier des sources> <public/textures>
// Un sous-dossier par matière (park_sand/, sandy_gravel/, dirt/, stadium_limestone_gravel_floor/, bark_brown_01/), avec
// diff.jpg, nor.jpg (OpenGL), disp.jpg et ao.jpg. Voir LISEZMOI.md.
// - Sable de carrière : le relief piétiné de Park Sand, où l'on imprime des sabots (fers en U, bourrelet autour),
//   et le grain de Sandy Gravel. Couleur = clarté seule (la teinte vient du jeu), creux déjà assombris : le relief se
//   lit aussi en qualité basse. Alpha = hauteur.
// - Cour : terre battue (Dirt) et gravier fin (Stadium Limestone Gravel Floor), couleur × AO, alpha = hauteur.
// - Écorce des arbres (Bark Brown 01) : clarté et relief dans une même image.
// - Reliefs par paires (RG et BA) : ground-normal-a garde l'herbe et ground-normal-b la neige des images en place.
import fs from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node sols.mjs <sources> <sortie>');

const SAND = 1024; // px pour SAND_M mètres
const SAND_M = 4;
const HOOVES = 170; // empreintes par carreau
const HOOF_R = 0.062; // rayon d'un sabot (m)

const load = async (id, kind, size, channels) => {
  let img = sharp(path.join(src, id, `${kind}.jpg`)).resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha();
  if (channels === 1) img = img.toColourspace('b-w');
  return img.raw().toBuffer();
};
const wrap = (i, n) => ((i % n) + n) % n;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function randomizer(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Flou d'un champ qui se répète (boîte, trois passes). */
function blur(field, n, r) {
  let a = field;
  for (let pass = 0; pass < 3; pass++) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const b = new Float32Array(n * n);
      for (let v = 0; v < n; v++) {
        let sum = 0;
        const at = (u) => (dx ? a[v * n + wrap(u, n)] : a[wrap(u, n) * n + v]);
        for (let u = -r; u <= r; u++) sum += at(u);
        for (let u = 0; u < n; u++) {
          b[dy ? u * n + v : v * n + u] = sum / (2 * r + 1);
          sum += at(u + r + 1) - at(u - r);
        }
      }
      a = b;
    }
  }
  return a;
}

/**
 * Imprime un sabot en (x, y) (m), tourné de a : la pince s'enfonce plus que les talons, le bord s'éboule (contour
 * irrégulier, wobble) et un bourrelet de sable se lève devant. fresh (0 à 1) : trace nette, avec la marque du fer.
 */
function stampHoof(h, n, { x, y, a, depth, fresh, wobble }) {
  const px = n / SAND_M;
  const reach = Math.ceil(HOOF_R * 2.3 * px);
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  const soft = 0.5 - 0.3 * fresh;
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const u = (i * ca + j * sa) / px / HOOF_R;
      const v = (-i * sa + j * ca) / px / (HOOF_R * 1.15);
      const t = Math.atan2(v, u);
      const d = Math.hypot(u, v) * (1 + 0.08 * Math.sin(t * 2 + wobble) + 0.045 * Math.sin(t * 3 + wobble * 3.1) + 0.015 * Math.sin(t * 7 + wobble * 7));
      // (v < 0 : la pince ; v > 0,5 : les talons, moins creusés)
      const inHoof = 1 - smooth(1 - soft, 1 + soft * 0.6, d);
      const deep = 1 - 0.55 * smooth(-0.4, 1, v);
      const shoe = smooth(0.5, 0.72, d) * inHoof * (1 - smooth(0.3, 0.8, v)) * fresh;
      const rim = Math.exp(-(((d - 1.3) / 0.26) ** 2)) * (0.35 + 0.65 * smooth(0.5, -1, v));
      const k = wrap(Math.round(y * px) + j, n) * n + wrap(Math.round(x * px) + i, n);
      h[k] = h[k] * (1 - inHoof * 0.7) - depth * (inHoof * 0.8 * deep + shoe * 0.25) + rim * depth * 0.4;
    }
  }
}

/** Pentes (normale OpenGL) d'une hauteur en mètres. */
function slopes(h, n, meters) {
  const step = (2 * meters) / n;
  const nx = new Float32Array(n * n);
  const ny = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const gx = (h[j * n + wrap(i + 1, n)] - h[j * n + wrap(i - 1, n)]) / step;
      const gy = (h[wrap(j + 1, n) * n + i] - h[wrap(j - 1, n) * n + i]) / step;
      const l = Math.hypot(gx, gy, 1);
      nx[k] = -gx / l;
      ny[k] = -gy / l;
    }
  }
  return { nx, ny };
}

async function arenaSand() {
  const n = SAND;
  const half = n / 2;
  const disp = await load('park_sand', 'disp', half, 1);
  const grain = await load('sandy_gravel', 'diff', half, 1);
  let h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) h[j * n + i] = (disp[(j % half) * half + (i % half)] / 255) * 0.05;
  }
  h = blur(h, n, 1); // (la hauteur n'a que 256 paliers : sans marches)
  const low = blur(h, n, 60);
  h = h.map((v, k) => v - low[k]);
  // (le carreau de 2 m répété deux fois : des zones plus lisses, différentes, cassent la copie)
  const rng = randomizer(7);
  const calm = new Float32Array(n * n).map(() => 0);
  for (let k = 0; k < 14; k++) calm[Math.floor(rng() * n * n)] = 1;
  const soft = blur(calm, n, 50);
  const top = soft.reduce((m, v) => Math.max(m, v), 0);
  h = h.map((v, k) => v * (1 - 0.75 * smooth(0.1, 0.7, soft[k] / top)));
  // Pas de chevaux : des lignes de quatre à six empreintes, chacune un peu à côté.
  for (let k = 0; k < HOOVES;) {
    let x = rng() * SAND_M;
    let y = rng() * SAND_M;
    const a = rng() * Math.PI * 2;
    const steps = 4 + Math.floor(rng() * 3);
    for (let s = 0; s < steps; s++, k++) {
      const side = (s % 2 ? 1 : -1) * 0.11;
      stampHoof(h, n, { x: x + Math.cos(a) * side, y: y + Math.sin(a) * side, a: a + (rng() - 0.5) * 0.5, depth: 0.01 + rng() * 0.014, fresh: k > HOOVES * 0.8 ? 0.8 : rng() * 0.35, wobble: rng() * 6.3 });
      x += Math.sin(a) * 0.42 + (rng() - 0.5) * 0.08;
      y += -Math.cos(a) * 0.42 + (rng() - 0.5) * 0.08;
    }
  }
  const { nx, ny } = slopes(blur(h, n, 1), n, SAND_M);
  const wide = blur(h, n, 14);
  const near = blur(h, n, 4);
  const rgba = Buffer.alloc(n * n * 4);
  const nrm = Buffer.alloc(n * n * 3);
  let mean = 0;
  for (let k = 0; k < n * n; k++) {
    const g = grain[(Math.floor(k / n) % half) * half + (k % half)] / 255;
    // Creux plus sombres (humides, à l'ombre), bourrelets plus clairs.
    const hollow = clamp((h[k] - wide[k]) * 20 + (h[k] - near[k]) * 26, -0.38, 0.12);
    const l = clamp(0.62 * (1 + hollow) * (1 + (g - 0.68) * 1.3) * (0.93 + 0.14 * rng()), 0, 1);
    mean += ((l + 0.055) / 1.055) ** 2.4;
    rgba.fill(Math.round(l * 255), k * 4, k * 4 + 3);
    rgba[k * 4 + 3] = Math.round(clamp(0.5 + h[k] * 14, 0, 1) * 255);
    nrm[k * 3] = Math.round((nx[k] * 0.5 + 0.5) * 255);
    nrm[k * 3 + 1] = Math.round((ny[k] * 0.5 + 0.5) * 255);
    nrm[k * 3 + 2] = 255;
  }
  await sharp(rgba, { raw: { width: n, height: n, channels: 4 } }).webp({ quality: 74, alphaQuality: 88, effort: 6 }).toFile(path.join(out, 'sand-arena.webp'));
  await sharp(nrm, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 74, effort: 6, smartSubsample: true }).toFile(path.join(out, 'sand-arena-n.webp'));
  console.log('sand-arena, moyenne linéaire', (mean / (n * n)).toFixed(4));
}

/** Couleur × AO, contraste (autour de la moyenne) et hauteur étirée dans l'alpha. */
async function ground(id, name, { size = 1024, aoK = 0.8, contrast = 1, quality = 72 } = {}) {
  const rgb = await load(id, 'diff', size, 3);
  const ao = await load(id, 'ao', size, 1);
  const h = await load(id, 'disp', size, 1);
  const n = size * size;
  const sorted = Uint8Array.from(h).sort();
  const [lo, hi] = [sorted[Math.floor(n * 0.02)], sorted[Math.floor(n * 0.98)]];
  const avg = [0, 1, 2].map((c) => { let s = 0; for (let i = 0; i < n; i++) s += rgb[i * 3 + c]; return s / n; });
  const buf = Buffer.alloc(n * 4);
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const k = 1 - aoK * (1 - ao[i] / 255);
    for (let c = 0; c < 3; c++) {
      const v = clamp((avg[c] + (rgb[i * 3 + c] - avg[c]) * contrast) * k, 0, 255);
      buf[i * 4 + c] = Math.round(v);
      mean[c] += ((v / 255 + 0.055) / 1.055) ** 2.4;
    }
    buf[i * 4 + 3] = Math.round(clamp((h[i] - lo) / (hi - lo), 0, 1) * 255);
  }
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } }).webp({ quality, alphaQuality: 60, effort: 6, exact: true }).toFile(path.join(out, `${name}.webp`));
  console.log(name, 'moyenne linéaire', mean.map((v) => (v / n).toFixed(4)).join(', '));
}

/** Remplace une des deux cartes d'une paire de reliefs : first (RG) ou second (BA). */
async function swapNormal(name, id, isFirst, size = 512) {
  const file = path.join(out, `${name}.webp`);
  const pair = await sharp(fs.readFileSync(file)).resize(size, size).ensureAlpha().raw().toBuffer();
  const nor = await load(id, 'nor', size, 3);
  const at = isFirst ? 0 : 2;
  for (let i = 0; i < size * size; i++) {
    pair[i * 4 + at] = nor[i * 3];
    pair[i * 4 + at + 1] = nor[i * 3 + 1];
  }
  await sharp(pair, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 78, alphaQuality: 80, effort: 6, exact: true }).toFile(file);
  console.log(name, id);
}

/** Écorce : clarté sans ses grandes taches (R, moyenne 0,5) et pentes de son relief (G, B), dans une seule image. */
async function bark(id, name, size = 512) {
  const n = size * size;
  const luma = Float32Array.from(await load(id, 'diff', size, 1), (v) => v / 255);
  const ao = await load(id, 'ao', size, 1);
  const nor = await load(id, 'nor', size, 3);
  const wide = blur(luma, size, 40);
  const buf = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    buf[i * 3] = Math.round(clamp((luma[i] / wide[i]) * 0.5 * (0.4 + 0.6 * (ao[i] / 255)) * 1.12, 0, 1) * 255);
    buf[i * 3 + 1] = nor[i * 3];
    buf[i * 3 + 2] = nor[i * 3 + 1];
  }
  await sharp(buf, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(path.join(out, `${name}.webp`));
  console.log(name);
}

await arenaSand();
await bark('bark_brown_01', 'bark-lnr');
await ground('dirt', 'ground-path', { contrast: 1.25 });
await ground('stadium_limestone_gravel_floor', 'ground-gravel', { contrast: 1.35 });
await swapNormal('ground-normal-a', 'dirt', false);
await swapNormal('ground-normal-b', 'stadium_limestone_gravel_floor', true);
