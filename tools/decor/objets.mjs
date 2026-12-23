// Objets de la cour (Poly Haven, CC0) réunis dans un seul public/models/cour.glb, et leurs deux matières calculées
// (foin et tôle galvanisée : public/textures/bld-hay*.webp, bld-metal*.webp) :
//   node objets.mjs <dossier des modèles Poly Haven> <dossier public>
// Un sous-dossier par modèle (<id>/<id>.gltf en 1k et ses textures ; alpha.png en plus pour les plantes).
// - Toutes les images vont dans UN atlas (couleur × occlusion et alpha, relief, rugosité et métal) : une seule matière,
//   donc un seul appel de dessin pour tous les objets de la cour (src/game/models/yardKit.js les fusionne).
// - Un nœud par objet, nommé par sa clé, posé sur y = 0 et centré ; maillages simplifiés, quantifiés, compressés.
import path from 'node:path';

import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node objets.mjs <dossier Poly Haven> <public>');

const ATLAS = 1536;
const GRID = 4; // cases par côté ; une demi-case : case + 0.0, 0.5
const CELL = ATLAS / GRID;
const GUTTER = 3;
const AO_STRENGTH = 0.85;

// clé -> { id, nodes (motif des nœuds gardés), tris (au plus), error (écart permis en simplifiant), cells : [matière (motif), colonne, ligne, taille en cases], plant }
const PIECES = {
  barrel: { id: 'wine_barrel_01', tris: 640, error: 0.2, cells: [[/./, 0, 0, 1]] },
  bucket: { id: 'wooden_bucket_01', tris: 700, cells: [[/./, 1, 0, 1]] },
  pot: { id: 'planter_pot_clay', tris: 420, cells: [[/./, 2, 0, 1]] },
  planter: { id: 'planter_box_02', tris: 700, cells: [[/./, 3, 0, 1]] },
  can: { id: 'watering_can_metal_01', tris: 900, cells: [[/./, 0, 1, 1]] },
  crate: { id: 'wooden_crate_01', tris: 700, cells: [[/./, 1, 1, 1]] },
  stone: { id: 'moon_rock_02', tris: 150, cells: [[/./, 2, 1, 1]] },
  boots: { id: 'rubber_boots', nodes: /dirt/, tris: 640, cells: [[/./, 3, 1, 0.5]] },
  spade: { id: 'rusted_spade_01', tris: 450, cells: [[/./, 3.5, 1, 0.5]] },
  tyre: { id: 'old_tyre', tris: 500, cells: [[/./, 3, 1.5, 0.5]] },
  sorrel: { id: 'shrub_sorrel_01', nodes: /_e$/, tris: 320, cells: [[/./, 0, 2, 1]], plant: true },
  fern: { id: 'fern_02', nodes: /_a$/, tris: 420, cells: [[/./, 1, 2, 1]], plant: true },
  gazania: { id: 'flower_gazania', nodes: /_d_/, tris: 640, cells: [[/./, 2, 2, 1]], plant: true },
  bench: {
    id: 'modular_street_seating', nodes: /^(crossbar|legs_double|legs_single|back_support_[rl]|arm_rest_0[12]|seat|seat_back)$/, tris: 1000, error: 0.1,
    cells: [[/timber/, 3, 2, 1], [/armrests/, 0, 3, 0.5], [/supports/, 0.5, 3, 0.5]],
  },
  picnic: { id: 'wooden_picnic_table', tris: 1300, cells: [[/table_table|top/, 1, 3, 1], [/bottom/, 0, 3.5, 0.5]] },
};

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const layers = { color: [], normal: [], orm: [] };

/** Pixels bruts d'une image à la taille px (channels : 3 ou 1). */
const pixels = (img, px, channels = 3) => {
  let s = sharp(img).resize(px, px, { fit: 'fill' }).removeAlpha();
  if (channels === 1) s = s.extractChannel(0);
  return s.raw().toBuffer();
};

/** Range les images d'une matière dans sa case de l'atlas. */
async function stamp(m, id, [, cx, cy, size], isPlant) {
  const px = Math.round(CELL * size) - GUTTER * 2;
  const at = { left: Math.round(cx * CELL), top: Math.round(cy * CELL) };
  const raw = (data, channels) => sharp(data, { raw: { width: px, height: px, channels } })
    .extend({ top: GUTTER, bottom: GUTTER, left: GUTTER, right: GUTTER, extendWith: 'copy' }).png().toBuffer();
  const armImg = (m.getMetallicRoughnessTexture() ?? m.getOcclusionTexture())?.getImage();
  const rgb = await pixels(m.getBaseColorTexture().getImage(), px);
  const arm = armImg ? await pixels(armImg, px) : Buffer.alloc(px * px * 3, 200);
  // (carte sans occlusion : canal R noir)
  const hasAo = armImg && (await sharp(armImg).stats()).channels[0].mean > 60;
  const alpha = isPlant ? await pixels(path.join(src, id, 'alpha.png'), px, 1) : null;
  const color = Buffer.alloc(px * px * 4);
  // (sous la transparence : le vert moyen de la plante, ni liseré ni détail à compresser)
  const mean = [0, 0, 0];
  if (alpha) {
    let n = 0;
    for (let i = 0; i < px * px; i++) if (alpha[i] > 200) { n += 1; for (let c = 0; c < 3; c++) mean[c] += rgb[i * 3 + c]; }
    mean.forEach((v, c) => { mean[c] = v / n; });
  }
  for (let i = 0; i < px * px; i++) {
    const k = hasAo ? 1 - AO_STRENGTH * (1 - arm[i * 3] / 255) : 1;
    for (let c = 0; c < 3; c++) color[i * 4 + c] = Math.round((alpha && alpha[i] < 8 ? mean[c] : rgb[i * 3 + c]) * k);
    color[i * 4 + 3] = alpha ? alpha[i] : 255;
  }
  layers.color.push({ input: await raw(color, 4), ...at });
  layers.orm.push({ input: await raw(arm, 3), ...at });
  layers.normal.push({ input: await raw(await pixels(m.getNormalTexture().getImage(), px), 3), ...at });
}

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene();
const mats = { solid: doc.createMaterial('cour'), plant: doc.createMaterial('cour_plantes').setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true) };

/** Un objet : ses morceaux réunis, ses UV déplacés dans les cases de l'atlas. */
async function addPiece(key, def) {
  const part = await io.read(path.join(src, def.id, `${def.id}.gltf`));
  const nodes = part.getRoot().listNodes().filter((n) => n.getMesh() && (!def.nodes || def.nodes.test(n.getName())));
  for (const n of part.getRoot().listNodes()) if (n.getMesh() && !nodes.includes(n)) n.setMesh(null);
  for (const mesh of part.getRoot().listMeshes()) if (!nodes.some((n) => n.getMesh() === mesh)) mesh.dispose();
  const count = () => nodes.reduce((s, n) => s + n.getMesh().listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
  const before = count();
  await part.transform(weld());
  if (before > def.tris) await part.transform(simplify({ simplifier: MeshoptSimplifier, ratio: def.tris / before, error: def.error ?? (def.plant ? 0.12 : 0.03), lockBorder: false }));
  const after = count();
  const P = [];
  const N = [];
  const U = [];
  const I = [];
  const stamped = new Set();
  // (plantes : les morceaux, rangés côte à côte dans le fichier, sont ramenés au même pied)
  for (const n of nodes) {
    const world = n.getWorldMatrix();
    if (def.plant) world[12] = world[13] = world[14] = 0;
    for (const p of n.getMesh().listPrimitives()) {
      const m = p.getMaterial();
      const cell = def.cells.find(([re]) => re.test(m.getName()));
      if (!cell) throw new Error(`${key} : pas de case pour ${m.getName()}`);
      if (!stamped.has(m.getName())) {
        stamped.add(m.getName());
        await stamp(m, def.id, cell, def.plant);
      }
      const [, cx, cy, size] = cell;
      const base = P.length / 3;
      const pos = p.getAttribute('POSITION');
      const nor = p.getAttribute('NORMAL');
      const uv = p.getAttribute('TEXCOORD_0');
      let out01 = 0;
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        const [a, b, c] = nor.getElement(i, []);
        const [u, v] = uv.getElement(i, []);
        P.push(world[0] * x + world[4] * y + world[8] * z + world[12], world[1] * x + world[5] * y + world[9] * z + world[13], world[2] * x + world[6] * y + world[10] * z + world[14]);
        const q = [world[0] * a + world[4] * b + world[8] * c, world[1] * a + world[5] * b + world[9] * c, world[2] * a + world[6] * b + world[10] * c];
        const l = Math.hypot(...q) || 1;
        N.push(q[0] / l, q[1] / l, q[2] / l);
        if (u < -0.01 || u > 1.01 || v < -0.01 || v > 1.01) out01 += 1;
        const g = GUTTER / ATLAS;
        const s = size / GRID - 2 * g;
        const wrap = (t) => (t >= 0 && t <= 1 ? t : t - Math.floor(t));
        U.push(cx / GRID + g + wrap(u) * s, cy / GRID + g + wrap(v) * s);
      }
      if (out01) console.warn(`  ${key} : ${out01} UV hors de la case (${m.getName()})`);
      for (const i of p.getIndices().getArray()) I.push(base + i);
    }
  }
  const min = [0, 1, 2].map((k) => P.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity));
  const max = [0, 1, 2].map((k) => P.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity));
  for (let i = 0; i < P.length; i += 3) {
    P[i] -= def.plant ? 0 : (min[0] + max[0]) / 2;
    P[i + 1] -= def.plant ? 0 : min[1];
    P[i + 2] -= def.plant ? 0 : (min[2] + max[2]) / 2;
  }
  const attr = (type, data) => doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(buffer);
  const prim = doc.createPrimitive().setMaterial(def.plant ? mats.plant : mats.solid)
    .setAttribute('POSITION', attr('VEC3', P)).setAttribute('NORMAL', attr('VEC3', N)).setAttribute('TEXCOORD_0', attr('VEC2', U))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buffer));
  scene.addChild(doc.createNode(key).setMesh(doc.createMesh(key).addPrimitive(prim)));
  console.log(key, Math.round(before), '→', Math.round(after), 'triangles ; taille', max.map((v, i) => (v - min[i]).toFixed(2)).join(' × '));
}

for (const [key, def] of Object.entries(PIECES)) await addPiece(key, def);

const canvas = (channels, background) => sharp({ create: { width: ATLAS, height: ATLAS, channels, background } });
const flat = async (list, background) => sharp(await canvas(3, background).composite(list).png().toBuffer()).resize(ATLAS / 2, ATLAS / 2);
// (couleur et alpha composés à part : la couleur des plantes reste sous la transparence, sans liseré)
const alphaImg = await canvas(3, '#fff').composite(await Promise.all(layers.color.map(async (l) => ({ left: l.left, top: l.top, input: await sharp(l.input).extractChannel(3).toColourspace('b-w').png().toBuffer() })))).extractChannel(0).raw().toBuffer();
const rgbPng = await sharp({ create: { width: ATLAS, height: ATLAS, channels: 3, background: '#6e5f4b' } })
  .composite(await Promise.all(layers.color.map(async (l) => ({ left: l.left, top: l.top, input: await sharp(l.input).removeAlpha().png().toBuffer() })))).png().toBuffer();
const rgbImg = await sharp(rgbPng).removeAlpha().raw().toBuffer();
const colorWebp = await sharp(rgbImg, { raw: { width: ATLAS, height: ATLAS, channels: 3 } })
  .joinChannel(alphaImg, { raw: { width: ATLAS, height: ATLAS, channels: 1 } }).webp({ quality: 84, alphaQuality: 80, effort: 6, exact: true }).toBuffer();
const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/webp');
const color = texture('couleur', colorWebp);
const normal = texture('relief', await (await flat(layers.normal, { r: 128, g: 128, b: 255 })).webp({ quality: 82, effort: 6 }).toBuffer());
const orm = texture('rugosite', await (await flat(layers.orm, { r: 255, g: 200, b: 0 })).webp({ quality: 75, effort: 6 }).toBuffer());
for (const m of Object.values(mats)) m.setBaseColorTexture(color).setNormalTexture(normal).setMetallicRoughnessTexture(orm);
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeTexcoord: 14 }));
await io.write(path.join(out, 'models/cour.glb'), doc);
console.log('couleur', colorWebp.length, 'relief', normal.getImage().length, 'rugosité', orm.getImage().length);

// ---------------------------------------------------------------- foin et tôle galvanisée, calculés (elles se répètent)

let seed = 7;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Écrit couleur et relief (tiré de la hauteur) d'une matière qui se répète, et affiche sa couleur moyenne (linéaire). */
async function writeTiled(name, size, rgb, height, strength) {
  const nor = Buffer.alloc(size * size * 3);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = [(at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 1];
      const l = Math.hypot(...n);
      n.forEach((v, c) => { nor[(y * size + x) * 3 + c] = Math.round((v / l * 0.5 + 0.5) * 255); });
    }
  }
  const mean = [0, 0, 0];
  for (let i = 0; i < size * size * 3; i++) mean[i % 3] += (rgb[i] / 255) ** 2.2 / (size * size);
  const raw = { raw: { width: size, height: size, channels: 3 } };
  await sharp(rgb, raw).webp({ quality: 82, effort: 6 }).toFile(path.join(out, `textures/${name}.webp`));
  await sharp(nor, raw).webp({ quality: 80, effort: 6 }).toFile(path.join(out, `textures/${name}-n.webp`));
  console.log(name, 'moyenne', mean.map((v) => v.toFixed(4)).join(', '));
}

/** Foin pressé : des milliers de brins couchés dans tous les sens, surtout à l'horizontale, du fond vers le dessus. */
async function hay(size = 512, count = 15000) {
  const rgb = Buffer.alloc(size * size * 3);
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) [58, 44, 24].forEach((v, c) => { rgb[i * 3 + c] = v; });
  const tones = [[196, 168, 104], [178, 146, 82], [214, 190, 130], [150, 128, 72], [166, 154, 92], [140, 108, 60]];
  for (let k = 0; k < count; k++) {
    const depth = k / count;
    const tone = tones[Math.floor(rnd() * tones.length)];
    const light = (0.42 + 0.58 * depth) * (0.85 + rnd() * 0.3);
    const angle = (rnd() + rnd() + rnd() - 1.5) * 1.1;
    const len = 26 + rnd() * 70;
    const w = 0.7 + rnd() * 1.2;
    const bend = (rnd() - 0.5) * 0.012;
    let x = rnd() * size;
    let y = rnd() * size;
    let a = angle;
    for (let s = 0; s < len; s += 0.7) {
      a += bend;
      x += Math.cos(a) * 0.7;
      y += Math.sin(a) * 0.7;
      for (let o = -w; o <= w; o += 0.6) {
        const i = (((Math.round(y + o) % size) + size) % size) * size + (((Math.round(x) % size) + size) % size);
        const round = 1 - (o / (w + 0.4)) ** 2;
        for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.min(255, tone[c] * light * (0.72 + 0.36 * round));
        height[i] = depth * 2 + round * 0.5;
      }
    }
  }
  await writeTiled('bld-hay', size, rgb, height, 0.9);
}

/** Tôle galvanisée : des cristaux de zinc plus ou moins clairs, des coulures ternes et de fines rayures. */
async function metal(size = 256, flakes = 420) {
  const seeds = Array.from({ length: flakes }, () => [rnd() * size, rnd() * size, rnd()]);
  const rgb = Buffer.alloc(size * size * 3);
  const height = new Float32Array(size * size);
  const wrap = (d) => Math.min(Math.abs(d), size - Math.abs(d));
  const streak = Array.from({ length: size }, () => 0);
  for (let k = 0; k < 26; k++) {
    const c = rnd() * size;
    const w = 2 + rnd() * 9;
    const s = rnd() * 0.16;
    for (let x = 0; x < size; x++) streak[x] += s * Math.exp(-((wrap(x - c) / w) ** 2));
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = Infinity;
      let tone = 0;
      for (const [sx, sy, t] of seeds) {
        const d = wrap(x - sx) ** 2 + (wrap(y - sy) * 0.8) ** 2;
        if (d < best) { best = d; tone = t; }
      }
      const v = (0.74 + tone * 0.2 - streak[x] * 0.8) * (0.97 + rnd() * 0.06);
      const i = y * size + x;
      [198, 204, 207].forEach((c, k) => { rgb[i * 3 + k] = Math.min(255, c * v + (k === 0 ? streak[x] * 24 : 0)); });
      height[i] = tone * 0.25;
    }
  }
  await writeTiled('bld-metal', size, rgb, height, 0.8);
}

await hay();
await metal();
