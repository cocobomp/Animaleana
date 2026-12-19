// Ne garde dans nature.glb que les modèles dont le jeu se sert (les arbres et les arbustes viennent du code :
// src/game/models/leafyTree.js, bareTree.js). Les données compressées sont recopiées telles quelles.
//   node tools/nature/prune.mjs public/models/nature.glb fern clover flowers_a flowers_b stone_1 stone_2 stone_3
import { readFileSync, writeFileSync } from 'node:fs';

const MESHOPT = 'EXT_meshopt_compression';
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const HEADER = 12;
const CHUNK_HEADER = 8;

const [file, ...keep] = process.argv.slice(2);
if (!file || !keep.length) throw new Error('usage : node prune.mjs <fichier.glb> <nœud> [<nœud>…]');

const glb = readFileSync(file);
const jsonLength = glb.readUInt32LE(HEADER);
const gltf = JSON.parse(glb.subarray(HEADER + CHUNK_HEADER, HEADER + CHUNK_HEADER + jsonLength));
const bin = glb.subarray(HEADER + CHUNK_HEADER * 2 + jsonLength);

/** Garde les éléments de gltf[kind] demandés, dans l'ordre, et donne leur nouveau numéro. */
function sweep(kind, used) {
  const ids = [...new Set(used.filter((i) => i !== undefined))].sort((a, b) => a - b);
  const all = gltf[kind] ?? [];
  if (ids.length) gltf[kind] = ids.map((i) => all[i]);
  else delete gltf[kind];
  return (i) => (i === undefined ? undefined : ids.indexOf(i));
}

const missing = keep.filter((name) => !gltf.nodes.some((n) => n.name === name));
if (missing.length) throw new Error(`Absent de ${file} : ${missing.join(', ')}`);
gltf.nodes = gltf.nodes.filter((n) => keep.includes(n.name));
gltf.scenes = [{ ...gltf.scenes[0], nodes: gltf.nodes.map((_, i) => i) }];
gltf.scene = 0;

const toMesh = sweep('meshes', gltf.nodes.map((n) => n.mesh));
for (const n of gltf.nodes) n.mesh = toMesh(n.mesh);
const prims = gltf.meshes.flatMap((m) => m.primitives);

const toMaterial = sweep('materials', prims.map((p) => p.material));
const toAccessor = sweep('accessors', prims.flatMap((p) => [p.indices, ...Object.values(p.attributes)]));
for (const p of prims) {
  p.material = toMaterial(p.material);
  p.indices = toAccessor(p.indices);
  for (const k of Object.keys(p.attributes)) p.attributes[k] = toAccessor(p.attributes[k]);
}

const slots = gltf.materials.flatMap((m) => [m.normalTexture, m.occlusionTexture, m.emissiveTexture,
  m.pbrMetallicRoughness?.baseColorTexture, m.pbrMetallicRoughness?.metallicRoughnessTexture].filter(Boolean));
const toTexture = sweep('textures', slots.map((s) => s.index));
for (const s of slots) s.index = toTexture(s.index);
const webp = (t) => t.extensions?.EXT_texture_webp;
const toImage = sweep('images', gltf.textures.flatMap((t) => [t.source, webp(t)?.source]));
const toSampler = sweep('samplers', gltf.textures.map((t) => t.sampler));
for (const t of gltf.textures) {
  t.source = toImage(t.source);
  t.sampler = toSampler(t.sampler);
  if (webp(t)) webp(t).source = toImage(webp(t).source);
}

const holders = [...gltf.accessors, ...gltf.images];
const toView = sweep('bufferViews', holders.map((h) => h.bufferView));
for (const h of holders) h.bufferView = toView(h.bufferView);

const parts = [];
let size = 0;
for (const view of gltf.bufferViews) {
  const place = view.extensions?.[MESHOPT] ?? view;
  const from = place.byteOffset ?? 0;
  const data = bin.subarray(from, from + place.byteLength);
  place.byteOffset = size;
  const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4);
  data.copy(padded);
  parts.push(padded);
  size += padded.length;
}
gltf.buffers[0].byteLength = size;

const text = JSON.stringify(gltf);
const json = Buffer.from(text.padEnd(text.length + ((4 - (Buffer.byteLength(text) % 4)) % 4), ' '));
const chunk = (type, data) => {
  const head = Buffer.alloc(CHUNK_HEADER);
  head.writeUInt32LE(data.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, data]);
};
const body = Buffer.concat([chunk(JSON_CHUNK, json), chunk(BIN_CHUNK, Buffer.concat(parts))]);
const header = Buffer.from(glb.subarray(0, HEADER));
header.writeUInt32LE(HEADER + body.length, 8);
writeFileSync(file, Buffer.concat([header, body]));
console.log(`${file} : ${glb.length} -> ${HEADER + body.length} octets, ${gltf.nodes.length} modèles`);
