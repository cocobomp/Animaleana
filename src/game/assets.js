// Chargement des modèles 3D (GLB) : cache, pré-chargement et copies (instances).
// Les fichiers sont dans public/models/ (compressés en meshopt) et mis en cache par le
// service worker : une fois le jeu ouvert une première fois, tout marche hors ligne.
// Si un modèle manque ou n'est pas encore chargé, chaque usage retombe sur le modèle
// procédural (voir USE_GLTF et getModel).

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

import { gfx } from './gfx.js';

/** Interrupteur général : false = tout en procédural, comme avant. */
export const USE_GLTF = true;

// Clé -> fichier dans public/models/. Les espèces absentes restent procédurales.
// horse_real : le cheval réaliste (Lyndon Daniels, CC0), construit par horseReal.js. Clé à part (pas
// « horse ») : gltfAnimal.js ne doit pas le prendre pour un animal GLB générique. S'il manque, le
// cheval sculpté par le code (horseModel.js) le remplace.
export const MODELS = {
  horse_real: 'horse_real.glb',
  // Chiens réalistes (dogReal.js) : le shiba (quander, CC-BY 4.0) pour les moyens et grands, le jack russell
  // (FainoDS, CC-BY 4.0) pour les petits. Clés à part (pas « dog ») ; s'ils manquent, le chien procédural reste.
  dog_shiba: 'dog_shiba.glb',
  dog_jack: 'dog_jack.glb',
  // Chats réalistes (catReal.js) : le chat de Claire (claireanne3d, CC-BY 4.0), tête d'après nonlly
  // (CC-BY 4.0), à tous les âges. Clé à part (pas « cat ») ; s'il manque, le chat procédural reste.
  cat_adult: 'cat_adult.glb',
  // Lapins réalistes (rabbitReal.js) : le lapin gris de Dakota.Hinkle (CC-BY 4.0) pour toutes les races. Clé à part (pas
  // « rabbit ») ; s'il manque, le lapin procédural reste.
  rabbit_up: 'rabbit.glb',
  // Mouton réaliste (sheepReal.js) : « Sheep_White_01 » de la Microsoft Rocketbox Avatar Library (MIT), pour les 7 races
  // et les agneaux. Clé à part (pas « sheep ») ; s'il manque, le mouton procédural reste.
  sheep_real: 'sheep.glb',
  // Chèvre réaliste (goatReal.js) : « Goat_White_01 » de la Microsoft Rocketbox Avatar Library (MIT), avec les cornes de
  // « Goat_Brown_01 », pour les 4 races et les chevreaux. Clé à part (pas « goat ») ; s'il manque, la chèvre procédurale reste.
  goat_real: 'goat.glb',
  // Vache réaliste (cowReal.js) : la vache de Lyndon Daniels, « Realtime Rancher's 3D Model Pack » (CC0), pour les vaches,
  // les génisses et les veaux des 11 races ; le taureau « Bull_Brown_01 » de la Microsoft Rocketbox Avatar Library (MIT)
  // pour les mâles adultes. Clés à part (jamais « cow ») ; s'ils manquent, la vache procédurale reste.
  cow_real: 'cow.glb',
  bull_real: 'bull.glb',
  // Poules rousses et blanches, coq, réalistes et animés (henReal.js) : « Bird_Chicken_Brown_01 »,
  // « Bird_Chicken_White_01 » et « Bird_Rooster_Brown_01 » de la Microsoft Rocketbox Avatar Library (MIT). Petits oiseaux (smallBirdReal.js) : le moineau « Bird_Sparrow_01 » de la Microsoft Rocketbox Avatar
  // Library (MIT), animé par le code ; le rouge-gorge de SDPM Esare (CC BY 4.0), animé par le même code (s'il manque : le
  // moineau repeint, robinCoat.js). Clés à part ; s'ils manquent, les oiseaux dessinés par le code (care/extras.js) restent.
  hen_real: 'hen.glb',
  hen_white_real: 'hen_white.glb',
  rooster_real: 'rooster.glb',
  sparrow_real: 'sparrow.glb',
  robin_real: 'robin.glb',
  // Végétation et rochers de la ferme : une partie du « Stylized Nature MegaKit » de Quaternius (CC0), un nœud par modèle
  // (tools/nature/pack.mjs, natureKit.js). S'il manque, les arbres de l'« Ultimate Nature Pack » ci-dessous restent.
  nature: 'nature.glb',
  // Objets de la cour (yardKit.js) : tonneau, seau, pots, bancs, bottes, plantes… de Poly Haven (CC0), réunis par
  // tools/decor/objets.mjs. S'il manque, les formes simples de farmProps.js restent.
  cour: 'cour.glb',
  // Notre main pendant les soins (care/realHand.js) : celle de « Female_Adult_12 » de la Microsoft Rocketbox Avatar Library
  // (MIT), faite par tools/main. S'il manque, la main dessinée par le code reste (care/drawnHand.js).
  hand: 'hand.glb',
  // Corps des personnages (avatarBody.js) : enfant, femme et homme, faits par tools/personnage depuis les Universal
  // Base Characters de Quaternius (CC0) : recalés sur le squelette du jeu, lissés, redessinés et habillés. S'il
  // manque, le corps procédural reste.
  avatar_body: 'avatar_body.glb',
  avatar_body_woman: 'avatar_body_woman.glb',
  avatar_body_man: 'avatar_body_man.glb',
  // Personnages réalistes (avatarCharacters.js, avatarBody.js) : enfants et adultes de la Microsoft Rocketbox Avatar
  // Library (MIT), ados compris, faits par tools/personnage-reel (recalés sur le squelette du jeu, textures WebP). S'il manque, le
  // personnage dessiné reste.
  human_ado_fille1: 'human_ado_fille1.glb',
  human_ado_fille2: 'human_ado_fille2.glb',
  human_ado_fille3: 'human_ado_fille3.glb',
  human_ado_garcon1: 'human_ado_garcon1.glb',
  human_ado_garcon2: 'human_ado_garcon2.glb',
  human_ado_garcon3: 'human_ado_garcon3.glb',
  human_fille1: 'human_fille1.glb',
  human_fille2: 'human_fille2.glb',
  human_garcon1: 'human_garcon1.glb',
  human_garcon2: 'human_garcon2.glb',
  human_femme1: 'human_femme1.glb',
  human_femme2: 'human_femme2.glb',
  human_femme3: 'human_femme3.glb',
  human_homme1: 'human_homme1.glb',
  human_homme2: 'human_homme2.glb',
  human_homme3: 'human_homme3.glb',
  tree_common: 'tree_common.glb',
  tree_common2: 'tree_common2.glb',
  tree_birch: 'tree_birch.glb',
  tree_pine: 'tree_pine.glb',
  rock_a: 'rock_a.glb',
  rock_b: 'rock_b.glb',
  rock_moss: 'rock_moss.glb',
  bush: 'bush.glb',
};

const BASE = `${import.meta.env?.BASE_URL ?? './'}models/`;
const loaded = new Map(); // clé -> gltf (prêt)
const pending = new Map(); // clé -> Promise
let loader = null;

function getLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

// Téléphone : côté (px) des images des modèles, quand le fichier est plus fin que ce que l'écran montre (4 Mo de trop
// pour chaque image de 1024 px). Le visage et les cheveux des ados (le joueur) restent fins : on les voit de près.
const PHONE_CHARACTER = 512;
const PHONE_YARD = 768;
const PHONE_RELIEF_ONLY = new Set(['cat_adult', 'rabbit_up']); // (leur robe reste fine : ils se brossent de près)
const CHARACTER_MAPS = ['normalMap', 'map'];

/** Réduit une image de texture à size px de côté, si elle est plus grande. */
async function shrinkTexture(tex, size) {
  const img = tex?.image;
  if (!(img?.width > size) || typeof createImageBitmap !== 'function') return;
  const height = Math.round((size * img.height) / img.width);
  // (sans prémultiplier : sous les découpes des feuilles, la couleur reste)
  const small = await createImageBitmap(img, { resizeWidth: size, resizeHeight: height, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  tex.image = small; // (l'image est celle de toutes les copies de cette texture)
  tex.needsUpdate = true;
  img.close?.();
}

/** Sur téléphone : personnages, relief des chats et des lapins, objets de la cour avec des images plus petites. */
async function lightenModel(key, gltf) {
  const isTeen = key.startsWith('human_ado');
  const jobs = new Map();
  gltf.scene.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) {
      if (key === 'cour') {
        jobs.set(m.map, PHONE_YARD);
        continue;
      }
      for (const k of CHARACTER_MAPS) {
        const isSeenClose = k === 'map' && (PHONE_RELIEF_ONLY.has(key) || (isTeen && !/body/.test(m.map?.name)));
        if (m[k] && !isSeenClose) jobs.set(m[k], PHONE_CHARACTER);
      }
    }
  });
  await Promise.all([...jobs].map(([tex, size]) => shrinkTexture(tex, size)));
}

/** Prépare un modèle chargé : ombres, géométries partagées (non libérées par disposeModel). */
function prepare(gltf) {
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.geometry.userData.shared = true;
    o.frustumCulled = true;
  });
  return gltf;
}

/** Charge un modèle (une seule fois) ; résout null si le fichier manque. */
export function loadModel(key) {
  if (loaded.has(key)) return Promise.resolve(loaded.get(key));
  if (pending.has(key)) return pending.get(key);
  const file = MODELS[key];
  if (!file || !USE_GLTF || typeof window === 'undefined') return Promise.resolve(null);
  // Version « à emporter » (un seul fichier HTML) : les modèles y sont inclus en data: URI.
  const embedded = window.__ANIMADICHELLE_MODELS__?.[file];
  const p = getLoader().loadAsync(embedded ?? BASE + file)
    .then(async (gltf) => {
      if (gfx.quality === 'low' && (key === 'cour' || key.startsWith('human_') || PHONE_RELIEF_ONLY.has(key))) {
        await lightenModel(key, gltf).catch((err) => console.warn(`Images de ${key} non réduites.`, err?.message ?? err));
      }
      loaded.set(key, prepare(gltf));
      return gltf;
    })
    .catch((err) => {
      console.warn(`Modèle ${key} indisponible, on garde la version procédurale.`, err?.message ?? err);
      loaded.set(key, null);
      return null;
    })
    .finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}

/** Pré-charge une liste de modèles (toutes par défaut) ; onProgress(fait, total). */
export async function preloadModels(keys = Object.keys(MODELS), onProgress = null) {
  let done = 0;
  await Promise.all(keys.map((k) => loadModel(k).then(() => onProgress?.(++done, keys.length))));
  return keys.filter((k) => loaded.get(k)).length;
}

/** Modèle déjà chargé (synchrone), sinon null. */
export function getModel(key) {
  return (USE_GLTF && loaded.get(key)) || null;
}

/** Vrai si un modèle GLB est prêt pour cette clé. */
export const hasModel = (key) => !!getModel(key);

/**
 * Copie indépendante de la scène d'un modèle (squelette compris) avec ses propres matériaux,
 * pour pouvoir recolorer chaque animal sans toucher aux autres.
 */
export function instantiate(key) {
  return instantiateGltf(getModel(key));
}

/** Comme instantiate, pour un GLB déjà chargé (gltf), ou null. */
export function instantiateGltf(gltf) {
  if (!gltf) return null;
  const scene = cloneSkeleton(gltf.scene);
  const mats = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const dup = (m) => {
      if (!mats.has(m)) mats.set(m, m.clone());
      return mats.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(dup) : dup(o.material);
  });
  return { scene, animations: gltf.animations };
}
