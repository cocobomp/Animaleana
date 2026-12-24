// La main des soins : node pack.mjs <main.json> <couleur.tga> <relief.tga> <sortie.glb>   (main.json : voir main.py)
// - textures de 512 px : à gauche la main, à droite l'avant-bras nu, peint ici. La couleur est divisée par sa moyenne :
//   il reste le détail de la peau (plis, jointures, ongles), que le jeu multiplie par la peau de l'avatar ;
// - squelette d'une main (17 os), maillage quantifié et compressé (meshopt).
import fs from 'node:fs';

import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [data, colorFile, reliefFile, out] = process.argv.slice(2);
const SIZE = 512;
const SOURCE = 2048;
const HAND = { width: 352, height: 496 }; // (la main dans la planche d'origine : CROP de main.py)
const GAIN = 0.72; // (moyenne du détail : laisse de la place aux parties plus claires, les ongles)
const CONTRAST = 1.4; // (plis, jointures et ongles plus marqués : la main se voit de loin)
/** Près du poignet, la peau rejoint celle de l'avant-bras (m depuis le bord : la planche y a l'ombre d'une manche). */
const RIM = { from: 0.022, to: 0.044 };
const QUALITY = { color: 88, relief: 90 };
const INFLUENCES = 4;

const main = JSON.parse(fs.readFileSync(data, 'utf8'));
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (k) => k * k * (3 - 2 * k);

/** La part de la planche qui porte la main, en pixels RVB (0 à 1). */
async function crop(file) {
  const { width, height, pixels } = readTga(file);
  if (width !== SOURCE || height !== SOURCE) throw new Error(`${file} : ${width} x ${height}`);
  const hand = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .extract({ left: 0, top: 0, ...HAND }).raw().toBuffer();
  return Float32Array.from(hand, (v) => v / 255);
}

/** TGA non compressé, 24 bits (sharp ne le lit pas). */
function readTga(file) {
  const b = fs.readFileSync(file);
  const [width, height, bits, flags] = [b.readUInt16LE(12), b.readUInt16LE(14), b[16], b[17]];
  if (b[2] !== 2 || bits < 24) throw new Error(`${file} : TGA de type ${b[2]}, ${bits} bits`);
  const step = bits / 8;
  const from = 18 + b[0];
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    const row = flags & 0x20 ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const i = from + (row * width + x) * step;
      const o = (y * width + x) * 3;
      [pixels[o], pixels[o + 1], pixels[o + 2]] = [b[i + 2], b[i + 1], b[i]];
    }
  }
  return { width, height, pixels };
}

/** Pour chaque pixel couvert par la main : sa place le long du bras (x, en m) ; NaN ailleurs. */
function alongMap() {
  const map = new Float32Array(SIZE * SIZE).fill(NaN);
  for (const t of main.triangles) {
    const uv = t.map((i) => main.uvs[i].map((v) => v * SIZE));
    if (uv.some(([u]) => u > HAND.width + 1)) continue;
    const xs = t.map((i) => main.positions[i][0]);
    const [[ax, ay], [bx, by], [cx, cy]] = uv;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const lo = [Math.min(ax, bx, cx), Math.min(ay, by, cy)].map((v) => Math.max(0, Math.floor(v) - 1));
    const hi = [Math.max(ax, bx, cx), Math.max(ay, by, cy)].map((v) => Math.min(SIZE - 1, Math.ceil(v) + 1));
    for (let y = lo[1]; y <= hi[1]; y++) {
      for (let x = lo[0]; x <= hi[0]; x++) {
        const p = [x + 0.5, y + 0.5];
        const w1 = ((p[0] - ax) * (cy - ay) - (cx - ax) * (p[1] - ay)) / area;
        const w2 = ((bx - ax) * (p[1] - ay) - (p[0] - ax) * (by - ay)) / area;
        const w0 = 1 - w1 - w2;
        if (Math.min(w0, w1, w2) < -0.3) continue; // (un peu au-delà du bord : pas de liseré)
        const inside = Math.min(w0, w1, w2) >= 0;
        const o = y * SIZE + x;
        if (inside || Number.isNaN(map[o])) map[o] = w0 * xs[0] + w1 * xs[1] + w2 * xs[2];
      }
    }
  }
  return map;
}

/** Grain doux (0 à 1) pour la peau de l'avant-bras. */
function grain(x, y) {
  const at = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - i), smooth(y - j)];
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}

const color = await crop(colorFile);
const relief = await crop(reliefFile);
const along = alongMap();
const rim = Math.min(...main.triangles.flat().filter((i) => main.uvs[i][0] < HAND.width / SIZE).map((i) => main.positions[i][0]));

// (moyenne de la peau vue, en lumière linéaire)
const mean = [0, 0, 0];
let seen = 0;
for (let y = 0; y < HAND.height; y++) {
  for (let x = 0; x < HAND.width; x++) {
    if (Number.isNaN(along[y * SIZE + x])) continue;
    for (let c = 0; c < 3; c++) mean[c] += toLinear(color[(y * HAND.width + x) * 3 + c]);
    seen++;
  }
}
for (let c = 0; c < 3; c++) mean[c] /= seen;

const skin = Buffer.alloc(SIZE * SIZE * 3);
const bumps = Buffer.alloc(SIZE * SIZE * 3);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const o = y * SIZE + x;
    const isHand = x < HAND.width && y < HAND.height;
    const mottle = 1 + 0.05 * (grain(x / 23, y / 41) - 0.5) + 0.04 * (grain(x / 5, y / 7) - 0.5);
    const share = isHand && !Number.isNaN(along[o]) ? smooth(clamp((along[o] - rim - RIM.from) / (RIM.to - RIM.from))) : Number(isHand);
    for (let c = 0; c < 3; c++) {
      const i = isHand ? (y * HAND.width + x) * 3 + c : 0;
      const detail = isHand ? (toLinear(color[i]) / mean[c]) ** CONTRAST : 1;
      skin[o * 3 + c] = Math.round(255 * clamp(toSrgb(clamp(GAIN * (detail * share + mottle * (1 - share))))));
      const flat = c === 2 ? 1 : 0.5;
      const bump = isHand ? relief[i] : flat;
      const turned = c === 1 ? 1 - bump : bump; // (relief DirectX : vert inversé)
      bumps[o * 3 + c] = Math.round(255 * (turned * share + flat * (1 - share)));
    }
  }
}
const webp = (pixels, quality) => sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer();

// ---- le GLB
const doc = new Document();
doc.createBuffer();
const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/webp');
const material = doc.createMaterial('skin').setRoughnessFactor(0.62).setMetallicFactor(0)
  .setBaseColorTexture(texture('skin', await webp(skin, QUALITY.color)))
  .setNormalTexture(texture('relief', await webp(bumps, QUALITY.relief)));
const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(doc.getRoot().listBuffers()[0]);
const joints = [];
const weights = [];
for (const row of main.weights) {
  const best = row.map((w, i) => [w, i]).sort((a, b) => b[0] - a[0]).slice(0, INFLUENCES);
  const sum = best.reduce((s, [w]) => s + w, 0);
  joints.push(...best.map(([w, i]) => (w > 0 ? i : 0)));
  weights.push(...best.map(([w]) => w / sum));
}
const primitive = doc.createPrimitive().setMaterial(material)
  .setAttribute('POSITION', accessor('VEC3', new Float32Array(main.positions.flat())))
  .setAttribute('NORMAL', accessor('VEC3', new Float32Array(main.normals.flat())))
  .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(main.uvs.flat())))
  .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(joints)))
  .setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(weights)))
  .setIndices(accessor('SCALAR', new Uint16Array(main.triangles.flat())));

// (matrices : colonnes = axes de l'os)
const matrixOf = ({ at, basis: b }) => [b[0][0], b[1][0], b[2][0], 0, b[0][1], b[1][1], b[2][1], 0, b[0][2], b[1][2], b[2][2], 0, ...at, 1];
const inverse = (m) => {
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
  const t = [m[12], m[13], m[14]];
  return [...r, ...[0, 1, 2].map((k) => -(r[k] * t[0] + r[4 + k] * t[1] + r[8 + k] * t[2])), 1];
};
const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[Math.floor(i / 4) * 4 + k], 0));
const nodes = new Map(main.names.map((name) => [name, doc.createNode(name)]));
const skinning = doc.createSkin('hand');
const binds = [];
for (const name of main.names) {
  const bone = main.bones[name];
  const world = matrixOf(bone);
  const local = bone.parent ? times(inverse(matrixOf(main.bones[bone.parent])), world) : world;
  nodes.get(name).setMatrix(local);
  if (bone.parent) nodes.get(bone.parent).addChild(nodes.get(name));
  skinning.addJoint(nodes.get(name));
  binds.push(...inverse(world));
}
skinning.setInverseBindMatrices(accessor('MAT4', new Float32Array(binds))).setSkeleton(nodes.get('hand'));
const body = doc.createNode('main').setMesh(doc.createMesh('main').addPrimitive(primitive)).setSkin(skinning);
doc.createScene('main').addChild(nodes.get('hand')).addChild(body);
doc.getRoot().listScenes()[0].setExtras({ gain: GAIN });

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
await io.write(out, doc);
for (const t of doc.getRoot().listTextures()) console.log(t.getName(), t.getSize(), `${(t.getImage().byteLength / 1024).toFixed(1)} Ko`);
console.log('moyenne', mean.map((v) => v.toFixed(3)).join(' '), 'bord', rim.toFixed(4), 'écrit', out, `${(fs.statSync(out).size / 1024).toFixed(0)} Ko`);
if (process.env.PLANCHE) {
  await sharp(skin, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(`${process.env.PLANCHE}-peau.png`);
  await sharp(bumps, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(`${process.env.PLANCHE}-relief.png`);
}
