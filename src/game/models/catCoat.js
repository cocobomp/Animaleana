// Robe des chats réalistes (catReal.js) : retouche du shader du pelage, comme les chiens (dogCoat.js) et la page
// « Chats et lapins » (src/compare/petRecolor.js).
//
// Le poil peint du modèle d'origine (chat tigré gris de Claire) est ramené à un gris neutre qui
// garde son grain (poils, reflets) mais pas ses rayures : la luminance de chaque texel est rapportée à la moyenne de sa
// « classe » (poil sombre ou clair, mesurées sur la texture au chargement), moins sa moyenne locale sur la surface
// (attribut cmpLow, voir petReal.furLow). La robe du jeu est ensuite peinte selon l'endroit du corps : position du
// sommet au repos dans le repère du modèle d'ORIGINE (attribut cmpRest : les rayures ont la même place quelle que soit
// la race) et appartenance aux oreilles, à la queue, à la tête, aux pattes (cmpPart, tirée des poids du squelette).
// Elle reste donc collée à la peau quand le chat bouge. Truffe, intérieur des oreilles et yeux gardent la texture.
//
// Motifs (src/sim/catBreeds.js, CAT_PATTERNS) : uni, tigré (mackerel : rayures, colliers, « M » du front), marbré
// (classic : cocarde sur les flancs, papillon des épaules, trois raies du dos), tacheté (rosettes du bengal), tiqueté
// (abyssin), colourpoint (masque mesuré depuis le bout du nez, oreilles, pattes, queue ; pâles chez le chaton),
// tricolore (calico), écaille de tortue, bicolore (smoking) ; taches blanches (CAT_WHITE) : gants, mitted, bicolore,
// plastron, van. Peau nue et plissée (sphynx), poil frisé (devon rex), poil dense en peluche (british).
//
// Le même shader pousse la peau le long de la normale : embonpoint, respiration, queue gonflée de peur, coupe du salon.

import * as THREE from 'three';
import { catTraits } from '../../sim/catBreeds.js';
import { catTrim } from './coatFeatures.js';
import { DARK_FUR_F, darkGlossF } from './darkFur.js';
import { earGlowF, furSheenF } from './furLight.js';
import { eyeShineF } from './eyeShine.js';
import { addFarCoat, withFringe } from './farCoat.js';
import { furShellMaterial } from './furShells.js';
import { addBelly, bellyUniforms } from './roundBelly.js';

// Demi-largeur de la pupille peinte du chaton (rad, vue du centre du globe ; elle est 1,35 fois plus haute).
const KITTEN_PUPIL = 0.42;
// Truffe (sphère de la truffe, en rayons) : masque plein jusqu'à [0], nul à [1] ; rose de la texture oublié jusqu'à [2].
const NOSE_MASK = ['0.45', '0.85', '1.3'];
// Adulte : iris et pupille dessinés par le shader aussi (la texture de Claire : un iris jaune uni cerclé de noir, une
// fente noire — un regard dur, de face comme de près). Pupille ovale assez ouverte (un chat détendu, à l'ombre), iris
// jusqu'au bord de l'œil ouvert.
const ADULT_IRIS = 1.12;
const ADULT_PUPIL = 0.5;
const ADULT_PUPIL_TALL = 1.28;
const KITTEN_PUPIL_TALL = 1.35;
// Reflets de l'œil : une fenêtre vive, peu de ciel (à pleine force, un voile gris bleu sur la pupille : un œil malade).
const EYE_SHINE = '(0.2 + 0.7 * smoothstep(0.93, 0.98, dot(reflect(-normalize(vViewPosition), normal), normalize(vec3(-0.36, 0.4, 0.84)))))';
const EYE_SKY = 0.12;
const KITTEN_BLUE = 0.3;
// Lumière qui traverse l'oreille (GLSL) : moins sous un poil foncé ; pleine, à contre-jour, des oreilles saumon fluo.
const EAR_GLOW = 'cRole * (0.08 + 0.34 * sqrt(clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.0, 1.0)))';
// Axe du regard au repos (x vers l'extérieur, y en haut, z devant) : les yeux du chat divergent un peu.
// (adulte : vers le milieu de l'ouverture des paupières, un peu au-dessus du centre du globe)
const ADULT_GAZE = [0.2, 0.17, 0.965];

const MAX_KEEP = 4;

export const CAT_PATTERN_ID = { solid: 0, tabby: 1, classic: 2, rosettes: 3, ticked: 4, points: 5, tricolor: 6, tortie: 7, bicolor: 8 };
export const CAT_WHITE_ID = { none: 0, gloves: 1, mitted: 2, bicolor: 3, chest: 4, van: 5, tuxedo: 6 };

const hexLum = (c) => {
  const r = ((c >> 16) & 255) / 255;
  const g = ((c >> 8) & 255) / 255;
  const b = (c & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * Robe d'un chat d'après son look (coat, secondary, third, pattern, white, eye, eye2) et sa race : couleurs, motif,
 * blanc, yeux, truffe, poil (peau nue, frisé, peluche). kitten : points pâles et masque plus petit (le colourpoint
 * fonce avec l'âge). Pure (testée en node).
 */
export function catCoatPlan(look = {}, breed = null, kitten = false) {
  const tr = catTraits(look, breed);
  const coat = look.coat ?? 0x8b8780;
  const sec = look.secondary ?? coat;
  const third = look.third ?? 0x231e1b;
  let pattern = tr.pattern;
  let white = tr.white ?? (pattern === 'bicolor' ? 'tuxedo' : 'none');
  let whiteC = 0xf4f1ea;
  // Bicolore : la seconde couleur est le blanc (« Smoking » : noir et blanc ; sphynx pie : peau rose).
  if (pattern === 'bicolor') whiteC = sec;
  // (une robe « tigrée » dont les deux couleurs sont égales n'a pas de rayures)
  if ((pattern === 'tabby' || pattern === 'classic' || pattern === 'ticked' || pattern === 'rosettes') && coat === sec) pattern = 'solid';
  const hairless = tr.hair === 'hairless' ? 1 : 0;
  const P = {
    pattern, white, base: coat, sec, third, whiteC,
    eye: tr.eye, eye2: tr.eye2,
    // (chaton : masque à peine plus petit, points aussi marqués ; plus pâles, les chatons siamois, sacré de Birmanie et
    // ragdoll se ressemblaient tous)
    points: pattern === 'points' ? 1 : 0,
    maskScale: kitten ? 0.92 : 1,
    // (chaton devon rex : vagues plus douces — à pleine force, des bandes sombres sur les joues et le cou, un corps en
    // carton ondulé)
    hairless, curly: tr.hair === 'curly' ? (kitten ? 0.45 : 1) : 0, plush: tr.hair === 'plush' ? 1 : 0, wrinkles: hairless,
    dark: hexLum(coat) < 0.06 && pattern !== 'tricolor',
    seed: ((look.seed ?? 7) % 997) * 0.731,
  };
  // Truffe (nez) : rose pour les robes claires et blanches, foncée pour les noires, bleu-gris pour les bleues ;
  // colourpoint : couleur des points.
  const lumC = hexLum(pattern === 'tricolor' ? sec : coat);
  P.nose = pattern === 'points' ? sec : hairless ? 0xd99a92 : lumC < 0.08 ? 0x2a2220 : lumC > 0.6 ? 0xe3a2a0
    : (coat & 255) > ((coat >> 16) & 255) ? 0x585b63 : 0x9c6054;
  return P;
}

/** Uniformes de la robe (un jeu par chat). */
export function makeCatCoatUniforms() {
  return {
    cOn: { value: 1 },
    cPat: { value: 0 },
    cWhiteT: { value: 0 },
    cBase: { value: new THREE.Color() },
    cSec: { value: new THREE.Color() },
    cThird: { value: new THREE.Color() },
    cWhiteC: { value: new THREE.Color() },
    cNoseC: { value: new THREE.Color() },
    cPoint: { value: new THREE.Vector2(0, 1) }, // force des points, taille du masque
    cHair: { value: new THREE.Vector4(0, 0, 0, 0) }, // peau nue, frisé, peluche, plis
    cSeed: { value: 0 },
    ...bellyUniforms(), // (ventre d'une femelle qui attend des petits, roundBelly.js)
    cFat: { value: 0 }, // poussée du ventre et des flancs (m)
    cBreath: { value: 0 }, // poussée de la cage thoracique (m)
    cPuff: { value: 0 }, // queue gonflée (m : peur)
    // pompon du bobtail (1) : ses repères sont la boule elle-même, posée sur la base de la queue (catReal.js stubSkin) —
    // poil du bout de la queue partout sur la boule, grain du pelage tiré des repères (la texture y converge en étoile)
    cStub: { value: 0 },
    cWet: { value: 0 },
    // 1 : robe peinte à la racine des mèches (catCards.js) — sans poils peints, et les poils de l'oreille clairs
    cPlain: { value: 0 },
    // Coupe du salon (m, le long de la normale) : tronc, collerette, bas des pattes, bout de la queue.
    // (Vector4() vaut (0, 0, 0, 1) : la coupe « bout de la queue » poussait la queue d'un mètre)
    cCut: { value: new THREE.Vector4(0, 0, 0, 0) },
    cEyeL: { value: new THREE.Color() },
    cEyeR: { value: new THREE.Color() },
    // Collier porté (catReal.js setGroove) : demi-axes de l'ellipse, demi-largeur de la bande, w : 1 si porté. La robe
    // serrée et le poil couché sous la bande sont mesurés une fois debout (attribut cmpCollar, catReal.js collarStand).
    cCollarR: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

/** Roux et dorés d'un vrai pelage : au-delà de cette saturation (HSL), seule une part du surplus est gardée. */
const WARM_SAT = 0.4;
const WARM_KEEP = 0.45;
const WARM_HUE = 0.14;
/** Un chat « bleu » est gris, à peine bleuté (teintes HSL) ; sous un ciel clair, saturé, il virait au bleu marine. */
const COOL_HUE = [0.5, 0.75];
const COOL_KEEP = 0.4;
const hsl = {};
function naturalCoat(color) {
  color.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.h < WARM_HUE && hsl.s > WARM_SAT) color.setHSL(hsl.h, WARM_SAT + (hsl.s - WARM_SAT) * WARM_KEEP, hsl.l, THREE.SRGBColorSpace);
  else if (hsl.h > COOL_HUE[0] && hsl.h < COOL_HUE[1]) color.setHSL(hsl.h, hsl.s * COOL_KEEP, hsl.l, THREE.SRGBColorSpace);
  return color;
}

/** Applique une robe (catCoatPlan) aux uniformes. */
export function setCatCoat(u, P) {
  u.cPat.value = CAT_PATTERN_ID[P.pattern] ?? 0;
  u.cWhiteT.value = CAT_WHITE_ID[P.white] ?? 0;
  naturalCoat(u.cBase.value.setHex(P.base));
  naturalCoat(u.cSec.value.setHex(P.sec));
  naturalCoat(u.cThird.value.setHex(P.third));
  u.cWhiteC.value.setHex(P.whiteC);
  u.cNoseC.value.setHex(P.nose);
  u.cPoint.value.set(P.points, P.maskScale);
  u.cHair.value.set(P.hairless, P.curly, P.plush, P.wrinkles);
  u.cSeed.value = P.seed;
  u.cEyeL.value.setHex(P.eye);
  u.cEyeR.value.setHex(P.eye2);
}

/** Repères du corps au repos (modèle d'origine), communs à tous les chats d'un modèle. */
export function makeCatLandUniforms(L) {
  return {
    cLand: { value: new THREE.Vector4(L.hipZ, L.shZ, L.bellyY, L.topY) },
    cHead: { value: new THREE.Vector4(L.head.x, L.head.y, L.head.z, L.noseZ) },
    cEye: { value: new THREE.Vector4(L.eyeX, L.eyeY, L.eyeZ, L.elbowY) },
    cMisc: { value: new THREE.Vector4(L.midX, L.tailTipZ, L.neckZ, L.tailBaseZ) },
    cNose: { value: new THREE.Vector4(L.nose.x, L.nose.y, L.nose.z, Math.max(0.02, L.noseZ - L.head.z)) },
    cTailB: { value: new THREE.Vector4(L.tailBase.x, L.tailBase.y, L.tailBase.z, Math.max(0.05, L.tailLen)) },
    // demi-largeur du tronc (dessous clair : sous le ventre, pas sur les flancs)
    cBody: { value: new THREE.Vector4(Math.max(0.02, L.halfW ?? 0.05), 0, 0, 0) },
    // rayon du globe (y)
    cIris: { value: new THREE.Vector4(0, L.eyeR ?? 0.008, 0, 0) },
    // iris dessiné : axe du regard (x vers l'extérieur), hauteur relative de la pupille ; demi-angle de l'iris, demi-largeur
    // de la pupille et part de bleu du petit chat (cIrisB ; chaton : kittenEyeUniforms)
    cGaze: { value: new THREE.Vector4(...ADULT_GAZE, ADULT_PUPIL_TALL) },
    cIrisB: { value: new THREE.Vector4(ADULT_IRIS, ADULT_PUPIL, 0, 0) },
    // décalage de texture du dessous de chaque œil vers la joue (x > midX, puis l'autre) : relief prêté sous l'œil
    cEyeUv: { value: new THREE.Vector4(...(L.eyeUv ?? [0, 0, 0, 0])) },
  };
}

/** Regard du chaton : pupilles larges et rondes (un petit chat les a presque toujours grandes ouvertes). */
export function kittenEyeUniforms() {
  return {
    cGaze: { value: new THREE.Vector4(...ADULT_GAZE, KITTEN_PUPIL_TALL) },
    cIrisB: { value: new THREE.Vector4(ADULT_IRIS, KITTEN_PUPIL, KITTEN_BLUE, 0) },
  };
}

const COMMON_V = /* glsl */ `
attribute vec3 cmpRest;
attribute vec4 cmpPart;
attribute float cmpLow;
uniform vec4 cLand;
uniform vec4 cEye;
uniform vec4 cMisc;
uniform vec4 cHead;
uniform vec4 cTailB;
uniform float cFat;
uniform float cBreath;
uniform float cPuff;
uniform float cStub;
uniform vec4 cCut;
uniform vec4 cCollarR;
// (collier : déplacement de la robe sous la bande, dans la pose de liaison ; w : 1 - part de poil couché. Sans
// l'attribut — paupières — : (0, 0, 0, 1), rien)
attribute vec4 cmpCollar;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;`;

const REST_V = /* glsl */ `
vCmpPos = cmpRest;
vCmpPart = cmpPart;
vCmpLow = cmpLow;
// Collier porté : la robe qui dépassait de la bande est ramenée sous elle (mesuré debout, ajouté avant les os : elle
// suit la peau comme la bande, elle aussi liée au squelette)
transformed += cmpCollar.xyz * cCollarR.w;`;

/** Une mèche s'enfonce de cette hauteur (m) sous la bande du collier. */
const CARD_TUCK = 0.0045;
// Embonpoint (ventre et flancs), respiration (cage thoracique), queue gonflée et coupe du salon, le long de la normale
// du sommet déformé.
const PUSH_V = /* glsl */ `
{
  float trunkW = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.z);
  float u = (cmpRest.z - cLand.x) / max(0.05, cLand.y - cLand.x);
  float h = (cmpRest.y - cLand.z) / max(0.02, cLand.w - cLand.z);
  float belly = trunkW * smoothstep(-0.15, 0.25, u) * (1.0 - smoothstep(0.85, 1.15, u)) * (1.0 - smoothstep(0.55, 1.0, h));
  float ribs = trunkW * smoothstep(0.35, 0.65, u) * (1.0 - smoothstep(1.0, 1.25, u)) * (1.0 - smoothstep(0.7, 1.05, h));
  float push = cFat * belly + cBreath * ribs;
  // (queue gonflée : plus vers le bout ; la base reste soudée à la croupe)
  if (cPuff > 0.0) push += cPuff * cmpPart.y * max(cStub, smoothstep(0.0, 0.25, distance(cmpRest, cTailB.xyz) / cTailB.w));
  if (cCut != vec4(0.0)) {
    float tr = trunkW * smoothstep(-0.25, 0.0, u) * (1.0 - smoothstep(0.95, 1.2, u));
    float ruff = (1.0 - cmpPart.x) * (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.x) * smoothstep(0.85, 1.05, u)
      * (1.0 - smoothstep(cHead.z - 0.02, cHead.z + 0.04, cmpRest.z)) * (1.0 - cmpPart.z * 0.6);
    float pom = cmpPart.w * smoothstep(0.015, 0.03, cmpRest.y) * (1.0 - smoothstep(cEye.w * 0.35, cEye.w * 0.55, cmpRest.y));
    float tip = cmpPart.y * smoothstep(0.75, 0.9, distance(cmpRest, cTailB.xyz) / cTailB.w);
    push += cCut.x * tr + cCut.y * ruff + cCut.z * pom + cCut.w * tip;
  }
  // (collier porté : sous sa bande, le poil est couché — rien ne regonfle la robe serrée)
  push *= 1.0 - cCollarR.w * (1.0 - cmpCollar.w);
  // (jamais normalize(0) : une normale nulle donne NaN, et NaN × 0 reste NaN — un sommet perdu à l'infini)
  if (push != 0.0) transformed += objectNormal * (push / max(1e-6, length(objectNormal)));
  // (mèche du gros plan, catCards.js : elle passe sous la bande du collier, pas au travers)
  #ifdef CAT_CARD
  transformed -= objectNormal * (${CARD_TUCK.toFixed(4)} * cCollarR.w * (1.0 - cmpCollar.w));
  #endif
}`;

const COMMON_F = /* glsl */ `
uniform float cOn;
uniform float cPat;
uniform float cWhiteT;
uniform vec3 cBase;
uniform vec3 cSec;
uniform vec3 cThird;
uniform vec3 cWhiteC;
uniform vec3 cNoseC;
uniform vec2 cPoint;
uniform vec4 cHair;
uniform float cSeed;
uniform float cWet;
uniform float cPlain;
uniform float cStub;
uniform vec4 cLand;
uniform vec4 cHead;
uniform vec4 cEye;
uniform vec4 cMisc;
uniform vec4 cNose;
uniform vec4 cTailB;
uniform vec4 cBody;
uniform vec4 cIris;
uniform vec4 cEyeUv;
uniform float cRole;
uniform float cTexMode;
uniform vec3 cMeans;
uniform vec4 cKeepS[${MAX_KEEP}];
uniform float cKeepL[${MAX_KEEP}];
uniform vec4 cKeepOpt;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;
float cmpHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float cmpNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cmpHash(i), cmpHash(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(cmpHash(i + vec3(0.0, 1.0, 0.0)), cmpHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(cmpHash(i + vec3(0.0, 0.0, 1.0)), cmpHash(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(cmpHash(i + vec3(0.0, 1.0, 1.0)), cmpHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
const vec3 AGOUTI = vec3(1.08, 1.0, 0.88);
const mat3 CMP_ROT = mat3(0.788, 0.441, -0.43, -0.39, 0.896, 0.215, 0.476, -0.054, 0.878);
// Relief : bouclettes (frisé), plis de la peau nue (sphynx : rides du front, du cou et des épaules).
float catCurlH(vec3 p) {
  // ondulations régulières (vagues du poil frisé du devon rex), un peu déformées ; du bruit seul donnait une peau
  // grumeleuse, tachée
  vec3 q = CMP_ROT * p;
  float n = cmpNoise(q * 60.0);
  float w = sin(q.y * 640.0 + n * 9.0 + sin(q.z * 170.0 + q.x * 110.0) * 0.8);
  // (vagues courtes, effacées par endroits : d'une pièce, elles faisaient des zigzags de tricot)
  return 0.5 + 0.5 * w * smoothstep(0.25, 0.6, cmpNoise(q * 130.0 + 7.0));
}
// Où les vagues se voient : pas sur les pattes ; à peine sur la tête et le haut du cou (repérés par l'os, part.z, et par la
// distance au centre de la tête).
float catCurlMask(vec3 p, vec4 part) {
  float hg = 1.0 - smoothstep(0.9, 1.5, distance(p, cHead.xyz) / max(0.01, cNose.w));
  return (1.0 - part.x) * (1.0 - 0.85 * max(part.z, hg));
}
// Creux du museau (repère de repos, unité : demi-écart des yeux, origine au bout du nez) : narines, sillon sous la truffe,
// commissure des lèvres, de 0 à 1. Leur ombre seulement : leur relief est dans le maillage et sa carte de normales
// (tools/chat/hd).
float catFaceDip(vec3 F) {
  if (F.z < -1.35) return 0.0;
  float ax = abs(F.x);
  vec2 nq = vec2((ax - 0.14 - (F.y + 0.05) * 0.6) / 0.075, (F.y + 0.06 - (ax - 0.12) * 0.5) / 0.045);
  float nostril = (1.0 - smoothstep(0.4, 1.3, length(nq))) * smoothstep(-0.7, -0.3, F.z);
  float groove = (1.0 - smoothstep(0.0, 0.05, ax)) * smoothstep(-0.46, -0.4, F.y) * (1.0 - smoothstep(-0.2, -0.1, F.y));
  float mouthY = -0.41 - 0.17 * sin(min(ax / 0.42, 1.0) * 1.5708) + 0.12 * smoothstep(0.42, 0.8, ax);
  float mouth = (1.0 - smoothstep(0.0, 0.07, abs(F.y - mouthY))) * smoothstep(-1.05, -0.3, F.z) * (1.0 - smoothstep(0.4, 0.72, ax));
  return max(max(groove * 0.7, mouth * 0.9), nostril) * smoothstep(-1.35, -0.8, F.z);
}
float catWrinkleH(vec3 p, vec4 part) {
  float headLen = cNose.w;
  float hz = (p.z - cHead.z) / headLen;
  float face = part.z * (1.0 - part.x);
  // front : plis en travers entre les oreilles et les yeux ; cou et épaules : plis en anneaux
  float brow = face * smoothstep(cEye.y - 0.1 * headLen, cEye.y + 0.25 * headLen, p.y) * (1.0 - smoothstep(0.15, 0.55, hz));
  float neck = (1.0 - part.z) * (1.0 - part.w * 0.7) * (1.0 - part.y) * smoothstep(cLand.y - 0.05, cLand.y + 0.03, p.z) * (1.0 - smoothstep(cHead.z - 0.01, cHead.z + 0.02, p.z));
  float w1 = sin((p.y * 260.0 + cmpNoise(p * 60.0) * 2.5)) * brow;
  float w2 = sin((p.z * 230.0 + cmpNoise(p * 50.0 + 3.0) * 3.0)) * neck;
  return 0.5 + 0.5 * clamp(w1 + w2, -1.0, 1.0);
}
// Taches (bengal) : x = intérieur de la tache la plus proche, y = son contour (rosette).
vec2 catSpots(vec3 p, float r0, float rv) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec2 best = vec2(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 c = i + g;
    vec3 o = vec3(cmpHash(c), cmpHash(c + 17.31), cmpHash(c + 41.7));
    float r = r0 + rv * cmpHash(c + 7.7);
    float d = length(g + o - f) + (cmpNoise(p * 3.0 + c) - 0.5) * 0.12;
    float inside = 1.0 - smoothstep(r - 0.09, r + 0.04, d);
    float ring = inside * smoothstep(r * 0.42, r * 0.62, d);
    best = max(best, vec2(inside, ring));
  }
  return best;
}
vec3 cmpHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
// Repères d'un endroit du corps (repos) : remplis par catRegions, lus par les motifs.
struct CatR {
  float ear; float tail; float head; float legs; float face; float trunk;
  float h; float u; float hz; float dn; float tt; float ax;
  float muzzle; float chin; float throat; float belly; float chest; float legLow; float paws; float under;
  vec3 q;
};
CatR catRegions(vec3 p, vec4 part) {
  CatR r;
  r.ear = part.x; r.tail = part.y; r.head = part.z; r.legs = part.w;
  float hipZ = cLand.x;
  float shZ = cLand.y;
  float L = max(0.05, shZ - hipZ);
  r.q = (p - vec3(cMisc.x, 0.0, hipZ)) / L;
  r.h = (p.y - cLand.z) / max(0.02, cLand.w - cLand.z);
  r.u = (p.z - hipZ) / L;
  float headLen = cNose.w;
  r.hz = (p.z - cHead.z) / headLen;
  r.face = r.head * (1.0 - r.ear);
  r.trunk = (1.0 - r.head) * (1.0 - r.tail);
  r.ax = abs(p.x - cMisc.x);
  // distance au bout du nez (en longueurs de tête) : museau, masque du colourpoint
  r.dn = distance(p, cNose.xyz - vec3(0.0, 0.05 * headLen, 0.12 * headLen)) / headLen;
  r.tt = clamp(distance(p, cTailB.xyz) / cTailB.w, 0.0, 1.0);
  r.muzzle = r.face * (1.0 - smoothstep(0.32, 0.55, r.dn));
  r.chin = r.face * (1.0 - smoothstep(cNose.y - 0.42 * headLen, cNose.y - 0.18 * headLen, p.y)) * smoothstep(0.05, 0.35, r.hz);
  // gorge et poitrail : sous une ligne qui va du milieu du poitrail (épaules) au menton
  float zc = clamp((p.z - shZ) / max(0.02, cHead.z - shZ), 0.0, 1.0);
  float yl = mix(cLand.z + 0.55 * (cLand.w - cLand.z), cNose.y - 0.3 * headLen, zc);
  yl += (cmpNoise(r.q * 5.0 + 4.7) - 0.5) * 0.035;
  r.throat = (1.0 - r.ear) * (1.0 - r.tail) * (1.0 - r.legs * 0.6) * smoothstep(shZ - 0.25 * L, shZ - 0.05 * L, p.z)
    * (1.0 - smoothstep(yl - 0.006, yl + 0.006, p.y)) * (1.0 - smoothstep(0.3, 0.6, r.hz));
  r.chest = r.trunk * (1.0 - r.legs * 0.4) * smoothstep(0.8, 1.0, r.u) * (1.0 - smoothstep(0.35, 0.65, r.h));
  r.belly = r.trunk * (1.0 - r.legs * 0.5) * (1.0 - smoothstep(0.02, 0.3, r.h)) * smoothstep(-0.1, 0.15, r.u) * (1.0 - smoothstep(1.0, 1.25, r.u));
  // Dessous clair des robes tigrées, tiquetées, tachetées et unies : sous la ligne du ventre, bord en arc (plus haut au
  // milieu du ventre) et bruité, fondu vers le bas des pattes par la hauteur. Le ventre des taches blanches (r.belly),
  // borné par l'appartenance des sommets aux pattes, faisait un rectangle clair à bords nets sur le flanc (bord du haut
  // droit de l'épaule à la hanche, bords droits au coude et à la cuisse).
  float arcU = clamp((r.u + 0.05) / 1.15, 0.0, 1.0);
  float edgeN = (cmpNoise(r.q * 7.0 + 2.3) - 0.5) * 0.14 + (cmpNoise(r.q * 19.0 + 8.1) - 0.5) * 0.06;
  float topH = -0.06 + 0.16 * sin(3.1416 * arcU);
  // (et sous le ventre plutôt que sur les flancs : pâlit vers le milieu, vu de profil il ne reste qu'un liseré fondu ;
  // les plis de l'aisselle et de l'aine ne découpent plus de bords droits)
  r.under = r.trunk * (1.0 - smoothstep(topH - 0.1, topH + 0.1, r.h + edgeN)) * smoothstep(-0.3, 0.12, r.u) * (1.0 - smoothstep(1.0, 1.3, r.u))
    * smoothstep(-0.95, -0.4, r.h) * (1.0 - smoothstep(0.3, 0.85, r.ax / cBody.x + edgeN));
  r.under = max(r.under, r.chest * 0.6 * (1.0 - smoothstep(0.45, 1.0, r.ax / cBody.x + edgeN)));
  r.legLow = r.legs * (1.0 - smoothstep(cEye.w * 0.25, cEye.w * 0.55, p.y));
  r.paws = r.legs * (1.0 - smoothstep(cEye.w * 0.12, cEye.w * 0.26, p.y));
  return r;
}
// Taches blanches (gants, mitted, bicolore, plastron, van, smoking) : 0 à 1.
float catWhite(vec3 p, CatR r, float t, float n, float n1) {
  if (t < 0.5) return 0.0;
  float front = smoothstep(0.55, 0.75, r.u);
  if (t < 1.5) {
    // gants (sacré de Birmanie) : bout des pattes avant, un peu plus haut derrière (les « éperons »)
    return r.legs * (1.0 - smoothstep(cEye.w * (0.14 + 0.18 * (1.0 - front)), cEye.w * (0.2 + 0.18 * (1.0 - front)), p.y + (n - 0.5) * 0.006));
  }
  if (t < 2.5) {
    // mitted (ragdoll) : gants, menton, bande sous le ventre et le poitrail
    float g = r.legs * (1.0 - smoothstep(cEye.w * (0.2 + 0.35 * (1.0 - front)), cEye.w * (0.28 + 0.35 * (1.0 - front)), p.y));
    float strip = (r.belly + r.chest + r.throat) * (1.0 - smoothstep(0.02, 0.035, r.ax + (n - 0.5) * 0.01));
    return max(max(g, strip), r.chin);
  }
  if (t < 3.5) {
    // bicolore : pattes, ventre, poitrail, gorge, museau et « V » renversé sur le nez
    float legsW = r.legs * (1.0 - smoothstep(cEye.w * 0.8, cEye.w * 1.25, p.y + (n1 - 0.5) * 0.09 + (n - 0.5) * 0.02));
    float under = max(r.belly * 1.2, max(r.chest, r.throat)) + r.trunk * (1.0 - smoothstep(0.32, 0.42, r.h + (n1 - 0.5) * 0.85 + (n - 0.5) * 0.2));
    float vee = r.face * smoothstep(0.35, 0.6, r.hz) * (1.0 - smoothstep(0.0, 0.012, r.ax - (r.hz - 0.4) * cNose.w * 0.9));
    return clamp(max(max(legsW, under), max(vee, max(r.muzzle, r.chin))), 0.0, 1.0);
  }
  if (t < 4.5) {
    // plastron : médaillon blanc sur la gorge et le poitrail
    return max(r.throat, r.chest) * (1.0 - smoothstep(0.016, 0.026, r.ax + (n - 0.5) * 0.01));
  }
  if (t < 5.5) {
    // van : tout blanc sauf le haut de la tête, les oreilles et la queue
    float cap = r.head * smoothstep(cEye.y - 0.004, cEye.y + 0.01, p.y + (n - 0.5) * 0.01) * (1.0 - smoothstep(0.45, 0.6, r.hz)) * (1.0 - smoothstep(0.012, 0.022, r.ax - 0.012));
    float col = max(r.ear, max(cap, r.tail * smoothstep(0.05, 0.12, r.tt)));
    return 1.0 - col;
  }
  // smoking (bicolore noir et blanc) : plastron, ventre, chaussettes, museau et menton
  float socks = r.legs * (1.0 - smoothstep(cEye.w * 0.35, cEye.w * 0.5, p.y + (n - 0.5) * 0.01));
  // (ligne du blanc : haute au poitrail, basse au ventre, sinueuse ; bornée par les os, elle avait des coins droits)
  float line = mix(-0.1, 0.5, smoothstep(0.5, 1.05, r.u)) + ((n1 - 0.5) * 0.4 + (n - 0.5) * 0.1) * smoothstep(0.3, 0.7, r.u);
  float under = max(r.trunk * smoothstep(0.24, 0.36, r.u) * (1.0 - smoothstep(0.4, 0.7, r.legs * (1.0 - front))) * (1.0 - smoothstep(-0.03, 0.03, r.h - line)), r.throat);
  return clamp(max(max(socks, under), max(r.muzzle * 0.9, r.chin)), 0.0, 1.0);
}
// « M » du front et lignes des joues (tigrés).
float catFaceStripes(vec3 p, CatR r, float n2) {
  float headLen = cNose.w;
  float up = (p.y - cEye.y) / max(0.004, cEye.x);
  // « M » : quatre traits, deux au-dessus du nez, deux au-dessus des yeux, qui s'écartent et s'affinent vers le crâne ;
  // un trait plus court de chaque côté. Des barres à écart égal d'une oreille à l'autre faisaient un code-barres.
  float a = r.ax / max(0.004, cEye.x) / (0.82 + 0.16 * up) + (n2 - 0.5) * 0.3;
  // (bords en poils : chaque mèche, couchée vers l'arrière, déborde ou s'arrête)
  a += (cmpNoise(p * vec3(1100.0, 170.0, 170.0)) - 0.5) * 0.2 + (cmpNoise(p * vec3(420.0, 90.0, 90.0)) - 0.5) * 0.14;
  float w = 0.13 * (1.0 - 0.45 * smoothstep(1.0, 3.0, up)) * (0.7 + 0.6 * n2);
  float m = max(1.0 - smoothstep(w * 0.25, w * 1.75, abs(a - 0.3)), 1.0 - smoothstep(w * 0.25, w * 1.9, abs(a - 0.95)));
  m = max(m, 0.7 * (1.0 - smoothstep(w * 0.1, w * 2.0, abs(a - 1.6))) * smoothstep(0.9, 1.4, up));
  // (pied du « M » : les deux traits se rejoignent au-dessus de l'œil)
  float foot = (1.0 - smoothstep(0.1, 0.24, abs(up - 0.95 - 0.35 * abs(a - 0.62)))) * smoothstep(0.25, 0.4, a) * (1.0 - smoothstep(0.9, 1.05, a));
  float fh = r.face * smoothstep(0.75, 1.0, up) * (1.0 - smoothstep(3.0, 4.2, up));
  // (joues : un trait part du coin de l'œil vers l'arrière, un autre barre le bas de la joue)
  float back = (cEye.z - p.z) / cEye.x;
  float line = 1.0 - smoothstep(0.08, 0.26, abs(up + 0.2 + 0.2 * back + (n2 - 0.5) * 0.35));
  float jowl = 1.0 - smoothstep(0.08, 0.28, abs(up + 1.1 + 0.12 * back + (n2 - 0.5) * 0.5));
  float cheek = r.face * smoothstep(1.25, 1.5, r.ax / cEye.x) * smoothstep(-0.1, 0.2, back) * (1.0 - smoothstep(2.4, 3.4, back));
  return max(fh * max(m, foot * 0.7) * (0.7 + 0.3 * n2), cheek * max(line, jowl * smoothstep(0.5, 1.0, back) * 0.85));
}
// Couleur de la robe à un endroit du corps (repos).
vec3 catCoat(vec3 p, vec4 part, vec2 fromAfar) {
  CatR r = catRegions(p, part);
  vec3 sd = vec3(cSeed, cSeed * 0.37, cSeed * 0.71);
  float n1 = cmpNoise(r.q * 4.0 + sd);
  float n2 = cmpNoise(r.q * 11.0 + 5.0 + sd);
  float light = max(r.under * 0.7, max(r.chin * 0.8, r.muzzle * 0.45));
  vec3 c = cBase;
  if (cPat < 0.5) {
    // uni : un peu plus clair dessous
    c = mix(cBase, mix(cBase, vec3(1.0), 0.18), r.under * 0.5);
  } else if (cPat < 2.5) {
    float warp = n1 * 0.9 + n2 * 0.25;
    float tring = sin((r.tt * 8.0 + n2 * 0.3) * 6.2832);
    float ring = sin((p.y / max(0.02, cEye.w) * 4.0 + warp * 0.6) * 6.2832);
    float s;
    if (cPat < 1.5) {
      // tigré (mackerel) : fines rayures en travers des flancs, raie du dos, colliers au poitrail
      // (écart et épaisseur inégaux, traits interrompus vers le ventre : réguliers et d'une pièce, des cercles de tonneau)
      float body = sin((r.q.z * 7.5 + warp * 1.5 + 0.35 * r.h * r.h) * 6.2832) - 0.12;
      body -= 1.4 * smoothstep(0.6, 0.85, cmpNoise(r.q * vec3(5.0, 5.0, 9.0) + 11.0 + sd) + 0.2 * (0.55 - r.h));
      float neckl = sin(((p.y - cLand.z) / max(0.02, cLand.w - cLand.z) * 3.5 + warp * 0.4) * 6.2832) * max(r.throat, r.chest);
      s = mix(body, ring, r.legs);
      s = max(s, neckl);
    } else {
      // marbré (classic) : cocarde sur chaque flanc, papillon sur les épaules, trois raies sur le dos
      // (volutes ouvertes et déformées : des cercles réguliers faisaient une cible)
      vec2 e = vec2((r.q.z - 0.42) * 1.0, (r.h - 0.5) * 0.62);
      float d = length(e) + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.08;
      float bull = sin((d * 2.7 + 0.16 * atan(e.y, e.x)) * 6.2832 + 0.9);
      bull -= 1.0 * smoothstep(0.64, 0.86, cmpNoise(r.q * 3.4 + 21.0 + sd));
      float spine = sin((r.ax / 0.012 + n2 * 0.5) * 3.1416) * smoothstep(0.82, 0.95, r.h);
      float fly = sin(length(vec2((r.q.z - 0.95) * 1.6, (r.h - 0.95))) * 6.2832 * 3.0 + n1) * smoothstep(0.7, 0.9, r.h) * smoothstep(0.75, 0.95, r.q.z);
      s = mix(max(bull, max(spine, fly)), ring, r.legs);
    }
    s = mix(s, tring, r.tail);
    // (sur les mèches, cPlain : traits plus larges, plus sombres et au bord fondu — un bord net se casserait en tirets)
    // (de loin, farCoat.js : rayures fondues dans les touffes, moins noires — sinon des traits de feutre)
    float far = fromAfar.x * (1.0 - cPlain);
    s += far * (fromAfar.y - 0.5) * 1.3;
    float stripe = smoothstep(mix(0.25, -0.35, max(cPlain, far)), mix(0.8, 0.85, cPlain) + 0.35 * far, s + (n2 - 0.5) * 0.6 * (1.0 - 0.6 * cPlain)) * (0.68 + 0.32 * max(n1, cPlain));
    stripe *= 1.0 - 0.22 * far;
    stripe *= (1.0 - r.under * 0.8) * (1.0 - r.muzzle) * (1.0 - r.chin);
    // (face : seulement le « M » et les lignes des joues ; les rayures du corps, prises le long du dos, y faisaient une
    // large bande sombre en travers du front et des yeux)
    stripe = max(stripe * (1.0 - r.face) * (1.0 - r.ear), catFaceStripes(p, r, n2));
    stripe = max(stripe, r.trunk * (1.0 - r.legs) * smoothstep(0.88, 0.98, r.h) * (1.0 - smoothstep(0.006, 0.014, r.ax)));
    stripe = max(stripe, r.tail * smoothstep(0.82, 0.95, r.tt));
    // (fond « agouti » : gris chaud, chaque poil est annelé de beige)
    c = mix(cBase * AGOUTI, cSec, stripe * mix(0.82, 1.0, cPlain));
    c = mix(c, mix(cBase, vec3(0.97, 0.94, 0.88), 0.5), light);
  } else if (cPat < 3.5) {
    // tacheté (bengal) : fond doré, rosettes (contour sombre, cœur roux), petites taches aux pattes et à la tête
    float small = max(r.face, r.legs);
    // (deux tailles de taches, effacées au passage de l'une à l'autre : un passage continu les étirait en gribouillis)
    float fine = step(0.5, small);
    vec2 sp = catSpots(r.q * mix(5.5, mix(11.0, 17.0, step(0.5, r.face)), fine) + vec3(3.1, 1.7, 0.0) + sd, 0.3 - 0.08 * r.face, 0.12);
    sp *= smoothstep(0.02, 0.3, abs(small - 0.5));
    float tring = smoothstep(0.55, 0.85, sin(r.tt * 6.0 * 6.2832) * 0.5 + 0.5) * smoothstep(0.3, 0.6, r.tt);
    // (dessous du bengal à peine plus clair : doré pâle, pas blanc)
    vec3 ground = mix(cBase, vec3(0.95, 0.9, 0.8), max(r.under * 0.5, max(r.chin, r.muzzle * 0.7)));
    vec3 core = mix(cBase, cSec, 0.4);
    c = mix(ground, core, sp.x * (1.0 - small) * (1.0 - r.tail));
    float dark = max(sp.y * (1.0 - small), sp.x * small * (1.0 - r.muzzle) * (1.0 - r.face * smoothstep(0.35, 0.55, r.hz)));
    // (dos des oreilles uni : des taches y faisaient des éclats au bord)
    dark *= 1.0 - r.ear;
    dark = mix(dark, max(tring, smoothstep(0.85, 0.97, r.tt)), r.tail);
    dark = max(dark, catFaceStripes(p, r, n2) * 0.8);
    c = mix(c, cSec, dark * 0.84);
  } else if (cPat < 4.5) {
    // tiqueté (abyssin) : chaque poil rayé (grain fin), raie du dos, barres légères aux pattes, bout de queue foncé
    float tick = cmpNoise(CMP_ROT * p * 380.0 + sd) * 0.65 + cmpNoise(CMP_ROT * p * 900.0) * 0.35;
    c = mix(cBase, cSec, smoothstep(0.45, 0.8, tick) * 0.6 + smoothstep(0.82, 1.0, r.h) * r.trunk * 0.45);
    c = mix(c, mix(cBase, vec3(1.0, 0.92, 0.8), 0.3), smoothstep(0.1, 0.35, 1.0 - tick) * 0.25);
    float bars = r.legs * smoothstep(0.6, 0.9, sin(p.y / max(0.02, cEye.w) * 4.0 * 6.2832) * 0.5 + 0.5) * smoothstep(cEye.w * 0.5, cEye.w, p.y) * 0.35;
    c = mix(c, cSec, max(bars, max(r.tail * smoothstep(0.85, 0.97, r.tt), catFaceStripes(p, r, n2) * 0.5)));
    // (dessous de l'abyssin : crème doux, à peine plus clair que la robe)
    c = mix(c, mix(cBase, vec3(0.97, 0.92, 0.82), 0.45), max(max(r.under * 0.55, max(r.chin * 0.8, r.muzzle * 0.45)), r.throat * 0.4 * (1.0 - smoothstep(0.2, 0.75, r.ax / cBody.x))));
  } else if (cPat < 5.5) {
    // colourpoint : corps crème (un peu plus foncé sur le dos), masque autour du nez, oreilles, pattes et queue
    float ms = cPoint.y;
    float mask = r.face * (1.0 - smoothstep(0.55 * ms, 1.2 * ms, r.dn + (n2 - 0.5) * 0.12));
    float pts = max(r.ear, mask);
    pts = max(pts, r.legs * (1.0 - smoothstep(cEye.w * 0.35, cEye.w * 1.15, p.y)));
    pts = max(pts, r.tail * smoothstep(0.05, 0.5, r.tt));
    vec3 body = mix(cBase, mix(cBase, cSec, 0.2), smoothstep(0.55, 1.0, r.h) * r.trunk * cPoint.x);
    c = mix(body, cSec, smoothstep(0.1, 0.85, pts) * cPoint.x);
  } else if (cPat < 6.5) {
    // tricolore (calico) : blanc dessous (ventre, poitrail, pattes, museau) ; grandes plaques rousses et noires
    float edge = (n1 - 0.5) * 0.7 + (n2 - 0.5) * 0.16;
    float w = max(r.throat, max(r.muzzle, r.chin));
    w = max(w, r.legs * (1.0 - smoothstep(cEye.w * 0.6, cEye.w * 1.1, p.y)));
    w = max(w, r.trunk * (1.0 - smoothstep(0.1, 0.62, r.h - 0.16 * smoothstep(0.6, 1.05, r.u))));
    float blot = cmpNoise(r.q * 2.3 + vec3(3.0, 1.0, 7.0) + sd) + 0.4 * cmpNoise(r.q * 5.5);
    vec3 patchC = mix(cSec, cThird, smoothstep(0.66, 0.74, blot));
    c = mix(patchC, cBase, smoothstep(0.34, 0.66, w + edge));
  } else if (cPat < 7.5) {
    // écaille de tortue : noir et roux mêlés en marbrures fines, liste rousse possible sur le nez
    float m = cmpNoise(r.q * 6.0 + sd) * 0.6 + cmpNoise(r.q * 15.0 + 2.0) * 0.4;
    float blaze = r.face * smoothstep(0.3, 0.6, r.hz) * (1.0 - smoothstep(0.004, 0.01, r.ax)) * step(0.5, cmpHash(sd + 3.0));
    c = mix(cBase, cSec, max(smoothstep(0.5, 0.62, m), blaze));
  } else {
    c = cBase;
  }
  // Taches blanches par-dessus le motif.
  float wh = catWhite(p, r, cWhiteT, n2, n1);
  c = mix(c, cWhiteC, clamp(wh, 0.0, 1.0));
  return c;
}`;

const COLOR_F = /* glsl */ `
const float NOSE_IN = ${NOSE_MASK[0]};
const float NOSE_OUT = ${NOSE_MASK[1]};
const float NOSE_PINK = ${NOSE_MASK[2]};
vec3 cmpF = (vCmpPos - vec3(cMisc.x, cKeepS[0].yz)) / cEye.x;
float cmpDip = cKeepS[0].w > 0.0 && vCmpPart.z > 0.5 ? catFaceDip(cmpF) : 0.0;
float cmpReliefK = 1.0 - smoothstep(0.08, 0.2, length(fwidth(cmpF)));
if (cOn > 0.5) {
  vec3 c0 = diffuseColor.rgb;
  vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float lum0 = dot(c0, LUM);
  vec3 hsv = cmpHsv(pow(clamp(c0, 0.0, 1.0), vec3(0.4545)));
  float keep = 1.0 - cRole;
  float noseK = 0.0;
  float noseFar = 1.0;
  for (int i = 0; i < ${MAX_KEEP}; i++) {
    vec4 s = cKeepS[i];
    if (s.w > 0.0) {
      float ds = distance(vCmpPos, s.xyz);
      if (i == 0) {
        // Truffe (première sphère) : un masque géométrique lisse. Pris sur la luminance des texels, il gardait le rose
        // d'origine autour d'un cœur sombre : une tache rose déchiquetée sur les robes noires. Le rose de la texture
        // est oublié autour (noseFar), recoloré en pelage.
        // (en triangle pointe en bas comme une truffe de chat : plus large en haut, étroit vers la lèvre)
        vec3 q = vCmpPos - s.xyz;
        float wTop = mix(0.5, 1.15, smoothstep(-0.5 * s.w, 0.35 * s.w, q.y));
        float dn = length(vec3(q.x / wTop, q.y * 1.15, q.z));
        noseK = 1.0 - smoothstep(s.w * NOSE_IN, s.w * NOSE_OUT, dn);
        noseFar = smoothstep(s.w * NOSE_OUT, s.w * NOSE_PINK, ds);
        keep = max(keep, noseK);
      } else {
        float inS = 1.0 - smoothstep(s.w * 0.65, s.w, ds);
        keep = max(keep, inS * (1.0 - smoothstep(cKeepL[i] * 0.5, cKeepL[i], lum0)));
      }
    }
  }
  // Intérieur des oreilles roses (tête seulement ; la truffe : voir plus haut).
  float pinkK = 0.0;
  if (cKeepOpt.y > 0.0) {
    float dh = abs(fract(hsv.x - 0.99 + 0.5) - 0.5);
    pinkK = vCmpPart.z * (1.0 - smoothstep(0.035, 0.065, dh)) * smoothstep(0.16, 0.3, hsv.y) * smoothstep(0.25, 0.4, hsv.z) * noseFar;
    keep = max(keep, pinkK);
  }
  // Yeux peints (chaton) : texels très sombres de la tête.
  if (cKeepOpt.x > 0.0) keep = max(keep, vCmpPart.z * (1.0 - vCmpPart.x) * (1.0 - smoothstep(cKeepOpt.x * 0.6, cKeepOpt.x, lum0)));
  float detail = 1.0;
  if (cTexMode > 0.5) {
    float ll = log(max(lum0, 1e-3));
    float w = smoothstep(cMeans.x + 0.15 * (cMeans.y - cMeans.x), cMeans.x + 0.85 * (cMeans.y - cMeans.x), ll);
    float nl = ll - mix(cMeans.x, cMeans.y, w);
    detail = exp(clamp((nl - vCmpLow) * cMeans.z + vCmpLow * 0.12, -0.9, 0.45));
    // (peau nue : presque plus de poils peints)
    detail = mix(detail, 1.0 + (detail - 1.0) * 0.15, cHair.x);
  }
  // Sous les yeux : la texture d'origine y est peinte lisse et claire (un croissant sans poil, le « fard » sous l'œil
  // du british, du chartreux, de l'européen), et sombre au coin intérieur (une tache de larme sur le maine coon) ;
  // son relief y est pris sur la joue voisine (cEyeUv : décalage de texture mesuré sur le modèle), haute et basse
  // fréquence comme ailleurs (la basse : la texture lue floue, à un niveau de mip plus haut). Sans décalage (chaton) :
  // le grain du pelage, jamais plus clair.
  if (cTexMode > 0.5) {
    float sideE = vCmpPos.x > cMisc.x ? 1.0 : -1.0;
    vec3 dE = (vCmpPos - vec3(cMisc.x + sideE * cEye.x, cEye.y, cEye.z)) / max(0.003, cIris.y);
    float deE = length(dE);
    vec2 offE = sideE > 0.0 ? cEyeUv.xy : cEyeUv.zw;
    float ringE = vCmpPart.z * (1.0 - vCmpPart.x) * smoothstep(0.95, 1.15, deE);
    #ifdef USE_MAP
    if (dot(offE, offE) > 0.0) {
      // (tout le dessous et les deux coins, jusqu'à 3 rayons du globe ; pas l'arête du nez entre les yeux : la joue
      // prêtée n'y est pas la même à gauche et à droite — une couture — et l'arête y prenait le bord sombre de l'œil)
      ringE *= (1.0 - smoothstep(2.6, 3.4, deE)) * (1.0 - smoothstep(-0.6, 0.15, dE.y))
        * smoothstep(0.3, 1.0, abs(vCmpPos.x - cMisc.x) / max(0.003, cIris.y));
      if (ringE > 0.0) {
        vec2 uvE = vMapUv + offE;
        float lS = dot(texture2D(map, uvE).rgb, LUM);
        float lB = dot(texture(map, uvE, 4.0).rgb, LUM);
        float llS = log(max(lS, 1e-3));
        float llB = log(max(lB, 1e-3));
        float wS = smoothstep(cMeans.x + 0.15 * (cMeans.y - cMeans.x), cMeans.x + 0.85 * (cMeans.y - cMeans.x), llB);
        float mS = mix(cMeans.x, cMeans.y, wS);
        float detS = exp(clamp((llS - llB) * cMeans.z + (llB - mS) * 0.12, -0.9, 0.45));
        detS = mix(detS, 1.0 + (detS - 1.0) * 0.15, cHair.x);
        detail = mix(detail, detS, ringE);
      }
    } else
    #endif
    {
      ringE *= (1.0 - smoothstep(2.2, 3.0, deE)) * (1.0 - smoothstep(-0.6, 0.2, dE.y));
      float grainE = exp((cmpNoise(CMP_ROT * vCmpPos * 900.0) - 0.5) * 0.5 * cMeans.z - 0.04);
      detail = mix(detail, min(detail, 1.0) * grainE, ringE);
    }
  }
  // Pompon du bobtail : la texture du bout de la longue queue d'origine y converge en étoile (traits sombres vers le
  // bout de la boule) ; grain tiré des repères de la boule, aussi fin que celui du pelage.
  if (cStub > 0.0 && cTexMode > 0.5) {
    float grainP = exp((cmpNoise(CMP_ROT * vCmpPos * 650.0) - 0.5) * 0.55 * cMeans.z + (cmpNoise(CMP_ROT * vCmpPos * 160.0 + 3.1) - 0.5) * 0.35 - 0.04);
    detail = mix(detail, grainP, cmpStubK);
  }
  // Rayures et taches en poils : la robe est lue un peu plus loin dans le sens du poil, une distance propre à chaque
  // touffe et à chaque poil (bords fondus en mèches, pas des traits de pinceau) ; le grain peint d'origine, très contrasté,
  // laisse la place à des poils fins couchés dans ce sens.
  vec3 hairDir = normalize(mix(vec3(0.0, -0.4, -1.0), vec3(0.0, -1.0, -0.15), vCmpPart.w));
  vec3 hairQ = vCmpPos - hairDir * dot(vCmpPos, hairDir) * 0.88;
  float hairFw = length(fwidth(vCmpPos));
  float tuftN = cmpNoise(CMP_ROT * hairQ * 210.0) - 0.5;
  float hairN = (cmpNoise(CMP_ROT * hairQ * 800.0 + 3.1) - 0.5) * (1.0 - smoothstep(0.35, 1.1, hairFw * 800.0));
  float hairK = (1.0 - cHair.x) * (1.0 - 0.7 * cHair.y);
  float hairReach = mix(0.011, 0.004, vCmpPart.z) * hairK * (1.0 - cPlain);
  // (une seule lecture : une deuxième, pour mêler les poils au bord des rayures, coûtait un tiers de l'image en gros plan)
  fcRead(vCmpPos, hairDir);
  vec3 coat = catCoat(vCmpPos - hairDir * (tuftN * 0.4 + hairN * 1.6) * hairReach, vCmpPart, vec2(fcFar, fcA.x));
  detail = mix(detail, 1.0 + (detail - 1.0) * 0.45, hairK);
  detail *= 1.0 + hairK * (0.42 * hairN + 0.16 * tuftN);
  detail = mix(detail, 1.0, cPlain);
  float l = dot(coat, LUM);
  detail = mix(detail, sqrt(detail), smoothstep(0.3, 0.8, l));
  vec3 nc = min(coat * detail, vec3(1.0));
  float fwC = length(fwidth(vCmpPos));
  // poil frisé : bouclettes (effacées de loin, sinon des pixels qui scintillent)
  // (de la couleur du pelage : à peine plus clair sur la vague, jamais de creux sombres)
  // (tête : poil ras, à peine ondulé — des vagues sur la face faisaient des rayures de zèbre)
  if (cHair.y > 0.0) nc *= mix(1.0, 0.965 + 0.05 * catCurlH(vCmpPos), cHair.y * catCurlMask(vCmpPos, vCmpPart) * (1.0 - smoothstep(0.25, 0.9, fwC * 160.0)));
  // peau nue : plis plus sombres au fond, peau un peu rosée
  if (cHair.w > 0.0) nc *= mix(1.0, 0.8 + 0.25 * catWrinkleH(vCmpPos, vCmpPart), cHair.w * (1.0 - smoothstep(0.25, 0.9, fwC * 200.0)));
  // poil en peluche : pointes plus claires, grain doux et serré
  if (cHair.z > 0.0) nc *= mix(1.0, 0.92 + 0.16 * cmpNoise(CMP_ROT * vCmpPos * 700.0), cHair.z * (1.0 - smoothstep(0.25, 0.9, fwC * 500.0)));
  nc *= 1.0 - 0.35 * cWet;
  keep = clamp(keep, 0.0, 1.0);
  vec3 kc = c0;
  // truffe : couleur de la race (rose, noire, bleu-gris…), modelé gardé
  kc = mix(kc, cNoseC * (0.55 + 0.9 * min(lum0, 0.45)), noseK * 0.9);
  // intérieur des oreilles : peau rosée et mate, assombrie au fond de la conque, et poils clairs couchés vers le haut
  float earHair = smoothstep(0.42, 0.7, cmpNoise(vCmpPos * vec3(1500.0, 170.0, 700.0))) * (1.0 - cHair.x);
  vec3 earSkin = mix(vec3(0.5, 0.29, 0.24), coat, mix(0.25, 0.75, cHair.x)) * mix(0.45 + 1.1 * min(lum0, 0.6), 0.85, cHair.x);
  kc = mix(kc, mix(earSkin, mix(coat, vec3(0.8, 0.74, 0.66), 0.5), earHair * 0.55), pinkK * (1.0 - noseK));
  kc = mix(kc, mix(coat, vec3(0.8, 0.74, 0.66), 0.6), cPlain * pinkK);
  diffuseColor.rgb = mix(nc, kc, keep);
#ifndef CAT_SHELL
  // Robe de loin (farCoat.js) : poil seul ; poussière des pieds ; dessous et dessus du tronc.
  {
    float trunk = (1.0 - vCmpPart.z) * (1.0 - vCmpPart.y);
    float hl = (vCmpPos.y - cLand.z) / max(0.02, cLand.w - cLand.z);
    fcBody = vec4((1.0 - keep) * (1.0 - cPlain) * (1.0 - cHair.x) * (1.0 - 0.45 * vCmpPart.z), vCmpPart.w * (1.0 - smoothstep(0.01, 0.07, vCmpPos.y)),
      (1.0 - smoothstep(0.0, 0.5, hl)) * trunk, smoothstep(0.6, 1.0, hl) * trunk);
    fcEdge = (1.0 - vCmpPart.x) * (1.0 - smoothstep(0.2, 0.6, vCmpPart.z));
    fcKnee(diffuseColor.rgb);
    fcPaint(diffuseColor.rgb);
  }
#endif
  // Face peinte (repère de repos, unité : demi-écart des yeux) : bord des paupières noir et cerne clair des robes à
  // motifs, museau et menton clairs, narines, sillon sous la truffe, bouche en « ω », points des moustaches.
  if (cKeepS[0].w > 0.0 && vCmpPart.z > 0.5) {
    vec3 F = (vCmpPos - vec3(cMisc.x, cKeepS[0].yz)) / cEye.x;
    float ax = abs(F.x);
    float front = smoothstep(-1.5, -0.6, F.z);
    float wild = step(0.5, cPat) * step(cPat, 4.5) * (1.0 - cHair.x);
    vec3 pale = mix(cBase, vec3(0.84, 0.79, 0.71), 0.5) * detail;
    float n = cmpNoise(vCmpPos * 260.0) - 0.5;
    float muz = 1.0 - smoothstep(0.7, 1.05, length(vec3(F.x / 0.78, (F.y + 0.42) / 0.52, (F.z + 0.35) / 0.95)) + n * 0.3);
    vec3 E = vec3(ax - 1.0, (vCmpPos.y - cEye.y) / cEye.x, (vCmpPos.z - cEye.z) / cEye.x) * cEye.x / max(0.003, cIris.y);
    float eR = length(E) + n * 0.25;
    // (cerne clair au-dessus et au-dessous de l'œil, pas au coin d'où part le trait de la joue)
    float halo = smoothstep(1.16, 1.32, eR) * (1.0 - smoothstep(1.5, 2.1, eR)) * smoothstep(0.25, 0.75, abs(E.y) - 0.35 * max(0.0, E.x));
    float rest = (1.0 - keep) * front;
    diffuseColor.rgb = mix(diffuseColor.rgb, pale, rest * wild * max(muz * 0.8, halo * 0.8));
    // (bord des paupières noir, comme un trait de crayon ; truffe cernée de sombre)
    diffuseColor.rgb *= 1.0 - 0.85 * (1.0 - smoothstep(1.04, 1.18, eR));
    diffuseColor.rgb *= 1.0 - 2.6 * wild * noseK * (1.0 - noseK);
    // (creux du museau : assombris comme une ombre, sans trait ; fondus au loin)
    float near = cmpReliefK;
    vec2 g = vec2((ax - 0.24) / 0.1, (F.y + 0.16 + ax * 0.05) / 0.085);
    vec2 gi = floor(g);
    float dots = (1.0 - smoothstep(0.1, 0.3, length(g - gi - 0.5))) * step(0.0, gi.x) * step(gi.x, 3.0) * step(-2.0, gi.y) * step(gi.y, 0.0) * smoothstep(-0.9, -0.5, F.z);
    diffuseColor.rgb *= 1.0 - near * max(cmpDip * cmpDip * 0.72, dots * 0.22) * (1.0 - cHair.x * 0.4);
  }
}`;

// Relief du poil frisé et des plis de la peau nue : la normale penche selon la pente de la hauteur.
const BUMP_F = /* glsl */ `
if (cOn > 0.5 && cRole > 0.5 && (cHair.y > 0.0 || cHair.w > 0.0)) {
  float fade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(vCmpPos)) * 150.0);
  float hh = (cHair.y * 0.0007 * catCurlH(vCmpPos) * catCurlMask(vCmpPos, vCmpPart) + cHair.w * 0.0012 * catWrinkleH(vCmpPos, vCmpPart)) * fade;
  vec2 dH = vec2(dFdx(hh), dFdy(hh));
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  normal = normalize(abs(det) * normal - grad);
}`;

// Yeux : iris et pupille dessinés autour de l'axe du regard (cGaze), dans le repère de repos du globe (ils tournent avec
// lui) : disque de la couleur de la race (œil gauche cEyeL, droit cEyeR : yeux vairons), plus clair et doré près de la
// pupille, fibres, cercle sombre au bord, ombre de la paupière en haut ; pupille ovale, noire. La texture d'origine
// (chaton : yeux peints noirs ; adulte : iris jaune uni et fente noire) n'est plus lue. Les reflets sont ceux de la
// lumière (eyeShine.js), tournés vers la caméra.
const EYE_F = /* glsl */ `
{
  float side = vCmpPos.x > cMisc.x ? 1.0 : -1.0;
  vec3 C = vec3(cMisc.x + side * cEye.x, cEye.y, cEye.z);
  vec3 d = normalize(vCmpPos - C);
  vec3 G = normalize(vec3(side * cGaze.x, cGaze.y, cGaze.z));
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), G));
  vec3 U = cross(G, R);
  float ang = acos(clamp(dot(d, G), -1.0, 1.0));
  float t = ang / cIrisB.x;
  float px = dot(d, R);
  float py = dot(d, U);
  float a = atan(py, px);
  float inI = 1.0 - smoothstep(0.92, 1.02, t);
  vec3 iris = side > 0.0 ? cEyeL : cEyeR;
  // (chaton : les yeux encore bleutés du petit chat, la couleur de la race s'y devine)
  iris = mix(iris, vec3(0.2, 0.3, 0.4), cIrisB.z);
  // (bleu : celui d'un siamois, clair et un peu gris, pas un bleu de bille)
  iris = mix(iris, vec3(0.16, 0.34, 0.6), 0.65 * smoothstep(0.1, 0.3, iris.b - iris.r));
  float fib = 0.84 + 0.1 * sin(a * 41.0 + sin(a * 7.0) * 2.5) + 0.06 * sin(a * 17.0 + 1.3);
  float pr = length(vec2(px / cIrisB.y, py / (cIrisB.y * cGaze.w)));
  // (anneau clair et doré autour de la pupille, assombri vers le bord, cercle sombre au bord de l'iris)
  vec3 ic = mix(vec3(dot(iris, vec3(0.3, 0.55, 0.15))), iris, 0.62) * (0.36 + 0.34 * (1.0 - smoothstep(0.1, 0.95, t))) * fib;
  ic = mix(ic, iris * vec3(1.2, 1.0, 0.7) + vec3(0.05, 0.03, 0.0), (1.0 - smoothstep(1.0, 1.7, pr)) * 0.45);
  ic *= 1.0 - 0.9 * smoothstep(0.62, 0.86, t);
  // (ombre de la paupière du haut : l'œil a de la profondeur)
  ic *= 1.0 - 0.5 * smoothstep(0.15, 0.7, py);
  float pup = 1.0 - smoothstep(0.86, 1.0, pr);
  vec3 col = mix(iris * 0.12, ic, inI);
  col = mix(col, vec3(0.003, 0.003, 0.004), pup * inI);
  diffuseColor.rgb = col;
}`;

const EYE_COMMON_F = /* glsl */ `
uniform vec3 cEyeL;
uniform vec3 cEyeR;
uniform vec4 cMisc;
uniform vec4 cEye;
uniform vec4 cIris;
uniform vec4 cGaze;
uniform vec4 cIrisB;
varying vec3 vCmpPos;
vec3 cmpHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}`;

/**
 * Matière d'un chat : pelage recoloré (role 'fur'), yeux (role 'eye' : iris recoloré), ou gardée telle quelle.
 * src : matière du GLB (sa texture de couleur, ses normales et son occlusion sont reprises) ; shared : uniformes du chat
 * (robe et repères) ; opts : { role, means (furLow), contrast (grain), keep: { pink, dark, spheres } }.
 */
export function catCoatMaterial(src, shared, opts) {
  const role = opts.role ?? 'fur';
  const mat = new THREE.MeshStandardMaterial({
    map: src?.map ?? null,
    normalMap: role === 'fur' ? src?.normalMap ?? null : null,
    aoMap: role === 'fur' ? src?.aoMap ?? null : null,
    aoMapIntensity: 0.8,
    roughness: role === 'eye' ? 0.08 : 0.85,
    metalness: 0,
    envMapIntensity: role === 'eye' ? EYE_SKY : 1,
    name: role === 'eye' ? 'cat_eye' : 'cat_coat',
  });
  if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
  if (role === 'eye') {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { cEyeL: shared.cEyeL, cEyeR: shared.cEyeR, cMisc: shared.cMisc, cEye: shared.cEye, cIris: shared.cIris, cGaze: shared.cGaze, cIrisB: shared.cIrisB });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 cmpRest;\nvarying vec3 vCmpPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCmpPos = cmpRest;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${EYE_COMMON_F}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${EYE_F}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${eyeShineF(EYE_SHINE)}`);
    };
    mat.customProgramCacheKey = () => 'cat-eye-v7';
    return mat;
  }
  const keep = opts.keep ?? {};
  const spheres = [...(keep.spheres ?? [])];
  while (spheres.length < MAX_KEEP) spheres.push({ s: new THREE.Vector4(0, 0, 0, 0), l: 0 });
  const own = {
    cRole: { value: role === 'keep' ? 0 : 1 },
    cTexMode: { value: opts.means ? 1 : 0 },
    cMeans: { value: new THREE.Vector3(opts.means?.lo ?? -3, opts.means?.hi ?? -1, opts.contrast ?? 1) },
    cKeepS: { value: spheres.slice(0, MAX_KEEP).map((x) => x.s) },
    cKeepL: { value: spheres.slice(0, MAX_KEEP).map((x) => x.l) },
    cKeepOpt: { value: new THREE.Vector4(keep.dark ?? 0, keep.pink ? 1 : 0, 0, 0) },
  };
  const uniforms = { ...shared, ...own };
  withFringe(mat);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${REST_V}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${PUSH_V}`);
    addBelly(sh);
    // (pompon du bobtail, cmpStubK : ni relief ni occlusion de la texture — tous deux convergent en étoile au bout de la
    // longue queue d'origine, d'où viennent ses coordonnées : des plis en tourbillon au bout de la boule)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_F}\n${DARK_FUR_F}`)
      .replace('#include <color_fragment>', `float cmpStubK = cStub * smoothstep(0.3, 0.8, vCmpPart.y);\n#include <color_fragment>\n${COLOR_F}`)
      .replace('#include <normal_fragment_maps>', `vec3 cmpGeoN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, cmpGeoN, cmpStubK));\n${BUMP_F}`)
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'mix( texture2D( aoMap, vAoMapUv ).r, 1.0, cmpStubK )'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.55, cHair.x), 0.45, cWet);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${earGlowF('vCmpPart.x', '0.32', EAR_GLOW)}\n${furSheenF('cRole')}\nfloat cmpDark = furDark(diffuseColor.rgb) * cRole;\n${darkGlossF({ dark: 'cmpDark' })}`);
    addFarCoat(sh, { species: 'cat', puff: '(1.0 - cmpPart.z) * (1.0 - cmpPart.x) * (1.0 - 0.7 * cmpPart.w)' });
    sh.fragmentShader = catTrim.trim(sh.fragmentShader, uniforms);
  };
  mat.customProgramCacheKey = () => `cat-coat-v27|${catTrim.keyOf(uniforms)}`;
  return mat;
}

/** Paupière fermée : à l'ombre du sourcil, et du grain comme le poil autour (lisse et claire, c'était une coquille d'œuf). */
const LID_FUR_F = '0.72 * (0.8 + 0.4 * cmpNoise(vCmpPos * 1400.0))';

/**
 * Matière des paupières : celle du pelage (même robe), sans carte de normales ni d'occlusion (la paupière n'a pas de
 * coordonnées de texture propres), avec un liseré sombre au bord (attribut lidRim : 1 au bord), comme le contour des
 * yeux du chat ; fermée, il ne reste qu'une fente sombre.
 */
export function catLidMaterial(coatMat) {
  const mat = coatMat.clone();
  mat.normalMap = null;
  mat.aoMap = null;
  const coatCompile = coatMat.onBeforeCompile;
  const coatKey = coatMat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    coatCompile(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lidRim;\nvarying float vLidRim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLidRim = lidRim;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLidRim;')
      .replace('#include <alphamap_fragment>', `diffuseColor.rgb *= ${LID_FUR_F} * mix(1.0, 0.1, smoothstep(0.0, 1.0, vLidRim));\n#include <alphamap_fragment>`);
  };
  mat.customProgramCacheKey = () => `cat-lid-v10|${coatKey()}`;
  return mat;
}

// ------------------------------------------------------------------ couches de poil (poil long, haute qualité)

const PUSH_ANCHOR = 'if (push != 0.0) transformed += objectNormal * (push / max(1e-6, length(objectNormal)));';

// Longueur du poil (m) à chaque sommet : celle de la race (cFurMap.x), plus courte sur la face et au bas des pattes ;
// collerette (cFurMap.y), culottes (z), queue (w).
// (collier porté : le poil est couché sous sa bande et un peu au-delà, en fondu — sinon la collerette du maine coon ou
// du persan l'engloutissait, seul un bout dépassait à la nuque)
const CAT_LEN_V = /* glsl */ `
  float L2 = max(0.05, cLand.y - cLand.x);
  float u2 = (cmpRest.z - cLand.x) / L2;
  float face2 = cmpPart.z * (1.0 - cmpPart.x);
  float hz2 = (cmpRest.z - cHead.z) / max(0.02, cHead.w - cHead.z);
  len = cFurMap.x * (1.0 - smoothstep(0.0, 0.35, cmpPart.x)) * (1.0 - face2 * smoothstep(0.1, 0.45, hz2));
  len *= 1.0 - 0.8 * cmpPart.w * (1.0 - smoothstep(0.02, 0.08, cmpRest.y));
  float ruff = (1.0 - cmpPart.x) * (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * smoothstep(0.75, 1.05, u2) * (1.0 - face2 * smoothstep(-0.2, 0.25, hz2));
  float br = cmpPart.w * (1.0 - smoothstep(-0.1, 0.25, u2)) * smoothstep(0.03, 0.07, cmpRest.y);
  len += cFurMap.y * ruff + cFurMap.z * br + cFurMap.w * cmpPart.y * max(cStub, smoothstep(0.05, 0.2, distance(cmpRest, cTailB.xyz) / cTailB.w));
  len *= 1.0 - 0.92 * cCollarR.w * (1.0 - cmpCollar.w);`;

/**
 * Matière d'une couche de poil (k de 0 à 1, de la peau au bout des poils) : celle du pelage (même robe, même grain),
 * poussée le long de la normale selon la longueur du poil à cet endroit (cFurMap), percée en brins (furShells.js,
 * commun aux chats, chiens et lapins).
 */
export function catShellMaterial(coatMat, shared, k, furMap, cell = 520) {
  const coatKey = coatMat.customProgramCacheKey;
  // (cell : brins par mètre du repère de repos — 520, un brin par 1,9 mm ; le pompon du bobtail en prend de plus gros)
  return furShellMaterial(coatMat, {
    k, cell, len: CAT_LEN_V, anchor: PUSH_ANCHOR, key: () => `cat-shell-v15|${coatKey()}`, define: 'CAT_SHELL',
    uniforms: { cFurMap: { value: furMap } },
    vertexHead: 'uniform vec4 cFurMap;',
  });
}

