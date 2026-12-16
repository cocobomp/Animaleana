// Relief du poil des chiens : node relief.mjs <chien.glb> <sortie.webp> [--size 1024]
// (GT : dossier avec node_modules/ de @gltf-transform, meshoptimizer et sharp, comme pack.mjs)
//
// Les mèches peintes dans la texture du modèle (traits clairs et sombres du poil) deviennent un relief : la hauteur
// est la luminance (log) de la texture moins sa moyenne locale, à deux échelles — le poil (rayon 2 texels) et les
// mèches (rayon 9 texels) —, sans les grandes plaques de couleur de la robe d'origine. Le jeu s'en sert comme d'une
// carte de relief (dérivées à l'écran, sans tangentes) et pour la rugosité (dogCoat.js, cRelief).
// Canaux : R hauteur (0,5 : à plat), G creux (1 : rien, plus bas : creux entre les mèches, ombrés), B 0.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, out, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
const SIZE = Number(opt.size ?? 1024);
// Rayons des moyennes locales (texels d'une texture de 1024) et poids des deux échelles.
const FINE_R = 2;
const LOCK_R = 9;
const FINE_K = 0.09;
const LOCK_K = 0.07;
// (contraste local : plancher de l'écart type, les plages unies — truffe, coussinets — restent à plat)
const REL_EPS = 0.00012;
// Creux : ombre des mèches plus basses que leurs voisines.
const CAVITY_K = 0.35;

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
const coat = doc.getRoot().listMaterials().find((m) => m.getName() === 'dog_coat');
const img = coat?.getBaseColorTexture()?.getImage();
if (!img) throw new Error(`${inp} : pas de texture de pelage (matière dog_coat)`);
const { data, info } = await sharp(Buffer.from(img)).resize(SIZE, SIZE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const N = info.width * info.height;
const W = info.width;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const ll = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const L = 0.2126 * lin(data[i * 3] / 255) + 0.7152 * lin(data[i * 3 + 1] / 255) + 0.0722 * lin(data[i * 3 + 2] / 255);
  ll[i] = Math.log(L + 0.02);
}

/** Moyenne en boîte séparable, deux passes (presque une gaussienne). */
function blur(src, R) {
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(N);
    const res = new Float32Array(N);
    for (let y = 0; y < W; y++) {
      let acc = 0;
      for (let x = -R; x <= R; x++) acc += a[y * W + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        tmp[y * W + x] = acc / (2 * R + 1);
        acc += a[y * W + Math.min(W - 1, x + R + 1)] - a[y * W + Math.max(0, x - R)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -R; y <= R; y++) acc += tmp[Math.min(W - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < W; y++) {
        res[y * W + x] = acc / (2 * R + 1);
        acc += tmp[Math.min(W - 1, y + R + 1) * W + x] - tmp[Math.max(0, y - R) * W + x];
      }
    }
    a = res;
  }
  return a;
}

// Texels des îlots d'UV (triangles du pelage tracés dans la texture) : les moyennes ne prennent qu'eux — le fond de
// la texture faisait sinon une arête claire ou sombre le long de chaque couture.
const mask = new Float32Array(N);
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    if (prim.getMaterial() !== coat) continue;
    const uv = prim.getAttribute('TEXCOORD_0');
    const idx = prim.getIndices();
    const tri = idx ? idx.getArray() : Uint32Array.from({ length: uv.getCount() }, (_, i) => i);
    const p = [[0, 0], [0, 0], [0, 0]];
    for (let t = 0; t < tri.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const e = uv.getElement(tri[t + k], []);
        p[k] = [e[0] * W, e[1] * W];
      }
      fillTriangle(p);
    }
  }
}
function fillTriangle(p) {
  const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])) - 2);
  const x1 = Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])) + 2);
  const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])) - 2);
  const y1 = Math.min(W - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])) + 2);
  for (let y = y0; y <= y1; y++) {
    // (un texel et demi de marge : le filtrage lit au bord de l'îlot)
    for (let x = x0; x <= x1; x++) if (nearTriangle(p, x + 0.5, y + 0.5, 1.5)) mask[y * W + x] = 1;
  }
}
/** Le point est dans le triangle ou à moins de d texels de ses côtés. */
function nearTriangle(p, x, y, d) {
  const cross = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
  let isIn = area !== 0;
  let best = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = p[k];
    const b = p[(k + 1) % 3];
    if (Math.sign(area) * cross(a, b) < 0) isIn = false;
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = L2 > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L2)) : 0;
    best = Math.min(best, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])));
  }
  return isIn || best <= d;
}
/** Moyenne locale des seuls texels des îlots (convolution normalisée). */
function maskedBlur(src, R) {
  const num = new Float32Array(N);
  for (let i = 0; i < N; i++) num[i] = src[i] * mask[i];
  const a = blur(num, R);
  const b = blur(mask, R);
  const res = new Float32Array(N);
  for (let i = 0; i < N; i++) res[i] = b[i] > 1e-4 ? a[i] / b[i] : 0;
  return res;
}

const near = maskedBlur(ll, 1);
const fine = maskedBlur(ll, FINE_R);
const lock = maskedBlur(ll, LOCK_R);
// Contraste local égalisé : les mèches du poil blanc, peu contrastées dans la texture, ont le même relief que celles
// du poil feu (écart type local des deux échelles).
const hfA = new Float32Array(N);
const hlA = new Float32Array(N);
for (let i = 0; i < N; i++) {
  hfA[i] = near[i] - fine[i];
  hlA[i] = fine[i] - lock[i];
}
const sq = (a) => a.map((x) => x * x);
const vf = maskedBlur(sq(hfA), LOCK_R);
const vl = maskedBlur(sq(hlA), LOCK_R * 2);
const px = Buffer.alloc(N * 3);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
for (let i = 0; i < N; i++) {
  if (!mask[i]) {
    px[i * 3] = 128;
    px[i * 3 + 1] = 255;
    continue;
  }
  const hf = hfA[i] / Math.sqrt(vf[i] + REL_EPS);
  const hl = hlA[i] / Math.sqrt(vl[i] + REL_EPS);
  const h = 0.5 + FINE_K * hf + LOCK_K * hl;
  px[i * 3] = Math.round(clamp01(h) * 255);
  px[i * 3 + 1] = Math.round(clamp01(1 + CAVITY_K * Math.min(0, hl + 0.5 * hf)) * 255);
  px[i * 3 + 2] = 0;
}
await sharp(px, { raw: { width: W, height: W, channels: 3 } }).webp({ quality: 88 }).toFile(out);
console.log(`${out} : ${W} px`);
