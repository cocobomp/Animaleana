// Matières des bâtiments calculées (aucune photo) : ardoises et tuiles plates posées une à une, bois peint usé, et la
// patine (nuances, coulures, mousse) commune à tous les murs et à tous les toits.
//   node batiments.mjs <public/textures>
// Chaque image se répète sans couture. Couleurs : les ombres des joints sont déjà dedans (qualité basse : pas de relief).
// Il affiche la couleur moyenne (linéaire) de chacune, à recopier dans BUILDING_TEX (src/game/textureAssets.js).
import path from 'node:path';

import sharp from 'sharp';

const [out] = process.argv.slice(2);
if (!out) throw new Error('usage : node batiments.mjs <sortie>');

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wrap = (i, n) => ((i % n) + n) % n;
const hash = (a, b = 0, c = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Bruit doux qui se répète tous les (nx, ny) carreaux ; u, v : 0 à 1 sur l'image. */
function noise(u, v, nx, ny, seed) {
  const [x, y] = [u * nx, v * ny];
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const [xf, yf] = [x - xi, y - yi];
  const [sx, sy] = [xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)];
  const at = (i, j) => hash(wrap(i, nx), wrap(j, ny), seed);
  return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
}

/** Le même, sur plusieurs échelles (moyenne 0,5). */
function fbm(u, v, nx, ny, seed, octaves = 4) {
  let [sum, amp, total] = [0, 1, 0];
  for (let o = 0; o < octaves; o++) {
    sum += noise(u, v, nx << o, ny << o, seed + o * 13) * amp;
    total += amp;
    amp *= 0.55;
  }
  return sum / total;
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

async function save(pixels, size, name, { quality = 80, half = false, isColor = true } = {}) {
  const image = () => sharp(Buffer.from(pixels.buffer), { raw: { width: size, height: size, channels: 3 } });
  const webp = { quality, effort: 6, smartSubsample: true };
  const { size: bytes } = await image().webp(webp).toFile(path.join(out, `${name}.webp`));
  if (half) await image().resize(size / 2, size / 2, { kernel: 'lanczos3' }).webp(webp).toFile(path.join(out, `${name}-512.webp`));
  const mean = [0, 0, 0];
  for (let i = 0; i < pixels.length; i++) mean[i % 3] += isColor ? toLinear(pixels[i] / 255) : pixels[i] / 255;
  console.log(name, `${Math.round(bytes / 1024)} Ko`, mean.map((m) => +(m / (size * size)).toFixed(4)));
}

/** Relief (carte de normales OpenGL) d'un champ de hauteurs ; k : sa force. */
function normals(height, size, k) {
  const data = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (i, j) => height[wrap(y + j, size) * size + wrap(x + i, size)];
      const n = [(at(-1, 0) - at(1, 0)) * k, (at(0, 1) - at(0, -1)) * k, 1];
      const l = Math.hypot(...n);
      for (let c = 0; c < 3; c++) data[(y * size + x) * 3 + c] = Math.round((n[c] / l * 0.5 + 0.5) * 255);
    }
  }
  return data;
}

// ---------------------------------------------------------------- couvertures

const ROOF_PX = 1024; // (4 m de toit ; le bas de l'image est le bas de la pente)
const LAY = { jitter: 0.34, edge: 0.16, ragged: 0.15, tilt: 0.1 }; // pose à la main : décalages, en part d'une pièce

/** La pièce posée au rang row à la place u (0 à 1) : son numéro, la place du point dans sa largeur (across), sa largeur. */
function pieceAt(u, row, { cols, seed }) {
  const raw = u * cols + (row % 2) * 0.5 + (hash(row, 3, seed) - 0.5) * LAY.jitter;
  const edge = (k) => k + (hash(wrap(k, cols), row, seed + 5) - 0.5) * LAY.edge;
  let i = Math.floor(raw);
  if (raw < edge(i)) i -= 1;
  else if (raw >= edge(i + 1)) i += 1;
  const [a, b] = [edge(i), edge(i + 1)];
  return { id: wrap(i, cols), across: (raw - a) / (b - a), wide: b - a };
}

/** Bas d'une pièce : à quelle hauteur il s'arrête au-dessus du bas de son rang (part d'un rang). */
function shortOf(piece, row, { bow, seed }) {
  const tilt = (piece.across - 0.5) * (hash(piece.id, row, seed + 11) - 0.5) * LAY.tilt;
  return Math.max(0, hash(piece.id, row, seed + 9) * LAY.ragged + tilt + bow * (2 * piece.across - 1) ** 4);
}

/**
 * Une couverture de rows rangs de cols pièces. piece(k) : couleur [r, v, b] (0 à 1, sRGB) d'une pièce, k son tirage ;
 * step : ombre du rang du dessus (part d'un rang) ; gap : jour entre deux pièces ; bow : bas de pièce arrondi. Ni mousse
 * ni lichen : ils viennent de la patine, pour ne pas se répéter avec l'image (src/game/models/facadeShader.js).
 */
function roofing(o) {
  const { rows, piece, step, gap, grain, seed } = o;
  const n = ROOF_PX;
  const color = new Uint8Array(n * n * 3);
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [x / n, y / n];
      const low = v * rows;
      let row = Math.floor(low);
      let p = pieceAt(u, row, o);
      let down = (low - row) / (1 - shortOf(p, row, o)); // (0 : sous le rang du dessus, 1 : son bord du bas)
      if (down > 1) {
        // (sous le bord de cette pièce : le haut, dans l'ombre, de celle du rang suivant)
        row = wrap(row + 1, rows);
        p = pieceAt(u, row, o);
        down = 0;
      }
      const k = [0, 1, 2].map((i) => hash(p.id, row, seed + i));
      const joint = smooth(gap * 0.35, gap * 1.5, Math.min(p.across, 1 - p.across) * p.wide);
      const under = lerp(0.5, 1, smooth(0, step, down)) * lerp(0.92, 1, smooth(step, step * 3, down));
      const rim = 1 + 0.12 * smooth(0.86, 0.97, down) - 0.26 * smooth(0.965, 1, down);
      const fibre = 1 + (noise(u + k[0], v, 120, 380, seed + 3) + noise(u, v, 300, 300, seed + 4) * 0.8 - 0.9) * grain;
      const shade = under * lerp(0.6, 1, joint) * rim * fibre;
      piece(k).forEach((c, i) => { color[(y * n + x) * 3 + i] = Math.round(clamp(c * shade) * 255); });
      height[y * n + x] = (down * 0.75 + (k[1] - 0.5) * 0.25) * joint + (fibre - 1) * 0.5;
    }
  }
  return { color, height };
}

/** Une ardoise : gris de schiste, parfois verdâtre, brune ou violacée, jamais deux de suite de la même clarté. */
function slate([k, tone, hue]) {
  const l = 0.36 + (k - 0.5) * 0.13 + (tone > 0.93 ? 0.08 : 0) - (tone < 0.1 ? 0.08 : 0);
  if (hue > 0.9) return [l * 1.03, l * 1.0, l * 0.95];
  if (hue > 0.76) return [l * 0.96, l * 1.01, l * 1.0];
  return [l * 0.96, l * 0.99, l * (1.03 + 0.04 * hue)];
}

/** Une tuile plate : du brun rouge au rose passé, quelques-unes presque noires (trop cuites) ou neuves. */
function flatTile([k, tone, hue]) {
  const l = 0.92 + (k - 0.5) * 0.42;
  if (tone < 0.13) return [0.33 * l, 0.235 * l, 0.21 * l];
  if (tone > 0.9) return [0.69 * l, 0.42 * l, 0.29 * l];
  const warm = hue - 0.5;
  return [(0.555 + warm * 0.07) * l, (0.345 + warm * 0.05) * l, (0.265 - warm * 0.05) * l];
}

const slates = roofing({ rows: 34, cols: 18, piece: slate, step: 0.18, gap: 0.035, bow: 0.02, grain: 0.16, seed: 4 });
await save(slates.color, ROOF_PX, 'bld-ardoise', { quality: 74, half: true });
await sharp(Buffer.from(normals(slates.height, ROOF_PX, 5).buffer), { raw: { width: ROOF_PX, height: ROOF_PX, channels: 3 } })
  .resize(512, 512).webp({ quality: 78, effort: 6 }).toFile(path.join(out, 'bld-ardoise-n.webp'));

const tiles = roofing({ rows: 36, cols: 24, piece: flatTile, step: 0.22, gap: 0.04, bow: 0.06, grain: 0.14, seed: 17 });
await save(tiles.color, ROOF_PX, 'bld-tuile-plate', { quality: 74, half: true });
await sharp(Buffer.from(normals(tiles.height, ROOF_PX, 6).buffer), { raw: { width: ROOF_PX, height: ROOF_PX, channels: 3 } })
  .resize(512, 512).webp({ quality: 78, effort: 6 }).toFile(path.join(out, 'bld-tuile-plate-n.webp'));

// ---------------------------------------------------------------- bois peint

const PAINT_PX = 512; // (1,2 m ; le fil du bois suit la largeur)

/** Peinture ancienne sur du bois : le fil qui se devine, des gerces, des écailles qui montrent le bois gris, un peu de crasse. */
function paintedWood() {
  const n = PAINT_PX;
  const data = new Uint8Array(n * n * 3);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [x / n, y / n];
      const bend = (fbm(u, v, 2, 3, 61, 3) - 0.5) * 0.05;
      const grain = noise(u, v + bend, 4, 150, 62) * 0.6 + noise(u, v + bend, 9, 256, 63) * 0.4;
      const worn = smooth(0.5, 0.76, fbm(u, v, 3, 5, 64, 4));
      const crack = smooth(0.78, 0.86, noise(u, v + bend, 6, 190, 65)) * (0.25 + 0.75 * worn);
      const flake = noise(u, v, 22, 128, 66) * 0.5 + noise(u, v + bend, 7, 200, 67) * 0.32 + worn * 0.22;
      const chip = smooth(0.735, 0.77, flake);
      const dirt = fbm(u, v, 3, 3, 68, 4);
      const paint = 0.92 - (1 - grain) * 0.15 - crack * 0.26 - (dirt - 0.4) * 0.2;
      const wood = 0.5 + (grain - 0.5) * 0.24;
      const edge = 1 - 0.2 * smooth(0.7, 0.735, flake) * (1 - chip);
      const rgb = [paint, paint * 0.985, paint * 0.95].map((q, i) => lerp(q * edge, wood * [1, 0.93, 0.83][i], chip * 0.85));
      for (let q = 0; q < 3; q++) data[(y * n + x) * 3 + q] = Math.round(clamp(rgb[q]) * 255);
    }
  }
  return data;
}
await save(paintedWood(), PAINT_PX, 'bld-bois-peint', { quality: 78 });

// ---------------------------------------------------------------- patine

const PATINA_PX = 512; // (6 m)

/** Des fêlures fines : des lignes brisées qui descendent au hasard, avec une branche de temps en temps. */
function cracks(n, count) {
  const mark = new Float32Array(n * n);
  const walk = (x, y, dir, length, k) => {
    let [px, py, a] = [x, y, dir];
    for (let i = 0; i < length; i++) {
      const thin = 1 - i / length;
      const at = wrap(Math.round(py), n) * n + wrap(Math.round(px), n);
      mark[at] = Math.max(mark[at], 0.35 + 0.65 * thin);
      a += (hash(i, k, 7) - 0.5) * 0.9 + (dir - a) * 0.12;
      px += Math.cos(a);
      py += Math.sin(a);
      if (length > 40 && i === Math.floor(length * 0.45)) walk(px, py, dir + (hash(k, 9) > 0.5 ? 0.9 : -0.9), length * 0.4, k + 50);
    }
  };
  for (let k = 0; k < count; k++) walk(hash(k, 1) * n, hash(k, 2) * n, Math.PI * (0.25 + hash(k, 3) * 0.5), 45 + hash(k, 4) * 90, k);
  return mark;
}

/** R : nuances de l'enduit et fêlures (0,5 en moyenne) ; V : coulures de pluie ; B : colonies de mousse et de lichen. */
function patina() {
  const n = PATINA_PX;
  const data = new Uint8Array(n * n * 3);
  let sum = 0;
  const tone = new Float32Array(n * n);
  const fissures = cracks(n, 7);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [x / n, y / n];
      const cloud = fbm(u, v, 3, 4, 81, 5);
      const patch = smooth(0.46, 0.5, fbm(u, v, 4, 4, 82, 3)) - 0.5; // (une reprise d'enduit, au bord net)
      const speck = noise(u, v, 128, 128, 83) - 0.5;
      const t = 0.5 + (cloud - 0.5) * 1.15 + patch * 0.09 + speck * 0.07 - fissures[y * n + x] * 0.26;
      tone[y * n + x] = t;
      sum += t;
      const run = smooth(0.52, 0.85, noise(u, v, 46, 2, 88) * 0.62 + noise(u, v, 110, 3, 89) * 0.38);
      const ragged = 0.65 + 0.35 * noise(u, v, 60, 14, 90);
      const colony = smooth(0.5, 0.66, fbm(u, v, 5, 5, 91, 5));
      data[(y * n + x) * 3 + 1] = Math.round(clamp(run * ragged) * 255);
      data[(y * n + x) * 3 + 2] = Math.round(clamp(colony) * 255);
    }
  }
  const shift = 0.5 - sum / (n * n);
  for (let i = 0; i < n * n; i++) data[i * 3] = Math.round(clamp(tone[i] + shift) * 255);
  return data;
}
await save(patina(), PATINA_PX, 'bld-patine', { quality: 82, isColor: false });
