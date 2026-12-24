// Textures photographiques du jeu (public/textures/*.webp, voir CREDITS.md), chargées une fois au démarrage puis
// lues sans attendre par les décors. Si un fichier manque (ou hors navigateur, dans les tests), le décor garde sa
// texture peinte par le code.
// Version « à emporter » (un seul fichier HTML) : les textures y sont incluses en data: URI (vite.config.js).
import * as THREE from 'three';

import { WOOD_PHOTO } from './care/photoWood.js';
import { CLOUD_SHEET } from './cloudAtlas.js';
import { gfx } from './gfx.js';

/** L'herbe des scènes de soin dehors : « Grass 004 » d'ambientCG (CC0), couleur et relief, 512 px. */
export const GRASS_PHOTO = { color: 'grass004-color.webp', normal: 'grass004-normal.webp' };

/**
 * Sol de la ferme (ambientCG et Poly Haven, CC0 ; tools/decor/textures.mjs et sols.mjs) : couleurs (alpha = hauteur, pour mélanger par le relief)
 * et deux paires de reliefs (RG = première matière, BA = seconde). mean : couleur moyenne (linéaire) de chaque image,
 * pour en faire un « détail » qui garde la teinte de la saison.
 */
export const GROUND_TEX = {
  grass: { file: 'ground-meadow.webp', srgb: true, mean: [0.0964, 0.1292, 0.0291] }, // (tools/decor/herbe.py)
  path: { file: 'ground-path.webp', srgb: true, mean: [0.1062, 0.0727, 0.0421] },
  gravel: { file: 'ground-gravel.webp', srgb: true, mean: [0.3397, 0.2757, 0.1964] },
  snow: { file: 'ground-snow.webp', srgb: true, mean: [0.5585, 0.5681, 0.5703] },
  leaves: { file: 'ground-leaves.webp', srgb: true, mean: [0.196, 0.1102, 0.034] },
  normalA: { file: 'ground-normal-m.webp' }, // herbe (RG) + chemin (BA)
  normalB: { file: 'ground-normal-b.webp' }, // gravier (RG) + neige (BA)
};

/**
 * Murs et toits des bâtiments (ambientCG, CC0 ; tools/decor/textures.mjs) : couleur (AO comprise), relief et couleur
 * moyenne (linéaire) de la photo : les façades la divisent par cette moyenne et prennent la couleur voulue (facade.js).
 * Tuiles plates, ardoises et bois peint : calculés par tools/decor/batiments.mjs. isPacked : le relief porte aussi la
 * brillance (bleu ; tools/decor/reliefs.mjs). isComputerOnly : au téléphone, ce relief ne se voit pas ; il ne le télécharge pas.
 */
export const BUILDING_TEX = {
  plaster: { color: 'bld-plaster.webp', normal: 'bld-plaster-n.webp', isComputerOnly: true, mean: [0.6837, 0.6607, 0.6366] },
  tiles: { color: 'bld-tuile-plate.webp', normal: 'bld-tuile-plate-n.webp', mean: [0.1714, 0.0638, 0.0377] },
  slate: { color: 'bld-ardoise.webp', normal: 'bld-ardoise-n.webp', mean: [0.0808, 0.0854, 0.0922] },
  paint: { color: 'bld-bois-peint.webp', normal: 'bld-bois-peint-nr.webp', isPacked: true, isComputerOnly: true, mean: [0.6424, 0.6207, 0.5721] },
  siding: { color: 'bld-siding.webp', normal: 'bld-siding-n.webp', mean: [0.0937, 0.0611, 0.0402] },
  planks: { color: 'bld-planks.webp', normal: 'bld-planks-n.webp', isComputerOnly: true, mean: [0.0945, 0.0562, 0.0317] },
  stone: { color: 'bld-stone.webp', normal: 'bld-stone-n.webp', mean: [0.1749, 0.1509, 0.0806] },
  cobble: { color: 'bld-cobble.webp', normal: 'bld-cobble-nr.webp', isPacked: true, mean: [0.2597, 0.2519, 0.2307] },
  // (foin pressé et tôle galvanisée : calculés par tools/decor/objets.mjs)
  hay: { color: 'bld-hay.webp', normal: 'bld-hay-n.webp', isComputerOnly: true, mean: [0.3835, 0.2756, 0.0943] },
  metal: { color: 'bld-metal.webp', normal: 'bld-metal-n.webp', isComputerOnly: true, mean: [0.3353, 0.3478, 0.3592] },
};

/** Cet appareil lit-il le relief de cette matière ? */
export const hasRelief = ({ normal, isComputerOnly }) => !!normal && (gfx.quality === 'high' || !isComputerOnly);

/** Patine commune à tous les murs et tous les toits : R nuances, V coulures de pluie, B colonies de mousse et de lichen. */
export const BUILDING_PATINA = 'bld-patine.webp';

/** Sable piétiné des carrières (tools/decor/sols.mjs) : clarté (alpha = hauteur), relief et clarté moyenne (linéaire). */
export const ARENA_TEX = { color: 'sand-arena.webp', normal: 'sand-arena-n.webp', mean: 0.3061 };

/** Écorce des arbres (tools/decor/sols.mjs) : R clarté (moyenne 0,5), G et B pentes du relief. */
export const BARK_TEX = 'bark-lnr.webp';

/** Arbres et plantes (tools/arbres) : branches et grappes de feuilles ; silhouettes lointaines (des mesures, pas des couleurs). */
export const TREE_TEX = { near: 'feuillages.webp', far: 'feuillages-loin.webp' };

// Téléphone : ces sols de 1024 px existent aussi en 512 (12 Mo de moins à quatre ; à l'écran, on ne voit pas la différence).
const PHONE_HALF = new Set(['ground-path.webp', 'ground-gravel.webp', 'sand-arena.webp', 'sand-arena-n.webp', 'bld-ardoise.webp', 'bld-tuile-plate.webp']);
const PHONE_FILES = new Map([['ciel-nuages.webp', 'ciel-nuages-1024.webp']]);
function fileFor(file) {
  if (gfx.quality !== 'low') return file;
  return PHONE_HALF.has(file) ? file.replace('.webp', '-512.webp') : PHONE_FILES.get(file) ?? file;
}

const BASE = `${import.meta.env?.BASE_URL ?? './'}textures/`;
const loaded = new Map(); // fichier -> texture prête (ou null : indisponible)
const pending = new Map(); // fichier -> Promise
let loader = null;
// (les sols vus en biais : la texture reste nette au loin)
const ANISOTROPY = 4;

const canLoad = () => typeof window !== 'undefined' && typeof Image !== 'undefined';

/** Charge une texture (une seule fois) ; srgb : c'est une couleur (sinon des données : relief). Résout null si absente. */
export function loadTexture(file, { srgb = false } = {}) {
  if (loaded.has(file)) return Promise.resolve(loaded.get(file));
  if (pending.has(file)) return pending.get(file);
  if (!canLoad()) return Promise.resolve(null);
  loader ??= new THREE.TextureLoader();
  const source = fileFor(file);
  const embedded = window.__ANIMADICHELLE_TEXTURES__?.[source];
  const p = loader.loadAsync(embedded ?? BASE + source)
    .then((tex) => {
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = ANISOTROPY;
      loaded.set(file, tex);
      return tex;
    })
    .catch((err) => {
      console.warn(`Texture ${file} indisponible, on garde la texture peinte.`, err?.message ?? err);
      loaded.set(file, null);
      return null;
    })
    .finally(() => pending.delete(file));
  pending.set(file, p);
  return p;
}

/** Les mèches de poil des gros plans (models/furCards.js, tools/poil/meches.mjs). */
export const FUR_ATLAS = 'poil-meches.webp';

/** Pré-charge les textures des scènes de soin (au démarrage du jeu). */
export function preloadTextures() {
  return Promise.all([
    loadTexture(GRASS_PHOTO.color, { srgb: true }),
    loadTexture(GRASS_PHOTO.normal),
    loadTexture(FUR_ATLAS),
    loadTexture(WOOD_PHOTO, { srgb: true }),
  ]);
}

/**
 * Attente maximale (ms) des photos du décor avant de construire la ferme. Au-delà (réseau lent), la ferme s'ouvre avec
 * le sol et les murs peints ; le sol passe aux photos dès qu'elles arrivent (World.refreshGroundPhotos).
 */
export const WORLD_TEX_WAIT_MS = 2500;

/**
 * Pré-charge les textures du décor de la ferme (sol, murs, toits, nuages) : la ferme les attend au plus WORLD_TEX_WAIT_MS.
 * hasLeaves : aussi les feuilles mortes (l'automne) ; sinon, elles viennent plus tard (preloadLeaves).
 */
export function preloadWorldTextures({ hasLeaves = true } = {}) {
  const ground = Object.values(GROUND_TEX).filter((d) => hasLeaves || d !== GROUND_TEX.leaves).map((d) => loadTexture(d.file, { srgb: !!d.srgb }));
  const walls = Object.values(BUILDING_TEX).flatMap((d) => [
    loadTexture(d.color, { srgb: true }),
    hasRelief(d) ? loadTexture(d.normal) : null,
  ]).concat(loadTexture(BUILDING_PATINA));
  const arena = [loadTexture(ARENA_TEX.color, { srgb: true }), loadTexture(ARENA_TEX.normal), loadTexture(BARK_TEX)];
  const trees = [loadTexture(TREE_TEX.near, { srgb: true }), loadTexture(TREE_TEX.far)];
  return Promise.all([...ground, ...walls, ...arena, ...trees, loadTexture(CLOUD_SHEET, { srgb: true })]);
}

/** Les feuilles mortes du sol : pour un voyage dans un lieu en automne. */
export const preloadLeaves = () => loadTexture(GROUND_TEX.leaves.file, { srgb: true });

/** Texture déjà chargée, partagée par tous les décors (synchrone ; null sinon) : jamais libérée. */
export function sharedTexture(file) {
  const tex = loaded.get(file) ?? null;
  if (tex) tex.userData.shared = true;
  return tex;
}

/**
 * Une copie d'une texture déjà chargée (synchrone ; null sinon), avec sa propre répétition : l'image n'est décodée
 * qu'une fois, chaque décor libère sa copie.
 */
export function textureCopy(file) {
  const tex = loaded.get(file);
  if (!tex) return null;
  const copy = tex.clone();
  copy.userData = {}; // (la copie appartient au décor qui la demande : il la libère)
  return copy;
}

const late = new Map(); // fichier -> texture rendue tout de suite, remplie quand son image arrive

/**
 * Une texture partagée, rendue tout de suite et remplie dès que son image est là (vide, donc transparente, en attendant :
 * un feuillage à découpe n'apparaît qu'avec elle). srgb : comme loadTexture.
 */
export function lateTexture(file, { srgb = false } = {}) {
  if (late.has(file)) return late.get(file);
  const tex = new THREE.Texture();
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = ANISOTROPY;
  tex.userData.shared = true;
  late.set(file, tex);
  loadTexture(file, { srgb }).then((loadedTex) => {
    if (!loadedTex) return;
    tex.image = loadedTex.image;
    tex.needsUpdate = true;
  });
  return tex;
}

/** L'image d'une texture déjà chargée (synchrone ; null sinon), pour la reprendre dans une toile (care/textures.js). */
export const photoImage = (file) => loaded.get(file)?.image ?? null;
