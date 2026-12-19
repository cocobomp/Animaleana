// Compression d'un personnage réaliste : node pack.mjs <brut.glb> <sortie.glb> [--tex 1024] [--normal 512] [--quality 84]
// - matières « body » (habits, bras, jambes), « head » (visage, cheveux) et, chez les adultes, « hair » (mèches et cils
//   sur des cartes transparentes) : couleur et relief gardés, en WebP ;
//   le relief du corps est plus petit (plis des habits), celui de la tête garde la taille de la couleur (visage) ;
// - maillage quantifié et compressé (meshopt). Noms des os gardés (le jeu les relie à son squelette) ;
// - ados : masque des régions à teindre (<brut>-mask-<partie>.png, voir ado.py) rangé dans la texture d'occlusion, que
//   le jeu lit comme masque (avatarTint.js) ;
// - repères du personnage (épaules, tête, yeux) gardés dans scene.extras.rbx.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';

const [inp, out, ...rest] = process.argv.slice(2);
const opt = {};
const MASK_QUALITY = 90;
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);
const root = doc.getRoot();
for (const m of root.listMaterials()) {
  m.setMetallicFactor(0);
  m.setMetallicRoughnessTexture(null);
  m.setOcclusionTexture(null);
  // Mèches et cils des adultes (cartes transparentes) : transparence par seuil, vues des deux côtés.
  if (m.getName() === 'hair') m.setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true);
}
const maskFile = (part) => inp.replace(/\.glb$/, `-mask-${part}.png`);
for (const m of root.listMaterials()) {
  const file = maskFile(m.getName() === 'hair' ? 'opacity' : m.getName());
  if (!fs.existsSync(file)) continue;
  const image = await sharp(file).removeAlpha().webp({ quality: MASK_QUALITY, effort: 6 }).toBuffer();
  m.setOcclusionTexture(doc.createTexture(`mask_${m.getName()}`).setImage(image).setMimeType('image/webp'));
}
// Couleur de la tête à part (--head 2048) : le visage n'occupe qu'un quart de la texture.
const H = Number(opt.head ?? 0);
const S = Number(opt.tex ?? 1024);
const N = Number(opt.normal ?? 512);
const Q = Number(opt.quality ?? 84);
const bodyNormal = root.listMaterials().find((m) => m.getName() === 'body')?.getNormalTexture();
if (bodyNormal) bodyNormal.setName('body_normal');
await doc.transform(
  dedup(),
  prune({ keepAttributes: false, keepLeaves: true, keepSolidTextures: true }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /^body_normal$/, quality: Q, effort: 100, resize: [N, N] }),
  // Mèches des ados : 512 suffit (cartes étroites), deux fois moins lourd.
  ...(opt.hair ? [textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /_opacity_color$/, quality: Q, effort: 100, resize: [Number(opt.hair), Number(opt.hair)] })] : []),
  ...(H ? [textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /_head_color$/, quality: Q, effort: 100, resize: [H, H] })] : []),
  textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: H ? /^(?!.*_head_color$)/ : undefined, slots: /^(baseColor|normal)/, quality: Q, effort: 100, resize: [S, S] }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }),
);
for (const t of root.listTextures()) console.log('texture', t.getName(), t.getMimeType(), t.getSize(), (t.getImage()?.byteLength / 1024).toFixed(1) + ' Ko');
for (const me of root.listMeshes()) {
  let tris = 0;
  for (const p of me.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
  console.log('maillage', me.getName(), tris, 'triangles');
}
console.log('repères', JSON.stringify(root.listScenes()[0].getExtras()));
await io.write(out, doc);
console.log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko');
