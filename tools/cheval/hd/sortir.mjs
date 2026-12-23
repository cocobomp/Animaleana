// Modèle du jeu → fichier plat lu par Blender (sculpter.py) : robe et yeux au repos, sans compression.
// node sortir.mjs <entrée.glb> <dossier>
//
// Repère d'anatomie.mjs : x en travers (gauche du cheval : +), y de 0 (sol) à 2 (bout des oreilles), z vers la tête.
import { writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, dir] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const root = (await io.read(inp)).getRoot();
const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
const joints = root.listSkins()[0].listJoints().map((j) => j.getName());
const primOf = (name) => prims.find((p) => p.getMaterial()?.getName() === name);
const read = (prim, name) => {
  const a = prim.getAttribute(name);
  return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []).slice());
};
const coat = primOf('horse_coat');
const raw = read(coat, 'POSITION');
const ys = raw.map((p) => p[1]);
const y0 = Math.min(...ys);
const half = (Math.max(...ys) - y0) / 2;
const place = (p) => [p[0] / half, (p[1] - y0) / half, p[2] / half];
const J = read(coat, 'JOINTS_0');
const W = read(coat, 'WEIGHTS_0');
const share = (test) => J.map((j, i) => j.reduce((s, b, k) => s + (test(joints[b]) ? W[i][k] : 0), 0));
const eye = primOf('horse_eye');
writeFileSync(`${dir}/base.json`, JSON.stringify({
  y0,
  half,
  pos: raw.map(place),
  nor: read(coat, 'NORMAL'),
  uv: read(coat, 'TEXCOORD_0'),
  index: Array.from(coat.getIndices().getArray()),
  ear: share((n) => n.startsWith('Ear')),
  tail: share((n) => n.startsWith('Tail')),
  eyePos: read(eye, 'POSITION').map(place),
  eyeIndex: Array.from(eye.getIndices().getArray()),
}));
const mat = coat.getMaterial();
const png = (tex, name) => sharp(Buffer.from(tex.getImage())).removeAlpha().png().toFile(`${dir}/${name}.png`);
await png(mat.getBaseColorTexture(), 'modele-avant');
await png(mat.getNormalTexture(), 'relief-avant');
console.log(`robe : ${raw.length} sommets`);
