// Textures photographiques du décor de la ferme (sol, murs, toits), à partir des matières ambientCG (CC0) en 1K-JPG :
//   node textures.mjs <dossier des sources> <dossier de sortie>
// Le dossier des sources contient un sous-dossier par matière (Grass004/, Ground079S/…), tel que décompressé depuis
// https://ambientcg.com/get?file=<Id>_1K-JPG.zip. Voir LISEZMOI.md.
// - Couleurs : l'occlusion ambiante (AO) est multipliée dans la couleur (les creux restent lisibles sans relief, en
//   qualité basse) ; l'alpha porte la hauteur (Displacement) quand le shader du sol mélange par la hauteur.
// - Reliefs : deux cartes de normales (convention OpenGL) rangées par paires dans une même image (RG = première, BA =
//   seconde) : deux échantillons de moins dans le shader du sol, deux textures de moins en mémoire.
// - WebP (qualité 78 à 88), en 512 : le sol mélange trois échelles (pas de motif répété visible de près).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage : node textures.mjs <sources> <sortie>');
fs.mkdirSync(out, { recursive: true });

const file = (id, kind) => path.join(src, id, `${id}_1K-JPG_${kind}.jpg`);
const has = (id, kind) => fs.existsSync(file(id, kind));

/** Pixels bruts (RGB ou un canal) d'une carte, à la taille size × size (étirée si elle n'est pas carrée). */
async function raw(id, kind, size, channels = 3) {
  let img = sharp(file(id, kind)).resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha();
  if (channels === 1) img = img.toColourspace('b-w');
  const { data } = await img.raw().toBuffer({ resolveWithObject: true });
  return data;
}

/** Couleur × AO (force aoK), alpha = hauteur si withHeight. */
async function color(id, name, { size = 512, aoK = 0.75, withHeight = false, gain = 1, quality = 84 } = {}) {
  const rgb = await raw(id, 'Color', size);
  const ao = has(id, 'AmbientOcclusion') ? await raw(id, 'AmbientOcclusion', size, 1) : null;
  const h = withHeight && has(id, 'Displacement') ? await raw(id, 'Displacement', size, 1) : null;
  const n = size * size;
  const outBuf = Buffer.alloc(n * (h ? 4 : 3));
  const stride = h ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const k = ao ? 1 - aoK * (1 - ao[i] / 255) : 1;
    for (let c = 0; c < 3; c++) outBuf[i * stride + c] = Math.min(255, Math.round(rgb[i * 3 + c] * k * gain));
    if (h) outBuf[i * 4 + 3] = h[i];
  }
  await sharp(outBuf, { raw: { width: size, height: size, channels: stride } })
    .webp({ quality, alphaQuality: 80, effort: 6 })
    .toFile(path.join(out, `${name}.webp`));
  console.log(name, size, h ? '+hauteur' : '');
}

/** Deux cartes de normales (OpenGL) dans une image : RG = a, BA = b. */
async function normalPair(a, b, name, size = 512) {
  const na = await raw(a, 'NormalGL', size);
  const nb = await raw(b, 'NormalGL', size);
  const n = size * size;
  const buf = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    buf[i * 4] = na[i * 3];
    buf[i * 4 + 1] = na[i * 3 + 1];
    buf[i * 4 + 2] = nb[i * 3];
    buf[i * 4 + 3] = nb[i * 3 + 1];
  }
  // (exact : WebP garde les couleurs des pixels transparents, qui portent ici l'autre carte)
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 76, alphaQuality: 80, effort: 6, exact: true })
    .toFile(path.join(out, `${name}.webp`));
  console.log(name, size, `(${a} + ${b})`);
}

/** Une carte de normales seule (RGB). */
async function normal(id, name, size = 512) {
  await sharp(file(id, 'NormalGL')).resize(size, size, { fit: 'fill' }).removeAlpha()
    .webp({ quality: 88, effort: 6 }).toFile(path.join(out, `${name}.webp`));
  console.log(name, size);
}

// Sol : herbe, chemin de terre, gravier, neige, feuilles mortes.
await color('Grass004', 'ground-grass', { size: 512, aoK: 0.6, withHeight: true, quality: 78 });
await color('Ground079S', 'ground-path', { size: 512, aoK: 0.7, withHeight: true, quality: 80 });
await color('Gravel022', 'ground-gravel', { size: 512, aoK: 0.8, withHeight: true, quality: 80 });
await color('Snow006', 'ground-snow', { size: 512, aoK: 0.5 });
await color('ScatteredLeaves009', 'ground-leaves', { size: 512, aoK: 0.7, withHeight: true, quality: 72 });
await normalPair('Grass004', 'Ground079S', 'ground-normal-a');
await normalPair('Gravel022', 'Snow006', 'ground-normal-b');
// Bâtiments : enduit, tuiles, ardoises, bardage, planches, moellons, pavés.
await color('Plaster003', 'bld-plaster', { aoK: 0.6 });
await normal('Plaster003', 'bld-plaster-n', 256);
await color('RoofingTiles014A', 'bld-tiles', { aoK: 0.9 });
await normal('RoofingTiles014A', 'bld-tiles-n');
await color('RoofingTiles013A', 'bld-slate', { aoK: 0.9, gain: 1.25 });
await normal('RoofingTiles013A', 'bld-slate-n');
await color('WoodSiding008', 'bld-siding', { aoK: 0.8, gain: 1.15 });
await normal('WoodSiding008', 'bld-siding-n');
await color('Planks037A', 'bld-planks', { aoK: 0.7, gain: 1.1 });
await normal('Planks037A', 'bld-planks-n', 256);
await color('Bricks089', 'bld-stone', { aoK: 0.9 });
await normal('Bricks089', 'bld-stone-n');
await color('PavingStones070', 'bld-cobble', { aoK: 0.9 });
