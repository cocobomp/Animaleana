// Relief du poil des lapins : node fur_maps.mjs <lapin.glb> <sortie.glb> [--size 1024] [--normal 512] [--quality 84]
//
// Les deux modèles d'origine n'ont qu'une texture de couleur (photo de pelage : 1024 px pour le lapin de Dakota, 256 px
// pour le bélier de FourthGreen) : vus de près dans les soins, ils paraissaient en plâtre, sans le relief des mèches.
// - Couleur : agrandie à --size (Lanczos), puis le grain fin des poils y est rendu (accentuation douce) — le bélier passe
//   de 256 à 512 px, sa texture ne bave plus en taches floues de près.
// - Normales : tirées de la luminance de la photo (le poil clair est en relief, le creux entre les mèches sombre) :
//   hauteur = luminance un peu lissée moins sa moyenne large (seul le grain des mèches reste, pas les taches de la robe),
//   pentes de Sobel, normale de tangente (convention glTF, +Y vers le haut de la texture), --normal px.
// Le jeu recolore la robe par le shader (rabbitCoat.js) : le grain de la couleur y est gardé, les normales s'y ajoutent
// telles quelles (role 'fur' : normalMap du GLB, normalScale 0,8).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, out, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
const SIZE = +(opt.size ?? 1024);
const NSIZE = +(opt.normal ?? 512);
const QUALITY = +(opt.quality ?? 84);
// pente de la hauteur (0..1 de luminance par texel) vers la normale : plus fort, mèches plus marquées
const STRENGTH = +(opt.strength ?? 5);
// rayon (texels de la carte de normales) de la moyenne large retirée de la hauteur
const WIDE = +(opt.wide ?? 6);

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);

// Bords des îlots de la texture (passage brusque du pelage au fond uni) : pente de la luminance lissée au-delà de
// EDGE (0..1 par texel), élargis de EDGE_GROW texels ; le relief y est effacé (sinon un bourrelet suit chaque couture).
const EDGE = 0.045;
const EDGE_GROW = 4;

/** Hauteur du poil (Float32Array n×n) : luminance lissée moins sa moyenne large, effacée au bord des îlots. */
async function furHeight(img, n) {
  const grey = (sigma) => sharp(img).resize(n, n, { kernel: 'lanczos3' }).greyscale().blur(sigma).raw().toBuffer();
  const [lum, wide, soft] = await Promise.all([grey(0.6), grey(WIDE), grey(1.5)]);
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = (lum[i] - wide[i]) / 255;
  const edge = new Uint8Array(n * n);
  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      if (Math.hypot(soft[i + 1] - soft[i - 1], soft[i + n] - soft[i - n]) / 510 > EDGE) edge[i] = 1;
    }
  }
  // (fondu : le relief revient sur EDGE_GROW texels autour des bords)
  const keep = new Float32Array(n * n).fill(1);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!edge[y * n + x]) continue;
      for (let dy = -EDGE_GROW; dy <= EDGE_GROW; dy++) {
        for (let dx = -EDGE_GROW; dx <= EDGE_GROW; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const k = Math.min(1, Math.hypot(dx, dy) / (EDGE_GROW + 1));
          const j = yy * n + xx;
          keep[j] = Math.min(keep[j], k);
        }
      }
    }
  }
  for (let i = 0; i < n * n; i++) h[i] *= keep[i];
  return h;
}

/** Carte de normales (RGB) d'une hauteur : pentes de Sobel, bords repliés (la texture se répète par îlots). */
function normalsOf(h, n) {
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  const rgb = Buffer.alloc(n * n * 3);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8;
      // (image : y vers le bas ; glTF : +Y de la tangente vers le haut de la texture)
      let nx = -dx * STRENGTH;
      let ny = dy * STRENGTH;
      const len = Math.hypot(nx, ny, 1);
      nx /= len;
      ny /= len;
      const o = (y * n + x) * 3;
      rgb[o] = Math.round((nx * 0.5 + 0.5) * 255);
      rgb[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      rgb[o + 2] = Math.round((0.5 / len + 0.5) * 255);
    }
  }
  return rgb;
}

for (const m of doc.getRoot().listMaterials()) {
  if (m.getName() !== 'rabbit_coat') continue;
  const tex = m.getBaseColorTexture();
  if (!tex) continue;
  const src = Buffer.from(tex.getImage());
  const [w] = tex.getSize();
  if (w < SIZE) {
    const up = await sharp(src).resize(SIZE, SIZE, { kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.6, m2: 1.2 }).webp({ quality: QUALITY }).toBuffer();
    tex.setImage(up).setMimeType('image/webp');
    console.log(`couleur : ${w} → ${SIZE} px, ${(up.length / 1024).toFixed(0)} Ko`);
  }
  const h = await furHeight(src, NSIZE);
  const nrm = await sharp(normalsOf(h, NSIZE), { raw: { width: NSIZE, height: NSIZE, channels: 3 } }).webp({ quality: QUALITY }).toBuffer();
  const nt = doc.createTexture('rabbit_fur_normal').setImage(nrm).setMimeType('image/webp');
  m.setNormalTexture(nt).setNormalScale(1);
  // (mêmes coordonnées et même échantillonnage que la couleur)
  m.getNormalTextureInfo().setTexCoord(m.getBaseColorTextureInfo().getTexCoord());
  console.log(`normales : ${NSIZE} px, ${(nrm.length / 1024).toFixed(0)} Ko`);
}
await io.write(out, doc);
