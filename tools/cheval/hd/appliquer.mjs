// Cuisson de Blender (ajuster.py) → modèle du jeu : sommets redessinés, carte de relief et carte de modelé refaites.
// node appliquer.mjs <entrée.glb> <dossier de travail> <sortie.glb>
//
// Os, poids, UV, index, version réduite et allures ne changent pas : seuls bougent les sommets de la robe et leurs
// normales. La normale cuite est « objet » ; elle est ramenée ici dans le repère tangent que three.js calcule au
// chargement (BufferGeometry.computeTangents), sinon les bords d'îlots se verraient. Mêmes tailles d'image qu'avant.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, dir, out] = process.argv.slice(2);
/** normalScale de la robe (horseCoat.js) : les pentes cuites sont divisées d'autant pour ressortir justes à l'écran. */
const GAME_SCALE = 0.55;
/** Part du relief cuit gardée (à 1, les sillons deviennent des traits noirs au soleil rasant). */
const RELIEF = 0.75;
/** Pente la plus raide gardée, et part du relief laissée autour de l'œil (le jeu y ouvre les paupières). */
const MAX_SLOPE = 1.35;
const EYE_KEEP = 0.15;
/** Occlusion (vert du modelé) : force des creux larges et fins, plancher. */
const AO = { wide: 0.65, fine: 0.6, floor: 0.3 };
/** Modelé (rouge) : flou qui efface les traits peints, part gardée de l'ancien, ombre des creux fins, occlusion du fond du naseau. */
const TONE = { blur: 26, keep: 0.55, grain: 2, cavity: 0.4, hole: [0.4, 0.85] };
/**
 * Tronc et haut des membres : muscles et poil de l'ancienne robe remis par-dessus l'anatomie cuite (la référence y est
 * lisse, le corps se lisait en plastique). relief : part des anciennes pentes ; tone : part du modelé moyen repris.
 */
const BODY = { relief: 1, tone: 1 };
const WEBP = { normal: 82, detail: 82 };

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).filter((p) => p.getMaterial()?.getName() === 'horse_coat');
const prim = prims[0];
const mat = prim.getMaterial();
const base = JSON.parse(readFileSync(`${dir}/base.json`));
const made = JSON.parse(readFileSync(`${dir}/sommets.json`));

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Tangentes par sommet, comme three.js : [x, y, z, signe]. */
function tangents(pos, nor, uv, index) {
  const s = pos.map(() => [0, 0, 0]);
  const t = pos.map(() => [0, 0, 0]);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const e1 = sub(pos[b], pos[a]);
    const e2 = sub(pos[c], pos[a]);
    const [u1, v1] = [uv[b][0] - uv[a][0], uv[b][1] - uv[a][1]];
    const [u2, v2] = [uv[c][0] - uv[a][0], uv[c][1] - uv[a][1]];
    const r = 1 / (u1 * v2 - u2 * v1);
    if (!Number.isFinite(r)) continue;
    for (const v of [a, b, c]) {
      for (let k = 0; k < 3; k++) {
        s[v][k] += (e1[k] * v2 - e2[k] * v1) * r;
        t[v][k] += (e2[k] * u1 - e1[k] * u2) * r;
      }
    }
  }
  return pos.map((_, i) => {
    const n = nor[i];
    const d = dot(n, s[i]);
    const tan = unit([0, 1, 2].map((k) => s[i][k] - n[k] * d));
    return [...tan, dot(cross(n, s[i]), t[i]) < 0 ? -1 : 1];
  });
}

const image = async (tex) => {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height };
};
const det = await image(mat.getBaseColorTexture());
const { W, H } = det;
const N = W * H;
const baked = (name) => {
  const b = readFileSync(`${dir}/${name}.f32`);
  return new Float32Array(b.buffer, b.byteOffset, N * 3);
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ramp = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 1 sur le tronc et l'encolure, 0 sur la tête, le bas des membres et la queue. */
const bodyAt = made.pos.map(([, y, z]) => ramp(0.75, 1.0, y) * (1 - ramp(0.7, 0.95, z)));
const trunk = new Float32Array(N);
const oldRelief = await image(mat.getNormalTexture());
if (oldRelief.W !== W || oldRelief.H !== H) throw new Error(`carte de relief ${oldRelief.W}×${oldRelief.H}, modelé ${W}×${H}`);
const wide = baked('occlusion');
const nose = new Float32Array(N); // (1 autour des naseaux)
/** 0 au fond du naseau, 1 ailleurs : sombre et sans relief (peu de texels, sommets serrés). */
const openAt = (i) => 1 - nose[i] * (1 - clamp((wide[i * 3] - TONE.hole[0]) / (TONE.hole[1] - TONE.hole[0]), 0, 1));

// Repère tangent, normale et poids de l'œil portés de chaque triangle à ses texels.
const nor = made.nor.map(unit);
const tan = tangents(made.pos, nor, base.uv, base.index);
const mask = new Uint8Array(N);
const away = new Float32Array(N).fill(1); // (0 sur les paupières)
const slopes = new Float32Array(N * 2);
const objN = baked('normale-objet');
for (let i = 0; i < base.index.length; i += 3) {
  const v = [base.index[i], base.index[i + 1], base.index[i + 2]];
  const q = v.map((k) => [base.uv[k][0] * W - 0.5, base.uv[k][1] * H - 0.5]);
  const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
  if (Math.abs(area) < 1e-9) continue;
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(...q.map((c) => c[k])))));
  const hi = [0, 1].map((k) => Math.min((k ? H : W) - 1, Math.ceil(Math.max(...q.map((c) => c[k])))));
  for (let y = lo[1]; y <= hi[1]; y++) {
    for (let x = lo[0]; x <= hi[0]; x++) {
      const w0 = ((q[1][0] - x) * (q[2][1] - y) - (q[2][0] - x) * (q[1][1] - y)) / area;
      const w1 = ((q[2][0] - x) * (q[0][1] - y) - (q[0][0] - x) * (q[2][1] - y)) / area;
      const w = [w0, w1, 1 - w0 - w1];
      if (Math.min(...w) < -0.01) continue;
      const at = (A) => [0, 1, 2].map((k) => w[0] * A[v[0]][k] + w[1] * A[v[1]][k] + w[2] * A[v[2]][k]);
      const n = unit(at(nor));
      const t = unit(at(tan));
      const b = unit(cross(n, t)).map((c) => c * tan[v[0]][3]);
      const p = y * W + x;
      const o = [0, 1, 2].map((k) => objN[p * 3 + k] * 2 - 1);
      if (Math.hypot(...o) < 0.5) continue;
      const eye = w.reduce((s, c, k) => s + c * made.keep[v[k]], 0);
      nose[p] = w.reduce((s, c, k) => s + c * made.nose[v[k]], 0);
      const z = Math.max(0.12, dot(o, n));
      let sx = dot(o, t) / z / GAME_SCALE;
      let sy = dot(o, b) / z / GAME_SCALE;
      const k = RELIEF * openAt(p) * (EYE_KEEP + (1 - EYE_KEEP) * eye) * Math.min(1, MAX_SLOPE / Math.max(1e-6, Math.hypot(sx, sy)));
      sx *= k;
      sy *= k;
      trunk[p] = w.reduce((s, c, k2) => s + c * bodyAt[v[k2]], 0);
      const old = [0, 1, 2].map((c) => oldRelief.data[p * 3 + c] / 127.5 - 1);
      const share = (BODY.relief * trunk[p]) / Math.max(0.3, old[2]);
      sx += old[0] * share;
      sy += old[1] * share;
      slopes.set([sx, sy], p * 2);
      mask[p] = 1;
      away[p] = eye;
    }
  }
}

/** Flou en boîte (trois passes) limité aux îlots. */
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
  return a.map((x, i) => (b[i] > 1e-3 ? x / b[i] : 0));
}

const fine = baked('cavite');
const L = Float32Array.from({ length: N }, (_, i) => det.data[i * 3] / 255);
const broad = islandBlur(L, TONE.blur);
const near = islandBlur(L, TONE.grain);
const mean = L.reduce((s, x, i) => s + x * mask[i], 0) / mask.reduce((s, x) => s + x, 0);
// (pentes à peine adoucies : pas d'escalier d'un texel au bord des sillons)
const slopeX = islandBlur(slopes.filter((_, i) => i % 2 === 0), 1);
const slopeY = islandBlur(slopes.filter((_, i) => i % 2 === 1), 1);
const nOut = Buffer.alloc(N * 3);
const dOut = Buffer.alloc(N * 3);
for (let i = 0; i < N; i++) {
  if (!mask[i]) continue;
  const n = unit([slopeX[i], slopeY[i], 1]);
  for (let k = 0; k < 3; k++) nOut[i * 3 + k] = Math.round((n[k] + 1) * 127.5);
  const cav = 1 - (1 - clamp(fine[i * 3], 0, 1)) * away[i];
  // (fond d'un trou — naseau, conque de l'oreille : presque noir)
  const hole = 1 - 0.88 * (1 - openAt(i)) * away[i];
  const muscle = (near[i] / Math.max(0.02, broad[i])) ** (BODY.tone * trunk[i]);
  const tone = (mean * (broad[i] / mean) ** TONE.keep * muscle * L[i]) / Math.max(0.02, near[i]) * (1 - TONE.cavity * (1 - cav)) * hole;
  const ao = clamp((1 - AO.wide * (1 - clamp(wide[i * 3], 0, 1)) * away[i]) * (1 - AO.fine * (1 - cav)), AO.floor, 1);
  dOut[i * 3] = dOut[i * 3 + 2] = Math.round(clamp(tone, 0, 1) * 255);
  dOut[i * 3 + 1] = Math.round(ao * 255);
}

/** Hors des îlots : couleur du bord le plus proche (mipmaps et filtrage sans liseré), puis fond uni. */
function bleed(buf, fill, passes = 24) {
  const done = Uint8Array.from(mask);
  for (let p = 0; p < passes; p++) {
    const add = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (done[i]) continue;
        const around = [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1].filter((j) => done[j]);
        if (around.length) add.push([i, [0, 1, 2].map((k) => around.reduce((s, j) => s + buf[j * 3 + k], 0) / around.length)]);
      }
    }
    for (const [i, c] of add) {
      buf.set(c.map(Math.round), i * 3);
      done[i] = 1;
    }
  }
  for (let i = 0; i < N; i++) if (!done[i]) buf.set(fill, i * 3);
}
bleed(nOut, [128, 128, 255]);
bleed(dOut, [Math.round(mean * 255), 255, Math.round(mean * 255)]);

const webp = (buf, quality) => sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer();
mat.getNormalTexture().setImage(new Uint8Array(await webp(nOut, WEBP.normal))).setMimeType('image/webp');
mat.getBaseColorTexture().setImage(new Uint8Array(await webp(dOut, WEBP.detail))).setMimeType('image/webp');

// Sommets : même quantification qu'avant (le squelette la défait), bornés à ce qu'elle sait écrire.
const done = new Set();
let farthest = 0;
for (const p of prims) {
  const pos = p.getAttribute('POSITION');
  const normal = p.getAttribute('NORMAL');
  if (done.has(pos)) continue;
  done.add(pos);
  for (let i = 0; i < made.pos.length; i++) {
    const [x, y, z] = made.pos[i];
    farthest = Math.max(farthest, Math.hypot(...sub(made.pos[i], base.pos[i])));
    pos.setElement(i, [x * base.half, y * base.half + base.y0, z * base.half].map((c) => clamp(c, -1, 1)));
    normal.setElement(i, nor[i]);
  }
}
await io.write(out, doc);
console.log(`écrit ${out} ; sommet le plus déplacé : ${(farthest * 100).toFixed(1)} centièmes ; accesseurs de position : ${done.size}`);
