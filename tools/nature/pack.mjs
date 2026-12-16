// Végétation et rochers de la ferme : une partie du « Stylized Nature MegaKit » de Quaternius (CC0, version gratuite),
// réunie dans un seul public/models/nature.glb.
//   node pack.mjs <dossier glTF du kit> <sortie.glb>
// - Un nœud par modèle, nommé d'après sa clé (MODELS ci-dessous) ; gltfNature.js les retrouve par ce nom.
// - Feuillages : les images colorées (« _C ») sont remplacées par leurs versions blanches : le jeu teinte chaque arbre
//   (saison, variations) par instance.
// - Arbres : écorce simplifiée (moitié des sommets), et une version lointaine « <clé>_lod » (écorce au huitième) ;
//   le feuillage (quelques centaines de cartes) reste entier.
// - Textures en WebP (écorce 512, relief 256, feuillages 256 à 512, dégradé de l'herbe 64), maillages quantifiés et
//   compressés (meshopt).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, mergeDocuments, unpartition, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node pack.mjs <dossier glTF> <sortie.glb>');

// clé du jeu -> fichier du kit
const MODELS = {
  oak_1: 'CommonTree_1', oak_2: 'CommonTree_2', oak_3: 'CommonTree_3', oak_4: 'CommonTree_4', oak_5: 'CommonTree_5',
  fir_1: 'Pine_1', fir_2: 'Pine_2', fir_3: 'Pine_3',
  shrub: 'Bush_Common', shrub_flowers: 'Bush_Common_Flowers',
  grass_short: 'Grass_Common_Short', grass_tall: 'Grass_Common_Tall', grass_wispy: 'Grass_Wispy_Short',
  flowers_a: 'Flower_3_Group', flowers_b: 'Flower_4_Group', fern: 'Fern_1', clover: 'Clover_1',
  stone_1: 'Rock_Medium_1', stone_2: 'Rock_Medium_2', stone_3: 'Rock_Medium_3',
  pebble_1: 'Pebble_Round_1', pebble_2: 'Pebble_Round_3', pebble_3: 'Pebble_Square_2',
};
// Images colorées -> versions blanches (teintées par le jeu).
const WHITE = { 'Leaves_NormalTree_C.png': 'Leaves_NormalTree.png', 'Leaf_Pine_C.png': 'Leaf_Pine.png', 'Leaves_TwistedTree_C.png': 'Leaves_TwistedTree.png' };
// Taille des images (px) par nom d'image du kit (le reste : 512).
const SIZE = { Grass: 64, Leaves_NormalTree: 256, Leaf_Pine: 256, Leaves_TwistedTree: 256, Bark_NormalTree_Normal: 256, PathRocks_Diffuse: 256 };

// Écorce gardée (part des triangles ; erreur permise, en part de la taille du modèle) : de près et au loin.
const BARK_NEAR = { ratio: 0.5, error: 0.006 };
const BARK_FAR = { ratio: 0.14, error: 0.03 };

/**
 * Simplifie un maillage d'écorce. L'écorce est pleine de coutures de texture (sommets doublés) qu'une simplification
 * ordinaire ne touche pas : on prend la simplification « sloppy » de meshoptimizer, qui ignore la topologie.
 */
function simplifyBark(prim, { ratio, error }) {
  const pos = prim.getAttribute('POSITION');
  const positions = new Float32Array(pos.getCount() * 3);
  const el = [];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, el);
    positions.set(el, i * 3);
  }
  const indices = new Uint32Array(prim.getIndices().getArray());
  const target = Math.floor((indices.length / 3) * ratio) * 3;
  const [out] = MeshoptSimplifier.simplifySloppy(indices, positions, 3, null, target, error);
  prim.getIndices().setArray(pos.getCount() > 65535 ? out : new Uint16Array(out));
  compactPrimitive(prim);
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

const doc = await io.read(path.join(src, `${MODELS.oak_1}.gltf`));
const first = doc.getRoot().listScenes()[0];
for (const [key, file] of Object.entries(MODELS)) {
  const part = key === 'oak_1' ? doc : await io.read(path.join(src, `${file}.gltf`));
  if (part !== doc) {
    const map = mergeDocuments(doc, part);
    const scene = map.get(part.getRoot().listScenes()[0]);
    for (const n of scene.listChildren()) first.addChild(n);
    scene.dispose();
  }
}
// Nœuds nommés par clé (un nœud racine par modèle, dans l'ordre de MODELS).
const roots = first.listChildren();
Object.keys(MODELS).forEach((key, i) => roots[i].setName(key));

const isBark = (prim) => /^Bark/.test(prim.getMaterial()?.getName() ?? '');
for (const node of roots) {
  if (!/^(oak|fir)_/.test(node.getName())) continue;
  const mesh = node.getMesh();
  const far = doc.createMesh(`${mesh.getName()}_lod`);
  for (const prim of mesh.listPrimitives()) {
    // (copies propres, accesseurs compris : la quantification d'un accesseur partagé le transformerait deux fois)
    const copy = prim.clone();
    for (const sem of copy.listSemantics()) copy.setAttribute(sem, prim.getAttribute(sem).clone());
    copy.setIndices(prim.getIndices().clone());
    if (!isBark(prim)) {
      far.addPrimitive(copy);
      continue;
    }
    simplifyBark(copy, BARK_FAR);
    far.addPrimitive(copy);
    simplifyBark(prim, BARK_NEAR);
  }
  first.addChild(doc.createNode(`${node.getName()}_lod`).setMesh(far));
}

for (const tex of doc.getRoot().listTextures()) {
  const uri = path.basename(tex.getURI() || '');
  if (WHITE[uri]) {
    tex.setImage(fs.readFileSync(path.join(src, WHITE[uri])));
    tex.setURI(WHITE[uri]);
  }
  const name = path.basename(tex.getURI(), '.png');
  tex.setName(name);
  const s = SIZE[name] ?? 512;
  const img = await sharp(tex.getImage()).resize(s, s, { fit: 'fill' }).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toBuffer();
  tex.setImage(img);
  tex.setMimeType('image/webp');
  tex.setURI(`${name}.webp`);
}
// Couleurs de sommets toutes blanches (feuillages, fleurs) : inutiles ; les autres (ombre de l'écorce, dégradé de
// l'herbe) passent en octets.
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const c = prim.getAttribute('COLOR_0');
    if (!c) continue;
    const el = [];
    let white = true;
    const bytes = new Uint8Array(c.getCount() * 4);
    for (let i = 0; i < c.getCount(); i++) {
      c.getElement(i, el);
      if (el.some((v, k) => k < 3 && v < 0.999)) white = false;
      for (let k = 0; k < 4; k++) bytes[i * 4 + k] = Math.round(Math.min(1, Math.max(0, el[k] ?? 1)) * 255);
    }
    if (white) prim.setAttribute('COLOR_0', null);
    else c.setType('VEC4').setArray(bytes).setNormalized(true);
  }
}
await doc.transform(
  dedup(),
  prune({ keepAttributes: true, keepLeaves: false }),
  unpartition(),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizationVolume: 'mesh' }),
);
await io.write(out, doc);
let tris = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
for (const t of doc.getRoot().listTextures()) console.log('texture', t.getName(), t.getSize()?.join('×'), `${(t.getImage().byteLength / 1024).toFixed(1)} Ko`);
console.log(`${Object.keys(MODELS).length} modèles, ${tris} triangles, ${(fs.statSync(out).size / 1024).toFixed(0)} Ko`);
