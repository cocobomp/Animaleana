// Dessin hors navigateur des mesures d'un arbre (clarté, neige, part de feuille, couverture), vu de côté et sans
// perspective, avec les photos de l'atlas : ce que silhouettes.mjs range dans feuillages-loin.webp.
import sharp from 'sharp';
import * as THREE from 'three';

import { cellOf } from '../../src/game/models/treeAtlas.js';
import { ALPHA_CUT, ALPHA_MIP_BOOST, EDGE_ON, HAZE, UNDER_SHADE } from '../../src/game/models/treeMaterial.js';
import { half, toLinear } from './toile.mjs';

const LUMA = [0.2126, 0.7152, 0.0722];

/** Une image et ses réductions, en flottants linéaires. */
export async function texture(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Float32Array.from(data, (v, i) => (i % 4 === 3 ? v / 255 : toLinear(v / 255)));
  const mips = [{ w: info.width, h: info.height, px }];
  while (mips.at(-1).w > 4) mips.push(half(mips.at(-1)));
  return mips;
}

/** Clarté et couverture de l'image au point (u, v), par interpolation. */
function sample(mip, u, v) {
  const [x, y] = [u * mip.w - 0.5, (1 - v) * mip.h - 0.5];
  const ix = Math.max(0, Math.min(mip.w - 2, Math.floor(x)));
  const iy = Math.max(0, Math.min(mip.h - 2, Math.floor(y)));
  const [fx, fy] = [Math.min(1, Math.max(0, x - ix)), Math.min(1, Math.max(0, y - iy))];
  const o = (iy * mip.w + ix) * 4;
  const row = mip.w * 4;
  const at = (c) => (mip.px[o + c] * (1 - fx) + mip.px[o + 4 + c] * fx) * (1 - fy) + (mip.px[o + row + c] * (1 - fx) + mip.px[o + row + 4 + c] * fx) * fy;
  return { light: LUMA.reduce((sum, k, c) => sum + k * at(c), 0), green: at(1), alpha: at(3) };
}

// Un rameau nu ne couvre que sa part de chaque point (comme en jeu) : un tirage par point et par carte, pour que plusieurs
// rameaux l'un devant l'autre le remplissent peu à peu.
const TWIGS = cellOf('brushwood');
const isTwig = (u, v) => u > TWIGS.u && v > TWIGS.v && u < TWIGS.u + TWIGS.w && v < TWIGS.v + TWIGS.h;
const draw = (x, y, card) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + card * 37.719) * 43758.5453;
  return n - Math.floor(n);
};

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Part de neige au point p (repère de l'arbre), au plus fort de l'hiver : la même formule que SNOW de treeMaterial.js. */
function snowAt(p, { snow, leaf, green, under }) {
  const [x, y, z] = [p.x * 2.6, p.y * 2.6, p.z * 2.6];
  const drift = 0.5 + 0.28 * Math.sin(x + 1.7 * Math.sin(z * 0.8)) * Math.sin(z * 1.1 + y) + 0.22 * Math.sin(x * 2.7 + y * 3.1) * Math.sin(z * 2.9);
  const holds = -0.42 + ((green - 0.42) * 1.5 - 0.08) * leaf;
  return smooth(0, 0.3, snow * (1 - 0.55 * under) * 1.05 - drift * 0.55 + holds);
}

/**
 * Une carte (coins a, b, c) vue par une caméra qui regarde vers -z : à quel point elle montre son dessous (0 : dessus ou
 * debout), et ce qu'il en reste si elle est vue par la tranche.
 */
function seen(a, b, c) {
  const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  return { under: 1 - smooth(-0.65, 0.05, face.z < 0 ? -face.y : face.y), edgeOn: smooth(...EDGE_ON, Math.abs(face.z)) };
}

/** Les sommets de la géométrie à l'écran : x, y (pixels) et profondeur. */
function project(geometry, camera, W, H) {
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  return Array.from({ length: p.count }, (_, i) => {
    v.fromBufferAttribute(p, i).applyMatrix4(view);
    return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H, v.z];
  });
}

/** Un triangle de la carte card : écrit ses mesures là où il passe devant ce qui est déjà dessiné. */
function triangle(out, corners, { at, uv, measures, points, card }, mips) {
  const [a, b, c] = corners.map((i) => at[i]);
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-6) return;
  const [ua, ub, uc] = corners.map((i) => [uv.getX(i), uv.getY(i)]);
  const texels = Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1])) * mips[0].w * mips[0].h;
  const lod = Math.max(0, 0.5 * Math.log2(texels / Math.abs(area)));
  const mip = mips[Math.min(mips.length - 1, Math.round(lod))];
  const [pa, pb, pc] = corners.map((i) => points[i]);
  const { under, edgeOn } = seen(pa, pb, pc);
  const isBare = isTwig((ua[0] + ub[0] + uc[0]) / 3, (ua[1] + ub[1] + uc[1]) / 3);
  const p = new THREE.Vector3();
  const span = (k, max) => [Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), Math.min(max - 1, Math.ceil(Math.max(a[k], b[k], c[k])))];
  const [[x0, x1], [y0, y1]] = [span(0, out.W), span(1, out.H)];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const wb = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
      const wc = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
      const wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const i = y * out.W + x;
      const depth = wa * a[2] + wb * b[2] + wc * c[2];
      if (depth >= out.depth[i]) continue;
      const { light, green, alpha } = sample(mip, wa * ua[0] + wb * ub[0] + wc * uc[0], wa * ua[1] + wb * ub[1] + wc * uc[1]);
      const [shade, snow, leaf] = [0, 1, 2].map((k) => wa * measures.getComponent(corners[0], k) + wb * measures.getComponent(corners[1], k) + wc * measures.getComponent(corners[2], k));
      if (isBare && alpha * HAZE.gain * edgeOn <= draw(x, y, card)) continue;
      if (!isBare && alpha * (leaf > 0.5 ? (1 + lod * ALPHA_MIP_BOOST) * edgeOn : 1) < ALPHA_CUT) continue;
      out.depth[i] = depth;
      p.set(0, 0, 0).addScaledVector(pa, wa).addScaledVector(pb, wb).addScaledVector(pc, wc);
      out.px.set([light * shade * (1 + (out.gain - 1) * leaf) * (1 - UNDER_SHADE * under * leaf), snowAt(p, { snow, leaf, green, under }) * (isBare ? HAZE.snow : 1), leaf, 1], i * 4);
    }
  }
}

/**
 * Les mesures (RGBA flottant, prémultiplié) d'une géométrie de cartes, sur w × h pixels ; fine : pixels par côté de pixel ;
 * gain : ce qui multiplie la clarté des feuilles.
 */
export function render(geometry, mips, camera, { w, h, fine = 4, gain = 1 }) {
  const [W, H] = [w * fine, h * fine];
  const out = { W, H, gain, depth: new Float32Array(W * H).fill(Infinity), px: new Float32Array(W * H * 4) };
  const { position, uv, color } = geometry.attributes;
  const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  const parts = { at: project(geometry, camera, W, H), uv, measures: color, points };
  const index = geometry.index.array;
  for (let f = 0; f < index.length; f += 3) triangle(out, [index[f], index[f + 1], index[f + 2]], { ...parts, card: Math.floor(f / 6) }, mips);
  let img = { w: W, h: H, px: out.px };
  for (let k = fine; k > 1; k /= 2) img = half(img);
  return img;
}
