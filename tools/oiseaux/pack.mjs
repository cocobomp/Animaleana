// Compression des oiseaux du jeu (poule, coq, moineau) : node pack.mjs <brut.glb> <sortie.glb> [--tex 512] [--quality 82]
// Repris de tools/chevre/pack.mjs, en plus simple (pas de LOD : quelques milliers de triangles) :
// - canaux d'animation inutiles retirés (échelles ; translations et rotations restées au repos sur tout un clip) ;
// - clés ré-échantillonnées (celles qu'une interpolation linéaire redonne sont retirées) ;
// - carte métal/rugosité retirée, rugosité 0,9 (des plumes, pas du vernis) ;
// - textures en WebP (couleur 512 par défaut, normales moitié), maillage quantifié et compressé (meshopt). Noms des os et des clips gardés.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt } from '@gltf-transform/functions';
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
const TOL_T = 0.0002; // m (avant l'échelle du nœud racine : assez fin pour un oiseau de 15 cm)
const TOL_R = 0.002; // rad
let removed = 0;
let kept = 0;
for (const anim of root.listAnimations()) {
  for (const ch of anim.listChannels()) {
    const node = ch.getTargetNode();
    const path = ch.getTargetPath();
    const o = ch.getSampler().getOutput();
    let drop = path === 'scale' || path === 'weights';
    if (!drop && node) {
      const ref = path === 'translation' ? node.getTranslation() : node.getRotation();
      const el = [];
      let dev = 0;
      for (let i = 0; i < o.getCount(); i++) {
        o.getElement(i, el);
        if (path === 'translation') dev = Math.max(dev, Math.hypot(el[0] - ref[0], el[1] - ref[1], el[2] - ref[2]));
        else {
          const d = Math.abs(el[0] * ref[0] + el[1] * ref[1] + el[2] * ref[2] + el[3] * ref[3]);
          dev = Math.max(dev, 2 * Math.acos(Math.min(1, d)));
        }
      }
      drop = dev < (path === 'translation' ? TOL_T : TOL_R);
    }
    if (drop) {
      const s = ch.getSampler();
      ch.dispose();
      if (!s.listParents().some((p) => p.propertyType === 'AnimationChannel')) s.dispose();
      removed++;
    } else kept++;
  }
}
console.log(`canaux : ${kept} gardés, ${removed} retirés`);
for (const m of root.listMaterials()) {
  if (m.getMetallicRoughnessTexture()) m.setMetallicRoughnessTexture(null);
  if (m.getOcclusionTexture()) m.setOcclusionTexture(null); // (rouge-gorge : la même carte que la rugosité)
  m.setMetallicFactor(0);
  m.setRoughnessFactor(0.9);
}
for (const ext of root.listExtensionsUsed()) {
  if (['KHR_materials_ior', 'KHR_materials_specular'].includes(ext.extensionName)) ext.dispose();
}
const S = Number(opt.tex ?? 512);
const Q = Number(opt.quality ?? 82);
await doc.transform(
  dedup(),
  prune({ keepAttributes: true, keepLeaves: true }),
  resample({ tolerance: 1e-4 }),
  // (les normales : moitié moins fines que la couleur, on ne les voit que de près)
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normal/, quality: Q, effort: 100, resize: [S / 2, S / 2] }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColor/, quality: Q, effort: 100, resize: [S, S] }),
  prune({ keepAttributes: true, keepLeaves: true }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }),
);
for (const t of root.listTextures()) console.log('texture', t.getName(), t.getMimeType(), t.getSize(), (t.getImage()?.byteLength / 1024).toFixed(1) + ' Ko');
let tris = 0;
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  tris += (p.getIndices()?.getCount() ?? 0) / 3;
  console.log('prim', m.getName(), p.getMaterial()?.getName(), p.getAttribute('POSITION').getCount(), 'sommets', (p.getIndices()?.getCount() ?? 0) / 3, 'triangles');
}
console.log('triangles', tris, 'clips', root.listAnimations().map((a) => `${a.getName()}(${a.listChannels().length})`).join(' '));
await io.write(out, doc);
console.log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko');
