// Mouton ou chèvre du jeu → fichiers plats lus par Blender (affiner.py) : robe et os au repos, en mètres, avec tous les
// attributs par sommet, la cible de forme et les deux images.
// node sortir.mjs <entrée.glb> <dossier>
import { writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, dir] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const root = (await io.read(inp)).getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[(i % 4) + 4 * k] * b[4 * Math.floor(i / 4) + k], 0));
const toMetres = mul(joints[0].getWorldMatrix(), skin.getInverseBindMatrices().getElement(0, []));
const turn = (p) => [0, 1, 2].map((k) => toMetres[k] * p[0] + toMetres[4 + k] * p[1] + toMetres[8 + k] * p[2]);
const place = (p) => turn(p).map((x, k) => x + toMetres[12 + k]);
const read = (a) => Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []).slice());
const node = root.listNodes().find((n) => n.getMesh() && n.getSkin() && !/lod/.test(n.getName()));
const prim = node.getMesh().listPrimitives()[0];
const get = (k) => read(prim.getAttribute(k));
const target = prim.listTargets()[0];
const extra = Object.fromEntries(['_WOOL', '_HEAD', '_LEG', '_HOOF'].filter((k) => prim.getAttribute(k)).map((k) => [k, get(k)]));
// (cibles de forme du fichier : mouton tondu, cornes de la chèvre brune)
const targets = prim.listTargets().map((t) => ({
  name: t.getName(), pos: t.getAttribute('POSITION') ? read(t.getAttribute('POSITION')).map(turn) : null, nor: t.getAttribute('NORMAL') ? read(t.getAttribute('NORMAL')) : null,
}));
writeFileSync(`${dir}/base.json`, JSON.stringify({
  names: joints.map((j) => j.getName()), heads: joints.map((j) => j.getWorldMatrix().slice(12, 15)), toMetres,
  pos: get('POSITION').map(place), nor: get('NORMAL'), uv: get('TEXCOORD_0'), joints: get('JOINTS_0'), weights: get('WEIGHTS_0'),
  index: Array.from(prim.getIndices().getArray()), extra, targets,
}));
const mat = prim.getMaterial();
await sharp(mat.getBaseColorTexture().getImage()).removeAlpha().png().toFile(`${dir}/couleur.png`);
await sharp(mat.getNormalTexture().getImage()).removeAlpha().png().toFile(`${dir}/normale.png`);
console.log(`${inp} : ${get('POSITION').length} sommets, ${prim.getIndices().getCount() / 3} triangles, cibles ${target ? targets.map((t) => t.name).join(',') : 'aucune'}, ${prim.listSemantics().join(' ')}`);
