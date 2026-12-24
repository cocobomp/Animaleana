// Tire les silhouettes lointaines (public/textures/feuillages-loin.webp) des formes mêmes du jeu : node silhouettes.mjs
// <feuillages.webp> <sortie.webp> [aperçu.png]. Chaque case de FAR_CELLS (src/game/models/treeFar.js) est l'arbre proche vu
// de côté, sans perspective. R : clarté (en racine), G : neige au plus fort de l'hiver, B : part de feuille, A :
// couverture.
import sharp from 'sharp';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { bambooGeometry, broadGeometry } from '../../src/game/models/broadTrees.js';
import { cypressGeometry, pineGeometry, spruceGeometry } from '../../src/game/models/conifers.js';
import { bushGeometry } from '../../src/game/models/shrubs.js';
import { mulberry32 } from '../../src/sim/rng.js';
import { neutralOf } from '../../src/game/models/treeAtlas.js';
import { FAR_CELLS, FAR_SIZE, footOf } from '../../src/game/models/treeFar.js';
import { render, texture } from './rendu.mjs';

// Rien au bord d'une case (pixels) : la voisine ne déborde pas chez elle quand l'image se réduit.
const EDGE = { side: 2, top: 3, foot: 5 };
const BLEED_PASSES = 6;
// Points pleins tolérés au bord d'une case : au-delà, l'arbre est coupé (agrandir wide ou high dans FAR_CELLS).
const CUT_MAX = 6;
// Clarté moyenne des feuilles attendue par le jeu (LEAF_MEAN, treeFar.js) : une case plus sombre de l'atlas y est ramenée.
const LEAF_LEVEL = 0.51;
const LEAVES = {
  leafy0: 'oakBough', leafy1: 'oakBough', leafy2: 'ovalBough', bush0: 'ovalBough', copse0: 'oakBough', copse1: 'ovalBough', hedge0: 'oakBough', hedge1: 'smallBough', hedge2: 'ovalBough',
};
// Mesuré en jeu, le même chêne en volume puis en silhouette : ce que garde le dessous de la couronne, son dessus, le
// fût ; hauteur de la couronne (part de la case).
const DEEP = { under: 0.48, top: 0.95, wood: 0.72, crown: [0.3, 0.9] };
// Un groupe d'arbres serrés se fait de l'ombre : clarté au ras du sol, et hauteur (m) où elle est entière.
const SHADED = { floor: 0.3, clear: 5.5 };
// En hiver le jour passe entre les fûts, et de loin les rameaux serrés se fondent en une masse douce au bord plumeux :
// rayon du flou (points), part du dessin net gardée, ce que couvre la masse, sa clarté (gain) ; level : celle vers quoi
// tout le bois se rapproche, et de combien (0 : pas du tout).
const BARE = { floor: 0.75, clear: 3 };
const THICKET = { blur: 2, keep: 0.4, fill: 2.6, gain: 2.7, level: [0, 0] };
// (un arbre nu tout seul : on y devine ses branches, à la clarté des mêmes en volume)
const LONE = { blur: 2, keep: 0.65, fill: 1.3, gain: 1, level: [0.09, 0.8] };
const FORMS = {
  spruce: (k) => spruceGeometry(k, 'near'),
  pine: (k) => pineGeometry(k, 'near'),
  cypress: (k) => cypressGeometry(k, 'near'),
  bamboo: (k) => bambooGeometry(k, 'near'),
  leafy: (k) => broadGeometry(k, 'near', { leaves: LEAVES[`leafy${k}`], bark: 'bark' }),
  bare: (k) => broadGeometry(k, 'near', { leaves: null, bark: 'bark' }),
  gum: () => broadGeometry(2, 'near', { leaves: 'hanging', bark: 'paleBark', full: 0.55, hang: true }),
  copse: (k) => copse(k, LEAVES[`copse${k}`]),
  bareCopse: (k) => copse(k, null),
  hedge: (k) => hedge(k, LEAVES[`hedge${k}`]),
  bareHedge: (k) => hedge(k, null),
  bush: () => bushGeometry(0, 'near', LEAVES.bush0),
  bareBush: () => bushGeometry(0, 'near', null),
};

/** Des arbres serrés en une seule géométrie : [géométrie, x, z, taille, clarté] ; plus sombres vers le sol. */
function group(parts, { floor, clear }) {
  const all = mergeGeometries(parts.map(([geometry, x, z, size, light], i) => {
    const one = geometry.clone().rotateY(i * 1.9).scale(size, size, size).translate(x, 0, z);
    const { color } = one.attributes;
    for (let v = 0; v < color.count; v++) color.setX(v, color.getX(v) * light);
    return one;
  }));
  const { position, color } = all.attributes;
  for (let v = 0; v < color.count; v++) {
    const t = Math.min(1, Math.max(0, position.getY(v) / clear));
    color.setX(v, color.getX(v) * (floor + (1 - floor) * t * t * (3 - 2 * t)));
  }
  return all;
}

/** Un pan de bois : de grands arbres derrière, des plus petits et des buissons devant, jusqu'au sol. */
function copse(k, leaves) {
  const rng = mulberry32(k * 31 + 7);
  const tree = (i) => broadGeometry([0, 2, 1][(i + k) % 3], 'near', { leaves, bark: 'bark' });
  const row = (count, make, [z, size, spread]) => Array.from({ length: count }, (_, i) => [make(i), ((i + 0.5) / count - 0.5) * spread + (rng() - 0.5) * 1.4, z + (rng() - 0.5) * 2, size * (0.84 + rng() * 0.34), 0.82 + rng() * 0.36]);
  const under = () => bushGeometry(0, 'near', leaves && 'ovalBough');
  return group([...row(6, tree, [-3, 1, 17.5]), ...row(6, tree, [2, 0.66, 19]), ...row(9, under, [5, 1.7, 21])], leaves ? SHADED : BARE);
}

/** Un bout de haie : des buissons serrés, d'où sort un arbre une fois sur deux (à gauche ou à droite, plus ou moins grand). */
function hedge(k, leaves) {
  const rng = mulberry32(k * 17 + 3);
  const bushes = Array.from({ length: 9 }, (_, i) => [bushGeometry(i % 4, 'near', leaves && 'ovalBough'), (i - 4) * 1.25 + (rng() - 0.5) * 0.5, (rng() - 0.5) * 1.2, 1.15 + rng() * 0.55, 0.85 + rng() * 0.3]);
  const trees = [[-2.8, 0.74], null, [1.9, 0.58]].slice(k, k + 1).filter(Boolean).map(([x, size]) => [broadGeometry(k % 3, 'near', { leaves, bark: 'bark' }), x, -0.6, size, 1]);
  return group([...trees, ...bushes], leaves ? { ...SHADED, clear: 2 } : BARE);
}

const [atlas, out, preview] = process.argv.slice(2);
const mips = await texture(atlas);
const [W, H] = FAR_SIZE;
const data = Buffer.alloc(W * H * 4);

/** Un arbre seul, à côté d'arbres en volume : le dessous de sa couronne et son fût aussi sombres que les leurs (DEEP). */
function deepen(px, { w, h }) {
  const { lerp, smoothstep } = THREE.MathUtils;
  for (let o = 0; o < px.length; o += 4) {
    const up = 1 - Math.floor(o / 4 / w) / h;
    const leaf = px[o + 3] ? px[o + 2] / px[o + 3] : 0;
    px[o] *= lerp(DEEP.wood, lerp(DEEP.under, DEEP.top, smoothstep(up, ...DEEP.crown)), leaf);
  }
  return px;
}

/** Une passe de flou, de rayon reach, sur les mesures prémultipliées, le long de step (1 : en ligne ; w : en colonne). */
function blurred(px, { w, h }, { step, reach }) {
  const out = new Float32Array(px.length);
  for (let i = 0; i < w * h; i++) {
    const at = step === 1 ? i % w : Math.floor(i / w);
    const end = step === 1 ? w : h;
    for (let k = -reach; k <= reach; k++) {
      if (at + k < 0 || at + k >= end) continue;
      for (let c = 0; c < 4; c++) out[i * 4 + c] += px[(i + k * step) * 4 + c] / (2 * reach + 1);
    }
  }
  return out;
}

/** Fond les rameaux nus en une masse douce (look : THICKET ou LONE). */
const thicket = (look) => (px, size) => {
  const { blur, keep, fill, gain, level } = look;
  let soft = px;
  for (const step of [1, size.w, 1, size.w]) soft = blurred(soft, size, { step, reach: blur });
  const out = new Float32Array(px.length);
  for (let o = 0; o < px.length; o += 4) {
    const cover = Math.min(1, soft[o + 3] * fill * (1 - keep) + px[o + 3] * keep);
    const each = (c) => soft[o + c] / Math.max(1e-4, soft[o + 3]);
    out.set([THREE.MathUtils.lerp(each(0) * gain, ...level) * cover, each(1) * cover, each(2) * cover, cover], o);
  }
  return out;
};

const FINISH = { leafy: deepen, bare: thicket(LONE), bareBush: thicket(LONE), bareCopse: thicket(THICKET), bareHedge: thicket(THICKET) };

/** Dessine l'arbre d'une case et l'y range. */
function drawCell(name, cell) {
  const { at: [x, y, w, h], wide, high } = cell;
  const foot = footOf(cell);
  const [, form, shape] = name.match(/^([a-zA-Z]+)(\d?)$/);
  const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, high - foot, -foot, 0.1, 60);
  camera.position.set(0, 0, 30);
  const gain = LEAVES[name] ? LEAF_LEVEL * neutralOf(LEAVES[name])[1] : 1;
  const drawn = render(FORMS[form](Number(shape)), mips, camera, { w, h, gain }).px;
  const finish = FINISH[form] ?? ((px) => px);
  const px = finish(drawn, { w, h });
  let cut = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4;
      const cover = px[o + 3];
      const d = ((y + j) * W + x + i) * 4;
      const isEdge = i < EDGE.side || i >= w - EDGE.side || j < EDGE.top || j >= h - EDGE.foot;
      if (cover > 0) [Math.sqrt(px[o] / cover), px[o + 1] / cover, px[o + 2] / cover].forEach((v, c) => { data[d + c] = Math.round(255 * Math.min(1, v)); });
      data[d + 3] = isEdge ? 0 : Math.round(255 * Math.min(1, cover));
      if (cover > 0.5 && (i === EDGE.side || i === w - EDGE.side - 1 || j === EDGE.top)) cut++;
    }
  }
  if (cut > CUT_MAX) console.warn(`${name} : coupé au bord de sa case (${cut} points)`);
}

/** Sous les pixels vides, les mesures du voisin le plus proche : pas de liseré sombre. */
function bleed() {
  const was = Buffer.from(data);
  const isEmpty = (o) => !was[o] && !was[o + 1] && !was[o + 2] && !was[o + 3];
  for (let i = W; i < W * (H - 1); i++) {
    if (!isEmpty(i * 4)) continue;
    const near = [-4, 4, -W * 4, W * 4].map((d) => i * 4 + d).find((o) => !isEmpty(o));
    if (near !== undefined) was.copy(data, i * 4, near, near + 3);
  }
}

for (const [name, cell] of Object.entries(FAR_CELLS)) drawCell(name, cell);
for (let pass = 0; pass < BLEED_PASSES; pass++) bleed();
const image = () => sharp(data, { raw: { width: W, height: H, channels: 4 } });
await image().webp({ quality: 82, alphaQuality: 84, effort: 6, smartSubsample: true }).toFile(out);
if (preview) await image().flatten({ background: '#30507a' }).png().toFile(preview);
