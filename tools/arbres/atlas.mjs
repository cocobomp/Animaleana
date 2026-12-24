// Compose l'atlas des feuillages (public/textures/feuillages.webp) à partir de rameaux et de feuilles photographiés
// (Poly Haven, CC0) : node atlas.mjs <dossier des photos> <sortie.webp> [aperçu.png]. Voir LISEZMOI.md.
// Couleurs relatives (clarté moyenne 0,5 en linéaire) : la teinte vient de l'arbre et de la saison, sauf les cases
// « fleuries » (ajonc, mimosa, laurier-rose, bruyère), peintes à leur vraie couleur.
import path from 'node:path';

import sharp from 'sharp';

import { pineTuft, spruceSide, spruceTop } from './coniferes.mjs';
import { barks } from './ecorces.mjs';
import { blossom, leaves, maple, twigs } from './feuillus.mjs';
import { flowers, gorse, heather, mimosa, oleander, plume, tallGrass } from './fleurs.mjs';
import { photo, piece } from './morceaux.mjs';
import { bough, brushwood, LEAF } from './rameaux.mjs';
import { Toile } from './toile.mjs';

const [src, out, vue] = process.argv.slice(2);
const [WIDE, HIGH] = [2048, 1024];
const load = (id, d, a) => photo(path.join(src, `${id}-${d}.jpg`), path.join(src, `${id}-${a}.jpg`));

const fir = await load('fir_tree_01', 'twig_diff', 'twig_alpha');
const pin = await load('pine_tree_01', 'twig_diff', 'twig_alpha');
const dry = await load('searsia_burchellii', 'Diffuse', 'Alpha');
const oval = await load('searsia_lucida', 'Diffuse', 'Alpha');
const long = await load('shrub_02', 'Diffuse', 'Alpha');
const dark = await load('shrub_04', 'Diffuse', 'Alpha');
const jaca = await load('jacaranda_tree', 'leaves_diff', 'leaves_alpha');

const FIR = {
  fan: piece(fir, [494, 700], [494, 792]), fork: piece(fir, [809, 780], [809, 849]), three: piece(fir, [834, 330], [834, 377]),
  star: piece(fir, [313, 280], [313, 318]), pair: piece(fir, [554, 380], [554, 408]), tiny: piece(fir, [576, 180], [576, 233]),
};
const PINE = [piece(pin, [130, 380], [133, 450]), piece(pin, [760, 450], [668, 478])];
const DRY = [piece(dry, [120, 700], [28, 392]), piece(dry, [380, 800], [288, 1006]), piece(dry, [540, 900], [540, 1005]), piece(dry, [580, 400], [590, 479]), piece(dry, [30, 720], [25, 823])];
const OVAL = [[100, 300], [255, 320], [440, 310], [370, 190], [125, 145], [556, 116], [284, 120]].map((p) => piece(oval, p));
const LONG = [[600, 560], [900, 600], [750, 640]].map((p) => piece(long, p));
const DARK = [[287, 800], [437, 830], [607, 800], [583, 235]].map((p) => piece(dark, p));
const FROND = [piece(jaca, [560, 255], [163, 225]), piece(jaca, [600, 800], [1022, 815]), piece(jaca, [200, 510], [2, 505])];

const T = new Toile(WIDE, HIGH, 2);

spruceTop(T, { FIR });
spruceSide(T, { FIR });
pineTuft(T, { PINE });
// (chêne, hêtre : grandes feuilles ; bouleau, pommier : petites ; olivier : étroites, dressées ; eucalyptus, bambou : pendantes)
leaves(T, [256, 256, 256, 256], 41, { twigs: 30, around: true, reach: 118, step: 9, per: 2, open: [0.4, 1.4], jitter: 14, leaf: 31, wide: 1, from: [...DARK, ...DARK, ...OVAL] });
leaves(T, [512, 256, 256, 256], 43, { twigs: 36, around: true, reach: 120, step: 7, per: 2, open: [0.5, 1.5], jitter: 13, leaf: 19, wide: 1.05, from: OVAL });
leaves(T, [768, 256, 256, 256], 45, { twigs: 42, around: true, reach: 122, step: 7, per: 2, open: [0.25, 0.75], jitter: 8, leaf: 27, wide: 0.95, from: LONG, wood: [0.6, 0.54, 0.46] });
leaves(T, [0, 512, 256, 256], 47, { twigs: 13, spread: 190, reach: 150, step: 9, per: 2, open: [0.2, 0.8], jitter: 12, leaf: 46, wide: 0.75, from: LONG, hang: true, foot: [128, 66], sag: 1, bareFoot: 0 });
maple(T, { LONG });
blossom(T);
twigs(T, { DRY });
gorse(T, { FIR });
mimosa(T, { FROND });
oleander(T, { LONG });
heather(T);
plume(T);
tallGrass(T);
flowers(T, [768, 896], 151, [
  { petal: [1.5, 1.5, 1.42], heart: [1.35, 0.85, 0.05], n: 9, r: 7.6 }, { petal: [1.35, 1.02, 0.05], heart: [0.9, 0.55, 0.03], n: 6, r: 5.8 },
  { petal: [1.5, 1.5, 1.42], heart: [1.35, 0.85, 0.05], n: 9, r: 6.6 },
]);
flowers(T, [896, 896], 161, [
  { petal: [1.25, 0.075, 0.03], heart: [0.05, 0.035, 0.04], n: 5, r: 8.6 }, { petal: [0.2, 0.27, 1.15], heart: [0.1, 0.08, 0.5], n: 8, r: 6 },
  { petal: [1.15, 0.06, 0.03], heart: [0.05, 0.035, 0.04], n: 5, r: 7.4 }, { petal: [1.0, 0.5, 0.95], heart: [0.75, 0.35, 0.6], n: 8, r: 5.2 },
]);
// Les bouts de branche des feuillus (mesures en mètres : la case en montre span ; tuft : rayon d'une touffe ; leaf : longueur d'une feuille).
const WOOD = [0.3, 0.26, 0.22];
const CROWN = { span: 2.4, wide: 2.25, high: 2.1, deep: 1.1, tufts: 40, tuft: 0.29, shoots: 9, leaves: 14, leaf: 0.075, slim: 0.55, droop: 0.25, ruffle: 0.75, rise: 0.35, mains: 6, stem: 0.019, wood: WOOD, shape: LEAF.oak };
bough(T, [1024, 0, 512, 512], 5, CROWN);
bough(T, [1536, 0, 512, 512], 9, { ...CROWN, tufts: 50, tuft: 0.26, leaf: 0.064, rise: 0.05, droop: 0.5, shape: LEAF.oval });
bough(T, [1024, 512, 512, 512], 23, { ...CROWN, tufts: 46, tuft: 0.25, shoots: 7, leaves: 15, leaf: 0.05, rise: 0.7, droop: 0.1, stem: 0.014, shape: LEAF.small });
brushwood(T, [1536, 512, 512, 512], 31, { span: 2.4, high: 2.3, long: 2.05, deep: 1, mains: 4, open: 0.95, stem: 0.013, least: 0.0052, nodes: [9, 6, 3], wood: [0.21, 0.185, 0.16] });
await barks(T, path.join(src, 'searsia_burchellii-Diffuse.jpg'));
const { data } = T.bake(0.5);
await sharp(data, { raw: { width: WIDE, height: HIGH, channels: 4 } }).webp({ quality: 80, alphaQuality: 82, effort: 6, smartSubsample: true }).toFile(out);
if (vue) await sharp(data, { raw: { width: WIDE, height: HIGH, channels: 4 } }).flatten({ background: '#8fb4e0' }).png().toFile(vue);
