// Matières photographiques des bâtiments (enduit, tuiles, ardoises, bardage, planches, moellons, pavés : ambientCG,
// CC0, textureAssets.js BUILDING_TEX), posées « en boîte » dans le repère du monde : chaque face prend la photo à
// l'échelle réelle (en mètres), quels que soient les UV de sa géométrie. Les murs d'une ferme agrandie ou d'un
// bâtiment tourné gardent des pierres et des tuiles de la bonne taille. Sans les photos : null (la matière peinte reste).

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { BUILDING_PATINA, BUILDING_TEX, hasRelief, sharedTexture } from '../textureAssets.js';
import { drawFacade } from './facadeShader.js';

// Pente à partir de laquelle la neige tient l'hiver (World.dressForSeason) : les toits la gardent, les murs seulement
// sur leurs rebords.
const SNOW = { tiles: 0.3, slate: 0.3 };
const SNOW_LEDGES = 0.78;
const ROOFS = new Set(['tiles', 'slate']);
// Palette des toits de la ferme (en sRGB, comme on la voit) : tous les toits d'une même sorte prennent la même famille
// de couleur, quelle que soit celle demandée par le bâtiment. Ardoise : gris de schiste à peine bleuté (le ciel qui
// l'éclaire d'en haut et s'y reflète lui donne le reste de son bleu ; clarté entre lMin et lMax, jamais bleu nuit).
// Tuiles : terre cuite patinée, moins vive qu'une tuile neuve (teinte gardée entre hMin et hMax, saturation au plus
// s, clarté entre lMin et lMax).
const GREY = { slate: { h: 0.6, s: 0.02, lMin: 0.385, lMax: 0.4 } };
const TERRACOTTA = { tiles: { hMin: 0.045, hMax: 0.058, s: 0.34, lMin: 0.275, lMax: 0.31 } };
// Ardoises : presque mates, avec un léger reflet du ciel (rugosité au moins, reflets).
const MATTE = { slate: { roughness: 0.8, envMapIntensity: 0.38 } };
// Force du relief au plus.
const RELIEF_MOST = { slate: 0.85, cobble: 0.75, paint: 0.3 };
// Rangs et pièces par répétition de l'image (tools/decor/batiments.mjs) ; slides : chaque rang d'ardoises glisse au hasard.
const COURSES = { slate: { rows: 34, cols: 18, slides: true }, tiles: { rows: 36, cols: 24 } };
// Nuances (à deux échelles : 2 m et 30 cm), par couleur : les parties sombres tirent vers l'ocre.
const NUANCE = {
  plaster: [0.66, 0.74, 0.88], siding: [0.75, 0.75, 0.7], stone: [0.5, 0.5, 0.5], planks: [0.4, 0.42, 0.45], paint: [0.3, 0.34, 0.42],
  slate: [0.6, 0.6, 0.58], tiles: [0.62, 0.6, 0.55],
};
const PLAIN = [0.25, 0.25, 0.25];
// Salissures (0 à 1) : coulures de pluie et terre éclaboussée au bas des murs. La base du mur (userData.base) est donnée
// par groundFacades, une fois le bâtiment posé. Les planches (niche, clapier, portes) sont petites : la terre y monte
// moins haut (GRIME_REACH, 1 pour un mur).
const GRIME = { plaster: 0.8, siding: 0.66, stone: 0.5, planks: 0.55, paint: 0.6 };
const GRIME_REACH = { planks: 0.4, paint: 0.5 };
const NO_BASE = -1000;
// Couleur usée par plaques : ce qui paraît dessous (la chaux, le bois gris ; linéaire) et jusqu'où (0 à 1).
const WORN = { plaster: { under: [0.47, 0.43, 0.35], amount: 0.5 }, siding: { under: [0.2, 0.165, 0.13], amount: 0.5 } };
// Mousse et lichen (0 à 1).
const MOSS = { plaster: 0.5, siding: 0.4, stone: 0.75, planks: 0.4, paint: 0.3, slate: 0.5, tiles: 0.72 };
const LICHEN = { slate: 0.5, tiles: 0.45 };
const CLEAN = { grime: 0, worn: null, moss: 0, lichen: 0 };
// Bois peint des bardages : un brun-rouge de grange patiné, jamais orange vif (bornes comme TERRACOTTA).
const BARN = { siding: { hMin: 0.02, hMax: 0.05, s: 0.4, lMin: 0.28, lMax: 0.36 } };

// Part de la couleur propre de la photo gardée (le reste : sa clarté seule) : peint ou teinté, un bois n'a plus les
// planches bleutées et orangées de la photo.
const CHROMA = { planks: 0.35, siding: 0.45 };

// Taille d'une répétition de chaque photo (m) : [largeur, hauteur] (toits : vue d'en haut, la pente allonge le reste).
const TILE = {
  plaster: [2.4, 2.4], tiles: [4, 3.4], slate: [4, 3.4], siding: [2.6, 2.6], planks: [1.6, 1.6], paint: [1.2, 1.2],
  stone: [2.2, 1.1], cobble: [1.6, 1.6], hay: [0.95, 0.95], metal: [0.8, 0.8],
};

// La pluie sur les façades, telle que la caméra la voit : il ne pleut ni dans une pièce (INSIDE_LAYER d'insideView.js, qui
// construit les intérieurs : l'importer ici tournerait en rond), ni sur une vignette (thumbs.js : sa scène n'a pas de brume,
// et l'image reste), ni jamais sur un mur du dedans.
const INSIDE_LAYER = 2;
const rain = { value: 0 };
const DRY = { value: 0 };
const watchRain = (_renderer, scene, camera) => {
  const isOutside = !!scene.fog && !camera.layers.isEnabled(INSIDE_LAYER);
  rain.value = isOutside ? gfx.wet.value : 0;
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** La couleur demandée, ramenée dans la famille de sa matière (palette de la ferme). */
function familyColor(kind, color) {
  const c = new THREE.Color(color);
  const hsl = c.getHSL({}, THREE.SRGBColorSpace);
  if (GREY[kind]) {
    const { h, s, lMin, lMax } = GREY[kind];
    return c.setHSL(h, s, clamp(hsl.l, lMin, lMax), THREE.SRGBColorSpace);
  }
  const family = TERRACOTTA[kind] ?? BARN[kind];
  if (!family) return c;
  const { hMin, hMax, s, lMin, lMax } = family;
  return c.setHSL(clamp(hsl.h, hMin, hMax), Math.min(hsl.s, s), clamp(hsl.l, lMin, lMax), THREE.SRGBColorSpace);
}

/** Vrai si les photos des bâtiments sont chargées. */
export const hasFacades = () => !!sharedTexture(BUILDING_TEX.plaster.color);

/** Les réglages du dessin d'une matière (facadeShader.js). */
function wearOf(kind, scale) {
  return {
    isRoof: ROOFS.has(kind), isGrained: kind === 'paint',
    tile: (TILE[kind] ?? [2, 2]).map((size) => size * scale),
    mean: BUILDING_TEX[kind].mean, courses: COURSES[kind] ?? null, chroma: CHROMA[kind] ?? 1, nuance: NUANCE[kind] ?? PLAIN,
    grime: GRIME[kind] ?? 0, reach: GRIME_REACH[kind] ?? 1, worn: WORN[kind] ?? null, moss: MOSS[kind] ?? 0, lichen: LICHEN[kind] ?? 0,
  };
}

/**
 * Matière photographique kind (plaster, tiles, slate, siding, planks, paint, stone, cobble) de couleur moyenne color (la
 * photo n'apporte que ses variations : joints, veines, ombres), ou null sans les photos. opts : roughness, relief (sa
 * force ; 0 : aucun), rotate (photo tournée), scale (taille de la photo : en dessous de 1 pour un petit objet),
 * isWorn (faux : ni coulures, ni terre, ni mousse, pour un sol, un champ, un rocher), isFaded (faux : la couleur ne passe
 * pas par plaques, pour une porte ou un petit objet), et toute option de MeshStandardMaterial.
 * userData.isShaded : elle lit l'ombre cuite des bâtiments (wallShade.js).
 */
export function facadeMaterial(kind, color = 0xffffff, { relief = 0.8, rotate = false, roughness = 0.9, scale = 1, isWorn = true, isFaded = true, ...extra } = {}) {
  const def = BUILDING_TEX[kind];
  const map = def && sharedTexture(def.color);
  const patina = sharedTexture(BUILDING_PATINA);
  if (!map || !patina) return null;
  const matte = MATTE[kind];
  if (matte) {
    roughness = Math.max(roughness, matte.roughness);
    extra.envMapIntensity ??= matte.envMapIntensity;
  }
  const m = new THREE.MeshStandardMaterial({ color: familyColor(kind, color), map, roughness, ...extra });
  const bumps = relief > 0 && hasRelief(def) ? sharedTexture(def.normal) : null; // (pas encore là : sans relief)
  const surface = { relief: bumps, force: Math.min(relief, RELIEF_MOST[kind] ?? relief), isPacked: !!def.isPacked && !!bumps };
  const wear = { ...wearOf(kind, scale), ...(isWorn ? {} : CLEAN), isFaded, ...surface };
  const base = { value: NO_BASE };
  const span = { value: new THREE.Vector2(0, -1) }; // (gouttière et faîte : groundFacades)
  Object.assign(m.userData, { snow: SNOW[kind] ?? SNOW_LEDGES, isShaded: true });
  if (wear.grime > 0) m.userData.base = base;
  if (wear.isRoof) m.userData.roofSpan = span;
  // (une matière du dedans n'a pas de neige : interiorKit.js, indoorMaterial)
  m.onBeforeCompile = (sh) => drawFacade(sh, { ...wear, base: m.userData.base ?? base, span, patina, rotate, rain: m.userData.snow === undefined ? DRY : rain });
  m.onBeforeRender = watchRain;
  m.customProgramCacheKey = () => `facade-${kind}-${rotate}-${!!bumps}-${isWorn}`;
  return m;
}

/** Les matières d'un même bâtiment partagent son pied : la terre n'éclabousse ni les volets ni le faîtage. */
export function oneFoot(materials) {
  const grounded = materials.filter((m) => m.userData.base);
  for (const m of grounded) m.userData.base = grounded[0].userData.base;
}

/**
 * Donne à chaque mur de root la hauteur de son pied (pour ses salissures) et à chaque toit celles de sa gouttière et de
 * son faîte (userData.rise : de l'une à l'autre), une fois les bâtiments posés.
 */
export function groundFacades(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  const lowest = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const { base, roofSpan, rise } = o.material?.userData ?? {};
    if (roofSpan && rise) {
      const top = box.setFromObject(o).max.y;
      if (top > roofSpan.value.y || roofSpan.value.y < roofSpan.value.x) roofSpan.value.set(top - rise, top);
    }
    if (!base) return;
    const { y } = box.setFromObject(o).min;
    lowest.set(base, Math.min(y, lowest.get(base) ?? Infinity));
  });
  for (const [base, y] of lowest) base.value = y;
}
