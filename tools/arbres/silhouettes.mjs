// Tire les silhouettes lointaines (public/textures/feuillages-loin.webp) des formes mêmes du jeu : node silhouettes.mjs
// <feuillages.webp> <sortie.webp> [aperçu.png]. Chaque case de FAR_CELLS (src/game/models/treeFar.js) est l'arbre proche vu
// de côté, sans perspective. R : clarté (en racine), G : neige au plus fort de l'hiver, B : part de feuille, A :
// couverture.
import sharp from 'sharp';
import * as THREE from 'three';

import { bambooGeometry, broadGeometry } from '../../src/game/models/broadTrees.js';
import { cypressGeometry, pineGeometry, spruceGeometry } from '../../src/game/models/conifers.js';
import { bushGeometry } from '../../src/game/models/shrubs.js';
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
const LEAVES = { leafy0: 'oakBough', leafy1: 'oakBough', leafy2: 'ovalBough', bush0: 'smallBough' };
const FORMS = {
  spruce: (k) => spruceGeometry(k, 'near'),
  pine: (k) => pineGeometry(k, 'near'),
  cypress: (k) => cypressGeometry(k, 'near'),
  bamboo: (k) => bambooGeometry(k, 'near'),
  leafy: (k) => broadGeometry(k, 'near', { leaves: LEAVES[`leafy${k}`], bark: 'bark' }),
  bare: (k) => broadGeometry(k, 'near', { leaves: null, bark: 'bark' }),
  gum: () => broadGeometry(2, 'near', { leaves: 'hanging', bark: 'paleBark', full: 0.55, hang: true }),
  bush: () => bushGeometry(0, 'near', LEAVES.bush0),
  bareBush: () => bushGeometry(0, 'near', null),
};

const [atlas, out, preview] = process.argv.slice(2);
const mips = await texture(atlas);
const [W, H] = FAR_SIZE;
const data = Buffer.alloc(W * H * 4);

/** Dessine l'arbre d'une case et l'y range. */
function drawCell(name, cell) {
  const { at: [x, y, w, h], wide, high } = cell;
  const foot = footOf(cell);
  const [, form, shape] = name.match(/^([a-zA-Z]+)(\d?)$/);
  const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, high - foot, -foot, 0.1, 60);
  camera.position.set(0, 0, 30);
  const gain = LEAVES[name] ? LEAF_LEVEL * neutralOf(LEAVES[name])[1] : 1;
  const { px } = render(FORMS[form](Number(shape)), mips, camera, { w, h, gain });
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
