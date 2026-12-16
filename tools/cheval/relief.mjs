// Muscles de la robe : relief moyen (épaule, avant-bras, croupe, cuisse, gorge, joue) tiré de la carte de modelé et
// ajouté à la carte de relief ; occlusion fine (creux des muscles, plis) rangée dans le vert de la carte de modelé.
// node relief.mjs <entrée.glb> <sortie.glb> [--mesure] (entrée : le GLB du jeu, après bords.mjs ; jamais deux fois)
//
// La carte de relief de la source est presque plate sur le corps (côtes retirées par dilate.mjs) : sous la lumière
// douce du box ou d'un ciel couvert, la robe se lisait comme un ballon lisse, sans muscles. La carte de modelé (une
// photo en niveaux de gris) porte, elle, les masses musculaires : clair sur les bosses, sombre dans les creux. Sa
// bande moyenne (flou de MID[0] moins flou de MID[1] texels, îlot par îlot) sert de hauteur : ses pentes deviennent
// des normales, ajoutées à celles de la source (mélange « UDN » : pentes additionnées, puis renormalisées). Le signe
// des pentes est choisi d'après la carte de relief de la source (là où elle a du relief, il doit aller dans le même
// sens) : pas d'hypothèse sur l'orientation des UV. Les côtes (bande 3-20 texels) restent retirées : la bande
// commence à MID[0] = 6 texels, et le flanc (gros îlot du corps) est atténué par RIB_DAMP.
//
// Occlusion fine (vert du modelé, 255 = rien) : creux de la même bande, flou large, sur tout l'îlot ; le shader de la
// robe (horseCoat.js) l'applique à la lumière d'ambiance et au reflet, pas à la couleur (elle ne salit pas la robe
// au soleil). Rouge et bleu du modelé : inchangés (le modelé d'avant).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const args = process.argv.slice(2);
const MEASURE = args.includes('--mesure');
const [inp, out] = args.filter((a) => !a.startsWith('--'));
const MID = [6, 48]; // (bande des masses musculaires, rayons de flou en texels sur 1024²)
const SLOPE = 0.35; // (pente des normales ajoutées : × pente du modelé en texels × W/8)
const RIB_DAMP = 0.55; // (part gardée au milieu du flanc, où les côtes reviendraient)
// Tête (u < HEAD_U[1], fondu depuis HEAD_U[0]) : yeux, naseaux, lèvres et ganache sont de la taille de la bande, et le
// modelé de la tête est une photo très contrastée : à pleine force, le chanfrein se froissait. HEAD_KEEP gardé.
const HEAD_U = [0.3, 0.4];
const HEAD_KEEP = 0.25;
const AO_BAND = [10, 64];
const AO_GAIN = 2.6; // (creux de modelé → occlusion)
const AO_FLOOR = 0.45; // (occlusion la plus forte gardée : 255 × AO_FLOOR)

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);
const root = doc.getRoot();
const prim = root.listMeshes().flatMap((m) => m.listPrimitives()).find((p) => p.getMaterial()?.getName() === 'horse_coat');
if (!prim) throw new Error('primitive de la robe absente');
const mat = prim.getMaterial();
const detTex = mat.getBaseColorTexture();
const nrmTex = mat.getNormalTexture();

const raw = async (tex) => {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height };
};
const det = await raw(detTex);
const nrm = await raw(nrmTex);
if (det.W !== nrm.W || det.H !== nrm.H) throw new Error('cartes de tailles différentes');
const { W, H } = det;
const N = W * H;

// Îlots : triangles de la robe dessinés dans l'espace des UV (étiquette par îlot, 0 = hors îlot).
const uvAcc = prim.getAttribute('TEXCOORD_0');
const index = prim.getIndices().getArray();
const el = [0, 0];
const uv = [];
for (let i = 0; i < uvAcc.getCount(); i++) uv.push(uvAcc.getElement(i, el).slice());
const mask = new Uint8Array(N);
for (let t = 0; t < index.length; t += 3) {
  const P = [0, 1, 2].map((k) => [uv[index[t + k]][0] * W - 0.5, uv[index[t + k]][1] * H - 0.5]);
  const x0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[0]))) - 1);
  const x1 = Math.min(W - 1, Math.ceil(Math.max(...P.map((p) => p[0]))) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1]))) - 1);
  const y1 = Math.min(H - 1, Math.ceil(Math.max(...P.map((p) => p[1]))) + 1);
  const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
  if (Math.abs(area) < 1e-9) continue;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      // (point du texel dans le triangle, avec une marge d'un demi-texel : les bords des îlots comptent)
      const w0 = ((P[1][0] - x) * (P[2][1] - y) - (P[2][0] - x) * (P[1][1] - y)) / area;
      const w1 = ((P[2][0] - x) * (P[0][1] - y) - (P[0][0] - x) * (P[2][1] - y)) / area;
      const w2 = 1 - w0 - w1;
      const m = -0.02;
      if (w0 >= m && w1 >= m && w2 >= m) mask[y * W + x] = 1;
    }
  }
}

// Flou gaussien (approché par trois flous en boîte) normalisé par le masque : l'îlot seul, pas ses marges.
function boxBlur(src, r) {
  const tmp = new Float32Array(N);
  const dst = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    let acc = 0;
    const row = y * W;
    for (let x = -r; x <= r; x++) acc += src[row + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) {
      tmp[row + x] = acc / (2 * r + 1);
      acc += src[row + Math.min(W - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      dst[y * W + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return dst;
}
function gauss(src, sigma) {
  const r = Math.max(1, Math.round(sigma * 0.85));
  return boxBlur(boxBlur(boxBlur(src, r), r), r);
}
const M = Float32Array.from(mask);
function islandBlur(f, sigma) {
  const num = new Float32Array(N);
  for (let i = 0; i < N; i++) num[i] = f[i] * M[i];
  const a = gauss(num, sigma);
  const b = gauss(M, sigma);
  const outF = new Float32Array(N);
  for (let i = 0; i < N; i++) outF[i] = b[i] > 1e-4 ? a[i] / b[i] : 0;
  return outF;
}

const L = new Float32Array(N);
for (let i = 0; i < N; i++) L[i] = det.data[i * 3] / 255;
const lo = islandBlur(L, MID[1]);
const hi = islandBlur(L, MID[0]);
const h = new Float32Array(N);
for (let i = 0; i < N; i++) h[i] = mask[i] ? hi[i] - lo[i] : 0;

// Pentes de la hauteur (différences centrées, dans l'îlot seulement).
const gx = new Float32Array(N);
const gy = new Float32Array(N);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (!mask[i] || !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]) continue;
    gx[i] = (h[i + 1] - h[i - 1]) * 0.5;
    gy[i] = (h[i + W] - h[i - W]) * 0.5;
  }
}
// Signe : corrélation avec les pentes de la carte de relief de la source (là où elle penche nettement).
let cx = 0;
let cy = 0;
const srcN = (i) => [nrm.data[i * 3] / 127.5 - 1, nrm.data[i * 3 + 1] / 127.5 - 1];
for (let i = 0; i < N; i++) {
  if (!mask[i]) continue;
  const [nx, ny] = srcN(i);
  cx += nx * gx[i];
  cy += ny * gy[i];
}
const sx = cx < 0 ? 1 : -1; // (une bosse : la normale penche vers le bas de la pente, d'où le signe moins)
const sy = cy < 0 ? 1 : -1;

// Flanc : atténué au milieu du gros îlot du corps (les côtes) ; tête atténuée aussi.
const ribDamp = (x, y) => {
  const u = x / W;
  const v = y / H;
  const du = Math.abs(u - 0.66) / 0.14;
  const dv = Math.abs(Math.abs(v - 0.5) - 0.17) / 0.1;
  const d = Math.min(1, Math.hypot(du, dv));
  const head = Math.min(1, Math.max(0, (u - HEAD_U[0]) / (HEAD_U[1] - HEAD_U[0])));
  return (RIB_DAMP + (1 - RIB_DAMP) * d * d) * (HEAD_KEEP + (1 - HEAD_KEEP) * head);
};

// Occlusion fine : creux de la bande AO_BAND, adoucis.
const aoLo = islandBlur(L, AO_BAND[1]);
const aoHi = islandBlur(L, AO_BAND[0]);
const ao = new Float32Array(N);
for (let i = 0; i < N; i++) ao[i] = mask[i] ? Math.max(AO_FLOOR, Math.min(1, 1 + AO_GAIN * Math.min(0, aoHi[i] - aoLo[i]))) : 1;
// (en dehors des îlots : la valeur du bord la plus proche, comme dilate.mjs, pour les mipmaps)
const aoF = islandBlur(ao, 2);

let sum = 0;
let cnt = 0;
const nOut = Buffer.alloc(N * 3);
const dOut = Buffer.from(det.data);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let [nx, ny] = srcN(i);
    const nz = nrm.data[i * 3 + 2] / 127.5 - 1;
    let z = nz;
    if (mask[i] && nz > 0.05) {
      const k = SLOPE * ribDamp(x, y);
      const ax = sx * gx[i] * k * W / 8;
      const ay = sy * gy[i] * k * W / 8;
      // (mélange UDN : pentes de la source + pentes des muscles)
      nx = nx / nz + ax;
      ny = ny / nz + ay;
      z = 1;
      const l = Math.hypot(nx, ny, z);
      nx /= l;
      ny /= l;
      z /= l;
      sum += Math.hypot(ax, ay);
      cnt++;
    }
    nOut[i * 3] = Math.round((nx + 1) * 127.5);
    nOut[i * 3 + 1] = Math.round((ny + 1) * 127.5);
    nOut[i * 3 + 2] = Math.round((z + 1) * 127.5);
    dOut[i * 3 + 1] = Math.round(255 * (mask[i] ? ao[i] : aoF[i] || 1));
  }
}
console.log(`signes ${sx} ${sy} (corrélations ${cx.toFixed(2)} ${cy.toFixed(2)}) ; pente ajoutée moyenne ${(sum / Math.max(1, cnt)).toFixed(3)} sur ${cnt} texels`);
if (MEASURE) process.exit(0);

const webp = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 82, effort: 6 }).toBuffer();
nrmTex.setImage(new Uint8Array(await webp(nOut)));
detTex.setImage(new Uint8Array(await webp(dOut)));
for (const t of [nrmTex, detTex]) t.setMimeType('image/webp');
await io.write(out, doc);
console.log('écrit', out);
