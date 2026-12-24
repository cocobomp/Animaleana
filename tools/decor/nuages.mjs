// Planche de nuages du ciel (src/game/cloudSprites.js), découpée dans de vraies photos de ciel Poly Haven (CC0) :
//   node nuages.mjs <dossier des ciels> <public/textures>
// Un sous-dossier par ciel (kloofendal_48d_partly_cloudy_puresky/, rural_asphalt_road/, rosendal_plains_2/), avec
// ciel.jpg : l'image « Tonemapped JPG » de 8192 × 4096. Voir LISEZMOI.md.
// - Chaque nuage est redressé (vu de face, sans l'étirement du panorama) puis détaché du bleu : le ciel autour de lui
//   est estimé, et la part de blanc de chaque point donne son opacité.
// - Couleur = clarté seule, de 0 (dessous à l'ombre) à 1 (plein soleil) : la teinte vient de l'heure du jeu.
// - Écrit ciel-nuages.webp (ordinateur), ciel-nuages-1024.webp (téléphone, même planche deux fois plus petite) et, dans la
//   console, le tableau CLOUDS à recopier dans src/game/cloudAtlas.js.
import path from 'node:path';

import sharp from 'sharp';

import { CUTS } from './nuages-contours.mjs';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node nuages.mjs <ciels> <public/textures>');

const SHEET = 2048; // largeur de la planche (px)
const PHONE_SHEET = 1024;
const SOFTEN = 1; // (px) bords adoucis : le jeu les redresse après agrandissement, sans marches d'escalier
const PANO = { w: 8192, h: 2048 }; // la moitié haute du panorama
const PLAN = 2000; // les contours sont relevés sur une vue de 2000 px de large
const GAP = 8; // vide entre deux nuages (px)
const FEATHER = 0.016; // bord fondu du contour (part de la taille du nuage)
// Là où le contour coupe le nuage (il en touchait un autre sur la photo), le bord se mange en boules de plus en plus
// petites, comme celui d'un cumulus : [taille d'une boule, profondeur] (parts de la taille du nuage). Le dessous reste
// presque plat.
const LOBES = [[0.12, 0.5], [0.05, 0.55], [0.02, 0.55]];
const LOW = { flat: 0.6, from: 0.12, to: 0.55 }; // (part de la hauteur)
const SHADE_RANK = { full: 0.2, thin: 0.6 }; // le cinquième le plus bleu d'un nuage : ses ombres, qui sont du nuage plein
const KNEE = 0.16; // les ombres les plus sombres s'arrondissent au lieu d'être coupées net
const MIN_CONTRAST = 0.45; // un nuage pâle garde ses ombres pâles (écart mini entre ombre et lumière)

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const knee = (v) => (v > KNEE ? Math.min(1, v) : KNEE * Math.exp((v - KNEE) / KNEE));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Direction (vecteur) d'un point de la vue de 2000 px. */
function direction([x, y]) {
  const az = (x / PLAN) * Math.PI * 2;
  const el = (1 - y / (PLAN / 4)) * (Math.PI / 2);
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}

/** Le plan sur lequel on redresse un nuage : son axe, sa droite, son haut, et son cadre (tangentes). */
function planeOf(outline) {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const axis = direction([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
  const flat = Math.hypot(axis[0], axis[2]);
  const right = [axis[2] / flat, 0, -axis[0] / flat];
  const up = [axis[1] * right[2] - axis[2] * right[1], axis[2] * right[0] - axis[0] * right[2], axis[0] * right[1] - axis[1] * right[0]];
  const flatten = (p) => { const d = direction(p); const z = dot(d, axis); return [dot(d, right) / z, dot(d, up) / z]; };
  // (le contour suit les courbes du panorama : chaque côté est coupé en petits morceaux)
  const shape = outline.flatMap((p, i) => { const q = outline[(i + 1) % outline.length]; return [0, 0.25, 0.5, 0.75].map((t) => flatten([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])); });
  const box = { x0: Math.min(...shape.map((p) => p[0])), x1: Math.max(...shape.map((p) => p[0])), y0: Math.min(...shape.map((p) => p[1])), y1: Math.max(...shape.map((p) => p[1])) };
  return { axis, right, up, shape, box };
}

/** Distance au centre de la boule la plus proche, pour des boules de taille size semées au hasard (reproductible). */
function toLobe(x, y, size) {
  const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
  const roll = (a, b, k) => { const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  let best = Infinity;
  for (let a = cx - 1; a <= cx + 1; a++) {
    for (let b = cy - 1; b <= cy + 1; b++) best = Math.min(best, Math.hypot(x - (a + roll(a, b, 1)) * size, y - (b + roll(a, b, 2)) * size));
  }
  return best;
}

/** Ce que les creux entre les boules prennent au bord coupé, en (x, y) (parts de la taille du nuage). */
const nibble = (x, y) => LOBES.reduce((sum, [size, depth]) => sum + depth * toLobe(x, y, size), 0);

/** Distance signée au contour (positive dedans). */
function inside(shape, x, y) {
  let isIn = false;
  let best = Infinity;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, ay] = shape[j];
    const [bx, by] = shape[i];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isIn = !isIn;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9;
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2);
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return isIn ? best : -best;
}

/** Le nuage redressé, en lumière linéaire (moyenne des points du panorama sous chaque pixel). */
function straighten(pano, plane, w, h) {
  const { axis, right, up, box } = plane;
  const rgb = new Float32Array(w * h * 3);
  const sub = Math.max(2, Math.ceil((((box.x1 - box.x0) * PANO.w) / (Math.PI * 2)) / w) + 1);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 3;
      for (let sj = 0; sj < sub; sj++) {
        for (let si = 0; si < sub; si++) {
          const u = box.x0 + ((i + (si + 0.5) / sub) / w) * (box.x1 - box.x0);
          const v = box.y1 - ((j + (sj + 0.5) / sub) / h) * (box.y1 - box.y0);
          const d = [0, 1, 2].map((k) => axis[k] + right[k] * u + up[k] * v);
          const az = Math.atan2(d[0], d[2]);
          const el = Math.atan2(d[1], Math.hypot(d[0], d[2]));
          const px = ((Math.floor((az / (Math.PI * 2)) * PANO.w) % PANO.w) + PANO.w) % PANO.w;
          const py = clamp(Math.floor((1 - el / (Math.PI / 2)) * PANO.h), 0, PANO.h - 1);
          const q = (py * PANO.w + px) * 3;
          for (let k = 0; k < 3; k++) rgb[o + k] += LINEAR[pano[q + k]];
        }
      }
      for (let k = 0; k < 3; k++) rgb[o + k] /= sub * sub;
    }
  }
  return rgb;
}

/** Moindres carrés : une couleur qui varie doucement (plan + courbure verticale) sur les points gardés. */
function fitSky(rgb, w, h, keep) {
  const basis = (i, j) => { const u = i / w - 0.5; const v = j / h - 0.5; return [1, u, v, v * v]; };
  const n = 4;
  const m = Array.from({ length: n }, () => new Float64Array(n + 3));
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (!keep[j * w + i]) continue;
      const b = basis(i, j);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) m[r][c] += b[r] * b[c];
        for (let k = 0; k < 3; k++) m[r][n + k] += b[r] * rgb[(j * w + i) * 3 + k];
      }
    }
  }
  for (let r = 0; r < n; r++) m[r][r] += 1e-3;
  for (let p = 0; p < n; p++) {
    for (let r = 0; r < n; r++) {
      if (r === p) continue;
      const f = m[r][p] / m[p][p];
      for (let c = p; c < n + 3; c++) m[r][c] -= f * m[p][c];
    }
  }
  return (i, j) => { const b = basis(i, j); return [0, 1, 2].map((k) => b.reduce((s, x, r) => s + (x * m[r][n + k]) / m[r][r], 0)); };
}

const percentile = (values, p) => { const a = Float32Array.from(values).sort(); return a[clamp(Math.floor(p * a.length), 0, a.length - 1)]; };

/** Le bleu du ciel autour du nuage, estimé sur ses points les plus bleus. */
function skyAround(rgb, w, h) {
  const blue = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) blue[i] = 1 - rgb[i * 3] / Math.max(1e-4, rgb[i * 3 + 2]);
  const limit = percentile(blue, 0.8);
  let keep = blue.map((b) => (b >= limit ? 1 : 0));
  let sky = fitSky(rgb, w, h, keep);
  for (let pass = 0; pass < 4; pass++) {
    keep = blue.map((b, i) => { const s = sky(i % w, Math.floor(i / w)); return b > (1 - s[0] / Math.max(1e-4, s[2])) * 0.93 ? 1 : 0; });
    sky = fitSky(rgb, w, h, keep);
  }
  return sky;
}

/** Flou en boîte (trois passes) d'un champ w × h. */
function blur(field, w, h, r) {
  let a = field;
  for (let pass = 0; pass < 3; pass++) {
    for (const isRow of [true, false]) {
      const b = new Float32Array(w * h);
      const [n, m] = isRow ? [w, h] : [h, w];
      for (let v = 0; v < m; v++) {
        const at = (u) => { const c = clamp(u, 0, n - 1); return isRow ? a[v * w + c] : a[c * w + v]; };
        let sum = 0;
        for (let u = -r; u <= r; u++) sum += at(u);
        for (let u = 0; u < n; u++) {
          b[isRow ? v * w + u : u * w + v] = sum / (2 * r + 1);
          sum += at(u + r + 1) - at(u - r);
        }
      }
      a = b;
    }
  }
  return a;
}

/** Hauteur du dessous du contour, colonne par colonne (pour fondre la base). */
function underside(shape, box, w) {
  return Float32Array.from({ length: w }, (_, i) => {
    const x = box.x0 + ((i + 0.5) / w) * (box.x1 - box.x0);
    let low = box.y1;
    for (let k = 0, j = shape.length - 1; k < shape.length; j = k++) {
      const [ax, ay] = shape[j];
      const [bx, by] = shape[k];
      if (ax > x !== bx > x) low = Math.min(low, ay + ((x - ax) / (bx - ax)) * (by - ay));
    }
    return low;
  });
}

/** Part de nuage (0 : bleu du ciel, 1 : nuage) de chaque point, d'après sa couleur : { raw, pure (les seuls blancs) }. */
function whiteness(rgb, { w, h, isThin }) {
  const sky = skyAround(rgb, w, h);
  const ratios = Float32Array.from({ length: w * h }, (_, o) => rgb[o * 3] / Math.max(1e-4, rgb[o * 3 + 2]));
  const share = (white) => ratios.map((_, o) => {
    const s = sky(o % w, Math.floor(o / w));
    return clamp(1 - (white * rgb[o * 3 + 2] - rgb[o * 3]) / Math.max(1e-4, white * s[2] - s[0]));
  });
  // (rouge / bleu du nuage : d'abord celui de ses blancs, puis celui de ses ombres, un peu bleues elles aussi)
  const pure = share(percentile(ratios, 0.9));
  return { pure, raw: share(percentile(ratios.filter((_, o) => pure[o] > 0.5), isThin ? SHADE_RANK.thin : SHADE_RANK.full)) };
}

/** Détache le nuage du bleu : sa clarté (0 à 1) et son opacité. base : part de la hauteur fondue en bas. */
function cutOut(rgb, plane, { w, h, base, isThin }) {
  const { box, shape } = plane;
  const [wide, tall] = [box.x1 - box.x0, box.y1 - box.y0];
  const { raw, pure } = whiteness(rgb, { w, h, isThin });
  const under = blur(underside(shape, box, w), w, 1, Math.round(w / 20));
  const size = Math.min(wide, 2.2 * tall);
  const opaque = raw.map((v) => smooth(0.08, 0.86, v));
  // (le dessous d'un nuage est bleuté lui aussi : au cœur du nuage, il reste plein)
  const around = blur(opaque, w, h, Math.round(w / 26));
  const full = opaque.map((v, o) => v + (1 - v) * smooth(0.5, 0.78, around[o]) * smooth(0.12, 0.36, raw[o]));
  const alpha = full.map((v, o) => {
    const x = box.x0 + (((o % w) + 0.5) / w) * wide;
    const y = box.y1 - ((Math.floor(o / w) + 0.5) / h) * tall;
    const foot = base > 0 ? smooth(0, base * tall, y - under[o % w]) : 1;
    const lobes = nibble(x / size, y / size) * (LOW.flat + (1 - LOW.flat) * smooth(LOW.from, LOW.to, (y - box.y0) / tall));
    return v * foot * smooth(0, FEATHER, inside(shape, x, y) / size - lobes);
  });
  const bright = Float32Array.from({ length: w * h }, (_, o) => luma(rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2]));
  // (les bords, mêlés de ciel, prennent la clarté du nuage plein le plus proche)
  const depth = blur(full, w, h, Math.max(1, Math.round(w / 110)));
  const sure = pure.map((v, o) => Math.max(smooth(0.9, 1, v), smooth(0.94, 1, depth[o])));
  const near = [[90, 1], [34, 0.06], [9, 0.002]].map(([part, trust]) => {
    const r = Math.max(1, Math.round(w / part));
    return { trust, sum: blur(bright.map((v, o) => v * sure[o]), w, h, r), weight: blur(sure, w, h, r) };
  });
  const solid = bright.filter((_, o) => sure[o] > 0.9 && alpha[o] > 0.8);
  const [dark, light] = [percentile(solid, 0.02), percentile(solid, 0.98)];
  const range = Math.max(light - dark, light * MIN_CONTRAST);
  const lit = bright.map((v, o) => {
    const edge = near.reduce((t, n) => t + n.trust * n.sum[o], 0) / Math.max(1e-6, near.reduce((t, n) => t + n.trust * n.weight[o], 0));
    return knee(1 - (light - (edge + (v - edge) * sure[o])) / range);
  });
  return { alpha, lit };
}

/** De quel côté le nuage est éclairé : de -1 (sa gauche) à 1 (sa droite). */
function litSide({ alpha, lit }, w) {
  const sum = [0, 0, 0, 0];
  alpha.forEach((a, o) => {
    if (a < 0.8) return;
    const isRight = o % w > w / 2 ? 1 : 0;
    sum[isRight] += lit[o];
    sum[2 + isRight] += 1;
  });
  return clamp((sum[1] / Math.max(1, sum[3]) - sum[0] / Math.max(1, sum[2])) * 4, -1, 1);
}

/** Range les nuages sur des étagères, du plus haut au plus bas ; rend la hauteur occupée. */
function shelve(cells) {
  let x = GAP;
  let y = GAP;
  let tall = 0;
  for (const c of [...cells].sort((a, b) => b.h - a.h)) {
    if (x + c.w + GAP > SHEET) { x = GAP; y += tall + GAP; tall = 0; }
    Object.assign(c, { x, y });
    x += c.w + GAP;
    tall = Math.max(tall, c.h);
  }
  return y + tall + GAP;
}

const panos = {};
for (const id of new Set(CUTS.map(([, sky]) => sky))) panos[id] = await sharp(path.join(src, id, 'ciel.jpg'), { limitInputPixels: false }).extract({ left: 0, top: 0, width: PANO.w, height: PANO.h }).removeAlpha().raw().toBuffer();

const cells = CUTS.map(([id, sky, outline, width, base, isThin = false]) => {
  const plane = { id, ...planeOf(outline) };
  const { x0, x1, y0, y1 } = plane.box;
  const w = Math.round((width * SHEET) / 1024) - GAP;
  return { id, sky, plane, base, isThin, w, h: Math.round((w * (y1 - y0)) / (x1 - x0)) };
});
const used = shelve(cells);
const height = Math.ceil(used / 64) * 64;
const sheet = Buffer.alloc(SHEET * height * 4);
for (const c of cells) {
  const { alpha, lit } = cutOut(straighten(panos[c.sky], c.plane, c.w, c.h), c.plane, c);
  c.side = litSide({ alpha, lit }, c.w);
  for (let j = 0; j < c.h; j++) {
    for (let i = 0; i < c.w; i++) {
      const o = ((c.y + j) * SHEET + c.x + i) * 4;
      sheet.fill(Math.round(255 * toSrgb(lit[j * c.w + i])), o, o + 3);
      sheet[o + 3] = Math.round(255 * alpha[j * c.w + i]);
    }
  }
}
const image = () => sharp(sheet, { raw: { width: SHEET, height, channels: 4 } });
await image().blur(SOFTEN).webp({ quality: 72, alphaQuality: 82, effort: 6 }).toFile(path.join(out, 'ciel-nuages.webp'));
await image().resize(PHONE_SHEET).blur(SOFTEN).webp({ quality: 78, alphaQuality: 86, effort: 6 }).toFile(path.join(out, 'ciel-nuages-1024.webp'));

const part = (v, n) => Number((v / n).toFixed(4));
console.log(`// planche de ${SHEET} × ${height} px`);
for (const c of cells) {
  const place = `u: ${part(c.x, SHEET)}, v: ${part(c.y, height)}, w: ${part(c.w, SHEET)}, h: ${part(c.h, height)}`;
  console.log(`  ${c.id}: { ${place}, ratio: ${part(c.h, c.w)}, side: ${part(c.side, 1).toFixed(1)} },`);
}
