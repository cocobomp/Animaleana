// Muscles, os et tendons lisibles sur le cheval du jeu : relief dessiné à la main d'après l'anatomie, ajouté à la carte de
// relief et à l'occlusion fine de la robe. node anatomie.mjs <entrée.glb> <sortie.glb> (entrée : le GLB après relief.mjs ;
// jamais deux fois)
//
// relief.mjs tire les grandes masses de la photo de modelé ; de près, le corps restait lisse et la tête molle. Ici, chaque
// muscle superficiel est un contour dans la vue de profil du modèle (z vers la tête, y vers le haut, 0 au sol, 2 au bout des
// oreilles), gonflé en coussin : deux muscles voisins laissent entre eux un sillon, comme sous la peau. Os (crête
// faciale, pointe de la hanche, rotule), creux (salière, flanc), sillon jugulaire, tendons et veines : traits et bosses. Le
// relief ne joue que sur les flancs (normale tournée de côté), moins sur la face interne des membres. Mêmes images, mêmes
// tailles : rien de plus en mémoire ni en temps de dessin.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, out] = process.argv.slice(2);
/** Force d'ensemble du relief ajouté, et pente la plus raide gardée. */
const GAIN = 1.5;
const MAX_SLOPE = 0.9;
/** Sens des pentes (x et y de l'image) : la normale penche vers le bas de la pente, tangentes de three.js (u, v). */
const SIGN = [-1, -1];
/** Occlusion : creux sous la moyenne voisine (rayon en texels), force, plancher. */
const AO = { blur: 14, gain: 38, floor: 0.5 };

/** Muscles : [hauteur, largeur du bord arrondi, contour [z, y]…]. */
const MUSCLES = [
  // encolure : splénius, brachio-céphalique
  [0.010, 0.05, [[0.3, 1.68], [0.55, 1.7], [0.95, 1.84], [0.96, 1.77], [0.62, 1.55], [0.42, 1.56]]],
  [0.013, 0.045, [[1.0, 1.75], [0.66, 1.5], [0.56, 1.34], [0.57, 1.22], [0.66, 1.26], [0.8, 1.42], [0.98, 1.6]]],
  // épaule : sus-épineux, sous-épineux ; bras : triceps (long, latéral)
  [0.012, 0.035, [[0.28, 1.66], [0.37, 1.65], [0.54, 1.42], [0.58, 1.28], [0.51, 1.3], [0.41, 1.46]]],
  [0.011, 0.035, [[0.16, 1.6], [0.26, 1.65], [0.39, 1.46], [0.49, 1.29], [0.42, 1.28], [0.27, 1.45]]],
  [0.018, 0.045, [[0.12, 1.5], [0.25, 1.43], [0.41, 1.26], [0.36, 1.1], [0.3, 0.98], [0.2, 1.02], [0.14, 1.25]]],
  [0.013, 0.03, [[0.38, 1.26], [0.48, 1.24], [0.48, 1.1], [0.38, 1.02], [0.33, 1.08]]],
  // avant-bras : extenseurs, fléchisseurs
  [0.012, 0.025, [[0.41, 1.02], [0.5, 1.0], [0.42, 0.78], [0.33, 0.62], [0.28, 0.65], [0.35, 0.84]]],
  [0.011, 0.025, [[0.24, 0.98], [0.37, 1.0], [0.33, 0.82], [0.265, 0.64], [0.21, 0.66], [0.21, 0.82]]],
  // dos et tronc : grand dorsal
  [0.007, 0.07, [[0.1, 1.5], [-0.35, 1.57], [-0.15, 1.36], [0.1, 1.2]]],
  // croupe et cuisse : fessier, tenseur, biceps fémoral, demi-tendineux
  [0.012, 0.055, [[-0.6, 1.6], [-0.75, 1.68], [-1.0, 1.6], [-1.0, 1.5], [-0.81, 1.43], [-0.66, 1.5]]],
  [0.013, 0.04, [[-0.63, 1.5], [-0.78, 1.41], [-0.74, 1.2], [-0.66, 1.14], [-0.61, 1.32]]],
  [0.016, 0.05, [[-0.82, 1.41], [-1.0, 1.48], [-1.07, 1.35], [-1.0, 1.12], [-0.88, 0.98], [-0.74, 1.02], [-0.77, 1.2]]],
  [0.014, 0.03, [[-1.04, 1.5], [-1.16, 1.42], [-1.18, 1.2], [-1.08, 1.0], [-1.0, 0.88], [-0.96, 0.96], [-1.04, 1.12], [-1.1, 1.35]]],
  // jambe : extenseurs, fléchisseurs
  [0.012, 0.025, [[-0.69, 0.98], [-0.8, 1.0], [-0.86, 0.82], [-0.84, 0.65], [-0.78, 0.66], [-0.73, 0.82]]],
  [0.011, 0.025, [[-0.83, 0.98], [-0.98, 0.92], [-0.95, 0.78], [-0.9, 0.67], [-0.87, 0.68], [-0.89, 0.84]]],
  // joue (masséter)
  [0.009, 0.028, [[1.02, 1.69], [1.13, 1.74], [1.22, 1.68], [1.262, 1.56], [1.2, 1.48], [1.09, 1.48], [1.0, 1.56]]],
];

/** Bosses (hauteur > 0) et creux (< 0) : [z, y, rayon z, rayon y, hauteur]. */
const BUMPS = [
  [0.6, 1.26, 0.05, 0.05, 0.01], // pointe de l'épaule
  [-0.62, 1.55, 0.045, 0.04, 0.016], // pointe de la hanche
  [-0.53, 1.44, 0.06, 0.09, -0.016], // creux du flanc
  [-0.67, 1.07, 0.035, 0.045, 0.012], // rotule
  [0.25, 0.53, 0.035, 0.05, 0.006], // genou
  [-0.88, 0.63, 0.035, 0.06, 0.007], // jarret
  [0.15, 0.2, 0.03, 0.03, 0.005], [-0.83, 0.23, 0.03, 0.03, 0.005], // boulets
  [1.24, 1.77, 0.034, 0.026, -0.008], // salière
  [1.4, 1.42, 0.04, 0.05, -0.004], // creux derrière le naseau
];

/** Traits (crête si hauteur > 0, sillon si < 0) : [hauteur, demi-largeur, points [z, y]…]. */
const LINES = [
  [-0.012, 0.02, [[0.97, 1.56], [0.85, 1.43], [0.7, 1.31]]], // gouttière jugulaire
  [0.005, 0.014, [[0.27, 1.68], [0.4, 1.46], [0.5, 1.29]]], // épine de l'omoplate
  [-0.009, 0.045, [[0.12, 1.12], [-0.15, 1.1], [-0.4, 1.19], [-0.54, 1.36]]], // bord de l'oblique du ventre
  [-0.0055, 0.011, [[0.2, 0.48], [0.172, 0.37], [0.155, 0.27]]], // canon et tendons, devant
  [-0.0055, 0.011, [[-0.865, 0.5], [-0.848, 0.38], [-0.838, 0.28]]], // derrière
  [-0.007, 0.014, [[-0.97, 0.84], [-0.945, 0.7]]], // devant la corde du jarret
  [0.006, 0.017, [[1.25, 1.67], [1.284, 1.575], [1.312, 1.5]]], // crête faciale
  [0.003, 0.018, [[1.1, 1.757], [1.18, 1.748], [1.26, 1.742]]], // arcade zygomatique
  [0.005, 0.014, [[1.35, 1.66], [1.41, 1.55], [1.455, 1.43]]], // bord de l'os nasal
  [-0.004, 0.018, [[1.32, 1.62], [1.36, 1.51], [1.42, 1.41]]], // sous l'os nasal
  // veines, à peine : joue, chanfrein, éperon, avant-bras, jambe
  [0.0022, 0.006, [[1.225, 1.47], [1.27, 1.505], [1.32, 1.52], [1.35, 1.56], [1.355, 1.61]]],
  [0.0018, 0.006, [[1.32, 1.52], [1.37, 1.49], [1.4, 1.45]]],
  [0.0026, 0.008, [[0.18, 1.0], [0.0, 0.975], [-0.2, 0.985], [-0.38, 1.03]]],
  [0.0022, 0.007, [[0.43, 0.9], [0.37, 0.78], [0.31, 0.66]]],
  [0.0022, 0.007, [[-0.8, 0.93], [-0.84, 0.8], [-0.83, 0.68]]],
];

/**
 * Défauts de la carte de relief de la source, remis à plat (relief et occlusion) : [z, y, rayon]. Coin arrière de l'œil (une
 * plaque sombre à bords droits), pli en étoile du sourcil, pans sous l'oreille.
 */
const FLAT = [[1.232, 1.695, 0.034], [1.365, 1.695, 0.034], [1.185, 1.835, 0.05]];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Distance de (z, y) au segment ab. */
function segDist(z, y, a, b) {
  const dz = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((z - a[0]) * dz + (y - a[1]) * dy) / (dz * dz + dy * dy)));
  return [Math.hypot(z - a[0] - t * dz, y - a[1] - t * dy), t];
}
/** Distance au contour, positive dedans. */
function inside(z, y, P) {
  let d = Infinity;
  let odd = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    d = Math.min(d, segDist(z, y, P[i], P[j])[0]);
    if ((P[i][1] > y) !== (P[j][1] > y) && z < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) odd = !odd;
  }
  return odd ? d : -d;
}
/** Hauteur du relief anatomique au point (z, y) de la vue de profil. */
export function anatomy(z, y) {
  let h = 0;
  for (const [H, w, P] of MUSCLES) {
    const d = inside(z, y, P);
    if (d > -0.4 * w) h += H * smooth(-0.4 * w, 1.5 * w, d);
  }
  for (const [cz, cy, rz, ry, H] of BUMPS) h += H * Math.exp(-(((z - cz) / rz) ** 2 + ((y - cy) / ry) ** 2));
  for (const [H, w, P] of LINES) {
    let d = Infinity;
    let along = 0;
    const n = P.length - 1;
    for (let i = 0; i < n; i++) {
      const [e, t] = segDist(z, y, P[i], P[i + 1]);
      if (e < d) {
        d = e;
        along = (i + t) / n;
      }
    }
    // (le trait naît et meurt en douceur à ses deux bouts)
    if (d < 3 * w) h += H * Math.exp(-((d / w) ** 2)) * smooth(0, 0.35, along) * smooth(0, 0.35, 1 - along);
  }
  return h;
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);
const prim = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).find((p) => p.getMaterial()?.getName() === 'horse_coat');
if (!prim) throw new Error('primitive de la robe absente');
const mat = prim.getMaterial();
const raw = async (tex) => {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height };
};
const detTex = mat.getBaseColorTexture();
const nrmTex = mat.getNormalTexture();
const det = await raw(detTex);
const nrm = await raw(nrmTex);
const { W, H } = nrm;
if (det.W !== W || det.H !== H) throw new Error('cartes de tailles différentes');
const N = W * H;

// Sommets : place dans la vue de profil (hauteur totale : 2) et normale.
const read = (name) => {
  const a = prim.getAttribute(name);
  return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []).slice());
};
const pos = read('POSITION');
const nor = read('NORMAL');
const uv = read('TEXCOORD_0');
const ys = pos.map((p) => p[1]);
const half = (Math.max(...ys) - Math.min(...ys)) / 2;
const y0 = Math.min(...ys);
const P = pos.map((p) => [p[0] / half, (p[1] - y0) / half, p[2] / half]);

// Chaque triangle dessiné dans l'espace des UV : hauteur du relief, masque de côté, taille d'un texel (x et y).
const h = new Float32Array(N);
const side = new Float32Array(N);
const texel = new Float32Array(N * 2);
const mask = new Uint8Array(N);
const flat = new Float32Array(N);
const shade = new Float32Array(N); // (occlusion : pas sur le bas des membres, où elle faisait des taches au genou)
const index = prim.getIndices().getArray();
for (let t = 0; t < index.length; t += 3) {
  const v = [index[t], index[t + 1], index[t + 2]];
  const q = v.map((i) => [uv[i][0] * W - 0.5, uv[i][1] * H - 0.5]);
  const e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1]];
  const e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1]];
  const area = e1[0] * e2[1] - e2[0] * e1[1];
  if (Math.abs(area) < 1e-9) continue;
  const E1 = [0, 1, 2].map((k) => P[v[1]][k] - P[v[0]][k]);
  const E2 = [0, 1, 2].map((k) => P[v[2]][k] - P[v[0]][k]);
  const du = Math.hypot(...[0, 1, 2].map((k) => (E1[k] * e2[1] - E2[k] * e1[1]) / area));
  const dv = Math.hypot(...[0, 1, 2].map((k) => (E2[k] * e1[0] - E1[k] * e2[0]) / area));
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(...q.map((c) => c[k]))) - 1));
  const hi = [0, 1].map((k) => Math.min((k ? H : W) - 1, Math.ceil(Math.max(...q.map((c) => c[k]))) + 1));
  for (let y = lo[1]; y <= hi[1]; y++) {
    for (let x = lo[0]; x <= hi[0]; x++) {
      const w1 = ((x - q[0][0]) * e2[1] - e2[0] * (y - q[0][1])) / area;
      const w2 = (e1[0] * (y - q[0][1]) - (x - q[0][0]) * e1[1]) / area;
      const w = [1 - w1 - w2, w1, w2];
      if (Math.min(...w) < -0.05) continue;
      const at = (A, k) => w[0] * A[v[0]][k] + w[1] * A[v[1]][k] + w[2] * A[v[2]][k];
      const i = y * W + x;
      const nx = at(nor, 0) / (Math.hypot(at(nor, 0), at(nor, 1), at(nor, 2)) || 1);
      const px = at(P, 0);
      // (face interne d'un membre : presque rien)
      const inner = nx * px < 0 ? 0.25 : 1;
      mask[i] = 1;
      h[i] = anatomy(at(P, 2), at(P, 1));
      for (const [cz, cy, r] of FLAT) flat[i] = Math.max(flat[i], 1 - smooth(0.6 * r, r, Math.hypot(at(P, 2) - cz, at(P, 1) - cy)));
      shade[i] = smooth(0.5, 1, at(P, 1));
      side[i] = smooth(0.12, 0.5, Math.abs(nx)) * inner;
      texel[i * 2] = du;
      texel[i * 2 + 1] = dv;
    }
  }
}

/** Moyenne en boîte (trois passes) limitée aux îlots. */
function islandBlur(src, r) {
  let a = Float32Array.from(src, (x, i) => x * mask[i]);
  let b = Float32Array.from(mask);
  const pass = (f, step, count, lines, stride) => {
    const g = new Float32Array(N);
    for (let l = 0; l < lines; l++) {
      let acc = 0;
      for (let k = -r; k < count; k++) {
        if (k + r < count) acc += f[l * stride + (k + r) * step];
        if (k - r - 1 >= 0) acc -= f[l * stride + (k - r - 1) * step];
        if (k >= 0) g[l * stride + k * step] = acc;
      }
    }
    return g;
  };
  for (let p = 0; p < 3; p++) {
    a = pass(pass(a, 1, W, H, W), W, H, W, 1);
    b = pass(pass(b, 1, W, H, W), W, H, W, 1);
  }
  return a.map((x, i) => (b[i] > 1e-6 ? x / b[i] : 0));
}
const mean = islandBlur(h, AO.blur);

const nOut = Buffer.from(nrm.data);
const dOut = Buffer.from(det.data);
let sum = 0;
let count = 0;
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (!mask[i]) continue;
    const slope = (a, b, size) => {
      const ka = mask[a] ? a : i;
      const kb = mask[b] ? b : i;
      const d = (h[kb] - h[ka]) / Math.max(1e-6, size * (ka === i || kb === i ? 1 : 2));
      return Math.max(-MAX_SLOPE, Math.min(MAX_SLOPE, d * GAIN * side[i]));
    };
    const ax = SIGN[0] * slope(i - 1, i + 1, texel[i * 2]);
    const ay = SIGN[1] * slope(i - W, i + W, texel[i * 2 + 1]);
    const n = [0, 1, 2].map((k) => nrm.data[i * 3 + k] / 127.5 - 1);
    if (n[2] > 0.05 || flat[i] > 0) {
      const keep = (1 - flat[i]) / Math.max(0.05, n[2]);
      const s = [n[0] * keep + ax, n[1] * keep + ay, 1];
      const l = Math.hypot(...s);
      for (let k = 0; k < 3; k++) nOut[i * 3 + k] = Math.round((s[k] / l + 1) * 127.5);
    }
    const ao = Math.max(AO.floor, Math.min(1, 1 + AO.gain * Math.min(0, h[i] - mean[i]) * side[i] * shade[i]));
    dOut[i * 3 + 1] = Math.round((det.data[i * 3 + 1] + (255 - det.data[i * 3 + 1]) * flat[i]) * ao);
    sum += Math.hypot(ax, ay);
    count++;
  }
}
console.log(`pente ajoutée moyenne ${(sum / count).toFixed(3)} sur ${count} texels`);
const webp = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 82, effort: 6 }).toBuffer();
nrmTex.setImage(new Uint8Array(await webp(nOut))).setMimeType('image/webp');
detTex.setImage(new Uint8Array(await webp(dOut))).setMimeType('image/webp');
// Crins du modèle : mesurés (longueur de la queue), jamais dessinés (cartes de horseReal.js) — leurs deux images de 512²
// ne servent à rien.
const mane = doc.getRoot().listMaterials().find((m) => m.getName() === 'horse_mane');
for (const t of [mane?.getBaseColorTexture(), mane?.getNormalTexture()]) t?.dispose();
await io.write(out, doc);
