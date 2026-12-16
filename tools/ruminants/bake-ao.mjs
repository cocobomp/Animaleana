// Occlusion ambiante par sommet des ruminants (vache, taureau, mouton, chèvre), cuite hors ligne et rangée dans leur
// GLB : node tools/ruminants/bake-ao.mjs public/models/cow.glb [--rays 96] [--out autre.glb]
//
// Le maillage de repos (pose de liaison) est chargé comme dans les tests (three.js, GLTFLoader, sans textures). Pour
// chaque sommet de la robe, des rayons partent dans l'hémisphère de sa normale (répartition de Fibonacci, pondérée par
// le cosinus) et cherchent tous les triangles des maillages pleins du modèle (robe, yeux, cornes ; pas la version
// réduite). Deux portées : courte (creux : base des oreilles, orbites, plis de l'aine et de l'aisselle) et longue
// (dessous du ventre, entre les membres, sous la mâchoire). Valeurs lissées par voisinage (sommets soudés par position :
// les coutures des UV gardent la même valeur), puis écrites en attribut « _AO » (VEC4 octets normalisés : R portée
// courte, G portée longue, B et A à 1) dans un nouveau bloc du tampon binaire. Le reste du fichier ne change pas à
// l'octet près (géométrie, squelette, clips, textures). À lancer sur le GLB sorti de pack.mjs / lod.mjs (un GLB qui a
// déjà son attribut _AO est refusé).
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const SHORT_REACH = 0.07; // (× hauteur du modèle)
const LONG_REACH = 0.32;
const SMOOTH_PASSES = 2;
const MIN_AO = 0.18;

const [file, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
const RAYS = Number(opt.rays ?? 96);
const OUT = opt.out ?? file;

function readGlb(buf) {
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const binStart = 20 + jlen;
  const blen = buf.readUInt32LE(binStart);
  const bin = buf.subarray(binStart + 8, binStart + 8 + blen);
  return { json, bin };
}

function writeGlb(json, bin) {
  let js = Buffer.from(JSON.stringify(json), 'utf8');
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const pad = Buffer.alloc((4 - (bin.length % 4)) % 4, 0);
  const b = Buffer.concat([bin, pad]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + b.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(js.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(b.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, js, bh, b]);
}

/** Le GLB sans textures (chargeable dans node). */
function forLoader(json, bin) {
  const j = structuredClone(json);
  delete j.textures;
  delete j.images;
  delete j.samplers;
  for (const m of j.materials ?? []) {
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) {
      delete m.pbrMetallicRoughness.baseColorTexture;
      delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
  }
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].filter((e) => e !== 'EXT_texture_webp');
  const out = writeGlb(j, bin);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

const parse = (ab) => new Promise((resolve, reject) => {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.parse(ab, '', resolve, reject);
});

/** Positions et normales du monde (pose de liaison) d'un maillage. */
function worldVerts(mesh) {
  const g = mesh.geometry;
  const n = g.attributes.position.count;
  const pos = new Float64Array(n * 3);
  const nrm = new Float64Array(n * 3);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v);
    else v.fromBufferAttribute(g.attributes.position, i);
    v.applyMatrix4(mesh.matrixWorld);
    pos.set([v.x, v.y, v.z], i * 3);
    v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
    nrm.set([v.x, v.y, v.z], i * 3);
  }
  return { pos, nrm, n, index: g.index ? g.index.array : null };
}

/** Triangles de tous les maillages pleins, avec une grille uniforme pour ne tester que ceux que le rayon traverse. */
function buildScene(meshes) {
  const tris = [];
  for (const m of meshes) {
    const { pos, index } = worldVerts(m);
    const idx = index ?? Array.from({ length: pos.length / 3 }, (_, i) => i);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3;
      const b = idx[t + 1] * 3;
      const c = idx[t + 2] * 3;
      tris.push(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
    }
  }
  return Float64Array.from(tris);
}

/** Distance au premier triangle touché (Möller-Trumbore), ou Infinity ; tmax : portée. */
function castRay(T, ox, oy, oz, dx, dy, dz, tmax) {
  let best = tmax;
  for (let t = 0; t < T.length; t += 9) {
    const e1x = T[t + 3] - T[t];
    const e1y = T[t + 4] - T[t + 1];
    const e1z = T[t + 5] - T[t + 2];
    const e2x = T[t + 6] - T[t];
    const e2y = T[t + 7] - T[t + 1];
    const e2z = T[t + 8] - T[t + 2];
    const px = dy * e2z - dz * e2y;
    const py = dz * e2x - dx * e2z;
    const pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-12 && det < 1e-12) continue;
    const inv = 1 / det;
    const sx = ox - T[t];
    const sy = oy - T[t + 1];
    const sz = oz - T[t + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (d > 1e-5 && d < best) best = d;
  }
  return best;
}

/** Directions de l'hémisphère +Z, pondérées par le cosinus (Fibonacci). */
function hemisphere(n) {
  const out = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n);
    const a = i * ga;
    out.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(Math.max(0, 1 - r * r))]);
  }
  return out;
}

/** Sommets soudés par position (coutures des UV) : un groupe par position. */
function weldGroups(pos, n) {
  const key = (i) => `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`;
  const map = new Map();
  const group = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = key(i);
    if (!map.has(k)) map.set(k, map.size);
    group[i] = map.get(k);
  }
  return { group, count: map.size };
}

/** Lissage : moyenne avec les voisins du maillage (par groupes soudés). */
function smooth(values, index, weld, passes) {
  const { group, count } = weld;
  let g = new Float64Array(count);
  const k = new Float64Array(count);
  for (let i = 0; i < values.length; i++) {
    g[group[i]] += values[i];
    k[group[i]] += 1;
  }
  for (let i = 0; i < count; i++) g[i] /= k[i];
  const nb = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < index.length; t += 3) {
    const a = group[index[t]];
    const b = group[index[t + 1]];
    const c = group[index[t + 2]];
    nb[a].add(b).add(c);
    nb[b].add(a).add(c);
    nb[c].add(a).add(b);
  }
  for (let p = 0; p < passes; p++) {
    const next = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      let s = g[i] * 2;
      let w = 2;
      for (const j of nb[i]) {
        s += g[j];
        w += 1;
      }
      next[i] = s / w;
    }
    g = next;
  }
  return Float64Array.from(values, (_, i) => g[group[i]]);
}

const buf = fs.readFileSync(file);
const { json, bin } = readGlb(buf);
if (json.meshes.some((m) => m.primitives.some((p) => p.attributes._AO !== undefined))) throw new Error(`${file} : déjà cuit (_AO)`);
const gltf = await parse(forLoader(json, bin));
gltf.scene.updateMatrixWorld(true);
const solid = [];
let master = null;
gltf.scene.traverse((o) => {
  if (!o.isMesh || /lod/i.test(`${o.name} ${o.parent?.name ?? ''}`)) return;
  solid.push(o);
  if (o.isSkinnedMesh && !/eye/i.test(o.material?.name ?? '') && !master) master = o;
});
if (!master) throw new Error(`${file} : pas de maillage skinné`);
const box = new THREE.Box3().setFromObject(master);
const H = box.max.y - box.min.y;
const T = buildScene(solid);
const V = worldVerts(master);
const dirs = hemisphere(RAYS);
const short = new Float64Array(V.n);
const long = new Float64Array(V.n);
const t0 = Date.now();
const tan = new THREE.Vector3();
const bit = new THREE.Vector3();
const nv = new THREE.Vector3();
for (let i = 0; i < V.n; i++) {
  nv.set(V.nrm[i * 3], V.nrm[i * 3 + 1], V.nrm[i * 3 + 2]);
  tan.set(Math.abs(nv.y) < 0.9 ? 0 : 1, Math.abs(nv.y) < 0.9 ? 1 : 0, 0).cross(nv).normalize();
  bit.crossVectors(nv, tan);
  const eps = H * 0.002;
  const ox = V.pos[i * 3] + nv.x * eps;
  const oy = V.pos[i * 3 + 1] + nv.y * eps;
  const oz = V.pos[i * 3 + 2] + nv.z * eps;
  let s = 0;
  let l = 0;
  for (const [a, b, c] of dirs) {
    const dx = tan.x * a + bit.x * b + nv.x * c;
    const dy = tan.y * a + bit.y * b + nv.y * c;
    const dz = tan.z * a + bit.z * b + nv.z * c;
    const hit = castRay(T, ox, oy, oz, dx, dy, dz, H * LONG_REACH);
    if (hit < H * SHORT_REACH) s += 1 - (hit / (H * SHORT_REACH)) * 0.5;
    if (hit < H * LONG_REACH) l += 1 - hit / (H * LONG_REACH);
  }
  short[i] = 1 - s / dirs.length;
  long[i] = 1 - l / dirs.length;
}
const weld = weldGroups(V.pos, V.n);
const sS = smooth(short, V.index, weld, SMOOTH_PASSES);
const sL = smooth(long, V.index, weld, SMOOTH_PASSES + 1);
const bytes = new Uint8Array(V.n * 4);
let mean = 0;
for (let i = 0; i < V.n; i++) {
  const a = Math.max(MIN_AO, sS[i]);
  const b = Math.max(MIN_AO, sL[i]);
  bytes.set([Math.round(a * 255), Math.round(b * 255), 255, 255], i * 4);
  mean += a * b;
}

// Rangement : un bloc à la fin du tampon binaire du GLB (le tampon sans uri ni repli meshopt).
const posAcc = json.meshes.flatMap((m) => m.primitives).find((p) => p.material === json.materials.findIndex((m) => m.name === master.material.name))?.attributes.POSITION;
const binIdx = json.buffers.findIndex((b) => !b.uri && !b.extensions?.EXT_meshopt_compression?.fallback);
const offset = Math.ceil(bin.length / 4) * 4;
const view = json.bufferViews.push({ buffer: binIdx, byteOffset: offset, byteLength: bytes.length, target: 34962 }) - 1;
const acc = json.accessors.push({ bufferView: view, componentType: 5121, normalized: true, count: V.n, type: 'VEC4' }) - 1;
let used = 0;
for (const m of json.meshes) {
  for (const p of m.primitives) {
    if (p.attributes.POSITION !== posAcc) continue;
    p.attributes._AO = acc;
    used++;
  }
}
const newBin = Buffer.concat([bin, Buffer.alloc(offset - bin.length, 0), Buffer.from(bytes)]);
json.buffers[binIdx].byteLength = newBin.length;
fs.writeFileSync(OUT, writeGlb(json, newBin));
console.log(`${file} : ${V.n} sommets, ${T.length / 9} triangles, ${RAYS} rayons, ${((Date.now() - t0) / 1000).toFixed(1)} s ; `
  + `occlusion moyenne ${(mean / V.n).toFixed(3)} ; attribut _AO sur ${used} primitive(s) → ${OUT}`);
