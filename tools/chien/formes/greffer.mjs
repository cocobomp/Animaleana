// Greffe des formes de tête (sorties d'ajuster.py) dans un GLB du jeu, sans toucher au reste :
//   node greffer.mjs <jeu.glb> <sortie.glb> <forme1.json> [forme2.json…]
// Chaque forme devient un attribut _FORME_<nom> (entiers sur 16 bits) de la primitive du pelage ; déplacement des os, de
// la truffe et taille de l'œil vont dans les extras de la scène. Données du fichier gardées telles quelles (non
// re-quantifiées) ; refaisable sur sa propre sortie. (Dépendances : comme pack.mjs, voir build.sh.)
import { readFileSync } from 'node:fs';

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [inp, out, ...files] = process.argv.slice(2);
if (!files.length) {
  console.error('node greffer.mjs <jeu.glb> <sortie.glb> <forme.json…>');
  process.exit(1);
}
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(inp);
const root = doc.getRoot();
const scene = root.getDefaultScene() ?? root.listScenes()[0];
const coat = root.listNodes().filter((n) => n.getMesh() && n.getSkin() && n.getName() !== 'dog_lod')
  .flatMap((n) => n.getMesh().listPrimitives()).find((p) => p.getMaterial()?.getName() === 'dog_coat');
for (const semantic of coat.listSemantics().filter((s) => s.startsWith('_FORME_'))) coat.getAttribute(semantic).dispose();
const formes = {};
for (const file of files) {
  const { forme, pas, ecarts, os, truffe, oeil } = JSON.parse(readFileSync(file, 'utf8'));
  const count = coat.getAttribute('POSITION').getCount();
  if (ecarts.length !== count * 3) throw new Error(`${file} : ${ecarts.length / 3} sommets, ${count} attendus`);
  coat.setAttribute(`_FORME_${forme.toUpperCase()}`, doc.createAccessor(`forme_${forme}`)
    .setType('VEC3').setArray(Int16Array.from(ecarts)).setBuffer(root.listBuffers()[0]));
  formes[forme] = { pas, os, truffe, oeil };
}
scene.setExtras({ ...scene.getExtras(), formes });
await io.write(out, doc);
