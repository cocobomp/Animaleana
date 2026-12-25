// Robe des chiens réalistes (dogReal.js) : retouche du shader du pelage, d'après la page « Choisis ton chien ».
//
// Le poil peint du modèle d'origine est ramené à un gris neutre qui garde son grain (poils, reflets) mais pas ses
// grandes taches : la luminance de chaque texel est divisée par la moyenne de sa « classe » (poil sombre ou poil
// clair, deux moyennes mesurées sur la texture au chargement), moins sa moyenne locale sur la surface (attribut
// cmpLow, voir furLow). La robe est ensuite peinte selon l'endroit du corps : position du sommet au repos dans le
// repère du modèle d'ORIGINE (attribut cmpRest : les taches ont la même place quelle que soit la race) et
// appartenance aux oreilles, à la queue, à la tête, aux pattes (cmpPart, tirée des poids du squelette). Les taches
// restent donc collées à la peau quand il bouge. Truffe, yeux, coussinets, dents et langue gardent leur couleur.
//
// Masques (0 → 1), combinés dans cet ordre sur la couleur de base : selle (dos), tête colorée et plaques (pie),
// merle, bringé, charbonné (pointes sombres), blanc ou crème du dessous (poitrail, ventre, pattes, museau, liste,
// bout de la queue, collier, joues), feux (sourcils, joues, poitrail, pattes), moucheture (rouan), taches
// (dalmatien), masque (museau et yeux foncés, oreilles). coatPlan traduit la robe du jeu (species.js) en masques.
//
// Le même shader pousse la peau le long de la normale pour l'embonpoint (ventre et flancs) et la respiration.

import * as THREE from 'three';
import { isCross } from '../../sim/crossBreed.js';
import { crossDogPlan } from '../../sim/crossDogCoat.js';
import { coatFeatures, trimCoat } from './dogFeatures.js';
import { NOISE_F, noiseTexture } from './dogNoise.js';
import { HAIR_GLOSS_F, HAIR_LIGHT_F, HAIR_SPECULAR_F, PIGMENT_F } from './dogPigment.js';
import { DARK_FUR_F } from './darkFur.js';
import { EYE_PAINT_F, EYE_WET_F, eyeGlowF, eyeNormalF } from './dogEyes.js';
import { eyeShineF } from './eyeShine.js';
import { addFarCoat, withFringe } from './farCoat.js';
import { addBackLight } from './furLight.js';
import { hideFlatLocks } from './furLocks.js';
import { OWN_MARKS_F, makeMarkUniforms, ownMarksCall } from './ownMarks.js';
import { addBelly, bellyUniforms } from './roundBelly.js';

const MAX_KEEP = 4;
const MAX_UV = 3;

// Pelage, jamais « plastique » : une rugosité d'au moins COAT_ROUGH_DRY (un reflet large et doux, même sur une robe
// noire), COAT_ROUGH_WET quand il est trempé (il brille, sans devenir verni), et la couleur ×COAT_WET_ALBEDO mouillé.
export const COAT_ROUGH_DRY = 0.7;
export const COAT_ROUGH_WET = 0.55;
export const COAT_WET_ALBEDO = 0.7;
/** Rugosité de la truffe (cuir humide). */
const NOSE_ROUGH = 0.42;
const glslFloat = (x) => x.toFixed(3);

const lum = (c) => {
  const r = ((c >> 16) & 255) / 255;
  const g = ((c >> 8) & 255) / 255;
  const b = (c & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Collier blanc des chiens de berger bicolores ou tricolores (0 à 1). */
const COLLAR = { border_collie: 1, sheltie: 1, corgi: 0.6 };
/** Races fauves à masque noir. */
const MASKED = ['bouledogue', 'malinois', 'carlin', 'boxer', 'dogue_allemand'];
/** Plaques des robes à fond blanc : leur quantité (0,7 pour les autres races). */
const BLOBS = {
  jack_russell: 0.45, cavalier: 0.75, epagneul_breton: 0.85, bouledogue: 1, cocker: 0.8, galgo: 0.8, whippet: 0.8, lagotto: 0.6, shih_tzu: 0.85,
};
const mixHex = (a, b, t) => {
  const ca = new THREE.Color(a);
  return ca.lerp(new THREE.Color(b), t).getHex();
};
const scaleHex = (a, k) => new THREE.Color(a).multiplyScalar(k).getHex();

/** Robe d'un croisé : les masques de ses deux races, mélangés (src/sim/crossDogCoat.js). */
function crossPlan(look) {
  const plans = look.mix.map((id, i) => coatPlan({ ...look.robes[i], breed: id, seed: look.seed }, id));
  const P = crossDogPlan(plans, look.genes, plans[0].seed);
  P.dark = lum(P.base) < 0.16;
  P.sheen = P.dark ? 1 : 0;
  return P;
}

/**
 * Masques de la robe d'un chien, d'après sa robe du jeu (look : pattern, coat, secondary, third, colorName, seed)
 * et sa race. Renvoie { base, ...forces et couleurs } (voir COLOR_F).
 */
export function coatPlan(look = {}, breedId = null) {
  if (isCross(look) && look.robes) return crossPlan(look);
  const coat = look.coat ?? 0xc98c43;
  const sec = look.secondary ?? coat;
  const third = look.third ?? sec;
  const name = `${look.colorName?.fr ?? ''} ${look.colorName?.en ?? ''}`;
  const breed = breedId ?? look.breed ?? null;
  const P = {
    base: coat, seed: ((look.seed ?? 1) % 997) * 0.731,
    under: 0, underColor: 0xf3efe7, reach: 0.4, legLevel: 0, face: 0, blaze: 0, tailTip: 0, collar: 0, cheek: 0,
    points: 0, pointsColor: 0xb0702e,
    saddle: 0, saddleColor: 0x1b1715, saddleLevel: 0.45,
    mask: 0, maskColor: 0x1a1512, maskEars: 0,
    headPatch: 0, patchColor: sec, blobs: 0, blobSize: 1, blobColor: sec,
    spots: 0, spotsColor: sec, merle: 0, merleColor: third, brindle: 0, brindleColor: 0x2a1d15,
    sable: 0, sableColor: 0x2a1f18, tick: 0, tickColor: coat,
    // franges, ventre et dessous de la queue plus clairs (toller) ; blanc du dessous au poitrail seulement (pas au ventre)
    light: 0, lightColor: coat, chestOnly: 0,
    // iris (couleur des yeux de la robe : bleus du husky, du berger australien merle) ; null : celui du modèle
    iris: look.eye ?? null,
    irisRight: look.eye2 ?? look.eye ?? null, // (yeux vairons)
  };
  const white = (c) => lum(c) > 0.62;
  const hound = ['beagle', 'coonhound', 'basset'].includes(breed);
  // (berger islandais : pas l'urajiro du shiba — collier, liste, poitrail et pattes blancs comme un colley)
  const urajiro = ['shiba', 'akita'].includes(breed);
  if (/Bring|Brindle/.test(name)) {
    // Bringé : rayures sombres sur un fond fauve.
    P.brindle = 1;
    P.brindleColor = scaleHex(coat, lum(coat) < 0.2 ? 0.75 : 0.5);
    P.base = mixHex(coat, 0xb98c5c, lum(coat) < 0.2 ? 0.66 : 0.5);
  }
  // (charbonné : nom anglais « Sable », pas le « sable » français qui veut dire jaune chez le labrador)
  const en = look.colorName?.en ?? '';
  if (/Sable|Sesame|Wild boar|Agouti/.test(en) || /charbonn/.test(name)) {
    P.sable = /Sesame/.test(en) ? 0.8 : 0.65;
    P.sableColor = 0x1d1714;
  }
  const pattern = look.pattern ?? 'solid';
  if (pattern === 'solid') {
    if (sec !== coat && lum(sec) > lum(coat)) {
      // Dessous un peu plus clair (labrador sable, golden) : franges, ventre.
      P.under = 0.55;
      P.underColor = sec;
      P.reach = 0.28;
      P.legLevel = 0.15;
    }
    // (toller sans blanc : franges et dessous de la queue plus clairs)
    if (breed === 'toller') {
      P.light = 0.5;
      P.lightColor = mixHex(coat, 0xf2cf9a, 0.45);
    }
    // (golden : d'un or clair au soleil, franges, culotte et dessous de la queue crème ; le roux foncé reste roux)
    if (breed === 'golden') {
      P.base = mixHex(coat, 0xe9bd7c, lum(coat) < 0.42 ? 0.18 : 0.45);
      P.light = 0.6;
      P.lightColor = mixHex(coat, 0xf6e3c2, 0.6);
    }
    if (/Fauve|Fawn/.test(name) && MASKED.includes(breed)) {
      P.mask = breed === 'malinois' ? 1 : 0.9;
      P.maskEars = breed === 'malinois' ? 1 : 0.3;
    }
    if (breed === 'malinois') P.sable = Math.max(P.sable, 0.5);
    // (chow-chow : lèvres et museau sombres, sauf le crème)
    if (breed === 'chow_chow' && lum(coat) < 0.6) P.mask = 0.5;
  } else if (pattern === 'tan') {
    if (breed === 'berger_allemand' || breed === 'yorkshire') {
      // Selle (noire ou bleu acier) sur fond feu ; masque du berger.
      P.base = sec;
      P.saddle = 1;
      P.saddleColor = coat;
      // (yorkshire : manteau bleu acier jusqu'en haut des membres, feu à la tête, au poitrail et aux pattes)
      P.saddleLevel = breed === 'yorkshire' ? 0.02 : 0.2;
      if (breed === 'berger_allemand') {
        if (/Sable/.test(name)) {
          P.saddle = 0;
          P.sable = 1;
          P.sableColor = scaleHex(coat, 0.45);
        }
        // (masque noir franc sur le museau et autour des yeux, crâne et oreilles charbonnés)
        P.mask = 1;
        P.maskColor = scaleHex(coat, 0.9);
        P.sable = Math.max(P.sable, 0.55);
        P.sableColor = scaleHex(coat, 0.95);
      }
    } else {
      // Noir et feu (rottweiler, coonhound, kelpie…) : feux aux sourcils, joues, poitrail, pattes.
      P.points = 1;
      P.pointsColor = sec;
    }
  } else if (pattern === 'bicolor') {
    P.under = 1;
    P.underColor = sec;
    if (urajiro) {
      // Urajiro : crème sur le museau, les joues, la gorge, le poitrail, le ventre, l'intérieur des pattes.
      Object.assign(P, { reach: 0.42, legLevel: 0.35, face: 1, cheek: 1, blaze: 0, tailTip: 0 });
      if (lum(coat) < 0.12) {
        P.points = 1;
        P.pointsColor = 0xb07035;
      }
    } else if (breed === 'husky') {
      Object.assign(P, { reach: 0.45, legLevel: 0.8, face: 1, cheek: 1, blaze: 0.7, tailTip: 0 });
      P.sable = Math.max(P.sable, 0.35);
    } else if (breed === 'boxer') {
      Object.assign(P, { reach: 0.22, legLevel: 0.22, face: 0, blaze: 0.25, tailTip: 0 });
      P.mask = 0.95;
    } else if (breed === 'toller') {
      // Retriever de la Nouvelle-Écosse : roux ou orange vif, marques blanches — liste sur le chanfrein, bout du museau,
      // poitrail (le ventre reste roux), pieds (pas au-dessus du paturon), bout de la queue ; franges et dessous de la
      // queue plus clairs.
      Object.assign(P, { reach: 0.14, legLevel: 0.13, face: 0.3, blaze: 0.42, tailTip: 1, collar: 0, cheek: 0, chestOnly: 1 });
      // (roux foncé : marques discrètes — bout de la queue, doigts, petite goutte au poitrail, ni liste ni museau)
      if (/Roux foncé|Dark red/.test(name)) Object.assign(P, { reach: 0.06, legLevel: 0.07, face: 0, blaze: 0 });
      P.light = 0.5;
      P.lightColor = mixHex(coat, 0xf2cf9a, 0.45);
    } else {
      // Border collie, corgi, berger islandais… : collier, liste, poitrail, pattes, bout de la queue. (Colley : liste
      // étroite, yeux dans le noir ; islandais : plus de blanc, collier.)
      Object.assign(P, { reach: 0.42, legLevel: 0.55, face: 0.7, blaze: 1, tailTip: 1, collar: COLLAR[breed] ?? 0 });
      if (breed === 'border_collie' || breed === 'sheltie') Object.assign(P, { blaze: 0.45 });
      if (breed === 'berger_islandais') Object.assign(P, { face: 0.5, blaze: 0.6, collar: 0.8, reach: 0.5, legLevel: 0.7 });
    }
  } else if (pattern === 'tricolor') {
    if (/merle/i.test(name)) {
      // Merle : taches sombres (third) sur fond gris bleu ou rouge, blanc au collier, à la liste, aux pattes.
      P.merle = 1;
      P.merleColor = third;
      P.under = 1;
      P.underColor = sec;
      Object.assign(P, { reach: 0.4, legLevel: 0.45, face: 0.6, blaze: 1, tailTip: 0, collar: 0.8 });
      // (marques cuivre sur les joues, les sourcils et les pattes : berger australien)
      if (breed === 'berger_australien') {
        P.points = 0.75;
        P.pointsColor = 0xb0672f;
      }
    } else if (lum(coat) < 0.13 || !(hound || white(coat))) {
      // Tricolore foncé (bouvier bernois, berger australien, border) : noir ou roux, blanc, feux.
      P.under = 1;
      P.underColor = sec;
      Object.assign(P, { reach: 0.4, legLevel: 0.4, face: 0.55, blaze: 1, tailTip: 1, collar: breed === 'border_collie' || breed === 'sheltie' ? 0.8 : 0 });
      P.points = 1;
      P.pointsColor = third;
    } else if (white(coat)) {
      // Fond blanc (jack russell, cavalier, épagneul breton) : tête colorée, plaque noire sur le dos, feux sur la tête
      // (sourcils, joues) — jamais aux pattes.
      P.headPatch = 1;
      P.patchColor = third;
      P.blobs = 0.7;
      P.blobColor = third;
      P.points = 0.8;
      P.pointsColor = sec;
      P.pointsHead = 1;
    } else {
      // Tricolore clair (beagle) : fond feu, selle noire, blanc au poitrail, aux pattes, au museau et en liste
      // étroite (joues et tour des yeux feu).
      P.saddle = 1;
      P.saddleColor = third;
      P.under = 1;
      P.underColor = sec;
      Object.assign(P, { reach: 0.45, legLevel: 0.5, face: 0.65, blaze: 0.5, tailTip: 1 });
    }
  } else if (pattern === 'patches') {
    if (white(coat)) {
      P.headPatch = breed === 'bouledogue' ? 0.5 : 1;
      P.patchColor = sec;
      P.blobs = BLOBS[breed] ?? 0.7;
      P.blobColor = sec;
      // (dogue arlequin : des lambeaux noirs déchirés, de toutes tailles, semés sur tout le corps blanc)
      if (breed === 'dogue_allemand') Object.assign(P, { headPatch: 0, blobs: 0, merle: 1, merleColor: sec });
      if (breed === 'epagneul_breton') {
        P.tick = 0.5;
        P.tickColor = sec;
      }
      if (breed === 'saint_bernard' || breed === 'terre_neuve') {
        // Manteau sur le dos et tête colorée, liste et poitrail blancs.
        P.blobs = 0.35;
        P.saddle = 1;
        P.saddleColor = sec;
        P.saddleLevel = 0.3;
        if (breed === 'saint_bernard') {
          P.mask = 0.5;
          P.maskColor = scaleHex(sec, 0.45);
          // (bout de la queue, liste et pattes blancs : la queue rousse se termine en blanc)
          Object.assign(P, { under: 1, underColor: coat, reach: 0.3, legLevel: 0.6, face: 0.6, blaze: 1, tailTip: 1 });
        }
      }
    } else {
      // Fond coloré et blanc (beagle citron et blanc) : comme un bicolore de chien courant.
      P.under = 1;
      P.underColor = sec;
      Object.assign(P, { reach: 0.55, legLevel: 1, face: 1, blaze: 1, tailTip: 1, collar: 0.5 });
    }
  } else if (pattern === 'spots') {
    if (white(coat)) {
      P.spots = 1;
      P.spotsColor = sec;
    } else if (white(sec)) {
      // Rouan (cocker bleu rouan) : blanc moucheté de la couleur, tête et oreilles colorées.
      P.base = sec;
      P.tick = 1;
      P.tickColor = coat;
      P.headPatch = 0.85;
      P.patchColor = coat;
      if (breed === 'lagotto') {
        // (rouan marron du lagotto : poils blancs et marron mêlés finement — un fond brun clair chaud moucheté de
        // marron, pas un camouflage kaki et gris de grandes taches —, tête, oreilles et quelques plaques marron)
        P.base = mixHex(coat, sec, 0.42);
        P.tickColor = coat;
        P.headPatch = 0.9;
        P.blobs = 0.45;
        P.blobColor = coat;
      }
    } else {
      // Arlequin (teckel) : merle.
      P.merle = 1;
      P.merleColor = sec;
    }
  } else if (pattern === 'points') {
    // Carlin fauve : masque et oreilles noirs, raie sombre.
    P.mask = 1;
    P.maskColor = sec;
    P.maskEars = 1;
  }
  if (hound && pattern === 'patches' && !white(coat)) P.headPatch = 0;
  // Noirs très sombres : relevés et réchauffés (brun-noir), sinon plus aucun modelé ni reflet du poil à l'écran — le
  // terre-neuve, le labrador ou le caniche noirs n'étaient plus qu'une silhouette avec une truffe. Relevés d'un tiers
  // seulement : au-delà, un chien noir sortait gris au soleil.
  for (const k of ['base', 'saddleColor', 'patchColor', 'blobColor', 'merleColor', 'brindleColor', 'maskColor']) {
    const l = lum(P[k]);
    if (l < 0.13) P[k] = mixHex(P[k], 0x4d3f35, 0.34 * (1 - l / 0.13));
  }
  P.dark = lum(P.base) < 0.16;
  // (lustre et lisière claire des robes sombres : voir cSheen ; la laine bouclée du lagotto reste mate)
  P.sheen = P.dark ? 1 : lum(P.base) < 0.26 ? 0.5 : 0;
  if (breed === 'lagotto') P.sheen *= 0.4;
  return P;
}

/** Uniformes communs à tous les matériaux d'un chien (robe, repères du corps, embonpoint, respiration). */
export function makeCoatUniforms() {
  return {
    ...makeMarkUniforms(), // (ses vraies marques, ownMarks.js)
    cOn: { value: 1 },
    cBase: { value: new THREE.Color() },
    cSeed: { value: 0 },
    cUnder: { value: new THREE.Vector4() }, // force, hauteur du dessous, hauteur sur les pattes, museau
    cUnder2: { value: new THREE.Vector4() }, // liste, bout de la queue, collier, joues
    cUnderC: { value: new THREE.Color() },
    cPoints: { value: 0 },
    cPointsHead: { value: 0 },
    cPointsC: { value: new THREE.Color() },
    cSaddle: { value: new THREE.Vector2() }, // force, hauteur
    cSaddleC: { value: new THREE.Color() },
    cMask: { value: new THREE.Vector2() }, // museau et yeux, oreilles
    cMaskC: { value: new THREE.Color() },
    cPatch: { value: new THREE.Vector3() }, // tête colorée, plaques, taille des plaques
    cPatchC: { value: new THREE.Color() },
    cBlobC: { value: new THREE.Color() },
    cSpots: { value: 0 },
    cSpotsC: { value: new THREE.Color() },
    cMerle: { value: 0 },
    cMerleC: { value: new THREE.Color() },
    cBrindle: { value: 0 },
    cBrindleC: { value: new THREE.Color() },
    cSable: { value: 0 },
    cSableC: { value: new THREE.Color() },
    cTick: { value: 0 },
    cTickC: { value: new THREE.Color() },
    cLight: { value: new THREE.Vector2() }, // franges et dessous de la queue plus clairs, blanc au poitrail seulement
    cLightC: { value: new THREE.Color() },
    ...bellyUniforms(), // (ventre d'une femelle qui attend des petits, roundBelly.js)
    cFat: { value: 0 }, // poussée du ventre et des flancs (m, repère du modèle)
    cBreath: { value: 0 }, // poussée de la cage thoracique (m)
    cWet: { value: 0 }, // poil mouillé (plus sombre, plus brillant)
    // Coupe du salon de toilettage (m, le long de la normale) : tronc, collerette (cou et poitrail), pompons (bas des
    // pattes), bout de la queue et dessus du crâne.
    cCut: { value: new THREE.Vector4(0, 0, 0, 0) },
    // (coupe : haut des pattes, du coude ou du grasset au-dessus des pompons — m, le long de la normale ; seule la coupe
    // « lagotto » le raccourcit : sans lui, de face, la coupe ne changeait presque pas la silhouette, faite surtout du
    // haut des pattes et des coudes)
    cCutLeg: { value: 0 },
    // Collier porté (dogReal.js setGroove) : le poil est serré sous sa bande. Centre, axe du cou et côté de l'anneau
    // (repère de repos de la race) ; demi-axes de l'ellipse, demi-largeur de la bande, 1 si porté.
    cCollarC: { value: new THREE.Vector3() },
    cCollarN: { value: new THREE.Vector3(0, 0, 1) },
    cCollarX: { value: new THREE.Vector3(1, 0, 0) },
    cCollarR: { value: new THREE.Vector4(0.05, 0.05, 0.01, 0) },
    // Relief du poil : frisé (x : bouclettes), soyeux (y : mèches qui tombent) et bouclettes serrées (z : anneaux de
    // poil laineux du lagotto), 0 à 1.
    cCurl: { value: new THREE.Vector3(0, 0, 0) },
    // Iris (rgb, w : 1 si la robe en donne un) ; lustre des robes sombres (lisière claire, tour des yeux éclairci).
    cIris: { value: new THREE.Vector4(0, 0, 0, 0) },
    cIrisR: { value: new THREE.Vector4(0, 0, 0, 0) },
    cSheen: { value: 0 },
    cWorn: { value: 0 },
    // Pompons modelés du caniche montrés (coupe « caniche ») ou ramenés à leur centre.
    cPom: { value: 0 },
    // Rides du front (carlin), 0 à 1 : relief du shader.
    cWrinkle: { value: 0 },
    // Os de la langue (premier et dernier indices du squelette, contigus ; 0 : pas de langue) : la langue qui pend
    // reste rose jusqu'au bout (le bout de sa texture, pâle, n'était pas gardé par le masque rose et prenait la robe).
    cTongue: { value: new THREE.Vector2(0, 0) },
    // Truffe peinte (lagotto, dans sa barbe : centre xyz au repos, rayon w ; 0 : celle de la texture) et sa couleur.
    cNose: { value: new THREE.Vector4(0, 0, 0, 0) },
    cNoseC: { value: new THREE.Color(0x3a2419) },
    // Relief des mèches peintes (cRelief, carte du modèle) : hauteur des mèches (m), creux ombrés (0 → 1), rugosité
    // qui suit les mèches (écart), relief de la face (part du corps).
    cReliefK: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

/** Couleur d'un œil (null : celle du modèle). */
function setIris(out, iris) {
  if (iris === null || iris === undefined) {
    out.set(0, 0, 0, 0);
    return;
  }
  // (iris très sombre — le brun foncé par défaut des robes — éclairci : un œil brun chaud, pas un trou noir)
  const c = new THREE.Color(iris);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (l < 0.05 && l > 1e-4) c.multiplyScalar(Math.min(6, 0.05 / l));
  out.set(c.r, c.g, c.b, 1);
}

/** Applique une robe (coatPlan) aux uniformes. */
export function setCoat(u, P) {
  u.cBase.value.setHex(P.base);
  u.cSeed.value = P.seed;
  u.cUnder.value.set(P.under, P.reach, P.legLevel, P.face);
  u.cUnder2.value.set(P.blaze, P.tailTip, P.collar, P.cheek);
  u.cUnderC.value.setHex(P.underColor);
  u.cPoints.value = P.points;
  u.cPointsHead.value = P.pointsHead ?? 0;
  u.cPointsC.value.setHex(P.pointsColor);
  u.cSaddle.value.set(P.saddle, P.saddleLevel);
  u.cSaddleC.value.setHex(P.saddleColor);
  u.cMask.value.set(P.mask, P.maskEars);
  u.cMaskC.value.setHex(P.maskColor);
  u.cPatch.value.set(P.headPatch, P.blobs, P.blobSize);
  u.cPatchC.value.setHex(P.patchColor);
  u.cBlobC.value.setHex(P.blobColor);
  u.cSpots.value = P.spots;
  u.cSpotsC.value.setHex(P.spotsColor);
  u.cMerle.value = P.merle;
  u.cMerleC.value.setHex(P.merleColor);
  u.cBrindle.value = P.brindle;
  u.cBrindleC.value.setHex(P.brindleColor);
  u.cSable.value = P.sable;
  u.cSableC.value.setHex(P.sableColor);
  u.cTick.value = P.tick;
  u.cTickC.value.setHex(P.tickColor);
  u.cLight.value.set(P.light ?? 0, P.chestOnly ?? 0);
  u.cLightC.value.setHex(P.lightColor ?? P.base);
  setIris(u.cIris.value, P.iris);
  setIris(u.cIrisR.value, P.irisRight);
  u.cSheen.value = P.sheen ?? 0;
}

/** Repères du corps au repos (modèle d'origine), communs à tous les chiens d'un modèle. */
export function makeLandUniforms(L) {
  return {
    cLand: { value: new THREE.Vector4(L.hipZ, L.shZ, L.bellyY, L.topY) },
    cHead: { value: new THREE.Vector4(L.head.x, L.head.y, L.head.z, L.noseZ) },
    cEye: { value: new THREE.Vector4(L.eyeX, L.eyeY, L.eyeZ, L.elbowY) },
    cMisc: { value: new THREE.Vector4(L.midX, L.tailTipZ, L.neckZ, L.tailBaseZ) },
    // (hauteur de la truffe : le dessus du museau descend des yeux jusqu'à elle — la liste le suit)
    cNoseY: { value: L.nose?.y ?? L.eyeY - 0.03 },
    // Carte de relief du poil du modèle (tools/chien/relief.mjs : R hauteur, G creux), chargée après coup (null : à
    // plat).
    cRelief: { value: null },
    // Pieds au repos (dogFeet.js : centre de côté, os des doigts en long, demi-largeur, avancée) et 1 s'il faut y
    // peindre doigts et griffes (pieds lisses du jack).
    cFeet: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    cFeetK: { value: 0 },
  };
}

const COMMON_V = /* glsl */ `
attribute vec3 cmpRest;
attribute vec4 cmpPart;
attribute vec2 cmpLow;
attribute float cmpPom;
uniform float cPom;
uniform vec4 cLand;
uniform vec4 cEye;
uniform vec4 cMisc;
uniform vec4 cHead;
uniform float cFat;
uniform float cBreath;
uniform vec4 cCut;
uniform float cCutLeg;
uniform vec3 cCollarC;
uniform vec3 cCollarN;
uniform vec3 cCollarX;
uniform vec4 cCollarR;
uniform vec2 cTongue;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;
varying float vCmpTongue;
varying float vCmpLip;`;

const REST_V = /* glsl */ `
vCmpPos = cmpRest;
vCmpPart = cmpPart;
vCmpLow = cmpLow.x;
vCmpLip = cmpLow.y;
vCmpTongue = 0.0;
#ifdef USE_SKINNING
if (cTongue.y > 0.0) vCmpTongue = dot(skinWeight, step(vec4(cTongue.x - 0.5), skinIndex) * step(skinIndex, vec4(cTongue.y + 0.5)));
#endif`;

// Embonpoint (ventre et flancs) et respiration (cage thoracique), le long de la normale du sommet déformé.
const PUSH_V = /* glsl */ `
{
  float trunkW = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.z);
  float u = (cmpRest.z - cLand.x) / max(0.05, cLand.y - cLand.x);
  float h = (cmpRest.y - cLand.z) / max(0.05, cLand.w - cLand.z);
  float belly = trunkW * smoothstep(-0.15, 0.25, u) * (1.0 - smoothstep(0.85, 1.15, u)) * (1.0 - smoothstep(0.55, 1.0, h));
  float ribs = trunkW * smoothstep(0.35, 0.65, u) * (1.0 - smoothstep(1.0, 1.25, u)) * (1.0 - smoothstep(0.7, 1.05, h));
  float push = cFat * belly + cBreath * ribs;
  if (cCut != vec4(0.0) || cCutLeg != 0.0) {
    float tr = trunkW * smoothstep(-0.25, 0.0, u) * (1.0 - smoothstep(0.95, 1.2, u));
    float ruff = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.x) * smoothstep(0.85, 1.05, u)
      * (1.0 - smoothstep(cHead.z - 0.02, cHead.z + 0.05, cmpRest.z)) * (1.0 - cmpPart.z * 0.6);
    float pom = cmpPart.w * smoothstep(0.02, 0.05, cmpRest.y) * (1.0 - smoothstep(cEye.w * 0.35, cEye.w * 0.55, cmpRest.y));
    float tip = cmpPart.y * (1.0 - smoothstep(0.03, 0.09, cmpRest.z - cMisc.y));
    float top = cmpPart.z * (1.0 - cmpPart.x) * smoothstep(cEye.y + 0.01, cEye.y + 0.05, cmpRest.y) * (1.0 - smoothstep(cEye.z - 0.02, cEye.z + 0.02, cmpRest.z));
    float upLeg = cmpPart.w * smoothstep(cEye.w * 0.35, cEye.w * 0.55, cmpRest.y);
    push += cCut.x * tr + cCut.y * ruff + cCut.z * pom + cCut.w * max(tip, top) + cCutLeg * upLeg;
  }
  // (pompon modelé : ni embonpoint ni coupe, seulement montré ou ramené à son centre)
  if (cmpPom > 0.0) push = -cmpPom * (1.0 - cPom);
  transformed += normalize(objectNormal) * push;
  // Collier porté : dans sa bande (et un peu au-delà, en fondu), le poil qui dépasse de l'ellipse du collier est ramené
  // vers l'axe du cou, comme serré sous lui (sans cela, le collier d'un chien à collerette flottait en cerceau autour
  // du poil ou disparaissait dedans). Mesuré sur la position de repos, appliqué après la peau (matrice du sommet).
  if (cCollarR.w > 0.0) {
    vec3 dp = position - cCollarC;
    float d = dot(dp, cCollarN);
    vec3 rv = dp - d * cCollarN;
    float rl = max(length(rv), 1e-5);
    float ux = dot(rv, cCollarX) / rl;
    float uy2 = max(0.0, 1.0 - ux * ux);
    float re = inversesqrt(ux * ux / (cCollarR.x * cCollarR.x) + uy2 / (cCollarR.y * cCollarR.y));
    float band = 1.0 - smoothstep(cCollarR.z, cCollarR.z * 2.8, abs(d));
    float keepC = (1.0 - cmpPart.x) * (1.0 - smoothstep(0.5, 0.9, cmpPart.z)) * (1.0 - cmpPart.w) * (1.0 - cmpPart.y);
    vec3 pinch = rv * (max(0.0, rl - re) / rl) * band * keepC;
    #ifdef USE_SKINNING
      pinch = (skinMatrix * vec4(pinch, 0.0)).xyz;
    #endif
    transformed -= pinch;
  }
}`;

const COMMON_F = /* glsl */ `
uniform float cOn;
uniform vec3 cBase;
uniform float cSeed;
uniform vec4 cUnder;
uniform vec4 cUnder2;
uniform vec3 cUnderC;
uniform float cPoints;
uniform float cPointsHead;
uniform vec3 cPointsC;
uniform vec2 cSaddle;
uniform vec3 cSaddleC;
uniform vec2 cMask;
uniform vec3 cMaskC;
uniform vec3 cPatch;
uniform vec3 cPatchC;
uniform vec3 cBlobC;
uniform float cSpots;
uniform vec3 cSpotsC;
uniform float cMerle;
uniform vec3 cMerleC;
uniform float cBrindle;
uniform vec3 cBrindleC;
uniform float cSable;
uniform vec3 cSableC;
uniform float cTick;
uniform vec3 cTickC;
uniform vec2 cLight;
uniform vec3 cLightC;
uniform vec4 cCut;
uniform float cWet;
uniform vec3 cCurl;
uniform vec4 cIris;
uniform vec4 cIrisR;
uniform float cSheen;
uniform float cWorn;
uniform vec4 cNose;
uniform vec3 cNoseC;
uniform float cWrinkle;
uniform vec4 cLand;
uniform vec4 cHead;
uniform vec4 cEye;
uniform vec4 cMisc;
uniform float cNoseY;
uniform float cRole;
uniform float cTexMode;
uniform vec3 cMeans;
uniform vec4 cKeepS[${MAX_KEEP}];
uniform float cKeepL[${MAX_KEEP}];
uniform vec4 cKeepUv[${MAX_UV}];
uniform vec2 cKeepN; // (sphères et rectangles à lire : écrits en toutes lettres par dogFeatures.js)
uniform vec4 cKeepOpt;
uniform sampler2D cDetail;
uniform sampler2D cRelief;
uniform vec4 cFeet[4];
uniform float cFeetK;
uniform vec4 cReliefK;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;
varying float vCmpTongue;
varying float vCmpLip;
float cmpHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
${NOISE_F}
// Relief du poil : bouclettes (frisé) et mèches verticales (soyeux), hauteur 0 à 1 sur la position de repos.
// (axes tournés : le bruit à valeurs suit sinon la grille, en blocs carrés ou en marches d'escalier)
const mat3 CMP_ROT = mat3(0.788, 0.441, -0.43, -0.39, 0.896, 0.215, 0.476, -0.054, 0.878);
float cmpCurlH(vec3 p) {
  vec3 q = CMP_ROT * p * 80.0;
  return cmpNoise(q) * 0.6 + cmpNoise(q * 2.1 + 7.0) * 0.4;
}
float cmpSilkH(vec3 p) {
  vec3 r = CMP_ROT * vec3(p.x, 0.0, p.z);
  return cmpNoise(vec3(r.x * 170.0, p.y * 18.0, r.z * 170.0)) * 0.7 + cmpNoise(vec3(r.x * 340.0, p.y * 34.0, r.z * 340.0)) * 0.3;
}
// Bouclettes serrées (lagotto) : des mèches de laine enroulées, serrées les unes contre les autres. Chaque cellule d'un
// pavage (axes tournés, un peu déformé) porte une mèche : un dôme de laine adouci jusqu'à son bord, un arc large d'un
// côté et un arc plus serré de l'autre — une spirale, pas un anneau — ; les mèches voisines s'additionnent (pas de
// « la plus haute l'emporte », qui traçait des contours nets : des écailles). Elles sont mesurées dans le plan de la
// peau (nr : normale de repos) : coupées en travers, des sphères ne laissaient sur la peau que des cercles épars, des
// anneaux nets comme des rondelles. Le centre d'une cellule ne s'écarte que d'un quart de cellule et une mèche ne
// dépasse pas les deux tiers : les 2 × 2 × 2 cellules qui entourent le point suffisent (au lieu de 3 × 3 × 3).
// q : position en cellules (déjà tournée et déformée, cmpWarp), n : normale de repos tournée, ak : force des arcs
// (les grappes de 4 cm n'en gardent qu'un peu : à mi-distance, leurs spirales se lisaient comme des cratères). Renvoie (hauteur 0 →
// ~1,5, pente par cellule, calculée — pas tirée de dFdx/dFdy, constantes par carré de deux pixels : un damier).
vec4 cmpCurls(vec3 q, vec3 n, float ak) {
  vec3 b = floor(q - 0.5);
  float h = 0.0;
  vec3 g = vec3(0.0);
  for (int z = 0; z <= 1; z++) for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    vec3 c = b + vec3(float(x), float(y), float(z));
    vec3 rnd = vec3(cmpHash(c), cmpHash(c + 17.31), cmpHash(c + 41.7));
    vec3 d = q - (c + 0.5 + (rnd - 0.5) * 0.5);
    float dn = dot(d, n);
    // (mèches dont le centre est loin de la peau, devant ou derrière : effacées)
    float wd = 1.0 - smoothstep(0.2, 0.5, abs(dn));
    d -= n * dn;
    float R = 0.56 + 0.1 * fract(rnd.x * 7.13 + rnd.z);
    float x2 = dot(d, d) / (R * R);
    if (x2 >= 1.0 || wd <= 0.0) continue;
    // dôme de laine (nul et plat au bord)
    float A = (0.35 + 0.25 * rnd.x) * wd;
    float f = 1.0 - x2;
    h += A * f * f;
    g += A * (-4.0 * f / (R * R)) * d;
    // la mèche enroulée : un arc large au bord, d'un côté, un arc serré vers le centre, de l'autre côté (bosses en
    // (1 − k²/3)², presque des gaussiennes, moins chères)
    float r = sqrt(x2) + 1e-4;
    float sd = 2.0 * dot(d, rnd - 0.5) / (r * R);
    float k = (r - 0.62) / 0.2;
    float t1 = max(0.0, 1.0 - k * k * 0.333);
    float s1 = smoothstep(-0.65, 0.7, sd) * 0.7 * wd * ak;
    float k2 = (r - 0.3) / 0.14;
    float t2 = max(0.0, 1.0 - k2 * k2 * 0.333);
    float s2 = smoothstep(-0.65, 0.7, -sd) * 0.45 * wd * ak;
    h += t1 * t1 * s1 + t2 * t2 * s2;
    g += (s1 * t1 * (-1.333 * k / 0.2) + s2 * t2 * (-1.333 * k2 / 0.14)) * d / (r * R * R);
  }
  return vec4(h, g);
}
// Pavage des bouclettes déformé (un peu de bruit sur les axes tournés : pas une grille régulière)
vec3 cmpWarp(vec3 q) {
  vec3 w = q * 0.37;
  float a = cmpNoise(w);
  float b = cmpNoise(w + 13.1);
  return q + vec3(a, b, a + b - 1.0) * 0.6;
}
// Rides du front (carlin) : plis horizontaux au-dessus des yeux, 0 à 1 (creux à 0).
float cmpWrinkleH(vec3 p, vec4 part) {
  float ax = abs(p.x - cMisc.x);
  // (entre les yeux, la zone descend jusqu'à leur hauteur : la pointe des plis en V y plonge)
  float lo = cEye.y + 0.004 - 0.012 * (1.0 - smoothstep(0.0, cEye.x * 0.6, ax));
  float m = part.z * (1.0 - part.x) * smoothstep(lo, lo + 0.008, p.y) * (1.0 - smoothstep(cEye.y + 0.034, cEye.y + 0.05, p.y))
    * (1.0 - smoothstep(cEye.x * 0.9, cEye.x * 1.5, ax)) * smoothstep(cEye.z - 0.06, cEye.z - 0.025, p.z);
  // Trois ou quatre plis en V au-dessus de la truffe et entre les yeux (un seul sillon droit avant) : sillons étroits
  // tous les 1,1 cm, pointe en bas au milieu, bords qui remontent vers les tempes ; bourrelets arrondis entre eux. (Plis
  // larges et doux : plus fins, des bandes d'aliasing rayaient le front du carlin — ils s'effacent de loin, voir fwC.)
  float u = (p.y - cEye.y - 0.004) - 0.45 * ax + sin(ax * 90.0) * 0.0015;
  float d = abs(fract(u / 0.011 + 0.5) - 0.5) * 0.011;
  float w = 0.4 + 0.6 * smoothstep(0.0008, 0.0042, d);
  // (pli vertical court entre les yeux, au-dessus de la truffe)
  w *= 1.0 - 0.6 * (1.0 - smoothstep(0.0012, 0.0035, ax)) * (1.0 - smoothstep(cEye.y + 0.004, cEye.y + 0.022, p.y));
  return mix(1.0, w, m);
}
// Liste (0 à 1) : bande au milieu du front, étroite entre les yeux, qui descend sur le chanfrein et s'élargit sur le
// museau. bw règle sa largeur, bs son départ sur le crâne. (Elle suit le dessus du museau, qui descend des yeux à la
// truffe, au lieu de s'arrêter net à hauteur des yeux : une coupure horizontale en travers de la face.)
float cmpBlaze(vec3 p, float hz, float ax, float edge, float bw, float bs) {
  float hzE = (cEye.z - cHead.z) / max(0.05, cHead.w - cHead.z);
  float fore = 1.0 - smoothstep(hzE - 0.25, hzE - 0.05, hz);
  float snout = max(0.0, hz - hzE - 0.06);
  float w = bw * (0.011 + 0.008 * fore) + snout * 0.3 * bw * bw;
  float across = 1.0 - smoothstep(w * 0.6, w * 1.4, ax + edge * 0.03 * bw);
  float t = clamp((hz - hzE - 0.13) / max(0.05, 0.87 - hzE), 0.0, 1.0);
  float yLim = mix(cEye.y, cNoseY, t) - 0.012 - 0.008 * t;
  float down = smoothstep(yLim - 0.008, yLim + 0.004, p.y);
  return across * down * smoothstep(0.05 + bs, 0.25 + bs, hz);
}
// Taches rondes (dalmatien) : la plus proche, rayon propre à chaque tache.
float cmpSpots(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float best = 0.0;
  float aa = max(0.03, length(fwidth(p)) * 0.7);
  // (rayon d'au plus 0,42 case : seules les 2 × 2 × 2 cases les plus proches peuvent toucher ce point, pas 27)
  vec3 near = step(0.5, f) - 1.0;
  for (int z = 0; z <= 1; z++) for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    vec3 g = near + vec3(float(x), float(y), float(z));
    vec3 c = i + g;
    vec3 o = vec3(cmpHash(c), cmpHash(c + 17.31), cmpHash(c + 41.7));
    float r = 0.22 + 0.2 * cmpHash(c + 7.7);
    float d = length(g + o - f);
    best = max(best, 1.0 - smoothstep(r - aa, r + aa, d));
  }
  return best;
}
// Truffe peinte (cNose) : masque (bord net), narines et grain de cuir (petits pavés bombés, ~1 mm), sur la position de
// repos. Renvoie (masque, narines, hauteur du grain, 0).
vec4 cmpNose(vec3 p) {
  vec3 nq = p - cNose.xyz;
  float w = cNose.w;
  // (truffe vue de face : plus large que haute, le dessous un peu aplati)
  float dn = length(nq * vec3(0.92, nq.y < 0.0 ? 1.45 : 1.2, 1.0)) + (cmpNoise(p * 260.0) - 0.5) * 0.0012;
  float aa = fwidth(dn) + 1e-5;
  float nm = 1.0 - smoothstep(w - aa, w + aa, dn);
  if (nm <= 0.0) return vec4(0.0);
  // narines : deux virgules sur le devant, ouvertes vers le bas et l'extérieur
  vec2 q = vec2(abs(nq.x) - w * 0.34, nq.y + w * 0.1);
  q = mat2(0.86, 0.5, -0.5, 0.86) * q;
  float nl = length(q * vec2(1.0, 1.9));
  float nost = (1.0 - smoothstep(w * 0.14, w * 0.22, nl)) * smoothstep(0.0, w * 0.45, nq.z);
  // sillon du milieu (sous les narines, jusqu'à la lèvre)
  float groove = (1.0 - smoothstep(w * 0.02, w * 0.06, abs(nq.x))) * (1.0 - smoothstep(-w * 0.2, w * 0.05, nq.y)) * smoothstep(0.0, w * 0.4, nq.z);
  nost = max(nost, groove * 0.6);
  // grain : pavés (distance au centre de la cellule la plus proche, 2 × 2 × 2 cellules)
  vec3 c = p * 900.0;
  vec3 b = floor(c - 0.5);
  float f1 = 9.0;
  for (int z = 0; z <= 1; z++) for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    vec3 cc = b + vec3(float(x), float(y), float(z));
    vec3 o = cc + 0.5 + (vec3(cmpHash(cc), cmpHash(cc + 13.1), cmpHash(cc + 27.3)) - 0.5) * 0.6;
    f1 = min(f1, length(c - o));
  }
  float grain = 1.0 - smoothstep(0.25, 0.75, f1);
  return vec4(nm, nost, grain, 0.0);
}
// Doigts peints (pieds lisses du jack) : (sillon entre deux doigts 0 → 1, griffe 0 → 1) au point de repos p.
vec2 cmpToes(vec3 p) {
  vec2 r = vec2(0.0);
  if (cFeetK <= 0.0 || p.y > 0.032) return r;
  for (int i = 0; i < 4; i++) {
    vec4 f = cFeet[i];
    float u = (p.x - f.x) / max(f.z, 1e-4);
    float dz = p.z - f.y;
    if (abs(u) > 1.1 || dz < -0.6 * f.w || dz > f.w + 0.004) continue;
    // (doigts sur l'avant du pied : du milieu du pied jusqu'au bout, effacés en montant)
    float front = smoothstep(0.1 * f.w, 0.6 * f.w, dz) * (1.0 - smoothstep(0.006, 0.02, p.y));
    float g = 0.0;
    for (int k = -1; k <= 1; k++) g = max(g, 1.0 - smoothstep(0.0, 0.1, abs(u - 0.48 * float(k))));
    r.x = max(r.x, g * front * (1.0 - smoothstep(0.82, 1.0, abs(u))));
    // griffes : au bout de chaque doigt, juste au-dessus du sol
    float c = 0.0;
    for (int k = 0; k < 4; k++) c = max(c, 1.0 - smoothstep(0.03, 0.1, abs(u - (-0.72 + 0.48 * float(k)))));
    r.y = max(r.y, c * smoothstep(0.65 * f.w, 0.85 * f.w, dz) * (1.0 - smoothstep(0.005, 0.011, p.y)));
  }
  return r;
}
vec3 cmpHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
${PIGMENT_F}
${OWN_MARKS_F}
${EYE_PAINT_F}
const vec3 HAIR_BODY = vec3(0.0, -0.371, -0.928);
const vec3 HAIR_LEG = vec3(0.0, -0.989, -0.148);
/** Bruits du poil étirés dans son sens : touffes, poils (effacés de loin), mèches, nappes de trois centimètres. */
vec4 cmpHairs(vec3 p, vec3 dir, float fw) {
  vec3 q = CMP_ROT * (p - dir * dot(p, dir) * 0.9);
  vec4 n = vec4(cmpNoise(q * 95.0) - 0.5, 0.0, 0.0, 0.0);
#ifndef DOG_SHELL
  // (brin d'une couche de poil : le bord des marques et le détail sont déjà sur la peau dessous)
  float k1 = 1.0 - smoothstep(0.4, 1.2, fw * 330.0);
  float k2 = 1.0 - smoothstep(0.3, 1.0, fw * 520.0);
  if (k1 > 0.0) n.y = (cmpNoise(q * 330.0 + 3.1) - 0.5) * k1;
  if (k2 > 0.0) n.y += (cmpNoise(q * 520.0 + 1.7) - 0.5) * k2;
  n.z = cmpNoise(q * 70.0 + 9.0) - 0.5;
  n.w = cmpNoise(q * 30.0 + 21.0) - 0.5;
#endif
  return n;
}
// Couleur de la robe à un endroit du corps (repos du modèle d'origine).
vec3 cmpCoat(vec3 p, vec4 part) {
  float hipZ = cLand.x;
  float shZ = cLand.y;
  float bellyY = cLand.z;
  float topY = cLand.w;
  float h = (p.y - bellyY) / max(0.05, topY - bellyY);
  float u = (p.z - hipZ) / max(0.05, shZ - hipZ);
  float ear = part.x;
  float tail = part.y;
  float head = part.z;
  float legs = part.w;
  float headLen = max(0.05, cHead.w - cHead.z);
  float hz = (p.z - cHead.z) / headLen; // 0 : os de la tête, 1 : bout du nez
  float elbowY = cEye.w;
  vec3 sp = p + vec3(cSeed, cSeed * 0.37, cSeed * 0.71);
  float n1 = cmpMark(sp * 14.0);
  float n2 = cmpMark(sp * 33.0 + 5.0);
  float edge = (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.05;
  float body = (1.0 - head) * (1.0 - tail);
  float trunk = body * (1.0 - legs);
  float neckZone = body * smoothstep(shZ - 0.02, shZ + 0.06, p.z);
  float midX = cMisc.x;
  float ax = abs(p.x - midX);
  // repères de la tête : sous la ligne des yeux, devant les yeux
  float belowEye = 1.0 - smoothstep(cEye.y - 0.012, cEye.y + 0.012, p.y + edge * 0.1);
  float muzzle = head * (1.0 - ear) * smoothstep(0.5, 0.64, hz + edge * 0.3);
  float legLow = legs * (1.0 - smoothstep(elbowY * 0.75, elbowY * 1.05, p.y));
  vec3 c = cBase;
  // ---- selle (dos et dessus de la queue)
  if (cSaddle.x > 0.0) {
    // (selle basse — yorkshire — : elle couvre aussi le haut des épaules et des cuisses)
    float s = mix(trunk, (1.0 - part.z) * (1.0 - tail), step(cSaddle.y, 0.05)) * smoothstep(cSaddle.y, cSaddle.y + 0.12, h + edge) * smoothstep(-0.35, -0.12, u + edge)
      * (1.0 - smoothstep(0.82, 1.0, u + edge));
    s = max(s, neckZone * (1.0 - head) * smoothstep(0.62, 0.8, h + edge) * (1.0 - smoothstep(cMisc.z - 0.06, cMisc.z, p.z)));
    // (toute la queue : prise selon sa hauteur au repos, la queue enroulée du shiba était à moitié blanche, délavée)
    s = max(s, tail * 0.95);
    c = mix(c, cSaddleC, cSaddle.x * s);
  }
  // ---- tête colorée (sauf la liste et le museau) et plaques (pie)
  if (cPatch.x > 0.0) {
    float blazeOut = cmpBlaze(p, hz, ax, edge, 1.0, 0.0);
    float hp = max(head * (1.0 - blazeOut) * (1.0 - muzzle * 0.85), ear);
    hp = max(hp, neckZone * smoothstep(0.55, 0.75, h + edge) * smoothstep(cMisc.z - 0.05, cMisc.z + 0.02, p.z));
    c = mix(c, cPatchC, cPatch.x * hp);
  }
  if (cPatch.y > 0.0) {
    float bn = cmpMark(sp * 5.5 * cPatch.z) * 0.75 + cmpMark(sp * 13.0) * 0.25;
    float blob = smoothstep(1.0 - 0.38 * cPatch.y, 1.04 - 0.38 * cPatch.y, bn) * (1.0 - legLow) * (1.0 - smoothstep(0.5, 0.2, h) * trunk);
    c = mix(c, cBlobC, blob * (1.0 - muzzle));
  }
  // ---- merle : fond marbré, plaques sombres irrégulières de toutes tailles aux bords déchirés (pas des ronds de vache)
  if (cMerle > 0.0) {
    vec3 wq = sp + vec3(cmpMark(sp * 6.0 + 3.0), cmpMark(sp * 6.0 + 9.0), cmpMark(sp * 6.0 + 17.0)) * 0.06;
    float big = cmpMark(wq * 13.0);
    float small = cmpMark(wq * 31.0 + 5.0);
    float tear = (cmpMark(sp * 75.0) - 0.5) * 0.1;
    float m = max(smoothstep(0.75, 0.78, big + tear), smoothstep(0.72, 0.75, small + tear * 1.3));
    c *= 0.9 + 0.2 * cmpMark(sp * 4.0 + 1.3);
    c = mix(c, cMerleC, cMerle * m);
  }
  // ---- bringé : rayures presque verticales sur le corps, en travers sur les pattes ; plus discrètes sur la tête
  if (cBrindle > 0.0) {
    // (bruit étiré dans le sens des côtes, déformé et seuillé : des stries qui naissent, fourchent et meurent, d'épaisseur
    // et d'écart inégaux — des sinus donnaient des côtes de squelette ou un pelage de tigre)
    vec3 bend = vec3(0.0, 0.0, 0.35 * (p.y - bellyY)) + 0.022 * (vec3(cmpMark(sp * 19.0), cmpMark(sp * 19.0 + 7.0), cmpMark(sp * 19.0 + 3.0)) - 0.5);
    vec3 b = sp + bend;
    float sA = cmpMark(b * vec3(30.0, 17.0, 165.0)) * 0.65 + cmpMark(b * vec3(40.0, 30.0, 260.0) + 5.0) * 0.35;
    float sB = cmpMark(b * vec3(30.0, 165.0, 30.0)) * 0.65 + cmpMark(b * vec3(40.0, 260.0, 40.0) + 5.0) * 0.35;
    float st = mix(sA, sB, smoothstep(0.3, 0.7, max(legs, tail)));
    float fill = cmpMark(sp * 13.0) * 0.16;
    st = smoothstep(0.36 + fill, 0.66 + fill, st + edge * 0.35);
    // (de loin, moins d'un pixel par strie : le motif se fond en teinte moyenne au lieu de scintiller)
    float fw = length(fwidth(sp)) * 260.0;
    st = mix(st, 0.35, smoothstep(1.4, 2.8, fw));
    c = mix(c, cBrindleC, cBrindle * st * 0.55 * (1.0 - 0.5 * head));
  }
  // ---- charbonné / sable : pointes sombres sur le dessus, la tête, les oreilles, le bout de la queue
  if (cSable > 0.0) {
    float top = trunk * smoothstep(0.45, 0.95, h + edge) + head * (1.0 - muzzle) * smoothstep(cEye.y - 0.02, cEye.y + 0.04, p.y) * 0.6
      + ear * 0.8 + tail * 0.6;
    c = mix(c, cSableC, cSable * clamp(top, 0.0, 1.0) * (0.55 + 0.45 * n2));
  }
  // ---- blanc ou crème du dessous
  float white = 0.0;
  float blazeW = 0.0;
  if (cUnder.x > 0.0) {
    float reach = cUnder.y;
    float chest = body * (1.0 - legs * 0.6) * smoothstep(shZ - 0.06, shZ + 0.02, p.z + edge * 0.3)
      * (1.0 - smoothstep(bellyY + (reach + 0.12) * (topY - bellyY), bellyY + (reach + 0.32) * (topY - bellyY), p.y + edge * 0.3));
    float bel = trunk * (1.0 - smoothstep(reach - 0.12, reach + 0.04, h + edge)) * (1.0 - cLight.y);
    // (poitrail seul — toller — : une goutte qui part étroite de la gorge et s'élargit sur le poitrail, au bord
    // déchiré, et s'arrête entre les antérieurs — ni un plastron jusqu'aux épaules, ni une bavette carrée au bord
    // du haut horizontal)
    if (cLight.y > 0.0) {
      float yTop = bellyY + (reach + 0.66) * (topY - bellyY);
      float yBot = bellyY + (reach + 0.02) * (topY - bellyY);
      float t = clamp((yTop - p.y) / max(0.02, yTop - yBot), 0.0, 1.0);
      // (largeur : étroite à la gorge, la plus large aux deux tiers, arrondie en pointe vers le bas)
      // (plus petite si les marques sont discrètes : roux foncé)
      float wd = mix(0.006, 0.042 * clamp(reach / 0.14, 0.4, 1.0), sqrt(t)) * (1.0 - 0.55 * smoothstep(0.6, 1.0, t)) * (0.85 + 0.3 * n2);
      float drop = max(body, neckZone) * (1.0 - legs) * smoothstep(shZ - 0.03, shZ + 0.04, p.z + edge * 0.25)
        * (1.0 - smoothstep(wd - 0.007, wd + 0.007, ax + (n1 - 0.5) * 0.018))
        * (1.0 - smoothstep(yTop - 0.012, yTop + 0.008, p.y + edge * 0.12))
        * smoothstep(yBot - 0.035, yBot + 0.005, p.y + edge * 0.15);
      chest = mix(chest, drop, cLight.y);
    }
    float lg = legs * (1.0 - smoothstep(elbowY * cUnder.z * 1.25 - 0.02, elbowY * cUnder.z * 1.25 + 0.02, p.y + edge * 0.15));
    lg *= step(0.01, cUnder.z);
    // (museau blanc : devant les yeux, pas autour — l'œil du shiba est dans la zone du museau)
    float hzE = (cEye.z - cHead.z) / headLen;
    // (bord en biais, du coin de l'œil vers la commissure, fondu dans les poils : droit et net, un masque de papier découpé)
    float mzIn = hzE + 0.04 + 0.2 * smoothstep(0.02, 0.055, ax);
    float mz = (muzzle * belowEye * smoothstep(mzIn, mzIn + 0.2, hz + edge * 0.7) + muzzle * smoothstep(0.75, 0.9, hz) * 0.6) * cUnder.w;
    // (jamais jusqu'au bord de l'œil : sur une tête noire, le blanc coupait l'œil en deux)
    mz *= smoothstep(0.017, 0.03, length(vec2(ax - cEye.x, p.y - cEye.y)) + edge * 0.03);
    float cheek = head * (1.0 - ear) * cUnder2.w * belowEye * smoothstep(0.15, 0.4, hz) * smoothstep(0.02, 0.05, ax);
    // (gorge : pas pour le poitrail seul — toller —, où elle faisait une bande blanche d'une épaule à l'autre ; sa
    // goutte part déjà de la gorge)
    float throat = neckZone * (1.0 - head) * (1.0 - smoothstep(0.35, 0.55, h + edge)) * step(0.01, cUnder.w + cUnder2.w) * (1.0 - cLight.y);
    // (liste : sa force règle aussi sa largeur — étroite chez le boxer, large chez le colley — et sa longueur :
    // étroite, elle part du front et non de l'arrière du crâne)
    float blaze = head * (1.0 - ear) * step(0.01, cUnder2.x) * cmpBlaze(p, hz, ax, edge, mix(0.3, 1.0, cUnder2.x), 0.32 * (1.0 - cUnder2.x));
    // (étroite, elle s'arrête au-dessus de la truffe, dont elle faisait le tour)
    blaze *= 1.0 - step(cUnder2.x, 0.4) * smoothstep(0.72, 0.84, hz);
    blazeW = blaze;
    float tipT = tail * cUnder2.y * (1.0 - smoothstep(0.02, 0.06, p.z - cMisc.y + (n1 - 0.5) * 0.02));
    float collar = neckZone * (1.0 - head) * cUnder2.z * smoothstep(cMisc.z - 0.07, cMisc.z - 0.04, p.z + edge * 0.2)
      * (1.0 - smoothstep(cMisc.z + 0.03, cMisc.z + 0.06, p.z + edge * 0.2));
    white = max(max(max(chest, bel), max(lg, mz)), max(max(cheek, throat), max(blaze, max(tipT, collar))));
    white = smoothstep(0.2, 0.8, white) * cUnder.x;
    c = mix(c, cUnderC, white);
  }
  // ---- franges, ventre et dessous de la queue plus clairs (toller : roux, franges orangées)
  if (cLight.x > 0.0) {
    float lb = trunk * (1.0 - smoothstep(0.1, 0.42, h + edge));
    float lt = tail * (0.5 + 0.5 * smoothstep(0.1, 0.7, (cMisc.w - p.z) / max(0.05, cMisc.w - cMisc.y)));
    float lr = legs * smoothstep(elbowY * 0.75, elbowY * 1.15, p.y) * smoothstep(-0.02, 0.04, p.y - bellyY + 0.04) * 0.6;
    c = mix(c, cLightC, cLight.x * clamp(max(max(lb, lt), lr), 0.0, 1.0) * (1.0 - white));
  }
  // ---- feux (noir et feu, tricolores)
  if (cPoints > 0.0) {
    float brow = head * (1.0 - ear) * (1.0 - smoothstep(0.006, 0.016, length(vec2(ax - cEye.x * 0.9, (p.y - cEye.y - 0.025) * 1.3)) - 0.006 + edge * 0.02))
      * smoothstep(0.1, 0.3, hz) * (1.0 - smoothstep(0.42, 0.52, hz));
    // (joues : sur les côtés du museau, devant l'œil — prises depuis l'arrière de la tête, elles faisaient un pavé
    // cuivre sur la joue du berger australien)
    float hzEp = (cEye.z - cHead.z) / headLen;
    float cheekT = head * (1.0 - ear) * belowEye * smoothstep(hzEp - 0.14, hzEp + 0.0, hz + edge * 0.2) * smoothstep(0.015, 0.03, ax + edge * 0.02);
    float chestT = body * (1.0 - legs) * smoothstep(shZ, shZ + 0.05, p.z) * (1.0 - smoothstep(0.35, 0.5, h + edge))
      * smoothstep(0.01, 0.03, ax);
    float legT = legs * (1.0 - smoothstep(elbowY * 0.55, elbowY * 0.75, p.y + edge * 0.1));
    float under = tail * (1.0 - smoothstep(-0.02, 0.02, p.y - (cLand.w * 0.85))) * 0.8;
    // (tricolore sur fond blanc — jack, cavalier, épagneul — : le feu seulement sur la tête, les pattes restent blanches)
    float body2 = 1.0 - cPointsHead;
    float pt = max(max(brow, cheekT), max(chestT * body2, max(legT * body2, under * body2)));
    c = mix(c, cPointsC, cPoints * smoothstep(0.2, 0.8, pt) * (1.0 - white));
  }
  // ---- moucheture (rouan, épagneul breton) dans le blanc
  if (cTick > 0.0) {
    float tk = smoothstep(0.74, 0.79, cmpMark(sp * 115.0) + (cmpMark(sp * 30.0) - 0.5) * 0.15) * (1.0 - head * 0.5);
    // (bouclettes serrées : mèches marron et blanches mêlées par touffes de la taille des boucles, sur le fond grisé —
    // le rouan du lagotto ; tirées boucle par boucle, elles faisaient une mosaïque de facettes ; axes tournés, sinon
    // le bruit suit la grille et le rouan devient un camouflage en pixels carrés)
    // (mouchetures fines, de la taille d'une mèche : à 2 cm, elles faisaient un camouflage ; fondues en leur moyenne
    // de loin, où elles scintilleraient)
    if (cCurl.z > 0.0) {
      vec3 rq = CMP_ROT * sp;
      tk = smoothstep(0.36, 0.6, cmpNoise(rq * 190.0) * 0.75 + cmpNoise(rq * 85.0 + 5.0) * 0.25) * 0.85;
      tk = mix(tk, 0.5, smoothstep(0.45, 1.1, length(fwidth(sp)) * 190.0));
    }
    c = mix(c, cTickC, cTick * tk);
  }
  // ---- taches du dalmatien : plus petites sur la tête et les pattes, oreilles foncées
  if (cSpots > 0.0) {
    // (deux tailles calculées à part puis fondues : une seule échelle variant avec l'appartenance aux pattes ou à
    // la tête comprimait le motif là où elle change — épaules, cuisses, cou — en une poussière de points noirs)
    float small = smoothstep(0.35, 0.65, max(head, legs));
    float sA = small < 0.999 ? cmpSpots(sp * 24.0 + vec3(3.1, 1.7, 0.0)) : 0.0;
    float sB = small > 0.001 ? cmpSpots(sp * 40.0 + vec3(1.3, 4.1, 2.0)) : 0.0;
    float s = mix(sA, sB, small);
    s = max(s, ear * smoothstep(0.35, 0.65, n1 + 0.25));
    c = mix(c, cSpotsC, cSpots * s);
  }
  // ---- masque : museau et tour des yeux foncés, oreilles
  if (cMask.x > 0.0 || cMask.y > 0.0) {
    float eyeRing = head * (1.0 - smoothstep(0.012, 0.03, length(vec2(ax - cEye.x, (p.y - cEye.y) * 1.2)) + edge * 0.02))
      * smoothstep(0.15, 0.3, hz) * (1.0 - smoothstep(0.5, 0.6, hz));
    float m = max(muzzle * smoothstep(0.55, 0.7, hz + edge * 0.4), eyeRing * 0.8) * (1.0 - ear) * (1.0 - smoothstep(0.3, 0.6, blazeW) * cUnder.x);
    c = mix(c, cMaskC, clamp(cMask.x * m + cMask.y * ear, 0.0, 1.0));
  }
  ${ownMarksCall('c', 'p', 'part')}
  // (oreilles un peu plus sombres que la tête : elles s'en détachent, surtout tombantes)
  c *= 1.0 - 0.12 * ear;
  // Robes sombres : tour des yeux et arête du museau un peu éclaircis (le visage se lit au lieu d'un masque noir).
  if (cSheen > 0.0) {
    float ring = 1.0 - smoothstep(0.014, 0.034, length(vec2(ax - cEye.x, (p.y - cEye.y) * 1.25)));
    float bridge = (1.0 - smoothstep(0.006, 0.02, ax)) * smoothstep(0.42, 0.55, hz) * (1.0 - smoothstep(0.82, 0.95, hz))
      * smoothstep(cEye.y - 0.03, cEye.y - 0.005, p.y);
    float lift = head * (1.0 - ear) * clamp(ring * 0.8 + bridge * 0.6, 0.0, 1.0) * cSheen;
    c = mix(c, c * 1.8 + vec3(0.012, 0.009, 0.007), lift * 0.6);
  }
  return cmpNature(c, p, part, h, edge, hz);
}`;

const COLOR_F = /* glsl */ `
float cmpEyeK = 0.0;
// (poil : part, sens au repos, brin — lus par dogPigment.js)
float cmpHairK = 0.0;
vec3 cmpHairDir = vec3(0.0, 0.0, -1.0);
float cmpStrand = 0.0;
float cmpStrandH = 0.0;
float cmpEyeTh = 0.0;
// (truffe peinte : humide, sauf les narines)
float cmpNoseK = 0.0;
// (griffe peinte : lisse et brillante)
float cmpToeK = 0.0;
// (bouclettes serrées : calculées une fois, pour la couleur et pour le relief)
float cmpCurlZ = 0.0;
vec3 cmpCurlG = vec3(0.0);
float cmpCurlFade = 0.0;
float cmpCurlBump = 0.0;
if (cOn > 0.5 && cCurl.z > 0.0 && cRole > 0.5) {
  // (deux tailles : les boucles de 1,7 cm de près, des grappes de boucles de 4 cm à mi-distance — sinon la robe
  // paraissait lisse dès que le chien s'éloigne ; chacune effacée à moins de quatre ou cinq pixels par boucle, où elle
  // faisait un grain de papier de verre qui scintille ; les petites ne sont calculées que de près)
  float fw = length(fwidth(vCmpPos));
  float fadeS = 1.0 - smoothstep(0.2, 0.42, fw * 58.0);
  float fadeB = 1.0 - smoothstep(0.2, 0.42, fw * 25.0);
  if (fadeB > 0.0) {
    // (normale de repos, des pas d'écran de la position de repos)
    vec3 nq = CMP_ROT * normalize(cross(dFdx(vCmpPos), dFdy(vCmpPos)) + 1e-9);
    vec4 cv = vec4(0.0);
    // grappes de 4 cm (25 par mètre) ; de près, presque couvertes par les petites : pas calculées
    if (fadeS < 0.99) {
      vec4 bg = cmpCurls(cmpWarp(CMP_ROT * (vCmpPos + 3.7) * 25.0), nq, 0.3);
      bg.x *= 1.25;
      bg.yzw *= 1.25;
      cv = vec4(bg.x, (bg.yzw * CMP_ROT) * 25.0);
    }
    // boucles de 1,7 cm (58 par mètre), deux pavages décalés : des mèches partout, pas des grappes éparses sur une
    // laine lisse (une seule déformation pour les deux)
    if (fadeS > 0.0) {
      vec3 qs = cmpWarp(CMP_ROT * vCmpPos * 58.0);
      vec4 sm = (cmpCurls(qs, nq, 1.0) + cmpCurls(qs + vec3(7.5, 7.37, 7.61), nq, 1.0)) * 0.6;
      sm = vec4(sm.x, (sm.yzw * CMP_ROT) * 58.0);
      cv = mix(cv, cv * 0.25 + sm, fadeS);
    }
    cmpCurlZ = cv.x;
    cmpCurlG = cv.yzw;
    cmpCurlFade = fadeB;
    // (oreille : relief à moitié — au quart, de près, elle restait lisse à côté des boucles de la tête)
    cmpCurlBump = (1.0 - smoothstep(0.16, 0.36, fw * 25.0)) * (1.0 - 0.5 * vCmpPart.x);
    // (coupé au salon — tronc raccourci — : relief des boucles égalisé sur le corps aussi)
    cmpCurlBump *= 1.0 - 0.7 * clamp(-cCut.x / 0.02, 0.0, 1.0) * (1.0 - vCmpPart.w) * (1.0 - vCmpPart.z) * (1.0 - vCmpPart.y);
  }
}
if (cOn > 0.5) {
  vec3 c0 = diffuseColor.rgb;
  vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float lum0 = dot(c0, LUM);
  vec3 hsv = cmpHsv(pow(clamp(c0, 0.0, 1.0), vec3(0.4545)));
  float keep = 1.0 - cRole;
  // Coussinets et griffes : texels sombres tout en bas des pattes.
  if (cKeepOpt.w > 0.0) keep = max(keep, (1.0 - smoothstep(0.025, 0.05, vCmpPos.y)) * (1.0 - smoothstep(cKeepOpt.w * 0.5, cKeepOpt.w, lum0)));
  // Sombre partout (truffe, yeux peints) au-dessous d'une luminance.
  if (cKeepOpt.x > 0.0) keep = max(keep, vCmpPart.z * (1.0 - smoothstep(cKeepOpt.x * 0.6, cKeepOpt.x, lum0)));
  for (int i = 0; i < int(cKeepN.x); i++) {
    vec4 s = cKeepS[i];
    if (s.w > 0.0) {
      float inS = 1.0 - smoothstep(s.w * 0.65, s.w, distance(vCmpPos, s.xyz));
      // (truffe : texels sombres et peu saturés ; le poil feu autour du nez du jack, sombre lui aussi, faisait un
      // anneau orange sur les robes noires ou grises)
      keep = max(keep, inS * (1.0 - smoothstep(cKeepL[i] * 0.5, cKeepL[i], lum0)) * (1.0 - smoothstep(0.3, 0.5, hsv.y)));
    }
  }
  // Langue, lèvres et gencives roses (dans la tête seulement).
  if (cKeepOpt.y > 0.0) {
    float dh = abs(fract(hsv.x - 0.985 + 0.5) - 0.5);
    keep = max(keep, vCmpPart.z * (1.0 - smoothstep(0.04, 0.075, dh)) * smoothstep(0.28, 0.42, hsv.y) * smoothstep(0.18, 0.3, hsv.z));
  }
  float eyeK = 0.0;
  #ifdef USE_MAP
  for (int i = 0; i < int(cKeepN.y); i++) {
    vec4 r = cKeepUv[i];
    if (r.z > r.x && vMapUv.x >= r.x && vMapUv.x <= r.z && vMapUv.y >= r.y && vMapUv.y <= r.w) {
      keep = 1.0;
      if (i == 0) eyeK = 1.0; // (le premier rectangle : les yeux)
    }
  }
  #endif
  float detail = 1.0;
  if (cTexMode > 1.5) {
    // grain de la texture sans ses plaques (furDetail : rapport à la moyenne locale de la même couleur)
    #ifdef USE_MAP
    detail = exp((texture2D(cDetail, vMapUv).r * 1.35 - 0.9) * cMeans.z);
    #endif
  } else if (cTexMode > 0.5) {
    float ll = log(max(lum0, 1e-3));
    float w = smoothstep(cMeans.x + 0.15 * (cMeans.y - cMeans.x), cMeans.x + 0.85 * (cMeans.y - cMeans.x), ll);
    float nl = ll - mix(cMeans.x, cMeans.y, w);
    detail = exp(clamp((nl - vCmpLow) * cMeans.z + vCmpLow * 0.12, -0.9, 0.45));
  }
  // Bord des marques en poils : la robe est lue un peu plus loin dans le sens du poil, une distance propre à chaque
  // touffe et à chaque poil — le noir passe par-dessus le blanc en mèches, au lieu d'une découpe au ciseau.
  // (deux sens de poil fixes — couché vers l'arrière sur le tronc, vers le bas sur les membres — dont les bruits se
  // fondent : tourner le sens lui-même d'un point à l'autre comprimait le bruit en pointillés à l'épaule et à la cuisse)
  // (couches de brins : un seul sens, le plus proche — dessinées plusieurs fois l'une sur l'autre, elles comptent)
  // (oreilles : vers le bas aussi — couchées vers l'arrière, leurs mèches les rayaient en travers)
  float hairDown = max(vCmpPart.w, vCmpPart.x);
#ifdef DOG_SHELL
  float hairLeg = step(0.5, hairDown);
#else
  float hairLeg = smoothstep(0.4, 0.6, hairDown);
#endif
  float hairFw = length(fwidth(vCmpPos));
  vec4 hairN4 = vec4(0.0);
  if (hairLeg < 1.0) hairN4 += (1.0 - hairLeg) * cmpHairs(vCmpPos, HAIR_BODY, hairFw);
  if (hairLeg > 0.0) hairN4 += hairLeg * cmpHairs(vCmpPos, HAIR_LEG, hairFw);
  // (fondus à parts égales, deux bruits s'annulent à moitié : le contraste est rendu)
  hairN4 *= 1.0 + 1.6 * hairLeg * (1.0 - hairLeg);
  vec3 hairDir = normalize(mix(HAIR_BODY, HAIR_LEG, hairLeg));
  cmpHairDir = hairDir;
  float tuftN = hairN4.x;
  float hairN = hairN4.y;
  float hairReach = (cCurl.x + cCurl.z > 0.0 ? 0.0 : 1.0) * mix(0.022, 0.003, vCmpPart.z) * mix(0.12, 1.05, smoothstep(0.0004, 0.002, cReliefK.x));
  vec3 coat = cmpCoat(vCmpPos - hairDir * (tuftN * 1.3 + hairN) * hairReach, vCmpPart);
  float l = dot(coat, LUM);
  detail = mix(detail, sqrt(detail), smoothstep(0.3, 0.8, l));
  vec3 nc = min(coat * detail, vec3(1.0));
  nc *= mix(1.0, ${glslFloat(COAT_WET_ALBEDO)}, cWet);
  // (creux entre les mèches peintes : un peu d'ombre, la robe recolorée garde le volume du poil)
  #ifdef USE_MAP
  if (cReliefK.y > 0.0) nc *= mix(1.0, texture2D(cRelief, vMapUv).g, cReliefK.y);
  #endif
  // (effacé de loin, comme le relief : sinon des pixels qui scintillent)
  float fwC = length(fwidth(vCmpPos));
  // Mèches de la robe : des touffes couchées le long du corps (et du membre), les unes un peu plus claires, les autres
  // plus sombres ; d'autant plus marquées que le poil est long (cReliefK.x). Une teinte unie faisait une peluche.
  // (robes et plages blanches : deux fois moins de contraste, les mèches y faisaient des traînées grises, un poil sale)
  float whiteK = 1.0 - 0.55 * smoothstep(0.5, 0.75, l);
#ifndef DOG_SHELL
  if (cReliefK.x > 0.0 && cCurl.x + cCurl.z < 0.2 && cCurl.y < 0.9) {
    float longK = mix(0.5, 1.0, smoothstep(0.0005, 0.0022, cReliefK.x)) * (1.0 - vCmpPart.y * 0.4) * mix(1.0, 0.7, vCmpPart.z) * (1.0 - 0.65 * vCmpPart.x);
    // (couchées dans le sens du poil, dix fois plus longues que larges : du poil peigné, pas des bosses)
    float lock = hairN4.z * 0.5 + tuftN * 0.3 + 0.5;
    float sheet = hairN4.w;
    float strand = hairN;
    // (de loin ou en petite définition — soins sur téléphone —, les poils se fondent : les mèches portent seules la matière)
    float far = smoothstep(0.08, 0.28, fwC * 95.0);
    nc *= 1.0 + longK * whiteK * ((0.62 + 0.06 * far) * (lock - 0.5) + 0.55 * strand + (0.24 + 0.12 * far) * sheet);
    cmpStrand = clamp((lock - 0.5) * 1.1 + strand * 0.8, -0.6, 0.6);
    // (face : poil court et serré, presque sans relief — il y faisait une peau d'orange)
    cmpStrandH = longK * mix(0.0016, 0.0003, vCmpPart.z) * (1.0 - smoothstep(0.08, 0.28, fwC * 95.0));
  }
#else
  // (brins des couches : les mêmes touffes, en clair et en foncé — sinon la fourrure lissait la robe dessous)
  nc *= 1.0 + 0.9 * whiteK * tuftN * (1.0 - max(cCurl.x, cCurl.z)) * (1.0 - 0.5 * vCmpPart.z) * (1.0 - 0.7 * vCmpPart.x);
#endif
  // (frisure : un relief doux, presque pas de gris dans la couleur — elle faisait du crépi sale sur le caniche blanc)
  if (cCurl.x > 0.0) nc *= mix(1.0, 0.88 + 0.16 * smoothstep(0.25, 0.75, cmpCurlH(vCmpPos)), cCurl.x * (1.0 - smoothstep(0.25, 0.9, fwC * 80.0)));
  // (soyeux : les mèches sur le corps, pas sur la face au poil court, où elles faisaient des stries)
  if (cCurl.y > 0.0) nc *= mix(1.0, 0.82 + 0.26 * cmpSilkH(vCmpPos), cCurl.y * cCurl.y * (1.0 - smoothstep(0.25, 0.9, fwC * 170.0)) * (1.0 - 0.8 * vCmpPart.z));
  // (bouclettes serrées : le dessus de chaque boucle éclairé, les creux entre elles plus sombres ; de loin, des touffes
  // de boucles de 2 à 3 cm restent lisibles — la robe se lit laineuse, pas lisse)
  if (cCurl.z > 0.0) {
    // (coupé au salon — tronc raccourci — : boucles égalisées, robe plus unie sur le corps ; pattes et tête gardent
    // leurs boucles)
    float trim = clamp(-cCut.x / 0.02, 0.0, 1.0) * (1.0 - vCmpPart.w) * (1.0 - vCmpPart.z) * (1.0 - vCmpPart.y);
    float ringK = cCurl.z * (1.0 - 0.8 * trim);
    // (creux entre les mèches un peu plus sombres, sans trou noir au centre des boucles ; grain de la laine)
    nc *= mix(1.0, mix(0.74, 1.05, smoothstep(0.05, 0.8, cmpCurlZ)) * (1.0 + (cmpNoise(CMP_ROT * vCmpPos * 260.0) - 0.5) * 0.14 * (1.0 - smoothstep(0.25, 0.6, fwC * 260.0))), ringK * cmpCurlFade);
    float tuft = cmpNoise(CMP_ROT * vCmpPos * 34.0) * 0.65 + cmpNoise(CMP_ROT * vCmpPos * 71.0 + 3.0) * 0.35;
    nc *= mix(1.0, 0.86 + 0.24 * tuft, ringK * (1.0 - smoothstep(0.3, 0.9, fwC * 34.0)));
  }
  if (cWrinkle > 0.0) nc *= mix(1.0, 0.8 + 0.2 * cmpWrinkleH(vCmpPos, vCmpPart), cWrinkle * (1.0 - smoothstep(0.3, 1.0, fwC * 160.0)));
  // Lèvres et gencives (jack) : brun-noir comme chez le vrai chien, pas rouge vif (« rouge à lèvres »).
  if (cKeepOpt.z > 0.0 && cKeepOpt.y > 0.0) {
    float dh2 = abs(fract(hsv.x - 0.985 + 0.5) - 0.5);
    // (seulement le long de la fente de la gueule, devant les yeux : les plaques brun-roux de la tête du jack ont la
    // même teinte et faisaient des taches sales sur le front et autour des yeux)
    float yM = cEye.y - 0.066 + (vCmpPos.z - cHead.w + 0.041) * 0.25;
    float mouthZone = (1.0 - smoothstep(0.016, 0.026, abs(vCmpPos.y - yM))) * smoothstep(cEye.z, cEye.z + 0.025, vCmpPos.z);
    float lip = vCmpPart.z * mouthZone * (1.0 - smoothstep(0.05, 0.09, dh2)) * smoothstep(0.25, 0.4, hsv.y) * smoothstep(0.12, 0.25, hsv.z) * (1.0 - vCmpTongue);
    keep = keep * (1.0 - lip);
    nc = mix(nc, vec3(0.035, 0.026, 0.022), lip);
    // (dessous de la lèvre du haut, dessus de celle du bas — tournés vers le bas ou le haut au repos, le long de la fente
    // de la gueule : cachés gueule fermée, ils se voient gueule ouverte. La texture y est celle du poil, blanc verdi par
    // le ciel chez le jack russell et le cavalier : gencive brun rose sombre, plus sombre au fond — poil clair seulement,
    // — robe calculée claire —, les lèvres noires du carlin le sont déjà)
    // (normale de repos de la face — celle des sommets, partagés avec le dehors de la lèvre au bord, en est moyennée ;
    // tournée vers le haut ou vers le bas, dans la bande de la fente, pas plus haut — sous la truffe, une étoile rose)
    vec3 nR = normalize(cross(dFdx(vCmpPos), dFdy(vCmpPos)));
    float dy = vCmpPos.y - yM;
    float gum = vCmpPart.z * smoothstep(cEye.z + 0.005, cEye.z + 0.025, vCmpPos.z)
      * smoothstep(-0.012, -0.006, dy) * (1.0 - smoothstep(-0.002, 0.004, dy)) * smoothstep(0.3, 0.65, abs(nR.y)) * (1.0 - vCmpTongue)
      * smoothstep(0.12, 0.3, dot(nc, LUM));
    keep = keep * (1.0 - gum);
    nc = mix(nc, vec3(0.09, 0.045, 0.043) * (0.6 + 0.4 * smoothstep(cEye.z + 0.01, cHead.w, vCmpPos.z)), gum);
  }
  // Langue (poids de ses os) : rose là où la texture ne l'est pas (son bout pâle).
  // (jack, lèvres brun-noir — cKeepOpt.z — : la texture n'est pas gardée sur sa langue modelée, posée sur un texel rouge
  // sombre du creux de la gueule : elle prenait la couleur des lèvres ou du masque sombre du carlin)
  float tng = smoothstep(0.3, 0.7, vCmpTongue);
  nc = mix(nc, vec3(0.6, 0.16, 0.19) * (0.85 + 0.3 * smoothstep(0.1, 0.5, lum0)), tng);
  diffuseColor.rgb = mix(nc, c0, clamp(keep, 0.0, 1.0) * (1.0 - tng * step(0.5, cKeepOpt.z)));
  // Doigts et griffes peints (pieds lisses du jack) : sillons ombrés, griffes corne sombre.
  if (cFeetK > 0.0) {
    vec2 toe = cmpToes(vCmpPos);
    diffuseColor.rgb *= 1.0 - 0.32 * toe.x;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.038, 0.035), toe.y);
    cmpToeK = toe.y;
  }
  // Truffe peinte (lagotto) : dans la barbe poussée autour d'elle, la truffe de la texture, prise au seuil de luminance
  // sur des texels flous, faisait une tache grise étalée sans contour, et la lèvre sombre une bavure dessous. Une
  // truffe brune au bord net (adouci d'un pixel), deux narines plus sombres en avant.
#ifndef DOG_SHELL
  if (cNose.w > 0.0) {
    vec4 nz = cmpNose(vCmpPos);
    // (grain effacé de loin : moins d'un pixel par pavé, il scintille)
    float gk = 1.0 - smoothstep(0.3, 0.8, length(fwidth(vCmpPos)) * 900.0);
    // (dessus de la truffe un peu plus clair et mat, narines presque noires)
    vec3 nc2 = cNoseC * (0.9 + 0.22 * smoothstep(0.0, cNose.w, vCmpPos.y - cNose.y)) * (1.0 - 0.75 * nz.y);
    nc2 *= mix(1.0, 0.82 + 0.3 * nz.z, gk);
    diffuseColor.rgb = mix(diffuseColor.rgb, nc2, nz.x);
    cmpNoseK = nz.x * (1.0 - nz.y);
  }
#endif
  // Lèvres : trait de peau noire le long de la gueule fermée.
  // (bord des paupières : au plus près du globe — étiré jusqu'au sommet voisin, il faisait des pointes noires sous l'œil)
  float lidK = 1.0 - smoothstep(0.03, 0.045, distance(vec3(abs(vCmpPos.x - cMisc.x), vCmpPos.yz), cEye.xyz));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.017, 0.016), 0.88 * smoothstep(mix(0.3, 0.62, lidK), mix(0.65, 0.9, lidK), vCmpLip) * (1.0 - tng));
  // Creux des oreilles dressées modelées (lèvre négative, dogReal.js erectEars) : peau rose brun, ombrée au fond.
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.36, 0.17, 0.14), diffuseColor.rgb, 0.35) * (1.0 + 0.45 * vCmpLip), 0.85 * smoothstep(0.05, 0.6, -vCmpLip));
  // Bord des paupières : peau noire, un trait autour de l'œil — le regard se lit, sur une robe claire comme sur une noire.
  {
    float sideL = sign(vCmpPos.x - cMisc.x);
    float dl = distance(vCmpPos, vec3(cMisc.x + sideL * cEye.x, cEye.y, cEye.z + 0.006));
    float lid = vCmpPart.z * (1.0 - vCmpPart.x) * (1.0 - smoothstep(0.0175, 0.0225, dl)) * cRole;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.013, 0.012), lid * 0.96);
  }
  // Robe de loin (farCoat.js) : poil seul ; poussière des pieds au poignet ; dessous et dessus du tronc.
#ifndef DOG_SHELL
  {
    float skinK = max(max(clamp(keep, 0.0, 1.0), cmpNoseK), max(smoothstep(0.2, 0.6, abs(vCmpLip)), tng));
    float trunk = (1.0 - vCmpPart.z) * (1.0 - vCmpPart.y);
    float hl = (vCmpPos.y - cLand.z) / max(0.02, cLand.w - cLand.z);
    fcRead(vCmpPos, hairDir);
    fcBody = vec4((1.0 - skinK) * (1.0 - cWorn) * (1.0 - 0.45 * vCmpPart.z), vCmpPart.w * (1.0 - smoothstep(0.02, 0.16, vCmpPos.y)),
      (1.0 - smoothstep(0.0, 0.5, hl)) * trunk, smoothstep(0.6, 1.0, hl) * trunk);
    fcEdge = (1.0 - vCmpPart.x) * (1.0 - smoothstep(0.2, 0.6, vCmpPart.z));
    fcKnee(diffuseColor.rgb);
    fcPaint(diffuseColor.rgb);
    // (poil doré ou roux : une mèche à l'ombre est plus rousse, pas plus grise — des plages olive salissaient le golden)
    float gold = fcFar * fcBody.x * (1.0 - min(coat.b, coat.g) / max(coat.r, 0.02)) * smoothstep(0.1, 0.25, l);
    diffuseColor.rgb *= 1.0 + gold * (1.0 - clamp(detail, 0.35, 1.0)) * vec3(0.95, 0.33, -0.15);
  }
#endif
  // (robe sombre en mèches : un peu relevée, peau et mèches ensemble — sinon une ombre chinoise)
  diffuseColor.rgb += cWorn * cSheen * vec3(0.013, 0.012, 0.0115) * (1.0 - cmpNoseK);
  // L'œil du shiba, peint dans la peau (dogEyes.js).
  if (eyeK > 0.5) {
    float side = sign(vCmpPos.x - cMisc.x);
    diffuseColor.rgb = cmpEyePaint(normalize(vCmpPos - vec3(cMisc.x + side * cEye.x, cEye.y, cEye.z)), side, side > 0.0 ? cIris : cIrisR, cmpEyeTh);
    cmpEyeK = 1.0;
  }
}`;

// Relief du poil frisé ou soyeux : la normale penche selon la pente de la hauteur (comme une bumpMap), effacé de loin
// (moins d'un pixel par bouclette : scintillement).
const CURL_F = /* glsl */ `
if (cOn > 0.5 && cRole > 0.5 && (cCurl.x > 0.0 || cCurl.y > 0.0 || cCurl.z > 0.0 || cWrinkle > 0.0)) {
  float fade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(vCmpPos)) * 140.0);
  float hh = (cCurl.x * 0.004 * cmpCurlH(vCmpPos) + cCurl.y * 0.0015 * cmpSilkH(vCmpPos) * (1.0 - 0.8 * vCmpPart.z)) * fade
    + cWrinkle * 0.0022 * cmpWrinkleH(vCmpPos, vCmpPart) * (1.0 - smoothstep(0.3, 1.0, length(fwidth(vCmpPos)) * 160.0));
  vec2 dH = vec2(dFdx(hh), dFdy(hh));
  // (bouclettes serrées : leur pente calculée, projetée sur les pas d'écran de la position de repos)
  if (cCurl.z > 0.0) dH += cCurl.z * 0.0022 * cmpCurlBump * vec2(dot(cmpCurlG, dFdx(vCmpPos)), dot(cmpCurlG, dFdy(vCmpPos)));
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  normal = normalize(abs(det) * normal - grad);
}`;

// Relief des mèches peintes (carte cRelief) : la normale penche selon la pente de la hauteur lue en trois points
// (comme la bumpMap de three, sans tangentes) ; les mipmaps l'adoucissent de loin. Pas sur les yeux ni la truffe.
const RELIEF_F = /* glsl */ `
#ifndef DOG_SHELL
#ifdef USE_MAP
if (cOn > 0.5 && cRole > 0.5 && cReliefK.x > 0.0) {
  vec2 ruv = vMapUv;
  float rh0 = texture2D(cRelief, ruv).r;
  vec2 rdH = vec2(texture2D(cRelief, ruv + dFdx(ruv)).r - rh0, texture2D(cRelief, ruv + dFdy(ruv)).r - rh0);
  rdH *= cReliefK.x * mix(1.0, cReliefK.w, vCmpPart.z) * (1.0 - cmpEyeK) * (1.0 - 0.6 * cWet);
  // (oreille modelée : un tout petit bout de la carte étiré sur toute sa longueur, des vagues en travers)
  rdH *= 1.0 - 0.85 * vCmpPart.x;
  // (en petite définition, ce relief se lisait en cuir froissé)
  rdH *= 1.0 - 0.75 * smoothstep(0.0008, 0.003, length(fwidth(vCmpPos)));
  vec3 rsx = dFdx(-vViewPosition);
  vec3 rsy = dFdy(-vViewPosition);
  vec3 rr1 = cross(rsy, normal);
  vec3 rr2 = cross(normal, rsx);
  float rdet = dot(rsx, rr1);
  normal = normalize(abs(rdet) * normal - sign(rdet) * (rdH.x * rr1 + rdH.y * rr2));
}
#endif
// (grain de cuir de la truffe : pavés bombés, narines en creux)
if (cOn > 0.5 && cRole > 0.5 && cmpNoseK > 0.0) {
  vec4 nz = cmpNose(vCmpPos);
  float gk = 1.0 - smoothstep(0.3, 0.8, length(fwidth(vCmpPos)) * 900.0);
  float nh = (nz.z * 0.0001 * gk - nz.y * 0.0015) * nz.x;
  vec2 ndH = vec2(dFdx(nh), dFdy(nh));
  vec3 nsx = dFdx(-vViewPosition);
  vec3 nsy = dFdy(-vViewPosition);
  vec3 nr1 = cross(nsy, normal);
  vec3 nr2 = cross(normal, nsx);
  float ndet = dot(nsx, nr1);
  normal = normalize(abs(ndet) * normal - sign(ndet) * (ndH.x * nr1 + ndH.y * nr2));
}
#endif`;

// Lisière claire des robes sombres (lumière rasante sur le poil lustré : le modelé de la tête et du corps se lit) et
// reflet de l'œil toujours visible.
const SHEEN_F = /* glsl */ `
if (cOn > 0.5 && cRole > 0.5) {
  float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
  // (cWorn : le chien porte des mèches, qui ont leur propre lumière — grise entre elles, la peau les découpait en noir)
  totalEmissiveRadiance += cSheen * vec3(0.058, 0.055, 0.053) * fr * (1.0 - cmpEyeK) * (1.0 - cWorn);
  ${eyeGlowF('cmpEyeK')}
}`;

// Œil du jack (globe à part) : peint comme celui du shiba.
const EYE_KEEP_F = /* glsl */ `
float side = sign(vEyeP.x - cMisc.x);
float cmpEyeTh;
diffuseColor.rgb = cmpEyePaint(normalize(vEyeP - vec3(cMisc.x + side * cEye.x, cEye.y, cEye.z)), side, side > 0.0 ? cIris : cIrisR, cmpEyeTh);`;

// Rugosité qui suit les mèches : le dessus des mèches luit un peu plus que les creux (le poil n'est pas une surface
// unie), au-dessus du plancher du poil sec.
const RELIEF_ROUGH_F = /* glsl */ `
#ifdef USE_MAP
if (cReliefK.z > 0.0) roughnessFactor += (0.5 - texture2D(cRelief, vMapUv).r) * cReliefK.z;
#endif`;

/** Ourlet de la silhouette face à un soleil bas. */
const BACK_RIM = 0.4;

const _v = new THREE.Vector3();

/**
 * Grain du poil peint dans la texture, sans les taches de la robe d'origine (une fois par modèle, au chargement).
 * La luminance (log) est rapportée à la moyenne de sa « classe » (poil sombre ou clair : k-moyennes à une
 * dimension) ; ce qui reste de grandes variations est mesuré sur la surface même du chien (valeur par sommet,
 * lissée de proche en proche sur le maillage, sommets soudés par position) et retiré par le shader.
 * img : image de la texture ; uv, rest : Float32Array ; index : Uint32Array. Renvoie { low, lo, hi } ou null.
 */
export function furLow(img, uv, rest, index, count, opts = {}) {
  const low = new Float32Array(count);
  if (!img || typeof document === 'undefined') return { low, lo: -3, hi: -1, none: true };
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  try {
    ctx.drawImage(img, 0, 0, S, S);
  } catch {
    return { low, lo: -3, hi: -1, none: true };
  }
  const px = ctx.getImageData(0, 0, S, S).data;
  const c = new THREE.Color();
  const ll = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = uv[i * 2];
    const v = uv[i * 2 + 1];
    const x = Math.min(S - 1, Math.max(0, Math.floor((u - Math.floor(u)) * S)));
    const y = Math.min(S - 1, Math.max(0, Math.floor((v - Math.floor(v)) * S))); // (flipY = false dans glTF)
    const o = (y * S + x) * 4;
    c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
    ll[i] = Math.log(Math.max(1e-3, c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722));
  }
  const vals = Array.from(ll).sort((a, b) => a - b);
  let lo = vals[Math.floor(count * 0.2)];
  let hi = vals[Math.floor(count * 0.8)];
  for (let it = 0; it < 12; it++) {
    let s0 = 0;
    let n0 = 0;
    let s1 = 0;
    let n1 = 0;
    const mid = (lo + hi) / 2;
    for (const x of vals) {
      if (x < mid) {
        s0 += x;
        n0++;
      } else {
        s1 += x;
        n1++;
      }
    }
    if (n0) lo = s0 / n0;
    if (n1) hi = s1 / n1;
  }
  if (opts.classes === false) lo = hi = vals[Math.floor(count / 2)];
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const key = new Map();
  const grp = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(rest[i * 3] * 1000)},${Math.round(rest[i * 3 + 1] * 1000)},${Math.round(rest[i * 3 + 2] * 1000)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = key.size;
      key.set(k, id);
    }
    grp[i] = id;
  }
  const G = key.size;
  const val = new Float32Array(G);
  const cnt = new Float32Array(G);
  for (let i = 0; i < count; i++) {
    const w = smooth(lo + 0.15 * (hi - lo), lo + 0.85 * (hi - lo), ll[i]);
    val[grp[i]] += ll[i] - (lo + (hi - lo) * w);
    cnt[grp[i]]++;
  }
  for (let k = 0; k < G; k++) val[k] /= cnt[k] || 1;
  const tri = index.length / 3;
  const sum = new Float32Array(G);
  const deg = new Float32Array(G);
  for (let it = 0; it < (opts.iterations ?? 40); it++) {
    sum.fill(0);
    deg.fill(0);
    for (let t = 0; t < tri; t++) {
      for (let e = 0; e < 3; e++) {
        const a = grp[index[t * 3 + e]];
        const b = grp[index[t * 3 + ((e + 1) % 3)]];
        sum[a] += val[b];
        deg[a]++;
        sum[b] += val[a];
        deg[b]++;
      }
    }
    for (let k = 0; k < G; k++) if (deg[k]) val[k] = 0.5 * val[k] + 0.5 * (sum[k] / deg[k]);
  }
  for (let i = 0; i < count; i++) low[i] = val[grp[i]];
  return { low, lo, hi };
}

/** Demi-largeur du bord entre deux plaques de la texture (texels d'une image de 512). */
const BORDER_R = 4;

/**
 * Grain du poil d'une texture peinte à grandes plaques (jack russell : blanc et feu), sans ses plaques : chaque texel
 * est rapporté à la moyenne locale de SA couleur (feu ou blanc, séparés par la saturation : moyennes floues masquées,
 * rayon radius texels). Rapportée à une moyenne commune, ou à une moyenne par sommet interpolée, la limite des plaques
 * d'origine restait visible sur les robes unies (contours dentelés, clairs et foncés). Renvoie une texture (rouge :
 * log du rapport, de -0,9 à 0,45, sur 0 à 1) ou null.
 */
export function furDetail(img, radius = 10) {
  if (!img || typeof document === 'undefined') return null;
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  try {
    ctx.drawImage(img, 0, 0, S, S);
  } catch {
    return null;
  }
  const px = ctx.getImageData(0, 0, S, S).data;
  const N = S * S;
  const L = new Float32Array(N);
  const Mt = new Float32Array(N); // feu (saturé)
  const Mv = new Float32Array(N); // texel utile (pas le fond noir)
  const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < N; i++) {
    const r = px[i * 4] / 255;
    const g = px[i * 4 + 1] / 255;
    const b = px[i * 4 + 2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx > 1e-3 ? (mx - mn) / mx : 0;
    // (luminance linéaire)
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    L[i] = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    Mt[i] = sm(0.2, 0.34, sat);
    Mv[i] = L[i] > 0.01 ? 1 : 0;
  }
  // moyennes floues (boîte séparable) de l·m, m, l·(1-m), (1-m), pour les texels utiles
  const blur = (src, R = radius) => {
    const tmp = new Float32Array(N);
    const out = new Float32Array(N);
    for (let y = 0; y < S; y++) {
      let acc = 0;
      for (let x = -R; x <= R; x++) acc += src[y * S + Math.min(S - 1, Math.max(0, x))];
      for (let x = 0; x < S; x++) {
        tmp[y * S + x] = acc;
        acc += src[y * S + Math.min(S - 1, x + R + 1)] - src[y * S + Math.max(0, x - R)];
      }
    }
    for (let x = 0; x < S; x++) {
      let acc = 0;
      for (let y = -R; y <= R; y++) acc += tmp[Math.min(S - 1, Math.max(0, y)) * S + x];
      for (let y = 0; y < S; y++) {
        out[y * S + x] = acc;
        acc += tmp[Math.min(S - 1, y + R + 1) * S + x] - tmp[Math.max(0, y - R) * S + x];
      }
    }
    return out;
  };
  const a1 = new Float32Array(N);
  const a2 = new Float32Array(N);
  const a3 = new Float32Array(N);
  const a4 = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    a1[i] = L[i] * Mt[i] * Mv[i];
    a2[i] = Mt[i] * Mv[i];
    a3[i] = L[i] * (1 - Mt[i]) * Mv[i];
    a4[i] = (1 - Mt[i]) * Mv[i];
  }
  const b1 = blur(a1);
  const b2 = blur(a2);
  const b3 = blur(a3);
  const b4 = blur(a4);
  // (bord entre deux plaques : ses texels de passage ne sont d'aucune des deux couleurs, et le rapport à leur moyenne y
  // traçait un liseré clair en relief, comme une couture sur l'épaule et la cuisse — pas de grain là)
  const share = blur(Mt, BORDER_R);
  const full = (2 * BORDER_R + 1) ** 2;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const border = share[i] / full;
    const inside = 1 - sm(0.12, 0.5, 4 * border * (1 - border));
    const mt = b2[i] > 1e-3 ? b1[i] / b2[i] : 0;
    const mw = b4[i] > 1e-3 ? b3[i] / b4[i] : 0;
    const m = Mt[i];
    const mean = m * (mt || mw) + (1 - m) * (mw || mt);
    const d = mean > 1e-4 && Mv[i] ? inside * Math.log(Math.max(1e-4, L[i]) / mean) : 0;
    const v = Math.round(((Math.min(0.45, Math.max(-0.9, d)) + 0.9) / 1.35) * 255);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.flipY = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  return tex;
}

/**
 * Matériau du pelage d'un chien : MeshStandardMaterial du modèle, recoloré par le shader. shared : uniformes du
 * chien (makeCoatUniforms) et du modèle (makeLandUniforms) ; opts : { role 'fur' | 'keep', means ({ lo, hi } ou
 * null), contrast (grain gardé), keep (réglages du modèle : spheres, uv, pads, pink, dark) }.
 * Les uniformes sont dans la fermeture (pas sur le matériau) : un clone (lustrage du concours de beauté) les garde.
 */
export function coatMaterial(src, shared, opts) {
  const keep = opts.keep ?? {};
  const spheres = [...(keep.spheres ?? [])];
  while (spheres.length < MAX_KEEP) spheres.push({ s: new THREE.Vector4(0, 0, 0, 0), l: 0 });
  const uvs = (keep.uv ?? []).map((r) => new THREE.Vector4(...r));
  while (uvs.length < MAX_UV) uvs.push(new THREE.Vector4(0, 0, 0, 0));
  const own = {
    cNoise: { value: noiseTexture() },
    cRole: { value: opts.role === 'keep' ? 0 : 1 },
    cTexMode: { value: opts.detail ? 2 : opts.means ? 1 : 0 },
    cDetail: { value: opts.detail ?? null },
    cMeans: { value: new THREE.Vector3(opts.means?.lo ?? -3, opts.means?.hi ?? -1, opts.contrast ?? 1) },
    cKeepS: { value: spheres.slice(0, MAX_KEEP).map((x) => x.s) },
    cKeepL: { value: spheres.slice(0, MAX_KEEP).map((x) => x.l) },
    cKeepUv: { value: uvs.slice(0, MAX_UV) },
    cKeepN: { value: new THREE.Vector2(Math.min(MAX_KEEP, keep.spheres?.length ?? 0), Math.min(MAX_UV, keep.uv?.length ?? 0)) },
    cKeepOpt: { value: new THREE.Vector4(keep.dark ?? 0, keep.pink ? 1 : 0, keep.darkLips ? 1 : 0, keep.pads ?? 0) },
  };
  const uniforms = { ...shared, ...own };
  const mat = new THREE.MeshStandardMaterial({
    map: src?.map ?? null,
    roughness: opts.role === 'keep' ? 0.15 : 0.82,
    metalness: 0,
    name: opts.role === 'keep' ? 'dog_eye' : 'dog_coat',
  });
  if (opts.role === 'keep') {
    // (yeux du jack, maillage à part)
    mat.onBeforeCompile = (sh) => {
      for (const name of ['cIris', 'cIrisR', 'cEye', 'cMisc']) sh.uniforms[name] = uniforms[name];
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 cmpRest;\nvarying vec3 vEyeP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeP = cmpRest;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 cIris;\nuniform vec4 cIrisR;\nuniform vec4 cEye;\nuniform vec4 cMisc;\nvarying vec3 vEyeP;\n${EYE_PAINT_F}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${EYE_KEEP_F}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${eyeNormalF('cmpEyeTh')}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${eyeGlowF('1.0')}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${EYE_WET_F}`);
    };
    mat.customProgramCacheKey = () => 'dog-eye-v7';
    return mat;
  }
  withFringe(mat);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${REST_V}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${PUSH_V}`);
    addBelly(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_F}\n${DARK_FUR_F}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR_F}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${CURL_F}\n${RELIEF_F}\n#ifndef DOG_SHELL\n${HAIR_LIGHT_F}\nif (cmpEyeK > 0.5) ${eyeNormalF('cmpEyeTh').trim()}\n#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${HAIR_SPECULAR_F}\nmaterial.specularColor *= 1.0 - 0.6 * cmpNoseK;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${RELIEF_ROUGH_F}\nroughnessFactor = mix(max(roughnessFactor, ${glslFloat(COAT_ROUGH_DRY)}), ${glslFloat(COAT_ROUGH_WET)}, cWet);\nroughnessFactor = mix(roughnessFactor, 0.1, cmpEyeK);\nroughnessFactor = mix(roughnessFactor, ${glslFloat(NOSE_ROUGH)}, cmpNoseK);\nroughnessFactor = mix(roughnessFactor, ${glslFloat(NOSE_ROUGH)}, cmpToeK);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${SHEEN_F}`)
      // (œil mouillé et truffe humide)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR_GLOSS_F}\n#ifndef DOG_SHELL\nif (cmpEyeK > 0.5) ${EYE_WET_F.trim()}\nelse if (cmpNoseK > 0.0) {\nreflectedLight.indirectSpecular *= 1.0 - 0.55 * cmpNoseK;\n${eyeShineF('0.07 * cmpNoseK').trim()}\n}\n#endif`);
    addBackLight(sh, { ear: '0.6 * smoothstep(0.3, 0.9, vCmpPart.x) * cmpHairK', rim: `${BACK_RIM.toFixed(2)} * cmpHairK * (1.0 - cWorn)` });
    addFarCoat(sh, { species: uniforms.cCurl.value.x > 0.3 ? 'curly' : 'dog', puff: '(1.0 - cmpPart.z) * (1.0 - cmpPart.x) * (1.0 - 0.7 * cmpPart.w)' });
    hideFlatLocks(sh);
    sh.fragmentShader = trimCoat(sh.fragmentShader, uniforms);
  };
  mat.customProgramCacheKey = () => `dog-coat-v45|${coatFeatures(uniforms)}`;
  // (grain de la texture gardé : z, réglé par dogReal.js quand le chien porte des mèches)
  mat.grain = own.cMeans.value;
  return mat;
}
