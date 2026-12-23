// Modèle du jeu → fichier plat lu par Blender (ajuster.py) : robe, yeux et os au repos, en mètres, sans compression.
// node sortir.mjs <entrée.glb> <dossier>
//
// Repère du jeu : x en travers (gauche de la vache : +), y de 0 (sol) vers le haut, z vers la tête.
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
const names = joints.map((j) => j.getName());
const inverse = skin.getInverseBindMatrices();
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[(i % 4) + 4 * k] * b[4 * Math.floor(i / 4) + k], 0));
// (positions quantifiées : os au repos × matrice inverse = la même mise à l'échelle pour tous les os)
const toMetres = mul(joints[0].getWorldMatrix(), inverse.getElement(0, []));
const place = (p) => [0, 1, 2].map((k) => toMetres[k] * p[0] + toMetres[4 + k] * p[1] + toMetres[8 + k] * p[2] + toMetres[12 + k]);
const read = (prim, name) => {
  const a = prim.getAttribute(name);
  return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []).slice());
};
const part = (p) => ({
  pos: read(p, 'POSITION').map(place), nor: read(p, 'NORMAL'), uv: read(p, 'TEXCOORD_0'),
  joints: read(p, 'JOINTS_0'), weights: read(p, 'WEIGHTS_0'), index: Array.from(p.getIndices().getArray()),
});
const full = root.listNodes().find((n) => n.getMesh() && !/lod/.test(n.getName())).getMesh().listPrimitives();
const primOf = (name) => full.find((p) => p.getMaterial()?.getName() === name);
const eye = primOf('cow_eye');
writeFileSync(`${dir}/base.json`, JSON.stringify({
  names,
  heads: joints.map((j) => j.getWorldMatrix().slice(12, 15)),
  toMetres,
  ...part(primOf('cow_coat')),
  eye: eye ? part(eye) : null,
}));
// (masque de l'ancienne robe : taches, peau nue ; relu par peindre.py)
const mask = root.listTextures().find((t) => /^(cow|bull)_mask$/.test(t.getName()));
if (!mask) throw new Error(`texture du masque absente de ${inp}`);
await sharp(mask.getImage()).png().toFile(`${dir}/masque-avant.png`);
// (image de l'œil de la vache : le taureau la prend aussi)
const iris = root.listTextures().find((t) => t.getName() === 'cowEye');
if (iris) writeFileSync(`${dir}/oeil.webp`, iris.getImage());
console.log(`robe : ${primOf('cow_coat').getAttribute('POSITION').getCount()} sommets ; mise à l'échelle ${toMetres.map((x) => x.toFixed(4)).join(' ')}`);
