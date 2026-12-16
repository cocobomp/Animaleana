// Compression du corps des personnages : node pack.mjs <brut.glb> <sortie.glb> [--tex 1024] [--quality 86]
// - matières gardées par nom (skin, top, bottom, shoes, sole) ; seule la peau a des textures (détail et normales) ;
// - textures en WebP, maillage quantifié et compressé (meshopt). Noms des os gardés (le jeu les relie à son squelette).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';

const [inp, out, ...rest] = process.argv.slice(2);
const opt = {};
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
  if (m.getName() !== 'skin') {
    m.setBaseColorTexture(null);
    m.setNormalTexture(null);
  }
  m.setMetallicRoughnessTexture(null);
  m.setOcclusionTexture(null);
}
const S = Number(opt.tex ?? 1024);
const Q = Number(opt.quality ?? 86);
await doc.transform(
  dedup(),
  prune({ keepAttributes: false, keepLeaves: true }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(baseColor|normal)/, quality: Q, effort: 100, resize: [S, S] }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }),
);
for (const t of root.listTextures()) console.log('texture', t.getName(), t.getMimeType(), t.getSize(), (t.getImage()?.byteLength / 1024).toFixed(1) + ' Ko');
for (const me of root.listMeshes()) {
  let tris = 0;
  for (const p of me.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
  console.log('maillage', me.getName(), tris, 'triangles');
}
await io.write(out, doc);
console.log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko');
