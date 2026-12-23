// Répare les cheveux peints d'un ado : node meches.mjs <human_ado_x.glb> <sortie.glb> (une seule fois par fichier : lancé
// sur le GLB de pack.mjs ; GT : dossier où sont installés @gltf-transform, meshoptimizer et sharp).
// - ado.py garde « telles quelles » (masque R + B) des zones rectangulaires de la texture : les cils, la bouche et les yeux.
//   Chez ado_fille2, ces rectangles mordaient sur des mèches : des carrés bruns dans des cheveux teints en blond, un trait
//   blanc à leur bord (REPAIRS). Ces pixels deviennent un détail neutre comme les autres (clarté ÷ moyenne × gain).
// - pixels noirs des mèches (marges non peintes de la source) : remplis par la mèche voisine.
// Géométrie, os, relief et textures du corps inchangés.
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';

const require = createRequire(join(process.env.GT ?? process.cwd(), 'node_modules', 'index.js'));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');
const sharp = require('sharp');

/**
 * lashes : la vraie place des cils [x0, y0, x1, y1] (parts de la texture des mèches) ; head : contour des cheveux pris à
 * tort dans la zone de la bouche et des yeux (parts de la texture de tête) ; *Seams : bords des anciens rectangles
 * [x0, y0, x1, y1], où la compression mêlait clair et sombre en un trait : refondus sur quelques pixels.
 */
const REPAIRS = {
  human_ado_fille2: {
    hairSeams: [[0, 0.66, 0.423, 0.66], [0.423, 0.66, 0.423, 1]],
    headSeams: [[0.1, 0.64, 0.201, 0.64], [0.201, 0.64, 0.201, 0.831], [0.201, 0.831, 0.341, 0.831], [0.341, 0.831, 0.341, 1]],
    lashes: [0.66, 0.62, 0.83, 0.96],
    head: [[0.107, 0.64], [0.201, 0.64], [0.201, 0.831], [0.341, 0.831], [0.341, 1], [0.317, 0.994], [0.324, 0.956], [0.324, 0.903],
      [0.303, 0.868], [0.263, 0.863], [0.21, 0.877], [0.193, 0.846], [0.156, 0.807], [0.127, 0.737], [0.11, 0.684]],
  },
};
const KEPT = 128; // masque R et B au-dessus : pixel gardé tel quel
const BLACK = 14; // plus sombre (sur 255) : marge non peinte
const REACH = 40; // pixels parcourus pour trouver la mèche voisine
const PLAIN = 150; // détail d'une mèche sans voisine
const SEAM = 5; // demi-largeur du fondu sur un trait (pixels)
const QUALITY = 90;
const LASH = [34, 25, 20];

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const isBlack = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) < BLACK;
const lightOf = (d, i) => 0.2126 * toLinear(d[i] / 255) + 0.7152 * toLinear(d[i + 1] / 255) + 0.0722 * toLinear(d[i + 2] / 255);

function isInside(polygon, x, y) {
  let inside = false;
  for (let a = 0, b = polygon.length - 1; a < polygon.length; b = a++) {
    const [xa, ya] = polygon[a];
    const [xb, yb] = polygon[b];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

/** Couleur et masque d'une matière, en pixels. */
async function pixelsOf(material) {
  const color = await sharp(material.getBaseColorTexture().getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(material.getOcclusionTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { color, mask };
}

async function store(material, { color, mask }) {
  const encode = (image) => sharp(image.data, { raw: image.info }).webp({ quality: QUALITY, alphaQuality: QUALITY, effort: 6 }).toBuffer();
  material.getBaseColorTexture().setImage(await encode(color));
  material.getOcclusionTexture().setImage(await encode(mask));
}

/** Rend aux cheveux les pixels gardés pour lesquels isHair(x, y) : même clarté moyenne que les autres mèches. */
function giveBack({ color, mask }, isHair) {
  const size = color.info.width;
  const ratio = mask.info.width / size;
  const wrong = [];
  const sums = { wrong: 0, hair: 0, hairs: 0 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const m = (Math.floor(y * ratio) * mask.info.width + Math.floor(x * ratio)) * 3;
      if (color.data[i + 3] < 4 || mask.data[m] < KEPT) continue;
      if (mask.data[m + 2] >= KEPT) {
        if (!isHair(x / size, y / size)) continue;
        wrong.push([i, m]);
        sums.wrong += lightOf(color.data, i);
      } else if (!isBlack(color.data, i)) {
        sums.hair += lightOf(color.data, i);
        sums.hairs += 1;
      }
    }
  }
  const gain = sums.hair / sums.hairs / (sums.wrong / wrong.length);
  for (const [i, m] of wrong) {
    const v = Math.round(255 * Math.min(1, toSrgb(lightOf(color.data, i) * gain)));
    for (let k = 0; k < 3; k++) color.data[i + k] = v;
    mask.data[m + 2] = 0;
  }
  return wrong.length;
}

/** Efface un trait droit : chaque pixel de part et d'autre devient un fondu entre ses voisins à SEAM pixels. */
function healSeam({ color, mask }, [x0, y0, x1, y1]) {
  for (const { data, info } of [color, mask]) {
    const { width: size, channels } = info;
    const isRow = y0 === y1;
    const [from, to, at] = (isRow ? [x0, x1, y0] : [y0, y1, x0]).map((v) => Math.round(v * size));
    const index = (along, across) => (isRow ? across * size + along : along * size + across) * channels;
    for (let along = from; along < Math.min(to, size); along++) {
      const before = index(along, at - SEAM);
      const after = index(along, at + SEAM);
      for (let d = 1 - SEAM; d < SEAM; d++) {
        const f = (d + SEAM) / (2 * SEAM);
        for (let k = 0; k < channels; k++) data[index(along, at + d) + k] = Math.round(data[before + k] * (1 - f) + data[after + k] * f);
      }
    }
  }
}

/** Cils : gardés tels quels (masque), brun sombre. */
function keepLashes({ color, mask }, [x0, y0, x1, y1]) {
  const each = (size, fn) => {
    for (let y = Math.floor(y0 * size); y < y1 * size; y++) for (let x = Math.floor(x0 * size); x < x1 * size; x++) fn(y * size + x);
  };
  each(mask.info.width, (p) => { mask.data[p * 3 + 2] = 255; });
  each(color.info.width, (p) => LASH.forEach((v, k) => { color.data[p * 4 + k] = v; }));
}

/** Remplit les pixels noirs opaques par la mèche voisine la plus proche sur la ligne ; renvoie leur nombre. */
function fillBlack({ color }) {
  const src = Uint8Array.from(color.data);
  let count = 0;
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] < 8 || !isBlack(src, i)) continue;
    count += 1;
    let from = -1;
    for (let d = 4; d <= REACH * 4 && from < 0; d += 4) {
      for (const j of [i + d, i - d]) if (from < 0 && src[j + 3] > 100 && !isBlack(src, j)) from = j;
    }
    for (let k = 0; k < 3; k++) color.data[i + k] = from < 0 ? PLAIN * (0.6 + (0.4 * src[i + 3]) / 255) : src[from + k];
  }
  return count;
}

const [input, output] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const materialOf = (name) => doc.getRoot().listMaterials().find((m) => m.getName() === name);
const repair = REPAIRS[basename(input, '.glb')] ?? {};
const hair = await pixelsOf(materialOf('hair'));
const locks = repair.lashes ? giveBack(hair, () => true) : 0;
console.log(`${input} : ${locks} pixels de mèches rendus, ${fillBlack(hair)} pixels noirs remplis`);
for (const seam of repair.hairSeams ?? []) healSeam(hair, seam);
if (repair.lashes) keepLashes(hair, repair.lashes);
await store(materialOf('hair'), hair);
if (repair.head) {
  const head = await pixelsOf(materialOf('head'));
  console.log(`  tête : ${giveBack(head, (x, y) => isInside(repair.head, x, y))} pixels de cheveux rendus`);
  for (const seam of repair.headSeams ?? []) healSeam(head, seam);
  await store(materialOf('head'), head);
}
await io.write(output, doc);
