// Le GLB d'un personnage réaliste (human_*.glb) chargé dans node (tests) : sans ses textures (le décodage des images
// WebP demande un navigateur), avec la géométrie et le squelette. Même méthode que realDogGltf.js.
import fs from 'node:fs';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { glbJson } from './realDogGltf.js';

const GLB_HEADER = 20; // (en-tête du fichier, puis longueur et type du premier bloc)

/** GLB sans textures (images, échantillonneurs, cartes des matières). */
function withoutTextures(buf) {
  const json = glbJson(buf);
  for (const k of ['textures', 'images', 'samplers']) delete json[k];
  json.materials = (json.materials ?? []).map(({ name }) => ({ name }));
  for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = (json[k] ?? []).filter((e) => e !== 'EXT_texture_webp');
  let js = Buffer.from(JSON.stringify(json), 'utf8');
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, ' ')]);
  const rest = buf.subarray(GLB_HEADER + buf.readUInt32LE(12));
  const head = Buffer.from(buf.subarray(0, GLB_HEADER));
  head.writeUInt32LE(GLB_HEADER + js.length + rest.length, 8);
  head.writeUInt32LE(js.length, 12);
  const out = Buffer.concat([head, js, rest]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

/** Le GLB d'un personnage (id de CHARACTERS : ado_fille2…). */
export function loadHumanGltf(id) {
  const file = new URL(`../../public/models/human_${id}.glb`, import.meta.url);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => loader.parse(withoutTextures(fs.readFileSync(file)), '', resolve, reject));
}
