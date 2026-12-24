// Couleur moyenne (linéaire) de chaque case de feuilles de l'atlas, à recopier dans MEAN (src/game/models/treeAtlas.js) :
// node moyennes.mjs <feuillages.webp>
import sharp from 'sharp';

import { CELLS, SIZE } from '../../src/game/models/treeAtlas.js';
import { toLinear } from './toile.mjs';

const { data } = await sharp(process.argv[2]).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [name, [x, y, w, h]] of Object.entries(CELLS)) {
  const sum = [0, 0, 0];
  let cover = 0;
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      const o = (j * SIZE[0] + i) * 4;
      cover += data[o + 3] / 255;
      for (let c = 0; c < 3; c++) sum[c] += toLinear(data[o + c] / 255) * (data[o + 3] / 255);
    }
  }
  console.log(`${name}: [${sum.map((v) => (v / cover).toFixed(3)).join(', ')}],`);
}
