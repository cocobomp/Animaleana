// Meubles des intérieurs (Poly Haven, CC0) réunis dans un seul public/models/interieurs.glb :
//   node pack.mjs <dossier des modèles Poly Haven> <sortie.glb>
// Le dossier contient un sous-dossier par modèle (<id>/<id>_1k.gltf et ses textures), téléchargé en 1k (voir LISEZMOI.md).
// - Un nœud racine par meuble, nommé par sa clé de jeu (MODELS) ; src/game/models/furnitureKit.js les retrouve par ce nom.
// - L'occlusion ambiante (canal R de « arm ») est multipliée dans la couleur ; les cartes de relief et « arm » sont
//   retirées (rugosité et métal deviennent des valeurs moyennes) : une seule image par matière.
// - Couleurs en WebP (256 ou 512 px), maillages simplifiés (au plus maxTris), quantifiés et compressés (meshopt).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, mergeDocuments, weld, simplify, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node pack.mjs <dossier Poly Haven> <sortie.glb>');

// clé du jeu -> [identifiant Poly Haven, taille des images (px), triangles au plus]
export const MODELS = {
  shelves_steel: ['steel_frame_shelves_01', 512, 2600],
  shelves_display: ['wooden_display_shelves_01', 512, 2400],
  register: ['CashRegister_01', 256, 1800],
  box: ['cardboard_box_01', 256, 500],
  basket: ['wicker_basket_02', 512, 2200],
  plant: ['potted_plant_04', 256, 2400],
  crate_plastic: ['plastic_crate_02', 256, 1200],
  desk: ['metal_office_desk', 512, 2400],
  medkit: ['medical_box', 256, 700],
  bench: ['painted_wooden_bench', 256, 700],
  chair_school: ['SchoolChair_01', 256, 1400],
  crate: ['wooden_crate_02', 512, 1400],
  bucket: ['wooden_bucket_01', 256, 1100],
  cabinet: ['painted_wooden_cabinet', 512, 1400],
  pillows: ['throw_pillows_01', 256, 1800],
  shelves_painted: ['painted_wooden_shelves', 256, 600],
  bowl: ['wooden_bowl_02', 256, 500],
  sofa: ['Sofa_01', 512, 2800],
  armchair: ['ArmChair_01', 512, 2400],
  coffee_table: ['coffee_table_round_01', 512, 1800],
  chair: ['painted_wooden_chair_02', 256, 1300],
  table: ['painted_wooden_table', 512, 700],
  bookshelf: ['wooden_bookshelf_worn', 512, 2800],
  nightstand: ['ClassicNightstand_01', 256, 1400],
  wardrobe: ['painted_wooden_cabinet_02', 512, 1000],
  broom: ['wooden_broom', 256, 1400],
  lantern: ['wooden_lantern_01', 256, 1400],
};
const AO_STRENGTH = 0.8;
const WEBP_QUALITY = 80;

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

/** Moyenne d'un canal (0 à 1) d'une image ; null si l'image est en niveaux de gris (une seule carte). */
async function channelMean(image, channel) {
  const { channels } = await sharp(image).stats();
  return channels.length >= 3 ? channels[channel].mean / 255 : null;
}

/** Couleur × occlusion (canal R de arm), réduite et en WebP. */
async function bakeColor(color, arm, size) {
  const rgb = await sharp(color).resize(size, size, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const ao = arm ? await sharp(arm).resize(size, size, { fit: 'fill' }).extractChannel(0).raw().toBuffer() : null;
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    const k = ao ? 1 - AO_STRENGTH * (1 - ao[i] / 255) : 1;
    for (let c = 0; c < 3; c++) px[i * 3 + c] = Math.round(rgb[i * 3 + c] * k);
  }
  return sharp(px, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: WEBP_QUALITY, effort: 6 }).toBuffer();
}

/** Une matière : AO dans la couleur, rugosité et métal moyens, plus de relief ni de « arm ». */
async function flattenMaterial(m, size) {
  const color = m.getBaseColorTexture();
  const arm = m.getMetallicRoughnessTexture() ?? m.getOcclusionTexture();
  if (arm) {
    const img = arm.getImage();
    const rough = await channelMean(img, 1);
    // (une carte en niveaux de gris : la rugosité seule, sans occlusion ni métal)
    m.setRoughnessFactor(m.getRoughnessFactor() * (rough ?? (await sharp(img).stats()).channels[0].mean / 255));
    m.setMetallicFactor(rough === null ? 0 : m.getMetallicFactor() * await channelMean(img, 2));
  }
  if (color) {
    const ao = arm && (await sharp(arm.getImage()).stats()).channels.length >= 3 ? arm.getImage() : null;
    color.setImage(await bakeColor(color.getImage(), ao, size));
    color.setMimeType('image/webp');
    color.setURI(`${color.getName() || 'color'}.webp`);
  }
  m.setNormalTexture(null);
  m.setMetallicRoughnessTexture(null);
  m.setOcclusionTexture(null);
}

let base = null;
let scene = null;
for (const [key, [id, size, maxTris]] of Object.entries(MODELS)) {
  const part = await io.read(path.join(src, id, `${id}_1k.gltf`));
  for (const m of part.getRoot().listMaterials()) await flattenMaterial(m, size);
  await part.transform(weld());
  let tris = 0;
  for (const mesh of part.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) tris += p.getIndices().getCount() / 3;
  if (tris > maxTris) await part.transform(simplify({ simplifier: MeshoptSimplifier, ratio: maxTris / tris, error: 0.02, lockBorder: false }));
  // Un nœud racine par meuble, nommé par sa clé.
  const root = part.createNode(key);
  const partScene = part.getRoot().listScenes()[0];
  for (const n of partScene.listChildren()) root.addChild(n);
  partScene.addChild(root);
  if (!base) {
    base = part;
    scene = partScene;
  } else {
    const map = mergeDocuments(base, part);
    const merged = map.get(partScene);
    for (const n of merged.listChildren()) scene.addChild(n);
    merged.dispose();
  }
  let after = 0;
  for (const mesh of part.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) after += p.getIndices().getCount() / 3;
  console.log(key, id, Math.round(tris), '→', Math.round(after), 'triangles');
}
for (const s of base.getRoot().listScenes()) if (s !== scene) s.dispose();
await base.transform(unpartition(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, base);
console.log('écrit', out);
