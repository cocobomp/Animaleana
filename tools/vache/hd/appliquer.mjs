// Peau allégée (basse.json) et cartes peintes (peindre.py) → modèle du jeu.
// node appliquer.mjs <entrée.glb> <dossier de travail> <sortie.glb>
//
// Os et allures ne changent pas, sauf la base des cornes, avancée à celle de la référence (os sans animation). Les yeux
// du jeu sont agrandis au globe de la référence. Sortie sans version réduite ni _AO : lod.mjs puis bake-ao.mjs ensuite.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, dir, out] = process.argv.slice(2);
const SIZE = 1024;
const MASK_SIZE = 512;
const EYE_IMAGE = 256; // (œil ajouté au taureau)
/** Globe (m) : centre et rayon de celui de la référence, élargi comme les paupières ; regard ; iris dans l'image. */
const COW_EYE = { at: [0.0957, 1.2452, 0.9042], r: 0.0377, look: [0.77, -0.02, 0.64], rings: 7, turns: 14, open: 1.45, iris: 0.86, uv: [0.392, 0.484], uvR: 0.322, uvMax: 0.37 };
const MAX_SLOPE = 1.6;
const WEBP = { normal: 84, grain: 82, mask: 88 };

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];
const base = JSON.parse(readFileSync(`${dir}/base.json`));
const made = JSON.parse(readFileSync(`${dir}/basse.json`));
/** (taureau : taureau.py donne ses yeux ; leur image vient de la vache) */
const EYE = { ...COW_EYE, ...made.eye };
const N = SIZE * SIZE;
const floats = (name) => {
  const b = readFileSync(`${dir}/${name}.f32`);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const covered = readFileSync(`${dir}/couvert.u8`);

const sub = (a, b) => a.map((x, k) => x - b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((x) => x / (Math.hypot(...a) || 1));
const mix = (w, a) => [0, 1, 2].map((k) => w[0] * a[0][k] + w[1] * a[1][k] + w[2] * a[2][k]);

/**
 * Normales du repère du jeu → carte tangente. Sans tangentes dans le fichier, three.js prend pour axes les gradients de
 * u et de v sur chaque face, à la même échelle ; GLTFLoader retourne l'axe v.
 */
function tangentMap(object) {
  const map = new Float32Array(N * 3);
  const { uv, index } = made;
  const { pos, nor } = made.from ?? made;
  for (let i = 0; i < index.length; i += 3) {
    const v = index.slice(i, i + 3);
    const [a, b, c] = v.map((k) => pos[k]);
    const q = v.map((k) => [uv[k][0] * SIZE - 0.5, uv[k][1] * SIZE - 0.5]);
    const [e1, e2] = [sub(b, a), sub(c, a)];
    const face = cross(e1, e2);
    const f2 = dot(face, face);
    const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (f2 < 1e-16 || Math.abs(area) < 1e-9) continue;
    const [g1, g2] = [cross(e2, face), cross(face, e1)];
    const gradient = (k) => g1.map((x, j) => (x * (q[1][k] - q[0][k]) + g2[j] * (q[2][k] - q[0][k])) / f2);
    const [gu, gv] = [gradient(0), gradient(1)];
    const size = Math.max(Math.hypot(...gu), Math.hypot(...gv));
    const [T, B] = [gu.map((x) => x / size), gv.map((x) => x / size)];
    const [tt, tb, bb] = [dot(T, T), dot(T, B), dot(B, B)];
    const det = Math.max(0.02, tt * bb - tb * tb);
    const [xs, ys] = [q.map((p) => p[0]), q.map((p) => p[1])];
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(SIZE - 1, Math.ceil(Math.max(...ys))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(SIZE - 1, Math.ceil(Math.max(...xs))); x++) {
        const w0 = ((q[1][0] - x) * (q[2][1] - y) - (q[2][0] - x) * (q[1][1] - y)) / area;
        const w1 = ((q[2][0] - x) * (q[0][1] - y) - (q[0][0] - x) * (q[2][1] - y)) / area;
        const w = [w0, w1, 1 - w0 - w1];
        const p = y * SIZE + x;
        if (Math.min(...w) < -0.02 || !covered[p]) continue;
        const n = unit(mix(w, v.map((k) => nor[k])));
        const o = [0, 1, 2].map((k) => object[p * 3 + k]);
        const d = sub(o.map((c2) => c2 / Math.max(0.25, dot(o, n))), n);
        const [dt, db] = [dot(d, T), dot(d, B)];
        const s = [(dt * bb - db * tb) / det, -(db * tt - dt * tb) / det];
        const k = Math.min(1, MAX_SLOPE / Math.max(1e-6, Math.hypot(...s)));
        map.set(unit([s[0] * k, s[1] * k, 1]), p * 3);
      }
    }
  }
  return map;
}

/** Hors des îlots : couleur du bord le plus proche, puis fond. */
function bleed(data, channels, fill, isSet) {
  let edge = [];
  const done = Uint8Array.from({ length: N }, (_, i) => (isSet(i) ? 1 : 0));
  for (let pass = 0; pass < 24; pass++) {
    edge = [];
    for (let i = SIZE; i < N - SIZE; i++) {
      if (done[i]) continue;
      const near = [i - 1, i + 1, i - SIZE, i + SIZE].filter((j) => done[j]);
      if (near.length) edge.push([i, near]);
    }
    for (const [i, near] of edge) for (let k = 0; k < channels; k++) data[i * channels + k] = near.reduce((s, j) => s + data[j * channels + k], 0) / near.length;
    for (const [i] of edge) done[i] = 1;
  }
  for (let i = 0; i < N; i++) if (!done[i]) data.set(fill, i * channels);
  return data;
}

const image = (data, code) => sharp(Buffer.from(Uint8Array.from(data, (x) => Math.round(Math.min(1, Math.max(0, code(x))) * 255))), { raw: { width: SIZE, height: SIZE, channels: 3 } });
const toSrgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
const normal = tangentMap(floats('normale'));
bleed(normal, 3, [0, 0, 1], (i) => normal[i * 3 + 2] > 0);
const isCovered = (i) => covered[i] === 1;
const grain = bleed(floats('grain'), 3, [0.5, 0.5, 0.5], isCovered);
const mask = bleed(floats('masque'), 3, [0, 0, 0], isCovered);

const node = root.listNodes().find((n) => n.getMesh() && !/lod/.test(n.getName()));
const primOf = (name) => node.getMesh().listPrimitives().find((p) => p.getMaterial()?.getName() === name);
const coat = primOf('cow_coat');
const mat = coat.getMaterial();
const store = async (texture, sharpImage, quality) => texture.setImage(new Uint8Array(await sharpImage.webp({ quality, effort: 6 }).toBuffer())).setMimeType('image/webp');
await store(mat.getNormalTexture(), image(normal, (x) => x * 0.5 + 0.5), WEBP.normal);
await store(mat.getBaseColorTexture(), image(grain, toSrgb), WEBP.grain);
await store(mat.getOcclusionTexture(), image(mask, (x) => x).resize(MASK_SIZE, MASK_SIZE), WEBP.mask);

// Version réduite et anciens attributs retirés.
for (const n of root.listNodes().filter((k) => /lod/.test(k.getName()))) {
  const m = n.getMesh();
  n.dispose();
  for (const p of m?.listPrimitives() ?? []) p.dispose();
  m?.dispose();
}
const M = base.toMetres;
const pack = (p) => [0, 1, 2].map((k) => Math.round(Math.min(1, Math.max(-1, (p[k] - M[12 + k]) / M[k * 5])) * 32767));
const accessor = (name, type, array, normalized = false) => doc.createAccessor(name).setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
const weights = made.weights.map((w) => {
  const q = w.map((x) => Math.round(x * 255));
  q[0] += 255 - q.reduce((s, x) => s + x, 0);
  return q;
});
const fresh = {
  POSITION: accessor('cow_pos', 'VEC3', Int16Array.from(made.pos.flatMap(pack)), true),
  NORMAL: accessor('cow_nor', 'VEC3', Int8Array.from(made.nor.flatMap((n) => unit(n).map((x) => Math.round(x * 127)))), true),
  TEXCOORD_0: accessor('cow_uv', 'VEC2', Uint16Array.from(made.uv.flat().map((x) => Math.round(x * 65535))), true),
  JOINTS_0: accessor('cow_joints', 'VEC4', Uint8Array.from(made.joints.flat())),
  WEIGHTS_0: accessor('cow_weights', 'VEC4', Uint8Array.from(weights.flat()), true),
};
for (const name of coat.listSemantics()) {
  const old = coat.getAttribute(name);
  coat.setAttribute(name, fresh[name] ?? null);
  old.dispose();
}
coat.getIndices().dispose();
coat.setIndices(accessor('cow_index', 'SCALAR', Uint16Array.from(made.index)));

/** Calotte de l'œil gauche (side 1) ou droit (-1), tournée vers le regard, iris au centre. */
function eyeCap(side, first) {
  const axis = unit([EYE.look[0] * side, EYE.look[1], EYE.look[2]]);
  const u = unit(cross([0, 1, 0], axis));
  const v = cross(axis, u);
  const cap = { nor: [axis], uv: [EYE.uv], index: [] };
  for (let ring = 1; ring <= EYE.rings; ring++) {
    const angle = (EYE.open * ring) / EYE.rings;
    const spread = Math.min(EYE.uvMax, (EYE.uvR * angle) / EYE.iris);
    for (let k = 0; k < EYE.turns; k++) {
      const [c, d] = [Math.cos((k / EYE.turns) * 2 * Math.PI), Math.sin((k / EYE.turns) * 2 * Math.PI)];
      cap.nor.push(axis.map((x, a) => x * Math.cos(angle) + (u[a] * c + v[a] * d) * Math.sin(angle)));
      cap.uv.push([EYE.uv[0] + c * spread, EYE.uv[1] - d * spread]);
      const at = (g, m) => first + (g ? 1 + (g - 1) * EYE.turns + (m % EYE.turns) : 0);
      cap.index.push(at(ring - 1, k), at(ring, k), at(ring, k + 1));
      if (ring > 1) cap.index.push(at(ring - 1, k), at(ring, k + 1), at(ring - 1, k + 1));
    }
  }
  cap.pos = cap.nor.map((n) => n.map((x, a) => EYE.at[a] * (a ? 1 : side) + x * EYE.r));
  return cap;
}
async function newEyePrim() {
  const picture = await sharp(readFileSync(`${dir}/oeil.webp`)).resize(EYE_IMAGE, EYE_IMAGE).webp({ quality: 88 }).toBuffer();
  const texture = doc.createTexture('cowEye').setImage(new Uint8Array(picture)).setMimeType('image/webp');
  const prim = doc.createPrimitive().setMaterial(doc.createMaterial('cow_eye').setBaseColorTexture(texture).setMetallicFactor(0));
  node.getMesh().addPrimitive(prim);
  root.listScenes()[0].getExtras().cow.eyes = [1, -1].map((side) => [EYE.at[0] * side, EYE.at[1], EYE.at[2]]);
  return prim;
}
const eyePrim = primOf('cow_eye') ?? (await newEyePrim());
const left = eyeCap(1, 0);
const right = eyeCap(-1, left.pos.length);
const both = (k) => [...left[k], ...right[k]];
const headOnly = both('pos').map(() => [base.names.indexOf('head'), 0, 0, 0]);
const eyeData = {
  POSITION: accessor('eye_pos', 'VEC3', Int16Array.from(both('pos').flatMap(pack)), true),
  NORMAL: accessor('eye_nor', 'VEC3', Int8Array.from(both('nor').flat().map((x) => Math.round(x * 127))), true),
  TEXCOORD_0: accessor('eye_uv', 'VEC2', Uint16Array.from(both('uv').flat().map((x) => Math.round(x * 65535))), true),
  JOINTS_0: accessor('eye_joints', 'VEC4', Uint8Array.from(headOnly.flat())),
  WEIGHTS_0: accessor('eye_weights', 'VEC4', Uint8Array.from(headOnly.flatMap(() => [255, 0, 0, 0])), true),
};
for (const name of eyePrim.listSemantics()) eyePrim.getAttribute(name).dispose();
for (const [name, data] of Object.entries(eyeData)) eyePrim.setAttribute(name, data);
eyePrim.getIndices()?.dispose();
eyePrim.setIndices(accessor('eye_index', 'SCALAR', Uint16Array.from(both('index'))));

// Base des cornes : os et matrice de liaison déplacés ensemble.
const skin = root.listSkins()[0];
const inverse = skin.getInverseBindMatrices();
skin.listJoints().forEach((joint, i) => {
  const to = made.hornHeads[joint.getName()];
  if (!to) return;
  const world = joint.getWorldMatrix();
  const shift = sub(to, world.slice(12, 15));
  const parent = joint.getParentNode().getWorldMatrix();
  const local = [0, 1, 2].map((k) => dot(parent.slice(k * 4, k * 4 + 3), shift) / dot(parent.slice(k * 4, k * 4 + 3), parent.slice(k * 4, k * 4 + 3)));
  joint.setTranslation(joint.getTranslation().map((x, k) => x + local[k]));
  const m = inverse.getElement(i, []);
  const turn = [0, 1, 2].map((r) => [0, 1, 2].reduce((s, k) => s + world[r * 4 + k] * shift[k], 0) / dot(world.slice(r * 4, r * 4 + 3), world.slice(r * 4, r * 4 + 3)));
  for (let r = 0; r < 3; r++) m[12 + r] -= turn[r];
  inverse.setElement(i, m);
});
await io.write(out, doc);
console.log(`écrit ${out} : ${made.index.length / 3} triangles, ${made.pos.length} sommets`);
