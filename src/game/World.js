// Construit un lieu (terrain, eau, bâtiments, végétation) et gère le ciel, le soleil et la nuit.

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { isChristmasTime } from '../sim/christmas.js';
import { moveBody } from '../sim/bodyMove.js'; // 🧱 personne ne traverse un mur
import { sunAngles } from '../sim/daylight.js'; // 🌅
import { PLACES } from '../sim/places.js';
import { plainShare } from '../sim/plain.js';
import { mulberry32 } from '../sim/rng.js';
import { beachShare, coastHeight, headland, SEA_LEVEL, WADE } from '../sim/shore.js';
import { t, L } from '../i18n.js';
import { noise3 } from './models/noise3.js';
import { lightWaters } from './waterLight.js'; // 💧
import { aimFine, easeFine, settleFine } from './fineEffects.js';
import { applyFarmTones, gfx } from './gfx.js';
import { createClouds, STARS_ORDER } from './cloudSprites.js'; // ⛅ les nuages de beau temps
import { dullWeather, paintDullSky } from './dullSky.js'; // 🌧️ le ciel des mauvais jours
import { matchFog, paintFairSky } from './fairSky.js'; // 🌤️ celui des beaux jours, et l'air des lointains
import { groundLight } from './groundLight.js';
import { aimMist, mistCover } from './groundMist.js'; // 🌫️ la brume couchée au ras du sol
import { paintSky } from './skyShader.js';
import { createRainbow } from './rainbow.js'; // 🌈 après la pluie
import { raiseVault } from './skyVault.js';
import { groundFacades } from './models/facade.js';
import { glassLight } from './models/windowGlass.js';
import * as B from './models/buildings.js';
import { forest, groundCover, bushes, tintHSL } from './models/nature.js';
import { boulders } from './models/boulders.js';
import { edgeStones } from './models/edgeStones.js';
import { mountainRing } from './models/farHills.js';
import { strawLitter } from './models/strawLitter.js';
import { gltfForest, hasGltfTrees } from './models/gltfNature.js'; // modèles GLB (Quaternius) s'ils sont chargés
import { hasNatureKit } from './models/natureKit.js'; // Stylized Nature MegaKit
import { Grove } from './models/grove.js';
import { woodsOf } from './models/essences.js';
import { clumps, drifts, firstSight, footSpots, openArrival } from './models/treePlan.js';
import { grassField } from './models/grassField.js';
import { tallGrass } from './models/tallGrass.js';
import { addPlaceDecor } from './models/placeDecor.js';
import { snowCap } from './models/snowCap.js';
import { groundSample, shadeFeet } from './groundMask.js';
import { topOf } from './cameraClear.js';
import { buildFarm, rebuildCores } from './farmLayout.js';
import { addFarmChristmas } from './farmChristmas.js'; // 🎄 le sapin, les lumières et la couronne, en décembre
import { addFarmProps, yardColliders, YARD_TREE } from './farmProps.js';
import { wiltPlants } from './winterPlants.js'; // 🥀 fleurs fanées l'hiver
import { trackAroundPen, trackToYard } from '../sim/farmDecor.js'; // chemins de terre de la bergerie et du poulailler
import { interiorSteps } from './Interiors.js'; // écurie et maison où l'on entre
import { aimLampAir, lampGlow } from './lampGlow.js';
import { porchLamps } from './porchLamps.js';
import { floorRise } from './interiorFloor.js';
import { coreAt, corePresent } from './coreLayout.js'; // installations déplaçables (vue d'ensemble), présentes ou non
import { ENCLOSURES, enclosure, inside, setNavBlockers } from './nav.js'; // enclos de base (déplacés ou agrandis : coreLayout.js)
import { buildValley, GREAT_OAK } from './valleyModels.js'; // 🏮 la vallée
import { buildShowground } from './showground.js'; // activités : terrain de concours
import { buildTown } from './town/townWorld.js'; // 🏘️ la petite ville
import { SHOWGROUND, showgroundFlat, inShowground } from '../sim/activities.js';
import { buildGroundMask } from './groundMask.js'; // sol fin de la ferme (chemins, gravier, ombre au pied des murs)
import { terrainMaterial } from './terrainMaterial.js';
import { nearGrass } from './models/nearGrass.js';
import { tuftSpots } from './models/tuftSpots.js';
import { addSeaside } from './models/seaside.js'; // 🌊 la mer, la plage, le phare
import { MEADOW_MEAN, tintMeadow } from './meadowPatches.js'; // plaques du pré : hautes herbes, foin, trèfle
import { swellNormals } from './meadowSwell.js';
import { CONTACT_OPACITY, contactShadows } from './contactShadows.js';
import { AmbientLife } from './ambientLife.js';
import { keepLevel, phoneDetail } from './phoneDetail.js';
import { SceneryDetail } from './sceneryDetail.js';
import { isQualityAuto } from './webgl.js';
import { ENV_GROUND } from './care/bounce.js';

// Le sol puis le ciel se dessinent après tout ce qui les cache (murs, arbres, bêtes) : leurs points cachés ne coûtent rien.
const GROUND_ORDER = 1;
const SKY_ORDER = 2;
const SIZE = 420;
const SEGMENTS = 168;
const UNDER_SAND = 0.03; // (m)
// Bas des murs d'un bâtiment vu en coupe (m) : hauteur (coupe à 1,3 m, et un peu d'air), bande le long des murs.
const CUT_WALL = 1.5;
const CUT_WALL_BAND = 0.75;
const EAVE = { out: 0.6, under: 2.2 }; // (m) : l'avancée des toits, et la hauteur de leur dessous
const ROOM_BEHIND_MIN = 3.5; // (m) : la caméra ne se colle pas à elle pour rester dans la pièce qu'elle quitte
export const WATER_LEVEL = SEA_LEVEL;
const VALLEY_HILLS = 1.3;
const VALLEY_DRY = -0.4; // m : au-dessus de l'eau
const VALLEY_MOUNTAINS = [176, 212]; // m : après la dernière course
const FLAT_YARD = [34, 75]; // m : autour de la cour, jusqu'où le sol est plat, et où les collines ont toute leur hauteur
// En montagne, le terrain ne fait que monter un peu vers le pied des sommets (models/mountains.js) : plus haut, il les cacherait.
const FOOTHILLS = { visit: [112, 205], height: 15, swing: 8 };

const smooth = (a, b, x) => {
  const t2 = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t2 * t2 * (3 - 2 * t2);
};

export const GROUND = {
  countryside: { spring: 0x74953c, summer: 0x62823c, autumn: 0x7a9242, winter: 0x8b8c58 },
  beach: { spring: 0x6e9a44, summer: 0x7a9c45, autumn: 0x7f9246, winter: 0x7e8150 },
  mountain: { spring: 0x6f9e4a, summer: 0x6a9a44, autumn: 0x8a8f4a, winter: 0xeef2f6 },
  tundra: { spring: 0x6c8a52, summer: 0x6f9152, autumn: 0x8a7e4c, winter: 0xeef1f4 },
  forest: { spring: 0x5f8f3e, summer: 0x568a38, autumn: 0x7d8a3e, winter: 0xf0f3f6 },
  garden: { spring: 0x7aa64c, summer: 0x6d9c42, autumn: 0x9a9446, winter: 0x8d9159 },
  prairie: { spring: 0x869a50, summer: 0x969056, autumn: 0xa8995a, winter: 0xeef2f6 },
  mediterranean: { spring: 0x8a9a54, summer: 0xa08a58, autumn: 0xa39a5c, winter: 0x8d9c60 },
  outback: { spring: 0x9c6c40, summer: 0xa4643a, autumn: 0x9c683c, winter: 0x977046 },
};
// Pays secs : la terre nue perce entre les touffes à partir de ce bruit (0 à 1 ; plus bas : plus de terre).
const BARE_EARTH = { outback: 0.47, mediterranean: 0.6 };
// Rochers des champs : la pierre du pays, sa mousse (sRGB), et leur finesse.
const FIELD_STONE = {
  tundra: { stone: 0x55504c, moss: 0x7a8538 }, outback: { stone: 0xa0583a, moss: 0xb87a4a }, mediterranean: { stone: 0xb8ab90, moss: 0xa08a4c },
  other: { stone: 0x9a958b, moss: 0x6c7440 }, detail: 2,
};

const FARM_GROUND = 0x6f9a44; // (l'herbe et la cour de la ferme)

// Habits de la saison, rien que pour les yeux (la neige du jeu, qui change les pas et le pâturage, reste world.snowy) :
// neige posée sur le pré en hiver, feuilles mortes en automne selon les arbres du lieu (models/essences.js).
export const WINTER_SNOW = new Set(['countryside', 'garden', 'forest', 'prairie', 'mountain', 'tundra']);

// Arbres en bosquets autour de la cour : part de ceux de la ferme ; nombre en voyage (ou clumps du lieu).
const HOME_CLUMPS = 0.3;
const TRAVEL_CLUMPS = 26;
// Brins secs qui percent la neige.
const DRY_GRASS = 0xb9a774;
// Herbe haute, sèche, dans un lieu enneigé : plus grise que les brins.
export const SNOW_STRAW = 0x9f9781;
// Part des touffes d'herbe sèches (paille) selon la saison : l'hiver, le pré jaunit.
const DRY_TUFTS = { spring: 0.08, summer: 0.18, autumn: 0.3, winter: 0.45 };

// Nuances du pré (décalages teinte, saturation, clarté en sRGB) : plaques d'herbe sèche (dry) et d'herbe grasse
// (lush). L'hiver, des écarts plus francs (pré pâle et paille, creux encore verts) : un pré contrasté, pas un aplat
// kaki ; l'été, l'herbe sèche perd de sa couleur (foin sur pied).
const MEADOW_SHADES = {
  winter: { dry: [0.02, -0.03, 0.13], lush: [0.03, 0.05, -0.1] },
  summer: { dry: [0.0, -0.06, 0.05], lush: [0.015, 0.0, -0.1] },
};
// Zones sèches de l'été et de l'automne (part du pré la plus haute du bruit), qui tirent vers la paille.
const DRY_ZONES = { summer: 0.45, autumn: 0.35 };
const STRAW_ZONE = 0x8f8a4c;
// Fleurs des champs semées dans l'herbe (terrainMaterial.js) et bouquets de fleurs du kit, selon la saison.
const FIELD_FLOWERS = { spring: 0.75, summer: 0.6 };
const WILD_BUSHES = 40; // (arbustes de la campagne)
// Fleurs des champs (touffes, par plaques) selon la saison et la qualité ; herbe haute au pied des arbres jusqu'à (m).
const MEADOW_FLOWERS = { spring: { high: 150, low: 70 }, summer: { high: 170, low: 80 } };
const TALL_GRASS_REACH = 75;

// Ombre de contact au pied des arbres, des arbustes et des rochers : rayon (m à l'échelle 1), jusqu'à CONTACT_REACH m.
const TREE_CONTACT = 1.7;
// Clarté de l'herbe haute au pied des clôtures et des arbres (celle du pré : 1).
const FOOT_LIGHT = 1.5;
// Demi-largeur au sol d'un tronc et d'un rocher (part de leur taille).
const FOOT_SIZE = { trunk: 0.16, rock: 0.7 };
const BUSH_CONTACT = 1.15;
const ROCK_CONTACT = 1.5;
const CONTACT_REACH = 120;

// Au-delà de cette distance (m) du centre, plus de cour, de chemins ni de tour de bâtiment.
const FARM_REACH = 75;
// Paille éparpillée devant la porte de l'écurie : rayon (m).
const STRAW_SPREAD = 3.6;
// Sol sans cour ni chemin de terre (la ville : ses pavés sont posés dessus).
const NO_PATH = { yard: 0, apron: 0, path: 0 };

const FLOWERS = {
  spring: [0xf5e663, 0xffffff, 0xe86a8a, 0x9d7de0],
  summer: [0xf5e663, 0xffffff, 0xe85a4a],
  autumn: [],
  winter: [],
};

// Halo d'une fenêtre allumée : diamètre et avancée devant la façade (m) ; force de toutes les lueurs, en pleine nuit.
const HALO = { size: 3.4, ahead: 0.3, power: 1 };

let glowTex = null;
/** Tache de lumière douce (plus forte contre la façade, en haut de l'image) pour les fenêtres allumées. */
function windowGlowTexture() {
  if (glowTex) return glowTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  // (une demi-ellipse, éteinte avant les bords : la tache n'a pas de coupure nette sur les côtés)
  ctx.scale(S / 2, S);
  const g = ctx.createRadialGradient(1, 0.08, 0.02, 1, 0.08, 0.92);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.56)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 1);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  glowTex.userData.shared = true;
  return glowTex;
}

// Palette de la lumière (valeurs linéaires), partagée par toutes les images : rien n'est alloué par image.
const C = (r, g, b) => new THREE.Color(r, g, b);
const PAL = {
  sunNoon: C(1.0, 0.95, 0.86), sunWinter: C(1.0, 0.83, 0.56), sunGold: C(1.0, 0.66, 0.34), sunAmber: C(1.0, 0.55, 0.2), sunSet: C(1.0, 0.45, 0.2), sunMorning: C(0.9, 0.95, 1.0),
  moon: C(0.55, 0.68, 1.0),
  skyClear: C(0.55, 0.72, 1.0), skyGrey: C(0.72, 0.74, 0.78), skyGold: C(1.0, 0.72, 0.5),
  nightClear: C(0.32, 0.42, 0.68), nightGrey: C(0.22, 0.24, 0.3),
  fogDay: C(0.5, 0.67, 0.88), fogGrey: C(0.6, 0.66, 0.74), fogWinter: C(0.55, 0.68, 0.88), fogGold: C(1.0, 0.66, 0.4), fogDusk: C(0.32, 0.18, 0.3),
  fogNight: C(0.012, 0.018, 0.04), fogNightGrey: C(0.01, 0.011, 0.016),
  nightSky: C(0.012, 0.022, 0.055), nightTint: C(0.6, 0.75, 1.3),
  cloudLit: C(1, 1, 1), cloudGrey: C(0.72, 0.73, 0.75), cloudShade: C(0.33, 0.395, 0.51), cloudShadeGrey: C(0.34, 0.39, 0.48),
  // (le dégradé du ciel qui éclaire, en haut et à l'horizon : plus pâle l'hiver ; celui qu'on voit : fairSky.js)
  topDay: C(0.03, 0.225, 0.66), topWinter: C(0.12, 0.3, 0.66), topGold: C(0.16, 0.26, 0.52),
  lowDay: C(0.42, 0.7, 0.96), lowWinter: C(0.62, 0.76, 0.92), lowGold: C(1.0, 0.68, 0.4),
  cloudShadeGold: C(0.6, 0.33, 0.27), cloudNight: C(0.14, 0.17, 0.26), cloudNightShade: C(0.05, 0.06, 0.1),
};
const scratch = { sun: C(0, 0, 0), sky: C(0, 0, 0), night: C(0, 0, 0), ground: C(0, 0, 0), fogDay: C(0, 0, 0), fogNight: C(0, 0, 0), lit: C(0, 0, 0), shade: C(0, 0, 0) };

/** Couleur de la lumière du soleil selon sa hauteur (degrés) et le moment de la journée. */
function sunlightColor(out, elev, hour) {
  const low = smooth(42, 2, elev); // 1 à l'horizon, 0 au-dessus de 42°
  const veryLow = smooth(9, -2, elev);
  out.copy(PAL.sunNoon); // plein jour : blanc à peine chaud
  out.lerp(PAL.sunGold, low * 0.95); // soleil bas : doré
  out.lerp(PAL.sunAmber, smooth(SUNSET.amberFrom, SUNSET.amberFull, elev) * SUNSET.amber); // puis ambré
  out.lerp(PAL.sunSet, veryLow * 0.7); // lever / coucher : orangé
  // Matin : lumière un peu plus fraîche qu'en fin de journée.
  if (hour < 12) out.lerp(PAL.sunMorning, smooth(12, 8, hour) * (1 - low) * 0.35);
  return out;
}

// Voile de l'horizon du ciel par beau temps.
const CLEAR_HAZE = 0.12;
// Selon la météo : part du ciel couverte par le plafond de nuages peint dans le ciel (le brouillard le noie), et part des
// nuages de beau temps (cloudSprites.js) qui se montrent.
const CLOUD_COVER = { clear: 0, cloudy: 0, rain: 1, storm: 1, snow: 1, fog: 0.8 };
const CLOUD_CROWD = { clear: 0.46, cloudy: 1 };
const DRY_SKY = { andalousie: 0.5, australie: 0.45, pampa: 0.8 }; // (au soleil du sud, bien moins de nuages)
// Ciel couvert (0 à 1) selon la météo, pour la lumière : « nuageux », le soleil passe entre de gros nuages.
const OVERCAST = { clear: 0, cloudy: 0.24, rain: 0.8, storm: 0.95, snow: 0.62, fog: 0.7 };
// Gris du ciel couvert : le ciel vu (par unité de ciel couvert), la lumière du ciel (toujours un peu : un ciel bleu
// éclaire l'herbe en bleu-vert, et en plus par temps couvert).
// (jamais tout à fait gris : un soupçon de bleu garde la neige blanche, pas beige ; davantage, ses ombres viraient au violet)
const SKY_GREY = { seen: 0.55, light: 0.45, lightOvercast: 1.1, lightMax: 0.72, snowKeepsBlue: 0.3 };
// Lumière du ciel (environnement) par beau temps : les ombres restent claires et colorées, jamais grises.
const SKY_LIGHT = 0.56;
// Le sol enneigé renvoie la lumière : ciel plus clair partout (par unité de neige).
const SNOW_BOUNCE = 0.34;
// Sans neige, le sol est sombre : un soleil et un ciel un peu plus forts gardent un été lumineux, même à l'ombre des murs.
const BARE_GROUND = { sun: 0.03, sky: 0.07 };
// Heure dorée : tout le ciel luit, les ombres restent lisibles et chaudes (part de lumière du ciel en plus).
const GOLDEN_GLOW = 0.3;
// Soleil d'hiver par beau temps : part de doré mêlée à sa lumière, et lumière en plus (un pré d'hiver lumineux et
// contrasté, pas un aplat kaki ; jamais bleu). Sur la neige, presque plus de doré : elle virait au rose.
const WINTER_SUN = { gold: 0.45, boost: 0.25 };
// Force du soleil (avec l'éclairage par le ciel, et sans).
const SUN_POWER = { env: 4.9, plain: 3.7 };

// Heure dorée : hauteurs du soleil (°) où elle est pleine et où elle s'efface ; le ciel éclaire alors moins les ombres,
// qui se creusent et bleuissent à côté du soleil chaud.
const GOLDEN = { full: 6, none: 36, skyNone: 19, dimSky: 0.3, boost: 0.35 };
// Le soleil garde sa force jusqu'à SUNSET.dims (°), puis s'éteint à l'horizon ; le ciel et les nuages restent embrasés un
// moment après lui, jusqu'à SUNSET.glowEnds.
const SUNSET = { dims: 5, glowEnds: -8, amber: 0.6, amberFrom: 16, amberFull: 3, glow: 1.5 };
// Soleil sur l'horizon : le ciel encore clair éclaire la ferme (part de lumière du ciel en plus).
const TWILIGHT_SKY = 0.8;
// Brume couchée au pied des lointains : pleine au lever du soleil, partie MORNING_MIST_H heures après ; un peu le soir.
const MORNING_MIST_H = 3;
const EVENING_MIST = 0.45;

// Force des ombres : SHADOW_OVERCAST de moins par unité de ciel couvert, au plus SHADOW_LOW de moins quand le soleil
// est bas, jamais moins de SHADOW_MIN.
const SHADOW_OVERCAST = 1.3;
const SHADOW_LOW = 0.12;
const SHADOW_MIN = 0.2;
// Sous la pluie, l'orage ou dans le brouillard, la lumière ne vient plus que du ciel bouché : à peine une ombre douce
// au pied des choses, un soleil voilé, moins de lumière du ciel (gris, sans éclat) ; la scène paraissait ensoleillée,
// avec ses ombres nettes et le sol mouillé qui brillait comme sous le soleil.
const DULL = { shadow: 0.07, sun: 0.75, sky: 0.2 };

/** Force des ombres du soleil (0 à 1) selon le ciel couvert (0 à 1) et la bassesse du soleil (0 à 1). */
export function shadowStrength(overcast, low) {
  return Math.max(SHADOW_MIN, (1 - overcast * SHADOW_OVERCAST) * (1 - low * SHADOW_LOW));
}

// Demi-largeur de la zone d'ombre autour du joueur (mètres) : plus elle est petite, plus les ombres sont fines.
const SHADOW_HALF = 30;
// Soleil bas : vue du soleil, la zone n'est plus qu'une bande (le sol écrasé, plus la hauteur des toits et des arbres,
// SHADOW_RISE m). La carte s'y resserre, par paliers de SHADOW_STEP m : sinon les bords des ombres longues ont des dents.
const ORIGIN = new THREE.Vector3();
const SHADOW_RISE = 9;
const SHADOW_STEP = 3;

/** Demi-hauteur (m) de la zone d'ombre vue du soleil, selon sa hauteur (y de sa direction). */
export function shadowBand(sunY) {
  const need = SHADOW_HALF * Math.max(0, sunY) + SHADOW_RISE;
  return Math.min(SHADOW_HALF, Math.ceil(need / SHADOW_STEP) * SHADOW_STEP);
}

/**
 * Un PMREMGenerator qui recalcule l'éclairage du ciel dans la cible de la fois précédente (pmrem.reuse) quand elle a
 * la bonne taille, au lieu d'en allouer une neuve à chaque changement de soleil ou de météo (allocations répétées
 * dans la mémoire graphique, à-coups). three r180 n'offre pas cette option à fromScene : on intercepte l'allocation
 * de sa cible (méthode interne ; absente dans une autre version de three, rien ne change).
 */
export function reusingPmrem(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.reuse = null;
  const allocate = pmrem._allocateTargets;
  if (typeof allocate !== 'function') return pmrem;
  pmrem._allocateTargets = function allocateOrReuse() {
    const rt = allocate.call(this);
    const keep = this.reuse;
    if (!keep || keep.width !== rt.width || keep.height !== rt.height) return rt;
    rt.dispose(); // (jamais envoyée à la carte graphique : rien à libérer là-bas)
    return keep;
  };
  return pmrem;
}

export class World {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.group = null;
    this.grove = null; // (les arbres du lieu : ils changent de forme selon leur distance à la caméra)
    this.watched = null; // (ce que la caméra regarde, posé par Game : l'arbre qui le cache s'efface)
    scene.onBeforeRender = (_renderer, _scene, camera) => this.grove?.frame(camera, performance.now(), this.watched);
    this.colliders = [];
    this.interactables = [];
    this.place = null;
    this.waterLevel = null;
    // Les autres systèmes de la scène (pluie, neige…) retrouvent le monde par ici, pour la hauteur du sol.
    scene.userData.world = this;

    // Ciel physique (diffusion de la lumière), soleil, lumière d'ambiance.
    this.sky = new Sky();
    this.sky.scale.setScalar(4000);
    this.sky.renderOrder = SKY_ORDER;
    scene.add(this.sky);
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3(0, 1, 0);

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a6b3a, 0.8);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1dc, 2.5);
    this.sun.castShadow = quality === 'high';
    const s = this.sun.shadow;
    s.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    s.camera.left = -SHADOW_HALF;
    s.camera.right = SHADOW_HALF;
    s.camera.top = SHADOW_HALF;
    s.camera.bottom = -SHADOW_HALF;
    s.camera.near = 1;
    s.camera.far = 220;
    // Biais : assez pour éviter l'acné sur le sol en pente, assez peu pour garder les pieds collés à leur ombre.
    s.bias = -0.00035;
    s.normalBias = 0.045;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this._shadowBasis = new THREE.Matrix4();
    this._shadowInv = new THREE.Matrix4();
    this._tmpV = new THREE.Vector3();

    scene.fog = new THREE.Fog(0xbfd6ea, 60, 380);
    this.fogColor = new THREE.Color();

    // Éclairage d'ambiance par le ciel (image-based lighting) : une copie du ciel sans disque
    // solaire, plus un sol, est « photographiée » de temps en temps (PMREM) et sert
    // d'environnement à tous les matériaux. Mise à jour rare : coût négligeable.
    this.envScene = new THREE.Scene();
    // (le dégradé, les nuages, la brume et la nuit du ciel : src/game/skyShader.js)
    const envSkyMat = paintSky(this.sky.material, quality);
    this.clouds = createClouds(this.sky.material.uniforms, { hasSkyTones: true });
    scene.add(this.clouds.mesh);
    this.moon = this.makeMoon();
    this.moon.renderOrder = STARS_ORDER; // (les nuages passent devant)
    scene.add(this.moon);
    const envSky = new THREE.Mesh(this.sky.geometry, envSkyMat);
    envSky.scale.setScalar(400);
    this.envScene.add(envSky);
    raiseVault(this.sky); // (après la copie qui éclaire : elle garde le dessin entier)
    this.envGround = new THREE.Mesh(new THREE.CircleGeometry(300, 32), new THREE.MeshBasicMaterial({ color: 0x40502c }));
    this.envGround.rotation.x = -Math.PI / 2;
    this.envGround.position.y = -2;
    this.envGround.name = ENV_GROUND; // (les soins y mettent la couleur de leur sol : care/environment.js)
    this.envScene.add(this.envGround);
    // (ce qu'un autre fichier ajoute au tour d'horizon des reflets, et la clarté qu'il y rend : une fonction par décor)
    this.envDress = [];
    this.envGain = 1;
    lightWaters(this);
    this.pmrem = null;
    this.envTarget = null;
    this.envKey = null;
    this.envTime = 0;
    this.stars = this.makeStars();
    this.stars.renderOrder = STARS_ORDER;
    scene.add(this.stars);
    this.rainbow = createRainbow();
    scene.add(this.rainbow.mesh);
    this.windowGlow = null;
    this.life = new AmbientLife(scene, quality);
    this.detail = quality === 'high' ? new SceneryDetail({ isAuto: isQualityAuto() }) : phoneDetail();
    this.matchDetail();
    settleFine();
  }

  /** Donne au monde l'accès au moteur de rendu (pour l'éclairage par le ciel). */
  setRenderer(renderer) {
    this.renderer = renderer;
    this.pmrem = reusingPmrem(renderer);
    this.matchPixelRatio();
  }

  /** Les étoiles et les flocons gardent leur taille quand la définition de l'image change. */
  matchPixelRatio() {
    const ratio = this.renderer.getPixelRatio();
    this.stars.material.uniforms.uPixelRatio.value = ratio;
    this.scene.userData.pixelRatio = ratio;
  }

  /** Recalcule l'environnement lumineux quand le soleil a assez bougé (ou que la météo change). */
  updateEnvironment(day, overcast, groundColor) {
    if (!this.pmrem) return;
    const high = this.quality === 'high';
    const step = high ? 0.025 : 0.06;
    const key = `${Math.round(this.sunDir.x / step)}|${Math.round(this.sunDir.y / step)}|${Math.round(this.sunDir.z / step)}|${overcast.toFixed(2)}|${gfx.snow.value.toFixed(1)}|${this.place?.id ?? 'ferme'}`;
    const now = performance.now();
    if (key === this.envKey || (this.envKey && now - this.envTime < (high ? 800 : 3000))) return;
    this.envKey = key;
    this.envTime = now;
    this.envGround.userData.daylight = 0.12 + 0.5 * day;
    this.envGround.material.color.copy(groundColor).multiplyScalar(this.envGround.userData.daylight);
    for (const dress of this.envDress) dress(this, { day, overcast, ground: this.envGround.material.color });
    // (même taille qu'avant : la même cible, recalculée sur place ; sinon une neuve, et l'ancienne est libérée)
    this.pmrem.reuse = this.envTarget;
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 1000, { size: high ? 128 : 64 });
    this.pmrem.reuse = null;
    if (rt === this.envTarget) return;
    this.scene.environment = rt.texture;
    if (this.envTarget) this.envTarget.dispose();
    this.envTarget = rt;
  }

  makeMoon() {
    // Lune : disque avec ses « mers » et un bord doux, dans un halo léger.
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    const h = S / 2;
    const halo = ctx.createRadialGradient(h, h, S * 0.12, h, h, h);
    halo.addColorStop(0, 'rgba(200,215,255,0.42)');
    halo.addColorStop(0.45, 'rgba(190,205,250,0.12)');
    halo.addColorStop(1, 'rgba(190,205,250,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);
    const R = S * 0.13;
    const disc = ctx.createRadialGradient(h - R * 0.3, h - R * 0.3, R * 0.2, h, h, R);
    disc.addColorStop(0, '#fbfcff');
    disc.addColorStop(0.85, '#e6ebf5');
    disc.addColorStop(1, '#c9d2e3');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(h, h, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(h, h, R, 0, Math.PI * 2);
    ctx.clip();
    const rng = mulberry32(4);
    for (let i = 0; i < 16; i++) {
      const r = R * (0.08 + rng() * 0.22);
      const x = h + (rng() - 0.5) * R * 1.5;
      const y = h + (rng() - 0.5) * R * 1.5;
      const m = ctx.createRadialGradient(x, y, 0, x, y, r);
      m.addColorStop(0, 'rgba(150,162,185,0.5)');
      m.addColorStop(1, 'rgba(150,162,185,0)');
      ctx.fillStyle = m;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
    moon.scale.setScalar(320);
    return moon;
  }

  makeStars() {
    // Étoiles : tailles et éclats variés, scintillement léger, une Voie lactée discrète.
    const rng = mulberry32(99);
    const pos = [];
    const col = [];
    const size = [];
    const phase = [];
    const count = this.quality === 'high' ? 2200 : 1200;
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const milky = i > count * 0.6;
      let u;
      let a;
      if (milky) {
        // Bande inclinée : étoiles faibles et serrées autour d'un grand cercle.
        const along = rng() * Math.PI * 2;
        const off = (rng() + rng() + rng() - 1.5) * 0.22;
        const x = Math.cos(along);
        const y = Math.sin(along) * 0.55 + off;
        const z = Math.sin(along) * 0.83 - off * 0.5;
        const l = Math.hypot(x, y, z);
        u = y / l;
        a = Math.atan2(z / l, x / l);
      } else {
        u = rng() * 2 - 1;
        a = rng() * Math.PI * 2;
      }
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      const y = Math.abs(u);
      pos.push(Math.cos(a) * r * 1500, y * 1500 + 40, Math.sin(a) * r * 1500);
      const bright = milky ? 0.25 + rng() * 0.3 : 0.5 + rng() * rng() * 0.5;
      const warm = rng();
      c.setRGB(1, 1, 1);
      if (warm < 0.2) c.setRGB(1, 0.86, 0.72);
      else if (warm > 0.8) c.setRGB(0.78, 0.86, 1);
      col.push(c.r * bright, c.g * bright, c.b * bright);
      size.push(milky ? 1.2 + rng() * 0.8 : 1.6 + rng() * rng() * 2.4);
      phase.push(rng() * 6.283);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: gfx.time, uOpacity: { value: 0 }, uPixelRatio: { value: 1 } },
      vertexShader: `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uOpacity;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.7 + 0.3 * sin(uTime * (1.2 + aPhase * 0.5) + aPhase * 17.0);
  gl_PointSize = aSize * uPixelRatio * (0.85 + 0.15 * tw);
  vColor = color;
  vAlpha = uOpacity * (0.55 + 0.45 * tw);
}`,
      fragmentShader: `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.25, d);
  gl_FragColor = vec4(vColor, a * vAlpha);
}`,
      transparent: true, depthWrite: false, vertexColors: true, fog: false,
    });
    const stars = new THREE.Points(geo, m);
    stars.frustumCulled = false;
    return stars;
  }

  /**
   * Lueur chaude que les fenêtres allumées projettent au sol, la nuit : un seul maillage
   * instancié (une tache par fenêtre), additif, posé juste au-dessus du sol devant la façade.
   */
  makeWindowGlow(g) {
    const spots = [];
    const wm = new Set(B.windowMaterials);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    g.updateMatrixWorld(true);
    const own = [{ at: new THREE.Vector3(), out: new THREE.Vector3(0, 0, 1) }];
    g.traverse((o) => {
      if (!o.isMesh || !wm.has(o.material)) return;
      // (vitres fusionnées : la place de chacune, notée par finishBuilding.js)
      for (const { at, out } of o.userData.panes ?? own) {
        p.copy(at).applyMatrix4(o.matrixWorld);
        n.copy(out).transformDirection(o.matrixWorld);
        n.y = 0;
        if (n.lengthSq() < 0.5) continue;
        n.normalize();
        spots.push({ x: p.x, y: p.y, z: p.z, h: p.y - this.heightAt(p.x, p.z), nx: n.x, nz: n.z });
      }
    });
    if (!spots.length) return null;
    const panes = spots.map((w) => ({ x: w.x + w.nx * HALO.ahead, y: w.y, z: w.z + w.nz * HALO.ahead, size: HALO.size }));
    this.halos = lampGlow([...panes, ...porchLamps(this)]);
    g.add(this.halos);
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: windowGlowTexture(), color: 0xffb870, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    spots.forEach((w, i) => {
      // Plus la fenêtre est haute, plus la tache s'étale loin de la façade.
      const reach = 3 + Math.max(0, w.h - 1.5) * 1.1;
      const width = 3.8 + Math.max(0, w.h - 1.5) * 0.6;
      const cx = w.x + w.nx * (reach / 2 - 0.05);
      const cz = w.z + w.nz * (reach / 2 - 0.05);
      q.setFromAxisAngle(up, Math.atan2(w.nx, w.nz));
      s.set(width, 1, reach);
      m.compose(p.set(cx, this.heightAt(cx, cz) + 0.05, cz), q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  /**
   * Place du torii (Japon) : au milieu du passage entre le paddock et la bergerie, tourné pour qu'on le
   * traverse en suivant le chemin ; sinon une place de rechange libre. null si rien ne convient.
   */
  toriiSpot() {
    const pd = enclosure('paddock');
    const pe = enclosure('pen');
    const spots = [];
    if (pd && pe && !pd.absent && !pe.absent) spots.push({ x: (pd.x + pd.hw + pe.x - pe.hw) / 2, z: 30, rot: Math.PI / 2 });
    spots.push({ x: 0, z: 30, rot: 0 }, { x: -1.5, z: 50, rot: Math.PI / 2 }, { x: 30, z: 52, rot: 0 });
    const fenced = ENCLOSURES.filter((e) => !e.interior && !e.built && !e.absent); // (les enclos du joueur ne sont pas encore là)
    return spots.find((sp) => {
      const r = { x: sp.x, z: sp.z, hw: sp.rot ? 0.6 : 3.6, hd: sp.rot ? 3.6 : 0.6 };
      const hit = (c, m) => Math.abs(r.x - c.x) < r.hw + c.hw + m && Math.abs(r.z - c.z) < r.hd + c.hd + m;
      return !this.isWater(sp.x, sp.z) && !fenced.some((e) => hit(e, 0.8)) && !this.colliders.some((c) => hit(c, 0.3));
    }) ?? null;
  }

  /** Dans un bâtiment, ce que son plancher ajoute au sol (interiorFloor.js, walkHeight). */
  floorRise(x, z, ground = this.heightAt(x, z)) {
    return floorRise(this.interiors, x, z, ground);
  }

  /** Là où l'on pose le pied en (x, z) : le sol, ou le plancher du bâtiment. */
  standHeight(x, z) {
    const ground = this.heightAt(x, z);
    return ground + this.floorRise(x, z, ground);
  }

  /** Hauteur du sol en (x, z), la même pour le terrain et pour tout ce qui marche dessus. */
  heightAt(x, z) {
    const p = this.place;
    if (!p) return 0;
    const r = Math.hypot(x, z);
    // 🏮 À la ferme, la vallée (src/sim/valley.js) se parcourt partout : collines douces, montagnes repoussées au bord.
    const hills = this.hasValley ? Math.min(p.hills, VALLEY_HILLS) : p.hills;
    let h = hills * (
      Math.sin(x * 0.045) * Math.cos(z * 0.05) * 1.6
      + Math.sin(x * 0.017 + 1.3) * Math.sin(z * 0.021 + 0.7) * 4
      + Math.sin((x + z) * 0.09) * 0.4
    );
    h *= smooth(...(p.flat ?? FLAT_YARD), r);
    h *= 1 - showgroundFlat(x, z); // activités : terrain de concours bien plat
    if (p.plain) h *= 1 - plainShare(p.plain, x, z);
    if (this.hasValley && p.sea) h = Math.max(h, VALLEY_DRY); // (pas d'étangs dans les creux)
    const [from, to] = this.hasValley ? VALLEY_MOUNTAINS : p.peaks ?? FOOTHILLS.visit;
    if (p.mountains) h += smooth(from, to, r) * (FOOTHILLS.height + FOOTHILLS.swing * Math.sin(Math.atan2(z, x) * 5));
    if (p.sea) h = coastHeight(h, x, z, this.hasValley); // (la plage, les dunes, le fond : src/sim/shore.js)
    return h;
  }

  /** De l'eau où l'on ne va pas. Au bord de la mer, on patauge : wade, l'eau (m) où l'on entre encore. */
  isWater(x, z, wade = WADE) {
    return this.waterLevel !== null && this.heightAt(x, z) < this.waterLevel - wade;
  }

  /** Du sable de plage ou de l'eau en (x, z) : ni arbre, ni herbe, ni rocher de campagne. */
  onBeach(x, z) {
    return !!this.place.sea && beachShare(x, z) > 0.15;
  }

  build(placeId, season, isHome = false, decor = null) {
    for (const _ of this.buildSteps(placeId, season, isHome, decor));
  }

  /**
   * La même construction, coupée en morceaux : la page respire entre deux (la ferme se bâtit pendant l'accueil,
   * src/game/farmAhead.js). Le lieu n'est utilisable qu'une fois le dernier passé.
   */
  *buildSteps(placeId, season, isHome = false, decor = null) {
    if (this.group) {
      this.scene.remove(this.group);
      this.group.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) {
          o.geometry.dispose();
          o.skeleton?.dispose(); // (poules, oiseaux : la petite image de leurs os)
          o.userData.depthTex?.dispose();
          o.userData.maskTex?.dispose();
          // (les arbres GLB ont plusieurs matériaux par maillage)
          for (const m of [].concat(o.material)) {
            if (m.map && !m.map.userData?.shared) m.map.dispose?.();
            if (m.normalMap && !m.normalMap.userData?.shared) m.normalMap.dispose?.();
            m.dispose();
          }
        }
      });
    }
    this.carpet?.dispose();
    this.carpet = null;
    this.halos = null;
    this.christmas = null;
    B.windowMaterials.length = 0;
    this.place = PLACES[placeId];
    this.hasValley = isHome;
    this.season = season;
    gfx.winterCoat.value = season === 'winter' ? 1 : 0;
    const p = this.place;
    const g = new THREE.Group();
    this.group = g;
    this.colliders = [];
    this.interactables = [];
    this.clearZones = [];
    this.decorTrees = []; // (arbres voulus par le décor du pays : placeDecor.js)
    this.fieldLines = []; // (murets et clôtures des champs, sans collision : une balade les contourne)
    this.fences = [];
    this.valley = null;
    this.waterLevel = p.sea ? WATER_LEVEL : null;
    const rng = mulberry32(placeId.length * 977 + 13);
    const snowy = [0xeef2f6, 0xeef1f4, 0xf0f3f6].includes(GROUND[p.biome][season]);
    // Lieu enneigé : blanc tout le temps. Ailleurs, la neige qui tombe et fond (gfx.snow, gfx.snowTop :
    // src/game/seasonGround.js) blanchit le sol, l'herbe, les toits, les branches et les rochers.
    this.snowCover = snowy ? 1 : 0;
    this.snowable = snowy || WINTER_SNOW.has(p.biome);
    this.leafCover = season === 'autumn' ? woodsOf(p.trees).leafFall : 0;
    const white = snowy; // (arbres et buissons blanchis d'office)
    const capped = this.snowable; // (neige possible sur le dessus des arbres, rochers et toits)

    this.snowy = snowy;
    this.paved = null;
    // 🏘️ La petite ville : ni ferme, ni carrière, ni refuge (src/game/town/townWorld.js).
    enclosure('showground').absent = !!p.near;
    if (p.near) return void buildTown(this, g, { season, rng });
    yield;

    // Bâtiments
    const place = (obj, x, z, rotY = 0, kind = null) => {
      obj.group.position.set(x, this.heightAt(x, z), z);
      obj.group.rotation.y = rotY;
      g.add(obj.group);
      const [w, d] = obj.size;
      const swap = Math.abs(Math.sin(rotY)) > 0.5;
      this.colliders.push({ x, z, hw: (swap ? d : w) / 2 + 0.3, hd: (swap ? w : d) / 2 + 0.3, kind, top: topOf(obj.group) });
    };
    const doorOf = (x, z, d, rotY = 0) => ({ x: x + Math.sin(rotY) * (d / 2 + 1.4), z: z + Math.cos(rotY) * (d / 2 + 1.4) });

    // Maison et écurie où l'on entre (murs, portes, pièces) : voir src/game/Interiors.js.
    yield* interiorSteps(this, g, isHome);
    if (isHome) {
      place(B.jobBoard(t('jobBoard')), 6, -9.5, 0, 'jobs');
      this.interactables.push({ kind: 'jobs', x: 6, z: -8.4 });
    } else {
      place(B.lodge(L({ fr: 'Gîte', en: 'Lodge' }), p.id), 0, -16, 0, 'lodge');
      this.interactables.push({ kind: 'lodge', ...doorOf(0, -16, 7) });
    }
    // (à la maison, le refuge et la clinique sont des bâtiments où l'on entre : src/game/interiorPlaces.js)
    if (!isHome) place(B.refuge(t('breeder'), true), 18, -6, -Math.PI / 2, 'refuge');
    this.interactables.push({ kind: 'refuge', ...doorOf(18, -6, 7, -Math.PI / 2) });
    if (!isHome) place(B.vetClinic(L({ fr: 'Vétérinaire', en: 'Vet' })), 18, 9, -Math.PI / 2, 'vet');
    this.interactables.push({ kind: 'vet', ...doorOf(18, 9, 7, -Math.PI / 2) });

    const deco = (obj, x, z, ry = 0) => {
      obj.position.set(x, this.heightAt(x, z), z);
      obj.rotation.y = ry;
      g.add(obj);
    };
    // Bergerie, paddock, clapier et niche (déplaçables et agrandissables : farmLayout.js, coreLayout.js).
    buildFarm(this, g, isHome);
    yield;
    // (ferme sans écurie ni paddock : un verger et un potager à leur place, src/sim/farmDecor.js)
    const west = isHome ? decor?.west ?? null : null;
    if (isHome) {
      addFarmProps(this, g, west); // pots de fleurs, banc, tonneaux, foin, lanternes ; arbre, abreuvoir et barre d'attache
      this.colliders.push(...yardColliders(this), ...(west?.colliders ?? []));
      if (isChristmasTime()) this.christmas = addFarmChristmas(this, g, season);
    }
    yield;
    const padE = enclosure('paddock');
    const valleyShrubs = isHome ? buildValley(this, g) : []; // 🏮 la vallée autour de la ferme (src/game/valleyModels.js)
    yield;
    buildShowground(this, g); // activités : carrière, tribune et jury
    // Bâtiments fixes : la navigation ne choisit jamais un coin de contournement dans leurs murs.
    setNavBlockers(this.colliders.filter((c) => c.kind && c.kind !== 'jobs' && !c.core)); // (le panneau des petits boulots est petit : on le frôle)
    if (p.biome === 'garden') {
      // Torii : sur le chemin entre le paddock et la bergerie (agrandis ou déplacés), sans toucher leurs barrières.
      const spot = this.toriiSpot();
      if (spot) {
        deco(B.torii(), spot.x, spot.z, spot.rot);
        for (const k of [-1, 1]) {
          const along = spot.rot ? { x: 0, z: k * 2.2 } : { x: k * 2.2, z: 0 };
          this.colliders.push({ x: spot.x + along.x, z: spot.z + along.z, hw: 0.3, hd: 0.3 }); // ses deux piliers
        }
      }
    }
    if (p.sea) addSeaside(this, g); // la mer, le phare, les rochers, les bateaux
    if (!isHome) addPlaceDecor(this, g); // ce qui fait le pays : muret, éolienne, chalet, lanternes…

    yield;
    // Terrain : construit après les bâtiments pour dessiner la terre battue autour d'eux
    // et les chemins qui mènent à leurs portes.
    this.footprints = [
      ...this.colliders.filter((c) => c.kind && c.kind !== 'jobs').map((c) => ({ x: c.x, z: c.z, hw: c.hw, hd: c.hd })),
      ...(this.camVolumes ?? []).map((v) => ({ x: v.x, z: v.z, hw: v.hw, hd: v.hd })),
    ];
    const fenced = ENCLOSURES.filter((e) => !e.interior && !e.built && !e.absent && e.id !== 'showground');
    this.paths = this.interactables
      .filter((i) => i.kind !== 'jobs' && i.kind !== 'showground' && Math.hypot(i.x, i.z) > 11)
      .flatMap((i) => {
        // (la bergerie : le sentier longe ses barrières et se perd dans l'herbe à la porte)
        const pen = i.kind === 'pen' && fenced.find((e) => e.id === 'pen');
        if (pen) return trackAroundPen(i, pen, [...this.footprints, ...fenced.filter((e) => e !== pen)]);
        const k = 11 / Math.hypot(i.x, i.z);
        return [{ x0: i.x, z0: i.z, x1: i.x * k, z1: i.z * k }];
      });
    // (chemins de terre du décor : le verger, le potager, et le poulailler offert, qui contourne les bâtiments)
    this.paths.push(...(west?.lanes ?? []), ...(decor?.doors ?? []).flatMap((door) => trackToYard(door, this.footprints)));
    yield;
    g.add(this.makeTerrain(season, rng));
    yield;

    const stable = isHome && this.interactables.find((i) => i.kind === 'stable');
    if (stable) {
      const built = this.builtBoxes();
      const isFree = (x, z) => !built.some((b) => Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd);
      g.add(strawLitter(stable, STRAW_SPREAD, { heightAt: (x, z) => this.heightAt(x, z), isFree }));
    }

    yield;
    // Montagnes au loin
    const hillLook = { sea: !!p.sea, range: p.range, rim: (x, z) => this.heightAt(x, z), treeless: !!p.volcano, woods: p.trees, far: p.far, snowable: capped, snow: white || (season === 'winter' && capped && !!p.mountains), season, winter: season === 'winter' && !white, meadow: GROUND[p.biome][season] };
    const mountains = p.mountains ? mountainRing(230, true, p.volcano ? 0x4a4644 : 0x77716b, rng, hillLook) : mountainRing(300, false, 0x6f8a6a, rng, hillLook);
    mountains.userData.noOccluder = true; // trop loin pour cacher le joueur : pas de rayon dessus à chaque image
    g.add(mountains);
    yield;

    // Végétation, posée en dehors de la cour et de l'eau.
    const isFree = (x, z) => !this.isWater(x, z) && !this.onBeach(x, z)
      && !this.colliders.some((c) => Math.abs(x - c.x) < c.hw + 2 && Math.abs(z - c.z) < c.hd + 2)
      && !(Math.abs(x - padE.x) < padE.hw + 2 && Math.abs(z - padE.z) < padE.hd + 2) // paddock (même absent : sa place est gardée)
      && !this.clearZones.some((c) => Math.hypot(x - c.x, z - c.z) < c.r); // bergerie et pré
    const spots = (count, rMin, rMax, sMin, sMax) => {
      const out = [];
      let guard = 0;
      while (out.length < count && guard++ < count * 20) {
        const a = rng() * Math.PI * 2;
        const r = rMin + rng() * (rMax - rMin);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (!isFree(x, z)) continue;
        out.push({ x, y: this.heightAt(x, z), z, s: sMin + rng() * (sMax - sMin), r: rng() * Math.PI * 2 });
      }
      return out;
    };
    const grounded3 = (s) => ({ ...s, y: this.heightAt(s.x, s.z) }); // (un point du plan du décor, posé au sol)
    const { treeCount } = p;
    // Le MegaKit de Quaternius s'il est chargé, sinon l'ancien pack GLB, sinon la végétation procédurale.
    const kit = hasNatureKit();
    const gl = hasGltfTrees();
    this.grove = kit ? new Grove({ season, capped: capped || white }) : null;
    const sow = gl ? gltfForest : forest;
    const woods = (type, list, others) => (kit ? this.grove.plant(type, list, others) : sow(others ? 'pine' : type, list, season, white, capped));
    const trees = spots(treeCount, 30, 190, 0.8, 1.5);
    // (à la ferme, autant d'arbres qu'avant, mais une part en bosquets ; en voyage, des bosquets en plus près de la cour)
    const grouped = isHome ? Math.round(treeCount * HOME_CLUMPS) : p.clumps ?? TRAVEL_CLUMPS;
    const heightAt = (x, z) => this.heightAt(x, z);
    const { mix, besides, like } = woodsOf(p.trees);
    const first = firstSight({ species: Object.keys({ ...mix, ...besides?.mix }), isFree, heightAt });
    if (isHome) trees.length -= grouped + first.length;
    trees.push(...first, ...clumps({ count: grouped, seed: placeId.length * 431 + 7, isFree, heightAt, planted: first }));
    // (l'arbre de la cour : un feuillu du pays, ou un sapin là où il n'y a que ça)
    if (isHome) trees.push({ x: YARD_TREE.x, y: this.heightAt(YARD_TREE.x, YARD_TREE.z) + 0.1, z: YARD_TREE.z, s: YARD_TREE.scale, r: YARD_TREE.rot });
    // (en voyage, la vue est libre à l'arrivée : un fût remplissait l'écran en Bretagne)
    const inView = isHome ? null : p.arrival;
    const standing = openArrival(trees, inView);
    g.add(woods(kit ? p.trees : like, standing));
    yield;
    // (le verger : des cerisiers, roses au printemps, nus l'hiver comme les autres feuillus)
    const orchard = (west?.trees ?? []).map(grounded3);
    if (orchard.length) g.add(woods('cherry', orchard));
    // (🏮 le grand chêne de la vallée : un feuillu, même au pays des sapins)
    if (isHome) g.add(woods('deciduous', [{ x: GREAT_OAK.x, y: this.heightAt(GREAT_OAK.x, GREAT_OAK.z), z: GREAT_OAK.z, s: GREAT_OAK.scale, r: GREAT_OAK.rot }], kit ? { oak: 1 } : undefined));
    // (ceux que veut le décor du pays : oliviers en terrasses, cyprès du village, ombú)
    for (const { type, mix: wanted, spots: at } of this.decorTrees) {
      const list = openArrival(at.map(grounded3), inView);
      g.add(kit ? woods(type, list, wanted) : sow(type, list, season, white, capped));
    }
    // (d'autres essences plus loin : en Normandie, des épicéas ; plus l'hiver, quand les feuillus sont nus)
    if (besides) g.add(woods('pine', spots(Math.round(treeCount * (season === 'winter' ? besides.winter : besides.share)), 60, 190, 0.9, 1.4), besides.mix));
    yield;
    const rockSpots = spots(p.biome === 'tundra' ? 90 : 35, 15, 160, 0.3, 1.6);
    this.fieldRocks = rockSpots;
    this.fieldStone = FIELD_STONE[p.biome] ?? FIELD_STONE.other;
    const { stone, moss } = this.fieldStone;
    g.add(boulders(rockSpots.map((s) => ({ ...s, y: s.y + s.s * 0.12, s: s.s * 1.1 })), { color: new THREE.Color(stone), moss: new THREE.Color(moss), detail: FIELD_STONE.detail }));
    g.add(edgeStones(this, stone));
    yield;
    // Buissons : le long des murs des bâtiments (jamais devant une porte) et dans la campagne.
    const bushColor = tintHSL(new THREE.Color(white ? 0x4e7a3a : GROUND[p.biome][season]), 0.02, 0.0, -0.13).getHex();
    const bushSpots = [];
    for (const f of this.footprints) {
      const n = 3 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const side = Math.floor(rng() * 4);
        const t = rng() * 1.8 - 0.9;
        const out = 0.9 + rng() * 0.5;
        const x = side < 2 ? f.x + t * f.hw : f.x + (side === 2 ? -1 : 1) * (f.hw + out);
        const z = side < 2 ? f.z + (side === 0 ? -1 : 1) * (f.hd + out) : f.z + t * f.hd;
        if (this.interactables.some((i) => Math.hypot(x - i.x, z - i.z) < 2.8)) continue;
        if (this.colliders.some((c) => Math.abs(x - c.x) < c.hw + 0.45 && Math.abs(z - c.z) < c.hd + 0.45)) continue;
        if (this.isWater(x, z) || inside(padE, x, z, -2.5)) continue;
        bushSpots.push({ x, y: this.heightAt(x, z), z, s: 0.5 + rng() * 0.4, r: rng() * Math.PI * 2 });
      }
    }
    bushSpots.push(...openArrival(spots(WILD_BUSHES, 24, 120, 0.6, 1.2), inView), ...valleyShrubs, ...(west?.hedge ?? []).map(grounded3));
    g.add(kit ? woods(p.trees, bushSpots, woodsOf(p.trees).shrubs) : bushes(bushSpots, bushColor, white));
    yield;
    // Herbe : pas dans la cour ni sur les chemins, ni dans l'eau ou le sable de la plage.
    const grounded = [
      ...[...standing, ...orchard].map((s) => ({ x: s.x, z: s.z, radius: s.s * TREE_CONTACT })),
      ...bushSpots.map((s) => ({ x: s.x, z: s.z, radius: s.s * BUSH_CONTACT })),
      ...rockSpots.map((s) => ({ x: s.x, z: s.z, radius: s.s * ROCK_CONTACT })),
    ].filter((s) => Math.hypot(s.x, s.z) < CONTACT_REACH);
    this.contacts = contactShadows(grounded, (x, z) => this.heightAt(x, z));
    g.add(this.contacts);
    yield;
    const grassy = (s) => (kit ? groundSample(this, s.x, s.z).packed < 0.12 : this.dirtAt(s.x, s.z) < 0.3)
      && !this.onBeach(s.x, s.z) && (this.waterLevel === null || s.y > this.waterLevel + 1);
    const grassColor = new THREE.Color(GROUND[p.biome][season]).offsetHSL(0, 0.08, 0.02).getHex();
    if (kit) {
      // Vrais brins d'herbe partout où il y a de l'herbe (prés et enclos compris), quelques brins secs qui percent la
      // neige en hiver, bouquets de fleurs et fougères.
      const high = this.quality === 'high';
      const tufts = this.grassSpots(high ? (white ? 2500 : 8000) : (white ? 900 : 3000), high ? 64 : 46, padE).filter(grassy);
      const tuftColor = white ? DRY_GRASS : tintHSL(new THREE.Color(GROUND[p.biome][season]), 0.012, -0.04, -0.02).getHex();
      // (de la couleur du pré à leur pied, plaques comprises ; dans la neige, de la paille)
      const colorAt = white ? null : (x, z, c) => {
        this.meadowColor(x, z, c);
        return tintMeadow(c, x, z, season);
      };
      g.add(grassField(tufts, tuftColor, { dry: DRY_TUFTS[season] ?? 0.15, colorAt }));
      yield;
      if (!white) {
        this.shadeFeet({ trees: [...standing, ...orchard], rocks: rockSpots });
        g.add(tallGrass(this, { dry: (DRY_TUFTS[season] ?? 0.15) + 0.25, colorAt, isGreen: (x, z) => this.isGreen(x, z, padE) }));
        yield;
        this.carpet = nearGrass(this, this.quality);
        this.matchDetail();
        this.builtOn = this.colliders.length;
        g.add(this.carpet.mesh);
      }
      yield;
      // (l'hiver, là où il gèle, l'herbe haute n'est plus que de la paille)
      const isStraw = white || (season === 'winter' && this.snowable);
      const footColor = new THREE.Color(tuftColor).multiply(MEADOW_MEAN).multiplyScalar(FOOT_LIGHT).getHex();
      this.plantMeadow({ trees: [...standing, ...orchard], color: isStraw ? SNOW_STRAW : footColor, isFree, grassy });
      yield;
      this.grove.grow();
    } else if (!white) {
      g.add(groundCover(spots(this.quality === 'high' ? 5000 : 1500, 5, 95, 0.7, 1.3).filter(grassy), grassColor, FLOWERS[season]));
    }

    yield;
    this.windowGlow = this.makeWindowGlow(g);
    if (this.windowGlow) g.add(this.windowGlow);
    wiltPlants(g, season); // (fleurs des pots et des jardinières fanées l'hiver, avant la neige)
    groundFacades(g);
    this.dressForSeason(g);
    this.scene.add(g);
  }

  /** Un peu d'ombre et de l'herbe plus haute au pied des clôtures, des arbres et des pierres (carte du sol : groundMask.js). */
  shadeFeet({ trees, rocks }) {
    const mask = this.ground.look?.mask;
    if (!mask) return;
    const foot = (share) => ({ x, z, s }) => ({ x, z, hw: s * share, hd: s * share });
    shadeFeet(mask, [...this.fences, ...trees.map(foot(FOOT_SIZE.trunk)), ...rocks.map(foot(FOOT_SIZE.rock))]);
  }

  /** Herbe haute au pied des clôtures et des arbres, fleurs des champs par plaques. */
  plantMeadow({ trees, color, isFree, grassy }) {
    const heightAt = (x, z) => this.heightAt(x, z);
    const seed = this.place.id.length * 211 + 3;
    const grows = (x, z) => grassy({ x, y: heightAt(x, z), z });
    this.grove.plant('meadow', footSpots({ fences: this.fences, trees, seed, reach: TALL_GRASS_REACH, grows, heightAt }), { tallGrass: 1 }, color);
    const count = MEADOW_FLOWERS[this.season]?.[this.quality === 'high' ? 'high' : 'low'];
    if (!count || this.snowCover) return;
    this.grove.plant('meadow', drifts({ count, seed: seed + 1, near: 11, far: 62, grows: (x, z) => isFree(x, z) && grows(x, z), heightAt }), { daisies: 3, poppies: 2 });
  }

  /** La neige se pose sur les toits, les murets et les barrières (matières marquées userData.snow), selon gfx.snowTop. */
  dressForSeason(root) {
    const thick = [];
    root.traverse((o) => {
      if (o.isMesh && o.material.userData?.snowEdge) thick.push(o);
      if (!o.isMesh || !this.snowable) return;
      for (const m of [].concat(o.material)) {
        if (m.userData?.snow === undefined || m.userData.snowed) continue;
        m.userData.snowed = true;
        snowCap(m, { threshold: m.userData.snow, roof: m.userData.roofSpan });
      }
    });
    // (bourrelets de neige, snowEdges.js : seulement où il peut neiger, sans ombre à eux)
    for (const o of thick) {
      o.castShadow = false;
      if (this.snowable && this.season === 'winter') continue;
      o.removeFromParent();
      o.geometry.dispose();
    }
  }

  /** De l'herbe peut-elle pousser en (x, z) ? Pas dans l'eau, les bâtiments, le sable du paddock et de la carrière. */
  isGreen(x, z, padE) {
    return !this.isWater(x, z) && (padE.absent || !inside(padE, x, z, 0.3)) && !inShowground(x, z, 1)
      && !(this.footprints ?? []).some((f) => Math.abs(x - f.x) < f.hw + 0.4 && Math.abs(z - f.z) < f.hd + 0.4);
  }

  /** Places des touffes d'herbe (tuftSpots.js). */
  grassSpots(count, radius, padE) {
    return tuftSpots(this, { count, radius, isFree: (x, z) => this.isGreen(x, z, padE) });
  }


  /** Part d'herbe en (x, z), de 0 à 1 : ni sol tassé (sauf si withPaths est faux), ni sable de la plage, ni eau (meadowMap.js). */
  grassShare(x, z, withPaths = true) {
    if (this.isWater(x, z) || this.onBeach(x, z)) return 0;
    if (this.waterLevel !== null && this.heightAt(x, z) < this.waterLevel + 1) return 0;
    if (!withPaths || Math.hypot(x, z) > FARM_REACH) return 1; // (la campagne : aucun chemin tassé)
    return 1 - smooth(0.05, 0.4, groundSample(this, x, z).packed);
  }

  /** La hauteur de l'eau en (x, z) : le ruisseau d'une balade (trail/TrailScenery.js), sinon l'étang ou la mer. */
  waterTopAt(x, z) {
    return this.stream?.waterAt(x, z) ?? this.waterLevel;
  }

  /** Ce qui est posé au sol, en rectangles { x, z, hw, hd } : bâtiments, constructions, sable du paddock et de la carrière. */
  builtBoxes() {
    const grow = (c, m) => ({ x: c.x, z: c.z, hw: c.hw + m, hd: c.hd + m });
    const paddock = enclosure('paddock');
    return [
      ...(paddock.absent ? [] : [grow(paddock, -0.1)]),
      grow(SHOWGROUND, 0.6),
      ...(this.footprints ?? []).map((f) => grow(f, 0.1)),
      ...this.colliders.filter((c) => !c.fence && c.hw > 0),
      ...(this.bareSpots ?? []), // (le ruisseau d'une balade : trail/TrailScenery.js)
    ];
  }

  /**
   * Terre battue en (x, z), de 0 à 1 : la cour, le tour des bâtiments et les chemins
   * vers leurs portes, aux bords irréguliers. Sert au terrain, à l'herbe et au bruit des pas.
   */
  dirtAt(x, z) {
    const { yard, apron, path } = this.groundParts(x, z);
    return Math.max(yard, apron, path);
  }

  /** Les trois parts du sol tassé en (x, z) : yard (la cour), apron (le tour des bâtiments), path (les chemins) ; lane : distance (m) au milieu du chemin le plus proche. */
  groundParts(x, z) {
    if (this.place.near) return NO_PATH; // (🏘️ en ville : des pavés, et de l'herbe autour)
    const r = Math.hypot(x, z);
    const n = noise3(x * 0.15, z * 0.15, 8) - 0.5;
    const yard = (1 - smooth(13, 24, r + n * 8)) * (0.32 + 0.3 * (1 - smooth(3, 15, r)));
    let apron = 0;
    for (const f of this.footprints ?? []) {
      const dx = Math.max(0, Math.abs(x - f.x) - f.hw);
      const dz = Math.max(0, Math.abs(z - f.z) - f.hd);
      apron = Math.max(apron, (1 - smooth(0.5, 2.8, Math.hypot(dx, dz) + n * 1.8)) * 0.92);
    }
    let path = 0;
    let lane = Infinity;
    // (un sentier fait par les pas : il serpente, s'élargit et se resserre)
    const px = x + (noise3(x * 0.07, z * 0.07, 12.3) - 0.5) * 3.4;
    const pz = z + (noise3(x * 0.07, z * 0.07, 21.7) - 0.5) * 3.4;
    const ragged = n * 2 + (noise3(x * 0.55, z * 0.55, 5.1) - 0.5) * 1.1;
    for (const pth of this.paths ?? []) {
      const vx = pth.x1 - pth.x0;
      const vz = pth.z1 - pth.z0;
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.min(1, Math.max(0, ((px - pth.x0) * vx + (pz - pth.z0) * vz) / l2));
      const d = Math.hypot(px - (pth.x0 + vx * t), pz - (pth.z0 + vz * t));
      const end = pth.isOpen ? smooth(-0.5, 5, t * Math.sqrt(l2) - Math.abs(ragged)) : 1;
      if (t > 0 && t < 1) lane = Math.min(lane, d);
      path = Math.max(path, (1 - smooth(0.35, 2.3, d + ragged)) * 0.8 * (0.35 + 0.65 * end));
    }
    const dry = BARE_EARTH[this.place.biome];
    if (dry) path = Math.max(path, smooth(dry, dry + 0.1, noise3(x * 0.028, z * 0.028, 31.4) * 0.72 + noise3(x * 0.13, z * 0.13, 8.8) * 0.28) * 0.82);
    return { yard, apron, path, lane };
  }

  /** La couleur du pré du lieu en cette saison : (x, z, c) écrit c et renvoie le bruit (0 à 1) des plaques. */
  makeMeadowColor(season) {
    const base = new THREE.Color(GROUND[this.place.biome][season]);
    const snowyGround = base.getHSL({}).l > 0.85;
    const shades = MEADOW_SHADES[season];
    // (printemps, automne : les nuances d'origine, décalées en linéaire)
    const dry = shades ? tintHSL(base.clone(), ...shades.dry) : base.clone().offsetHSL(0.03, -0.05, 0.08);
    const lush = shades ? tintHSL(base.clone(), ...shades.lush) : base.clone().offsetHSL(0.015, 0.06, -0.07);
    const straw = new THREE.Color(STRAW_ZONE);
    const dryZones = DRY_ZONES[season] ?? 0;
    return (x, z, c) => {
      // Variations de grande taille : plaques d'herbe sèche et d'herbe grasse.
      const n = noise3(x * 0.03, z * 0.03, 1.7) * 0.65 + noise3(x * 0.11, z * 0.11, 4.2) * 0.35;
      c.copy(base);
      if (snowyGround) return n;
      if (n > 0.5) c.lerp(dry, Math.min(1, (n - 0.5) * 2.2));
      else c.lerp(lush, Math.min(1, (0.5 - n) * 2.2));
      // Douces nuances de teinte (pas de grain par sommet).
      c.offsetHSL((noise3(x * 0.05 + 7, z * 0.05, 2) - 0.5) * 0.02, (noise3(x * 0.07, z * 0.07 + 3, 5) - 0.5) * 0.08, 0);
      // (zones sèches : coteaux où l'herbe a jauni)
      if (dryZones) c.lerp(straw, smooth(0.5, 0.7, noise3(x * 0.018 + 3, z * 0.018, 6.1)) * dryZones);
      return n;
    };
  }

  makeTerrain(season, rng) {
    const p = this.place;
    const high = this.quality === 'high';
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const splat = [];
    const pad = enclosure('paddock');
    const snowyGround = new THREE.Color(GROUND[p.biome][season]).getHSL({}).l > 0.85;
    this.meadowColor = this.makeMeadowColor(season);
    const sand = new THREE.Color(0xd8c495);
    const wetSand = new THREE.Color(0x9c8a66);
    const dirt = new THREE.Color(p.biome === 'outback' ? 0x8c4526 : p.biome === 'mountain' || p.biome === 'tundra' ? 0x6f6050 : 0x6f5339);
    const rock = new THREE.Color(p.volcano ? 0x3d3a38 : 0x6d6a63);
    const snow = new THREE.Color(0xf3f6f9);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.heightAt(x, z);
      // (sous le sable du paddock, plus fin que le terrain : à peine plus bas, sinon il le perçait par plaques)
      const isUnder = (!pad.absent && Math.abs(x - pad.x) < pad.hw + 0.3 && Math.abs(z - pad.z) < pad.hd + 0.3) || this.paved?.(x, z);
      pos.setY(i, isUnder ? y - UNDER_SAND : y);
      const n = this.meadowColor(x, z, c);
      let wSand = 0;
      let wRock = 0;
      let wSnow = snowyGround ? 1 : 0;
      // Cour en terre battue, tour des bâtiments et chemins (mélangés finement dans le shader).
      const wDirt = this.dirtAt(x, z);
      if (p.sea) {
        wRock = headland(x, z); // (le cap)
        wSand = beachShare(x, z, noise3(x * 0.15, z * 0.15, 3) * 2 - 1) * (1 - wRock);
      }
      if (this.waterLevel !== null && y < this.waterLevel + 0.9) wSand = Math.max(wSand, smooth(this.waterLevel + 0.9, this.waterLevel + 0.3, y));
      // (premières pentes : l'alpage monte haut, la roche perce par plaques ; la neige d'été reste aux sommets, farHills.js)
      if (p.mountains && y > 16) wRock = Math.max(wRock, smooth(0.58, 0.72, noise3(x * 0.05, z * 0.05, 4.4) * 0.8 + noise3(x * 0.21, z * 0.21, 7.7) * 0.2 + smooth(20, 46, y) * 0.16) * 0.85);
      if (p.volcano) wRock = Math.max(wRock, Math.max(0, Math.sin(x * 0.08) * Math.cos(z * 0.06)) * 0.6);
      const wet = this.waterLevel !== null ? smooth(this.waterLevel + 0.35, this.waterLevel - 0.1, y) : 0;
      c.lerp(sand.clone().lerp(wetSand, wet), wSand);
      c.lerp(rock, wRock);
      c.lerp(snow, wSnow * (snowyGround ? 0.95 : 1));
      colors.push(c.r, c.g, c.b);
      splat.push(wDirt * (1 - wSand) * (1 - wSnow), wSand, wRock, wSnow);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('splat', new THREE.Float32BufferAttribute(splat, 4));
    geo.computeVertexNormals();
    swellNormals(geo, showgroundFlat); // (les bosses du pré, dessinées par la lumière)
    // Sol fin autour de la ferme (chemins, gravier, ombre au pied des murs) et habits de la saison.
    const mask = buildGroundMask(this, this.quality);
    const look = { mask, season, sea: !!p.sea, leaves: this.leafCover ?? 0, snow: this.snowCover ?? 0, flowers: snowyGround ? 0 : FIELD_FLOWERS[season] ?? 0 };
    const mat = terrainMaterial({ high, dirt, look });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = GROUND_ORDER;
    mesh.userData.maskTex = mask.texture;
    this.ground = { mesh, high, dirt, look };
    return mesh;
  }

  /**
   * Les photos du sol arrivent après la construction de la ferme (réseau lent : Game ne les attend que
   * WORLD_TEX_WAIT_MS) : le sol peint est remplacé par le sol en photos, sans rien reconstruire d'autre.
   */
  refreshGroundPhotos() {
    const gr = this.ground;
    if (!gr || gr.mesh.material.userData.photo) return false;
    const mat = terrainMaterial({ high: gr.high, dirt: gr.dirt, look: gr.look });
    if (!mat.userData.photo) {
      mat.dispose();
      return false;
    }
    gr.mesh.material.dispose();
    gr.mesh.material = mat;
    return true;
  }

  /**
   * Met à jour le ciel et la lumière selon l'heure (0–24) et la météo. sun : lever et coucher du jour
   * (src/sim/daylight.js : nuit tôt en hiver, tard en été) ; sans lui, un soleil de 6 h à 18 h.
   */
  updateSky(hour, weather, focus, sun = null) {
    const { elev, azim } = sun ? sunAngles(hour, sun) : { elev: 72 * Math.sin(((hour - 6) / 12) * Math.PI), azim: ((hour - 6) / 12) * 180 + 90 };
    const phi = THREE.MathUtils.degToRad(90 - elev);
    const theta = THREE.MathUtils.degToRad(azim);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    // La lune se lève à l'opposé du soleil, assez haut pour éclairer la nuit.
    this.moonDir.set(-this.sunDir.x, Math.abs(this.sunDir.y) * 0.8 + 0.25, -this.sunDir.z).normalize();
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    const overcast = OVERCAST[weather] ?? 0;
    const away = dullWeather(weather);
    const wind = { clear: 0.6, cloudy: 1, rain: 1.4, storm: 2.2, snow: 0.8, fog: 0.3 }[weather] ?? 0.8;
    gfx.wind.value += (wind - gfx.wind.value) * 0.02;
    // Le sol se mouille vite sous la pluie et sèche lentement.
    const rainy = weather === 'rain' || weather === 'storm';
    const dull = rainy || weather === 'fog' ? 1 : 0;
    gfx.wet.value = Math.min(1, Math.max(0, gfx.wet.value + (rainy ? 0.004 : -0.0006)));
    const low = smooth(30, 0, elev) * smooth(-8, 2, elev);
    u.turbidity.value = 2 + overcast * 14 + low * 5;
    u.rayleigh.value = 1.9 + overcast * 0.9 + low * 1.1; // (un ciel d'un bleu franc par beau temps)
    u.mieCoefficient.value = 0.004 + overcast * 0.02 + low * 0.005;
    u.mieDirectionalG.value = 0.8 + low * 0.08;

    const day = smooth(-6, 10, elev);
    const golden = smooth(GOLDEN.none, GOLDEN.full, elev) * day;
    // Le ciel et la brume ne se dorent que le soir et au lever : un midi d'hiver, soleil bas, garde un ciel bleu.
    const glowing = smooth(SUNSET.glowEnds, 0, elev);
    const goldenSky = smooth(GOLDEN.skyNone, GOLDEN.full, elev) * glowing;
    // Crépuscule : entre -16° et +6°, l'horizon s'embrase côté soleil puis vire au violet.
    const twilight = smooth(-16, -4, elev) * smooth(18, 3, elev);
    const night = 1 - day;
    const clear = 1 - overcast;
    if (this.renderer) applyFarmTones(this.renderer, day);
    const env = !!this.pmrem;
    const sunCol = sunlightColor(scratch.sun, elev, hour);
    const winterSun = this.season === 'winter' && !this.snowy ? clear * day : 0;
    sunCol.lerp(PAL.sunWinter, WINTER_SUN.gold * winterSun * (1 - 0.85 * gfx.snow.value));
    this.sun.color.copy(sunCol);
    const bare = day * (1 - Math.max(gfx.snow.value, this.snowCover ?? 0));
    // (soleil bas : à peine plus fort ; il frappe les façades de face et les brûlait. Neige : elle renvoie déjà beaucoup)
    this.sun.intensity = (env ? SUN_POWER.env : SUN_POWER.plain) * smooth(0, SUNSET.dims, elev) * (1 - overcast * 0.8) * (1 + GOLDEN.boost * golden * clear) * (1 + WINTER_SUN.boost * winterSun * (1 - 0.7 * gfx.snow.value)) * (1 - DULL.sun * dull) * (1 + BARE_GROUND.sun * bare);
    // Lumière d'ambiance : ciel bleu (gris par temps couvert, doré le soir) au-dessus, reflet du sol en dessous.
    const skyCol = scratch.sky.copy(PAL.skyClear).lerp(PAL.skyGrey, overcast).lerp(PAL.skyGold, golden * 0.6 * clear);
    const nightSkyCol = scratch.night.copy(PAL.nightClear).lerp(PAL.nightGrey, overcast * 0.6);
    this.hemi.color.copy(nightSkyCol).lerp(skyCol, day);
    const groundCol = groundLight(scratch.ground, this.place ? GROUND[this.place.biome][this.season] : FARM_GROUND, Math.max(gfx.snow.value, this.snowCover ?? 0));
    this.hemi.groundColor.copy(groundCol).multiplyScalar(0.25 + 0.6 * day); // (la cour au soleil éclaire les murs à l'ombre)
    this.hemi.intensity = env
      ? 0.1 + 0.42 * day * (1 - overcast * 0.3) + 0.32 * night
      : 0.3 + 0.9 * day * (1 - overcast * 0.3) + 0.5 * night;
    u.skyGrey.value = overcast * SKY_GREY.seen;
    // (sur la neige, la lumière du ciel garde un peu de son bleu : des ombres gris-bleu, pas beiges)
    const snowLight = 1 - SKY_GREY.snowKeepsBlue * gfx.snow.value;
    u.envGrey.value = Math.min(SKY_GREY.lightMax, SKY_GREY.light + overcast * SKY_GREY.lightOvercast) * snowLight;
    this.scene.environmentIntensity = SKY_LIGHT * (1 - GOLDEN.dimSky * golden * smooth(4, 14, elev) * clear + TWILIGHT_SKY * twilight * day) + 0.35 * overcast - DULL.sky * dull + GOLDEN_GLOW * goldenSky * day * clear + SNOW_BOUNCE * day * Math.max(gfx.snow.value, this.snowCover ?? 0) + BARE_GROUND.sky * bare * clear;
    // Robe des chevaux (horseCoat.js) : lumière du ciel pour son satiné et son liseré, et petit appoint quand
    // le soleil est bas ou couché (la silhouette reste lisible au crépuscule).
    const rim = 0.12 + 0.3 * day;
    gfx.skyRim.value[0] = this.hemi.color.r * rim;
    gfx.skyRim.value[1] = this.hemi.color.g * rim;
    gfx.skyRim.value[2] = this.hemi.color.b * rim;
    gfx.horseFill.value = 0.9 * smooth(28, -2, elev) + 0.6 * night;

    // Lumière principale : le soleil (ou la lune) suit le joueur pour garder des ombres nettes autour de lui.
    const lightDir = elev > 0 ? this.sunDir : this.moonDir;
    if (elev <= 0) {
      // Clair de lune bleuté, plus faible sous les nuages.
      this.sun.intensity = 0.55 * (1 - overcast * 0.7) * smooth(0, -4, elev);
      this.sun.color.copy(PAL.moon);
    }
    // (l'orage assombrit tout, un peu la pluie)
    for (const l of [this.sun, this.hemi]) l.intensity *= away.light;
    this.scene.environmentIntensity *= away.light;
    this.scene.environmentIntensity *= this.envGain;
    this.placeShadowLight(focus, lightDir);
    // Ombres : franches au soleil, à peine marquées sous un ciel couvert (la lumière vient de tout le ciel) ; un
    // soleil d'hiver bas les étire en longues bandes : elles pâlissent aussi.
    this.sun.shadow.intensity = this.isShadeless ? 0 : dull ? DULL.shadow : shadowStrength(overcast, low);

    // Brume de distance : sa couleur suit celle de l'horizon (bleutée, grise sous les nuages,
    // dorée le soir, violette au crépuscule, bleu nuit la nuit — jamais noire).
    const winter = this.season === 'winter' || this.snowy ? 1 : 0;
    const fogDay = scratch.fogDay.copy(PAL.fogDay).lerp(PAL.fogWinter, winter * 0.8).lerp(away.haze ?? PAL.fogGrey, away.haze ? 1 : overcast);
    const fogNight = scratch.fogNight.copy(PAL.fogNight).lerp(PAL.fogNightGrey, overcast * 0.7);
    const fogColor = this.fogColor.copy(fogNight).lerp(fogDay, day)
      .lerp(PAL.fogGold, goldenSky * day * 0.62 * clear)
      .lerp(PAL.fogDusk, twilight * night * 0.5 * clear);
    this.foggy = away.veil;
    const sinceRise = sun ? hour - sun.sunrise : hour - 6;
    const morning = smooth(-1.5, 0, sinceRise) * smooth(MORNING_MIST_H, 0.8, sinceRise);

    // Ciel : lueur du crépuscule, fond de nuit bleu, horizon fondu dans la brume (toujours un peu,
    // pour que le ciel et le brouillard se rejoignent sans cassure ; beaucoup quand le temps est bouché).
    u.duskGlow.value = twilight * clear * SUNSET.glow;
    u.nightSky.value.copy(PAL.nightSky).multiplyScalar(night * (1 - overcast * 0.6));
    u.hazeAmount.value = Math.max(away.veil, CLEAR_HAZE + overcast * 0.5);
    u.skyTint.value.setRGB(1, 1, 1).lerp(PAL.nightTint, night);
    u.skyPaint.value = smooth(-2, 9, elev);
    u.envTop.value.copy(PAL.topDay).lerp(PAL.topWinter, winter).lerp(PAL.topGold, goldenSky * 0.6);
    u.envLow.value.copy(PAL.lowDay).lerp(PAL.lowWinter, winter * 0.8).lerp(PAL.lowGold, goldenSky * (winter ? 0.35 : 0.6) * clear);
    u.envHaze.value.copy(fogColor);
    // (après les couleurs du ciel : la ferme est éclairée par le ciel de maintenant, pas par celui de l'image d'avant)
    this.updateEnvironment(day, overcast, groundCol);

    this.stars.material.uniforms.uOpacity.value = smooth(-4, -12, elev) * clear;
    this.moon.visible = day < 0.6;
    this.moon.material.opacity = night * (1 - overcast * 0.8);
    this.moon.position.copy(focus).addScaledVector(this.moonDir, 1800);
    this.stars.position.set(focus.x, 0, focus.z);
    // Nuages (la couche peinte dans le ciel) : blancs au soleil, dorés le soir, gris sous un ciel couvert, bleu sombre
    // la nuit.
    const lit = scratch.lit.copy(PAL.cloudLit).lerp(PAL.cloudGrey, overcast * 0.8).lerp(sunCol, goldenSky * 0.6 * clear);
    const shade = scratch.shade.copy(PAL.cloudShade).lerp(PAL.cloudShadeGrey, overcast).lerp(PAL.cloudShadeGold, goldenSky * 0.5 * clear);
    u.cloudCover.value = CLOUD_COVER[weather] ?? CLOUD_COVER.cloudy;
    u.cloudCrowd.value = (CLOUD_CROWD[weather] ?? 0) * (DRY_SKY[this.place?.id] ?? 1);
    u.cloudLit.value.copy(PAL.cloudNight).lerp(lit, Math.max(day, glowing * clear));
    u.cloudShade.value.copy(PAL.cloudNightShade).lerp(shade, Math.max(day, glowing * clear));
    // Le ciel qu'on voit, et l'air jusqu'aux lointains.
    const { fog } = this.scene;
    if (away.haze) paintDullSky(u, weather, { fog, day, night: { lit: PAL.cloudNight, shade: PAL.cloudNightShade } });
    else paintFairSky(u, { fog, haze: fogColor, winter, gold: goldenSky * clear, day, morning, overcast });
    u.hazeColor.value.copy(fogColor);
    matchFog(fog, fogColor, day);

    glassLight.top.value.copy(u.skyTop.value).multiplyScalar(day * 0.9);
    glassLight.low.value.copy(fogColor).lerp(u.skyLow.value, day * 0.7).multiplyScalar(0.35 + 0.5 * day);
    glassLight.ground.value.copy(groundCol).lerp(PAL.cloudLit, gfx.snow.value * 0.6).multiplyScalar(0.06 + 0.3 * day);
    glassLight.day.value = day;
    for (const m of B.windowMaterials) m.emissiveIntensity = night * 1.9;
    if (this.windowGlow) {
      this.windowGlow.visible = night > 0.03;
      this.windowGlow.material.opacity = night * 0.85;
    }
    // (sur la neige, l'ombre de contact n'est plus qu'un creux pâle)
    if (this.contacts) this.contacts.material.opacity = CONTACT_OPACITY * (1 - 0.6 * Math.max(gfx.snow.value, this.snowCover));
    if (this.halos) {
      this.halos.visible = night > 0.03 && !this.cutaway; // (bâtiment vu en coupe : ses fenêtres sont cachées)
      this.halos.material.uniforms.uOpacity.value = night * HALO.power;
    }
    aimLampAir(weather);
    this.christmas?.update(night, !this.cutaway);
    const ground = this.heightAt(focus.x, focus.z);
    // (un midi d'hiver, soleil bas, n'a pas de brume : goldenSky)
    aimMist({ morning, golden: goldenSky, clear, weather, ground });
    this.life.update({
      day, golden, clear, season: this.season, rain: rainy || weather === 'snow', focus,
      mist: Math.max(morning, golden * EVENING_MIST) * clear * (1 - mistCover()),
      sunDir: this.sunDir, sunColor: this.sun.color, fogColor, ground,
    });
    return { day, elev };
  }

  /** 🌈 L'arc-en-ciel, à chaque image après updateSky (le soleil de maintenant) : strength, de 0 (rien) à 1. */
  showRainbow(strength, eye) {
    this.rainbow.show(strength, eye, this.sunDir);
  }

  /**
   * Cadre la caméra d'ombre sur la zone utile autour du joueur, en alignant son centre sur la grille
   * des texels : l'ombre ne « grouille » plus quand on marche.
   */
  placeShadowLight(focus, lightDir) {
    const sun = this.sun;
    const { camera, mapSize } = sun.shadow;
    const band = shadowBand(lightDir.y);
    // (soleil haut : la carte s'aligne sur les bâtiments, tous posés d'équerre ; l'ombre des toits sur les murs n'a plus
    // de marches. Soleil bas : elle s'aligne sur l'horizon, pour se resserrer)
    const isHigh = band === SHADOW_HALF;
    camera.up.set(isHigh ? 1 : 0, isHigh ? 0 : 1, 0);
    const basis = this._shadowBasis.lookAt(lightDir, ORIGIN, camera.up);
    const inv = this._shadowInv.copy(basis).transpose();
    if (camera.top !== band) {
      camera.top = band;
      camera.bottom = -band;
      camera.updateProjectionMatrix();
    }
    // (de deux texels en deux : la trame des ombres d'arbres, treeShade.js, reste en place)
    const texel = (SHADOW_HALF * 4) / mapSize.x;
    const texelUp = (band * 4) / mapSize.y;
    const f = this._tmpV.copy(focus).applyMatrix4(inv);
    f.x = Math.round(f.x / texel) * texel;
    f.y = Math.round(f.y / texelUp) * texelUp;
    f.applyMatrix4(basis);
    sun.target.position.copy(f);
    sun.position.copy(f).addScaledVector(lightDir, 100);
  }

  /** Ce qui est dessiné suit le palier du décor (sceneryDetail.js). */
  matchDetail() {
    const { share } = this.detail;
    aimFine(share);
    this.carpet?.setDetail(share);
    // (au-delà de 1 : l'herbe seulement)
    const plain = Math.min(1, share);
    this.grove?.setDetail(plain);
    this.life.setDetail(plain);
  }

  updateClouds(dt) {
    gfx.time.value += dt; // (les nuages du ciel dérivent avec cette horloge)
    easeFine(dt);
    this.clouds.update(dt);
    if (this.detail.frame(dt)) {
      this.matchDetail();
      if (this.quality === 'low' && !this.detail.isSaving) keepLevel(this.detail.level);
    }
    // (une construction posée ou retirée : le tapis d'herbe s'arrête autour)
    if (this.carpet && this.builtOn !== this.colliders.length) {
      this.builtOn = this.colliders.length;
      this.carpet.refresh();
    }
  }

  /** Que représente ce point du sol ? (bâtiment, enclos, paddock…) */
  kindAt(x, z) {
    const c = this.colliders.find((k) => k.kind && Math.abs(x - k.x) < k.hw + 0.5 && Math.abs(z - k.z) < k.hd + 0.5);
    if (c) return c.kind;
    // (places et tailles choisies par le joueur : coreLayout.js)
    const [kx, kz] = coreAt('kennel', -9, -7);
    if (inside(enclosure('paddock'), x, z, -1)) return 'paddock';
    if (inside(enclosure('hutch'), x, z, -0.4)) return 'hutch';
    if (corePresent('kennel') && Math.abs(x - kx) < 1.5 && Math.abs(z - kz) < 1.5) return 'kennel';
    if (inside(enclosure('pen'), x, z, -0.5)) return 'pen';
    return (this.camVolumes ?? []).find((v) => Math.abs(x - v.x) < v.hw && Math.abs(z - v.z) < v.hd)?.id ?? null; // (bâtiments où l'on entre)
  }

  /** Refait la bergerie, le paddock, le clapier et la niche après un déplacement ou un agrandissement. */
  rebuildCores() {
    rebuildCores(this);
    if (this.coreGroup) {
      groundFacades(this.coreGroup);
      this.dressForSeason(this.coreGroup);
    }
    this.carpet?.refresh();
  }

  /** Vrai si le point est à l'intérieur d'un bâtiment (pour la caméra) ; slack (m) : prise sur la marge laissée devant ses murs. */
  insideBuilding(x, y, z, slack = 0) {
    // Bâtiments où l'on entre : leur volume compte. Celui où l'on est (vue en coupe) : seulement le bas des murs, qui
    // reste là (la caméra ne se met jamais dedans, ni derrière lui au ras du sol).
    for (const v of this.camVolumes ?? []) {
      const dx = Math.abs(x - v.x);
      const dz = Math.abs(z - v.z);
      const eave = v.id !== this.cutaway && y > (v.floor ?? 0) + EAVE.under ? EAVE.out : -slack;
      if (dx >= v.hw + eave || dz >= v.hd + eave || v.id === this.passing) continue;
      if (v.id !== this.cutaway) {
        if (y < v.top) return true;
      } else if (y < (v.floor ?? 0) + CUT_WALL && (dx > v.hw - CUT_WALL_BAND || dz > v.hd - CUT_WALL_BAND)) return true;
    }
    // (la position d'abord : elle écarte presque tout, et la caméra pose la question des dizaines de fois par image)
    return this.colliders.some((c) => Math.abs(x - c.x) < c.hw && Math.abs(z - c.z) < c.hd && !c.fence && !c.equip && !c.wire && !c.jump && !c.small && !c.room && y < this.heightAt(c.x, c.z) + (c.top ?? 7));
  }

  /** Elle vient de sortir d'un bâtiment (passing) : jusqu'où (m) la caméra recule de from vers dir en restant dans la pièce. */
  roomBehind(from, dir) {
    const v = this.passing && (this.camVolumes ?? []).find((o) => o.id === this.passing);
    if (!v) return Infinity;
    const wall = (at, d, middle, half) => (Math.abs(d) < 1e-4 ? Infinity : (middle - at + Math.sign(d) * half) / d);
    const far = Math.min(wall(from.x, dir.x, v.x, v.hw - CUT_WALL_BAND), wall(from.z, dir.z, v.z, v.hd - CUT_WALL_BAND));
    const isThrough = this.insideVolume(v, from.x + dir.x * far, from.z + dir.z * far);
    return isThrough ? Math.max(ROOM_BEHIND_MIN, far) : Infinity;
  }

  insideVolume(v, x, z) {
    return Math.abs(x - v.x) < v.hw && Math.abs(z - v.z) < v.hd;
  }

  /** Sort un point (x, z, rayon) des bâtiments ; opts.from : d'où il vient, aucun mur entre les deux (src/sim/bodyMove.js). */
  resolveCollisions(pos, radius = 0.4, opts = {}) {
    moveBody(pos, radius, { ...opts, colliders: this.colliders });
    const lim = SIZE / 2 - 30;
    pos.x = Math.max(-lim, Math.min(lim, pos.x));
    pos.z = Math.max(-lim, Math.min(lim, pos.z));
  }
}
