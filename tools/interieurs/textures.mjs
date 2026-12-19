// Sols et lambris des intérieurs (ambientCG, CC0) : node textures.mjs <dossier des sources> <dossier de sortie>
// Une matière par sous-dossier, telle que décompressée depuis https://ambientcg.com/get?file=<Id>_1K-JPG.zip.
// Couleur × occlusion ambiante, en WebP 512 px : public/textures/int-<nom>.webp (lues par src/game/models/furnitureKit.js).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node textures.mjs <sources> <sortie>');

// nom dans le jeu -> matière ambientCG
const TEXTURES = {
  parquet: 'WoodFloor051',
  planches: 'WoodFloor043',
  carrelage: 'Tiles107',
  dalles: 'Tiles040',
  lambris: 'PaintedWood007C',
};
const SIZE = 512;
const AO_STRENGTH = 0.75;
const QUALITY = 82;

fs.mkdirSync(out, { recursive: true });
for (const [name, id] of Object.entries(TEXTURES)) {
  const file = (kind) => path.join(src, id, `${id}_1K-JPG_${kind}.jpg`);
  const rgb = await sharp(file('Color')).resize(SIZE, SIZE, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const ao = fs.existsSync(file('AmbientOcclusion'))
    ? await sharp(file('AmbientOcclusion')).resize(SIZE, SIZE, { fit: 'fill' }).extractChannel(0).raw().toBuffer()
    : null;
  const px = Buffer.alloc(SIZE * SIZE * 3);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const k = ao ? 1 - AO_STRENGTH * (1 - ao[i] / 255) : 1;
    for (let c = 0; c < 3; c++) px[i * 3 + c] = Math.round(rgb[i * 3 + c] * k);
  }
  const target = path.join(out, `int-${name}.webp`);
  await sharp(px, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: QUALITY, effort: 6 }).toFile(target);
  console.log(target, fs.statSync(target).size);
}
