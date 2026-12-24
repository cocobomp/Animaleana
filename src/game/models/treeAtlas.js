// L'atlas des arbres et des plantes (public/textures/arbres.webp, tools/arbres) : branches d'épicéa, bouquets de pin,
// grappes de feuilles, rameaux nus, fleurs et écorces, composés de rameaux photographiés. Une seule image pour toutes
// les essences : un seul programme, et un appel de dessin par forme d'arbre.

import { lateTexture, TREE_TEX } from '../textureAssets.js';

export const SIZE = 1024;
// (marge d'un pixel et demi : les réductions de l'image ne prennent rien chez la case voisine)
const INSET = 1.5;

/** Cases de l'atlas, en pixels : gauche, haut, largeur, hauteur. */
export const CELLS = {
  spruceTop: [0, 0, 256, 512], // une branche vue de dessus, le tronc en bas
  spruceSide: [256, 0, 512, 256], // la même de côté, le tronc à gauche : ses rameaux pendent
  pine: [768, 0, 256, 256],
  broad: [256, 256, 256, 256],
  small: [512, 256, 256, 256],
  narrow: [768, 256, 256, 256],
  hanging: [0, 512, 256, 256],
  maple: [256, 512, 256, 256],
  blossom: [512, 512, 256, 256],
  twigs: [768, 512, 256, 256],
  gorse: [0, 768, 256, 256],
  mimosa: [256, 768, 256, 256],
  oleander: [512, 768, 128, 128],
  heather: [640, 768, 128, 128],
  plume: [512, 896, 128, 128],
  grass: [640, 896, 128, 128],
  daisies: [768, 896, 128, 128],
  poppies: [896, 896, 128, 128],
  bark: [768, 768, 64, 128],
  paleBark: [832, 768, 64, 128],
  birchBark: [896, 768, 64, 128],
  cane: [960, 768, 64, 128],
};

/** Place d'une case dans l'image, en uv : { u, v (coin bas gauche), w, h }. */
export function cellOf(name) {
  const [x, y, w, h] = CELLS[name];
  return { u: (x + INSET) / SIZE, v: 1 - (y + h - INSET) / SIZE, w: (w - 2 * INSET) / SIZE, h: (h - 2 * INSET) / SIZE };
}

/** Couleur moyenne (linéaire) des cases de feuilles, mesurée par tools/arbres/moyennes.mjs : la teinte s'y rapporte. */
const MEAN = {
  spruceTop: [0.304, 0.411, 0.103], pine: [0.355, 0.461, 0.159], broad: [0.453, 0.51, 0.187], small: [0.458, 0.521, 0.166],
  narrow: [0.445, 0.494, 0.261], hanging: [0.432, 0.476, 0.245], maple: [0.399, 0.462, 0.248], blossom: [0.629, 0.571, 0.588],
  grass: [0.372, 0.368, 0.224],
};

/** Ce qui ramène la case à un gris moyen, pour que la teinte de l'arbre soit la bonne ; blanc : case déjà à ses couleurs. */
export const neutralOf = (name) => (MEAN[name] ?? [1, 1, 1]).map((v) => 1 / v);

/** La texture, partagée par tous les décors (vide tant que l'image n'est pas arrivée : les feuillages n'apparaissent qu'avec elle). */
export const treeAtlas = () => lateTexture(TREE_TEX.near, { srgb: true });
