// Textures photographiques du jeu (public/textures/*.webp, voir CREDITS.md), chargées une fois au démarrage puis
// lues sans attendre par les décors. Si un fichier manque (ou hors navigateur, dans les tests), le décor garde sa
// texture peinte par le code.
// Version « à emporter » (un seul fichier HTML) : les textures y sont incluses en data: URI (vite.config.js).
import * as THREE from 'three';

/** L'herbe des scènes de soin dehors : « Grass 004 » d'ambientCG (CC0), couleur et relief, 512 px. */
export const GRASS_PHOTO = { color: 'grass004-color.webp', normal: 'grass004-normal.webp' };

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
  const embedded = window.__ANIMADICHELLE_TEXTURES__?.[file];
  const p = loader.loadAsync(embedded ?? BASE + file)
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

/** Pré-charge les textures photographiques (au démarrage du jeu). */
export function preloadTextures() {
  return Promise.all([loadTexture(GRASS_PHOTO.color, { srgb: true }), loadTexture(GRASS_PHOTO.normal)]);
}

/**
 * Une copie d'une texture déjà chargée (synchrone ; null sinon), avec sa propre répétition : l'image n'est décodée
 * qu'une fois, chaque décor libère sa copie.
 */
export function textureCopy(file) {
  const tex = loaded.get(file);
  return tex ? tex.clone() : null;
}
