// Robe des lapins réalistes (rabbitReal.js) : retouche du shader du pelage, comme les chats (catCoat.js) et la page
// « Chats et lapins » (src/compare/petRecolor.js).
//
// Le poil peint du modèle d'origine (lapin gris agouti de Dakota.Hinkle) est ramené à un
// gris neutre qui garde son grain (poils, reflets, tiquetage) mais pas ses taches : la luminance de chaque texel est
// rapportée à la moyenne de sa « classe » (poil sombre ou clair), moins sa moyenne locale sur la surface (attribut
// cmpLow, voir petReal.furLow). La robe du jeu est ensuite peinte selon l'endroit du corps (attribut cmpRest : position
// du sommet au repos dans le repère du modèle d'ORIGINE ; cmpPart : oreilles, queue, tête, pattes), collée à la peau.
//
// Robes (src/sim/species.js, SPECIES.rabbit) : unie (noir, blanc, crème), « agouti » quand la seconde couleur est plus
// claire (ventre, dessous de la queue, menton, tour des yeux et intérieur des pattes clairs : gris, fauve, castor,
// lynx, roux), panachée (« patches » : fond blanc, oreilles, tour des yeux et taches du dos colorés), et les dessins de
// races (rabbitDrawings.js : hollandais, papillon anglais, californien, blanc de Hotot).
// Les lapereaux de parents différents ont des couleurs mélangées : n'importe quelle couleur convient. Poil ras et
// velouté du rex (grain effacé, reflet doux) ; yeux de la race (rubis de l'angora blanc). Le même shader pousse la peau
// le long de la normale (embonpoint, respiration, coupe du salon) et fait frémir le nez (renifler).

import * as THREE from 'three';
import { gfx, keepFrameAlpha } from '../gfx.js';
import { rabbitTrim } from './coatFeatures.js';
import { DARK_FUR_F, darkGlossF } from './darkFur.js';
import { addFineLight, earGlowF, furSheenF } from './furLight.js';
import { eyeShineF } from './eyeShine.js';
import { addFarCoat, withFringe } from './farCoat.js';
import { RABBIT_DRAWINGS_F } from './rabbitDrawings.js';
import { OWN_MARKS_F, makeMarkUniforms, ownMarksCall } from './ownMarks.js';
import { addBelly, bellyUniforms } from './roundBelly.js';

const MAX_KEEP = 4;

export const RABBIT_PATTERN_ID = { solid: 0, agouti: 1, patches: 2, dutch: 3, butterfly: 4, points: 5, rings: 6 };

/** Poils peints dans la robe (cPlain) : tous ; presque plus sous les mèches (rabbitCards.js) ; aucun dans leur teinte. */
export const PLAIN = { none: 0, under: 0.85, lock: 1 };

const hexLum = (c) => {
  const r = ((c >> 16) & 255) / 255;
  const g = ((c >> 8) & 255) / 255;
  const b = (c & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * Robe d'un lapin d'après son look (coat, secondary, pattern, eye) et son gabarit (velours du rex, peluche) : couleurs,
 * motif, yeux, truffe. Pure (testée en node).
 */
export function rabbitCoatPlan(look = {}, build = null) {
  const base = look.coat ?? 0x8f8a84;
  const sec = look.secondary ?? base;
  let pattern = look.pattern in RABBIT_PATTERN_ID ? look.pattern : 'solid';
  // (unie aux deux couleurs différentes : lapin agouti, dessous et tour des yeux de la seconde couleur)
  if (pattern === 'solid' && sec !== base) pattern = 'agouti';
  if (sec === base) pattern = 'solid';
  const lum = hexLum(base);
  const P = {
    pattern, base, sec,
    eye: look.eye ?? 0x2a1a10,
    eyeRight: look.eye2 ?? look.eye ?? 0x2a1a10, // (yeux vairons)
    velvet: build?.velvet ?? 0,
    plush: build?.plush ?? 0,
    mane: build?.mane ? 1 : 0,
    dark: lum < 0.06,
    light: lum > 0.75,
    seed: ((look.seed ?? 7) % 997) * 0.731,
  };
  // Truffe : rose pour les robes claires (et l'albinos aux yeux rubis), rose-brun pour les moyennes, brun-gris pour les
  // foncées.
  P.nose = lum > 0.55 ? 0xe2a4a6 : lum < 0.08 ? 0x4a3a38 : 0xb48a86;
  if (pattern === 'points' || pattern === 'butterfly') P.nose = 0x4a3a38; // (nez de la couleur du dessin)
  return P;
}

/** Uniformes de la robe (un jeu par lapin). */
export function makeRabbitCoatUniforms() {
  return {
    ...makeMarkUniforms(), // (ses vraies marques, ownMarks.js)
    cOn: { value: 1 },
    cPat: { value: 0 },
    cBase: { value: new THREE.Color() },
    cSec: { value: new THREE.Color() },
    cNoseC: { value: new THREE.Color() },
    cHair: { value: new THREE.Vector4(0, 0, 0, 0) }, // velours, peluche, crinière
    cSeed: { value: 0 },
    ...bellyUniforms(), // (ventre d'une femelle qui attend des petits, roundBelly.js)
    cFat: { value: 0 }, // poussée du ventre et des flancs (m)
    cBreath: { value: 0 }, // poussée de la cage thoracique (m)
    cSniff: { value: 0 }, // nez qui frémit (m, vers le haut)
    cWet: { value: 0 },
    cPlain: { value: PLAIN.none },
    // Coupe du salon (m, le long de la normale) : tronc, crinière (cou et tête), pattes, pompon.
    cCut: { value: new THREE.Vector4(0, 0, 0, 0) },
    cEyeC: { value: new THREE.Color() },
    cEyeC2: { value: new THREE.Color() },
  };
}

/** Saturation (TSL) au-delà de laquelle une robe rousse est ramenée vers le fauve : posée telle quelle, elle virait à l'orange. */
const MAX_SAT = 0.5;
const _hsl = {};

/** Couleur de robe hex, sans orange fluo. */
function coatColor(color, hex) {
  const { h, s, l } = color.setHex(hex).getHSL(_hsl);
  return s > MAX_SAT ? color.setHSL(h + 0.012, MAX_SAT + (s - MAX_SAT) * 0.25, l) : color;
}

/** Applique une robe (rabbitCoatPlan) aux uniformes. */
export function setRabbitCoat(u, P) {
  u.cPat.value = RABBIT_PATTERN_ID[P.pattern] ?? 0;
  coatColor(u.cBase.value, P.base);
  coatColor(u.cSec.value, P.sec);
  u.cNoseC.value.setHex(P.nose);
  u.cHair.value.set(P.velvet, P.plush, P.mane, 0);
  u.cSeed.value = P.seed;
  u.cEyeC.value.setHex(P.eye);
  u.cEyeC2.value.setHex(P.eyeRight);
}

/** Repères du corps au repos (modèle d'origine), communs à tous les lapins d'un modèle. */
export function makeRabbitLandUniforms(L, paws) {
  return {
    cPaw: { value: paws },
    cLand: { value: new THREE.Vector4(L.hipZ, L.shZ, L.bellyY, L.topY) },
    cHead: { value: new THREE.Vector4(L.head.x, L.head.y, L.head.z, L.noseZ) },
    cEye: { value: new THREE.Vector4(L.eyeX, L.eyeY, L.eyeZ, L.elbowY) },
    cMisc: { value: new THREE.Vector4(L.midX, L.tailBase.y, L.neckZ, L.tailBase.z) },
    cEyeR: { value: L.eyes[0].r },
    cNose: { value: new THREE.Vector4(L.nose.x, L.nose.y, L.nose.z, Math.max(0.02, L.noseZ - L.head.z)) },
  };
}

// Lumière qui traverse l'oreille dressée à contre-jour (part de earGlowF : à pleine force, elle était orange fluo).
const EAR_GLOW = 0.55;

const COMMON_V = /* glsl */ `
attribute vec3 cmpRest;
attribute vec4 cmpPart;
attribute float cmpLow;
attribute float cmpFur;
uniform vec4 cLand;
uniform vec4 cEye;
uniform vec4 cHead;
uniform vec4 cNose;
uniform float cFat;
uniform float cBreath;
uniform float cSniff;
uniform vec4 cCut;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;
varying vec3 vRestN;`;

// Nez qui frémit (avant le squelette : le bout du museau monte et descend avec la tête).
const REST_V = /* glsl */ `
vCmpPos = cmpRest;
vRestN = objectNormal;
vCmpPart = cmpPart;
vCmpLow = cmpLow;
if (cSniff != 0.0) {
  float dn = distance(cmpRest, cNose.xyz) / cNose.w;
  float k = (1.0 - smoothstep(0.08, 0.32, dn)) * cmpPart.z * (1.0 - cmpPart.x);
  transformed.y += cSniff * k;
  transformed.z -= cSniff * 0.4 * k;
}`;

// Poil long contre le sol (après le squelette : repère du lapin, sol à y = 0) : couché sur le sol au lieu d'y entrer —
// ventre de l'angora, barbe et collerette du tête de lion passaient de 15 à 30 mm sous le sol aux allures. La peau du
// pelage remonte au plus de l'épaisseur de son poil (cmpFur, poussée de la race) ; les mèches (cartes), jamais dessous.
const GROUND_V = /* glsl */ `
{
  float under = 0.0015 - transformed.y;
  if (under > 0.0) transformed.y += min(under, max(cmpFur, 0.0) * 1.1);
}`;
const GROUND_CARD_V = /* glsl */ `
transformed.y = max(transformed.y, 0.0015);`;

// Embonpoint (ventre et flancs), respiration (cage thoracique) et coupe du salon, le long de la normale du sommet déformé.
const PUSH_V = /* glsl */ `
{
  float trunkW = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.z);
  float u = (cmpRest.z - cLand.x) / max(0.05, cLand.y - cLand.x);
  float h = (cmpRest.y - cLand.z) / max(0.02, cLand.w - cLand.z);
  float belly = trunkW * smoothstep(-0.2, 0.2, u) * (1.0 - smoothstep(0.8, 1.1, u)) * (1.0 - smoothstep(0.5, 1.0, h));
  float ribs = trunkW * smoothstep(0.3, 0.6, u) * (1.0 - smoothstep(0.95, 1.2, u)) * (1.0 - smoothstep(0.7, 1.05, h));
  float push = cFat * belly + cBreath * ribs;
  if (cCut != vec4(0.0)) {
    float tr = trunkW * smoothstep(-0.3, 0.0, u) * (1.0 - smoothstep(0.95, 1.2, u));
    float mane = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.x) * smoothstep(0.8, 1.05, u)
      * (1.0 - smoothstep(0.25, 0.6, distance(cmpRest, cNose.xyz) / cNose.w - 0.6));
    push += cCut.x * tr + cCut.y * mane + cCut.z * cmpPart.w + cCut.w * cmpPart.y;
  }
  // (jamais normalize(0) : une normale nulle donne NaN)
  if (push != 0.0) transformed += objectNormal * (push / max(1e-6, length(objectNormal)));
}`;

const COMMON_F = /* glsl */ `
uniform float cOn;
uniform float cPat;
uniform vec3 cBase;
uniform vec3 cSec;
uniform vec3 cNoseC;
uniform vec3 cEyeC;
uniform vec4 cHair;
uniform float cSeed;
uniform float cWet;
uniform float cPlain;
uniform vec4 cLand;
uniform vec4 cHead;
uniform vec4 cEye;
uniform vec4 cMisc;
uniform vec4 cNose;
uniform float cRole;
uniform float cTexMode;
uniform vec3 cMeans;
uniform vec4 cKeepS[${MAX_KEEP}];
uniform float cKeepL[${MAX_KEEP}];
uniform vec4 cKeepOpt;
uniform float cEyeR;
uniform vec4 cPaw[2];
uniform vec4 cEarIn;
uniform float cEarGlow;
varying vec3 vCmpPos;
varying vec4 vCmpPart;
varying float vCmpLow;
varying vec3 vRestN;
float cEarInK = 0.0;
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
const mat3 CMP_ROT = mat3(0.788, 0.441, -0.43, -0.39, 0.896, 0.215, 0.476, -0.054, 0.878);
vec3 cmpHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
${RABBIT_DRAWINGS_F}
// Couleur de la robe à un endroit du corps (repos).
${OWN_MARKS_F}
vec3 rabbitCoat(vec3 p, vec4 part) {
  float ear = part.x;
  float tail = part.y;
  float head = part.z;
  float legs = part.w;
  float face = head * (1.0 - ear);
  float trunk = (1.0 - head) * (1.0 - tail);
  float L = max(0.05, cLand.y - cLand.x);
  vec3 q = (p - vec3(cMisc.x, 0.0, cLand.x)) / L;
  float h = (p.y - cLand.z) / max(0.02, cLand.w - cLand.z);
  float u = (p.z - cLand.x) / L;
  float headLen = cNose.w;
  float ax = abs(p.x - cMisc.x);
  vec3 sd = vec3(cSeed, cSeed * 0.37, cSeed * 0.71);
  float n1 = cmpNoise(q * 3.0 + sd);
  float n2 = cmpNoise(q * 9.0 + 5.0 + sd);
  if (cPat > 2.5) {
    vec3 drawn = mix(cBase, cSec, clamp(rabbitDrawing(p, part, n2), 0.0, 1.0));
    ${ownMarksCall('drawn', 'p', 'part')}
    return drawn;
  }
  // dessous : ventre, intérieur des pattes, menton et gorge, dessous de la queue ; tour des yeux
  float belly = trunk * (1.0 - smoothstep(0.08, 0.4, h + (n2 - 0.5) * 0.12)) * (1.0 - legs * 0.3);
  float inLeg = legs * (1.0 - smoothstep(0.35, 0.7, h)) * smoothstep(0.004, 0.02, 0.03 - ax * 0.4);
  float chin = face * (1.0 - smoothstep(cNose.y - 0.45 * headLen, cNose.y - 0.15 * headLen, p.y));
  float tailUnder = tail * (1.0 - smoothstep(cMisc.y - 0.01, cMisc.y + 0.015, p.y));
  vec3 eL = vec3(cMisc.x + cEye.x, cEye.y, cEye.z);
  vec3 eR = vec3(cMisc.x - cEye.x, cEye.y, cEye.z);
  float ring = face * (1.0 - smoothstep(0.32 * headLen, 0.48 * headLen, min(distance(p, eL), distance(p, eR))));
  float dn = distance(p, cNose.xyz) / headLen;
  float muzzle = face * (1.0 - smoothstep(0.25, 0.5, dn));
  vec3 c = cBase;
  if (cPat < 0.5) {
    // unie : à peine plus clair dessous
    // (un lapin noir l'est partout : éclaircis comme les autres, son ventre et ses pattes étaient gris)
    float pale = smoothstep(0.0, 0.12, dot(cBase, vec3(0.2126, 0.7152, 0.0722)));
    c = mix(cBase, mix(cBase, vec3(1.0), 0.12), belly * 0.6 * pale);
  } else if (cPat < 1.5) {
    // agouti : dos et flancs de la couleur, dessous, menton, tour des yeux et pompon dessous de la seconde
    float under = max(max(belly, inLeg * 0.8), max(chin * 0.9, tailUnder));
    under = max(under, ring * 0.75);
    c = mix(cBase, cSec, clamp(under, 0.0, 1.0));
    // oreilles bordées plus sombre, nuque un peu rousse chez les agoutis
    c = mix(c, cBase * 0.7, ear * smoothstep(0.6, 0.95, n2) * 0.3);
    // crinière plus pâle que le corps (tête de lion)
    float mane = max(face * (1.0 - smoothstep(cEye.z - 0.032, cEye.z - 0.006, p.z)), trunk * smoothstep(0.84, 1.05, u));
    c = mix(c, cSec, cHair.z * mane * (0.35 + 0.35 * n2));
  } else {
    // panaché (« broken ») : fond blanc ; oreilles, tour des yeux, raie du dos et taches colorés ; museau blanc
    // (un nez sombre sur une tête blanche faisait une truffe de chien)
    float spots = trunk * smoothstep(0.58, 0.66, n1 + 0.15 * n2 + 0.35 * smoothstep(0.55, 1.0, h));
    float spine = trunk * (1.0 - legs) * smoothstep(0.82, 0.95, h) * (1.0 - smoothstep(0.01, 0.025, ax + (n2 - 0.5) * 0.01));
    float col = max(max(ear, ring * 0.95), max(spots * (1.0 - belly), spine));
    col = max(col, tail * (1.0 - tailUnder) * 0.8);
    c = mix(cBase, cSec, clamp(col, 0.0, 1.0));
  }
  ${ownMarksCall('c', 'p', 'part')}
  return c;
}`;

const COLOR_F = /* glsl */ `
if (cOn > 0.5) {
  vec3 c0 = diffuseColor.rgb;
  vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float lum0 = dot(c0, LUM);
  vec3 hsv = cmpHsv(pow(clamp(c0, 0.0, 1.0), vec3(0.4545)));
  float keep = 1.0 - cRole;
  float noseK = 0.0;
  for (int i = 0; i < ${MAX_KEEP}; i++) {
    vec4 s = cKeepS[i];
    if (s.w > 0.0) {
      float inS = 1.0 - smoothstep(s.w * 0.65, s.w, distance(vCmpPos, s.xyz));
      float k = inS * (1.0 - smoothstep(cKeepL[i] * 0.5, cKeepL[i], lum0));
      if (i == 0) k = 0.0; // (la truffe : poil de la robe, voir plus bas)
      keep = max(keep, k);
      if (i == 0) noseK = k;
    }
  }
  // Intérieur des oreilles et truffe roses (tête seulement).
  float pinkK = 0.0;
  if (cKeepOpt.y > 0.0) {
    float dh = abs(fract(hsv.x - 0.99 + 0.5) - 0.5);
    pinkK = vCmpPart.z * (1.0 - smoothstep(0.035, 0.07, dh)) * smoothstep(0.14, 0.28, hsv.y) * smoothstep(0.25, 0.4, hsv.z);
    // (le nez d'un lapin est couvert de poil : le rose de la texture n'y est gardé que dans l'oreille et la bouche)
    float dn = distance(vCmpPos, cNose.xyz) / max(0.005, cNose.w * 0.32);
    pinkK *= max(smoothstep(0.2, 0.5, vCmpPart.x), smoothstep(1.0, 1.5, dn));
    keep = max(keep, pinkK);
  }
  float detail = 1.0;
  if (cTexMode > 0.5) {
    float ll = log(max(lum0, 1e-3));
    float w = smoothstep(cMeans.x + 0.15 * (cMeans.y - cMeans.x), cMeans.x + 0.85 * (cMeans.y - cMeans.x), ll);
    float nl = ll - mix(cMeans.x, cMeans.y, w);
    detail = exp(clamp((nl - vCmpLow) * cMeans.z + vCmpLow * 0.12, -0.42, 0.4));
    // (rex : poil ras et velouté, grain très atténué ; angora : grain doux)
    detail = mix(detail, 1.0 + (detail - 1.0) * 0.3, cHair.x);
    detail = mix(detail, 1.0 + (detail - 1.0) * 0.65, cHair.y);
    // (oreilles : poil ras, sans les mouchetures de la photo)
    detail = mix(detail, 1.0 + (detail - 1.0) * 0.4, vCmpPart.x);
    detail = mix(detail, 1.0, cPlain);
  }
  vec3 coat = rabbitCoat(vCmpPos, vCmpPart);
  float l = dot(coat, LUM);
  detail = mix(detail, sqrt(detail), smoothstep(0.3, 0.8, l));
  float isLock = step(0.9, cPlain);
  // (mèches : un poil blanc garde ses ombres, posé tel quel il était brûlé par le soleil)
  coat *= mix(1.0, 0.84, isLock * smoothstep(0.45, 0.85, l));
  vec3 nc = min(coat * detail, vec3(1.0));
  // velours du rex : grain serré et doux (effacé de loin)
  float fwC = length(fwidth(vCmpPos));
  // agouti : poils annelés, pointes noires mêlées de clair (le pelage sauvage du lapin gris ; la couleur de la race,
  // posée unie, lui faisait une peau de peluche beige) ; plumetis sur le dos et les flancs, en touffes de 1 à 3 cm
  if (cPat > 0.5 && cPat < 1.5 && cHair.x < 0.5) {
    vec3 ap = CMP_ROT * vCmpPos;
    // (étirées dans le sens du poil, vers la queue : rondes, elles faisaient des taches de moisissure)
    float tuft = cmpNoise(vCmpPos * vec3(330.0, 330.0, 90.0)) * 0.5 + cmpNoise(vCmpPos * vec3(620.0, 620.0, 170.0) + 3.7) * 0.5;
    float tick = cmpNoise(vCmpPos * vec3(760.0, 760.0, 260.0)) * (1.0 - smoothstep(0.3, 1.0, fwC * 500.0));
    // (robe fauve de la tête de lion : unie, à peine ombrée)
    float gris = 1.0 - 0.75 * smoothstep(0.25, 0.5, cBase.r - cBase.b);
    float back = clamp(1.0 - distance(coat, cBase) / max(0.05, distance(cSec, cBase)), 0.0, 1.0) * (1.0 - 0.75 * vCmpPart.x);
    nc *= mix(1.0, 0.78 + 0.3 * smoothstep(0.2, 0.8, tuft) + 0.4 * (tick - 0.5), back * gris * mix(0.8, 0.45, vCmpPart.z) * (1.0 - 0.6 * cPlain));
  }
  if (cHair.x > 0.0) nc *= mix(1.0, 0.93 + 0.12 * cmpNoise(CMP_ROT * vCmpPos * 900.0), cHair.x * (1.0 - smoothstep(0.25, 0.9, fwC * 600.0)));
  // brins du poil, de près seulement (soins) : traits fins couchés le long du corps (vers la queue), du haut en bas sur
  // les pattes — la photo d'origine, vue de près, faisait un crépi gris tacheté
  float nearS = (1.0 - smoothstep(0.0006, 0.002, fwC)) * (1.0 - vCmpPart.x) * (1.0 - cHair.x) * (1.0 - cPlain);
  if (nearS > 0.0) {
    vec3 sp = vCmpPos * mix(vec3(1500.0, 1500.0, 380.0), vec3(1500.0, 380.0, 1500.0), vCmpPart.w);
    float st = cmpNoise(sp) * 0.6 + cmpNoise(sp * 2.1 + 7.0) * 0.4;
    nc *= mix(1.0, 0.84 + 0.3 * st, nearS * 0.85);
  }
  // Doigts : trois sillons sombres dans le poil, au bout des pattes.
  for (int i = 0; i < 2; i++) {
    float tx = (abs(vCmpPos.x - cMisc.x) - cPaw[i].x) / cPaw[i].z;
    float back = (cPaw[i].y - vCmpPos.z) / cPaw[i].w;
    float groove = min(abs(tx), abs(abs(tx) - 0.5));
    nc *= 1.0 - 0.5 * vCmpPart.w * (1.0 - smoothstep(0.03, 0.16, groove)) * smoothstep(-0.05, 0.1, back) * (1.0 - smoothstep(0.55, 1.0, back)) * (1.0 - smoothstep(0.75, 0.95, abs(tx)));
  }
  nc *= 1.0 - 0.35 * cWet;
  // (sous les mèches, la peau est dans leur ombre)
  nc *= 1.0 - 0.2 * (cPlain - isLock) * (1.0 - vCmpPart.x);
  // (mèches : la robe seule, ni le rose de la bouche ni la truffe)
  keep = clamp(keep, 0.0, 1.0) * (1.0 - isLock);
  vec3 kc = c0;
  // Truffe : la couleur de la robe à peine modelée par la texture (elle y était tachée de brun), le sillon en « Y » des
  // narines et de la lèvre plus sombre.
  vec3 noseC = cNoseC * (0.8 + 0.4 * lum0);
  if (cKeepS[0].w > 0.0) {
    vec2 nq = (vCmpPos.xy - vec2(cMisc.x, cKeepS[0].y)) / cKeepS[0].w;
    float stem = (1.0 - smoothstep(0.0, 0.1, abs(nq.x))) * (1.0 - smoothstep(-0.1, 0.05, nq.y)) * smoothstep(-1.1, -0.6, nq.y);
    float arms = (1.0 - smoothstep(0.0, 0.13, abs(nq.y + 0.05 - abs(nq.x) * 0.75))) * (1.0 - smoothstep(0.45, 0.62, abs(nq.x)));
    float line = max(stem, arms);
    noseC *= 1.0 - 0.5 * line;
    // (rose seulement autour des fentes, en fondu dans le poil)
    float disc = 1.0 - smoothstep(0.15, 0.55, length(nq * vec2(0.9, 1.25)));
    noseK = vCmpPart.z * (1.0 - vCmpPart.x) * smoothstep(0.0, 0.3, 1.0 - abs(vCmpPos.z - cKeepS[0].z) / (1.6 * cKeepS[0].w)) * max(line * 0.6, disc * 0.55);
  }
  // (l'intérieur de la bouche, rouge vif sur la photo, dessinait un trait de rouge à lèvres : un pli sombre à peine rosé)
  kc = mix(kc, vec3(0.2, 0.12, 0.11), smoothstep(0.12, 0.3, kc.r - kc.g));
  diffuseColor.rgb = mix(nc, kc, keep);
  diffuseColor.rgb = mix(diffuseColor.rgb, noseC * mix(vec3(1.0), min(coat * 1.3 + 0.1, vec3(1.0)), 0.6), noseK * (1.0 - isLock));
  // Intérieur des oreilles : peau rose sous un duvet clair (face tournée selon cEarIn, côté de l'oreille), veines fines.
  if (cEarIn.w > 0.0 && vCmpPart.x > 0.3) {
    float sideE = vCmpPos.x > cMisc.x ? 1.0 : -1.0;
    vec3 inDir = normalize(vec3(sideE * cEarIn.x, cEarIn.y, cEarIn.z));
    float inner = smoothstep(0.2, 0.75, dot(normalize(vRestN), inDir)) * smoothstep(0.3, 0.8, vCmpPart.x);
    // (bord de l'oreille et bout gardés en poil : le rose ne monte pas jusqu'au liseré)
    float fuzz = cmpNoise(CMP_ROT * vCmpPos * 260.0);
    inner *= 0.75 + 0.25 * fuzz;
    // (veines : une trame floue et ramifiée ; en sinus réguliers, elles rayaient l'oreille en travers)
    float vn = cmpNoise(vCmpPos * vec3(170.0, 60.0, 60.0)) + 0.4 * cmpNoise(vCmpPos * vec3(380.0, 150.0, 150.0) + 9.1);
    float vein = 1.0 - smoothstep(0.0, 0.07, abs(vn - 0.7));
    vec3 skin = mix(vec3(0.86, 0.64, 0.58), vec3(0.74, 0.44, 0.42), vein * 0.35 * (1.0 - cPlain));
    skin = mix(skin, vec3(0.95, 0.76, 0.7), isLock); // (duvet du creux : clair)
    diffuseColor.rgb = mix(diffuseColor.rgb, skin * mix(vec3(1.0), diffuseColor.rgb, 0.2), inner * 0.8);
    // (l'oreille, mince, laisse passer le jour : son duvet n'est jamais noir)
    diffuseColor.rgb *= 1.0 + 0.15 * isLock * inner;
    cEarInK = inner;
  }
  // Robe de loin (farCoat.js) : poil seul ; poussière des pieds ; dessous et dessus du tronc.
  {
    float trunk = (1.0 - vCmpPart.z) * (1.0 - vCmpPart.y);
    float hl = (vCmpPos.y - cLand.z) / max(0.02, cLand.w - cLand.z);
    fcRead(vCmpPos, normalize(mix(vec3(0.0, -0.4, -1.0), vec3(0.0, -1.0, -0.15), vCmpPart.w)));
    fcBody = vec4((1.0 - keep) * (1.0 - cPlain) * (1.0 - max(cEarInK, noseK)) * (1.0 - 0.4 * vCmpPart.z), vCmpPart.w * (1.0 - smoothstep(0.01, 0.05, vCmpPos.y)),
      (1.0 - smoothstep(0.0, 0.5, hl)) * trunk, smoothstep(0.6, 1.0, hl) * trunk);
    fcEdge = (1.0 - vCmpPart.x) * (1.0 - smoothstep(0.2, 0.6, vCmpPart.z));
    fcKnee(diffuseColor.rgb);
    fcPaint(diffuseColor.rgb);
  }
  // Bord des paupières : liseré sombre et humide au ras du globe, fondu dans le cercle clair du poil.
  {
    float eo = min(distance(vCmpPos, vec3(cMisc.x + cEye.x, cEye.y, cEye.z)), distance(vCmpPos, vec3(cMisc.x - cEye.x, cEye.y, cEye.z))) / cEyeR;
    float lid = vCmpPart.z * (1.0 - vCmpPart.x) * (1.0 - smoothstep(1.0, 1.2, eo));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.022, 0.02), cNoseC * 0.6, smoothstep(0.08, 0.25, cEyeC.r - cEyeC.g)), lid * 0.85);
  }
}`;

// Yeux (sphères du lapin de Dakota) : iris dessiné autour de l'axe du regard (vers le côté, un peu devant et en haut),
// dans le repère de repos du globe : grand iris brun (couleur de la race : brun foncé, rubis de l'albinos), plus clair
// et chaud en bas, fibres, cercle sombre au bord ; grande pupille ronde. Les globes n'ont pas de texture.
const EYE_V = /* glsl */ `
attribute vec3 cmpRest;
varying vec3 vCmpPos;`;
const EYE_F = /* glsl */ `
{
  float side = vCmpPos.x > cMisc.x ? 1.0 : -1.0;
  vec3 C = vec3(cMisc.x + side * cEye.x, cEye.y, cEye.z);
  vec3 d = normalize(vCmpPos - C);
  vec3 G = normalize(vec3(side * 0.9, 0.12, 0.42));
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), G));
  vec3 U = cross(G, R);
  float t = acos(clamp(dot(d, G), -1.0, 1.0)) / 0.98;
  float px = dot(d, R);
  float py = dot(d, U);
  float a = atan(py, px);
  float fib = 0.88 + 0.05 * sin(a * 37.0 + sin(a * 6.0) * 2.0) + 0.05 * sin(a * 13.0);
  // (grand iris sombre, cerclé de noir jusqu'aux paupières : clair au bord, il dépassait en croissant orange)
  vec3 ic = (side > 0.0 ? cEyeC : cEyeC2) * 1.7 + vec3(0.02, 0.01, 0.004);
  ic = mix(ic, ic * 1.5 + vec3(0.03, 0.018, 0.0), smoothstep(0.1, 0.8, -py) * 0.6);
  ic *= fib * (1.0 - 0.93 * smoothstep(0.55, 0.92, t)) * (1.0 - 0.35 * smoothstep(0.0, 0.7, py));
  float pup = 1.0 - smoothstep(0.4, 0.52, t);
  vec3 col = mix(cEyeC * 0.08, ic, 1.0 - smoothstep(0.95, 1.05, t));
  // (albinos aux yeux rubis : la pupille paraît rouge sombre, pas noire)
  float ruby = smoothstep(0.08, 0.25, cEyeC.r - cEyeC.g);
  col *= 1.0 - 0.45 * ruby;
  diffuseColor.rgb = mix(col, mix(vec3(0.008, 0.008, 0.012), cEyeC * 0.45, ruby), pup);
}`;

/**
 * Matière d'un lapin : pelage recoloré (role 'fur'), cartes de poils (role 'card' : même robe, découpées par la
 * texture des brins), yeux (role 'eye'). src : matière du GLB ; shared : uniformes du lapin (robe et repères) ;
 * opts : { role, means (furLow), contrast (grain), keep: { pink, dark, spheres }, alphaMap (cartes) }.
 */
export function rabbitCoatMaterial(src, shared, opts) {
  const role = opts.role ?? 'fur';
  const card = role === 'card';
  // (cartes, rendu anticrénelé — qualité haute, ou basse sur un écran fin — : bouts des brins translucides par la
  // couverture des échantillons, comme les crins du cheval ; sans, découpés net à alphaTest)
  const a2c = card && (gfx.msaa || gfx.quality === 'high');
  const mat = new THREE.MeshStandardMaterial({
    // (cartes : la texture des brins sert aussi d'ombrage, racines plus sombres, brins mêlés)
    map: card ? opts.alphaMap ?? null : src?.map ?? null,
    normalMap: role === 'fur' ? src?.normalMap ?? null : null,
    aoMap: role === 'fur' ? src?.aoMap ?? null : null,
    aoMapIntensity: 0.8,
    alphaMap: card ? opts.alphaMap ?? null : null,
    alphaTest: card ? 0.42 : 0,
    alphaToCoverage: a2c,
    side: card ? THREE.DoubleSide : THREE.FrontSide,
    roughness: role === 'eye' ? 0.1 : 0.88,
    metalness: 0,
    name: role === 'eye' ? 'rabbit_eye' : role === 'card' ? 'rabbit_fur' : 'rabbit_coat',
  });
  if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
  // (sinon, au bord des brins, le fond de la page passait au travers en points clairs)
  if (a2c) keepFrameAlpha(mat);
  if (role === 'fur') withFringe(mat);
  if (role === 'eye' && !mat.map) {
    // (globes sans texture, lapin de Dakota : iris dessiné, reflets tournés vers la caméra)
    mat.roughness = 0.06;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { cEyeC: shared.cEyeC, cEyeC2: shared.cEyeC2, cEye: shared.cEye, cMisc: shared.cMisc });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${EYE_V}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCmpPos = cmpRest;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 cEyeC;\nuniform vec3 cEyeC2;\nuniform vec4 cEye;\nuniform vec4 cMisc;\nvarying vec3 vCmpPos;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n${EYE_F}`)
        // (le ciel de l'étable voilait de gris le haut d'un œil sombre)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.35;\n${eyeShineF()}`);
    };
    mat.customProgramCacheKey = () => 'rabbit-eye-v7';
    return mat;
  }
  if (role === 'eye') return mat; // (globes texturés : gardés tels quels, brillants)
  const keep = opts.keep ?? {};
  const spheres = [...(keep.spheres ?? [])];
  while (spheres.length < MAX_KEEP) spheres.push({ s: new THREE.Vector4(0, 0, 0, 0), l: 0 });
  const own = {
    cRole: { value: 1 },
    cTexMode: { value: opts.means && !card ? 1 : 0 },
    cMeans: { value: new THREE.Vector3(opts.means?.lo ?? -3, opts.means?.hi ?? -1, opts.contrast ?? 1) },
    cKeepS: { value: spheres.slice(0, MAX_KEEP).map((x) => (card ? new THREE.Vector4(0, 0, 0, 0) : x.s)) },
    cKeepL: { value: spheres.slice(0, MAX_KEEP).map((x) => x.l) },
    cKeepOpt: { value: new THREE.Vector4(0, keep.pink && !card ? 1 : 0, 0, 0) },
    // intérieur des oreilles : côté de la face rose (x vers l'extérieur, y en haut, z devant), force (0 : sans)
    cEarIn: { value: new THREE.Vector4(...(opts.earIn ?? [0, 0, 1]), opts.earIn && !card ? 1 : 0) },
    cEarGlow: { value: opts.earIn && !card ? (opts.earGlow ?? EAR_GLOW) : 0 },
  };
  const uniforms = { ...shared, ...own };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${REST_V}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${PUSH_V}\n${card ? GROUND_CARD_V : GROUND_V}`);
    addBelly(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_F}\n${DARK_FUR_F}`)
      .replace('#include <color_fragment>', card
        ? `#include <color_fragment>\nvec3 cardC0 = diffuseColor.rgb;\n${COLOR_F}\ndiffuseColor.rgb *= (0.93 + 0.26 * vCmpLow) * (0.76 + 0.3 * clamp(cardC0.r / max(cardC0.g, 0.05), 0.4, 1.0)) * (0.7 + 0.3 * (1.0 - pow(abs(vMapUv.x * 2.0 - 1.0), 2.0)));`
        : `#include <color_fragment>\n${COLOR_F}`)
      .replace('#include <lights_fragment_end>', card ? `#include <lights_fragment_end>\n${furSheenF('0.6')}` : `#include <lights_fragment_end>\n${earGlowF('vCmpPart.x', 'cEarInK', 'cEarGlow')}\n${furSheenF('(1.0 - cPlain)')}\nfloat cmpDark = furDark(diffuseColor.rgb) * (1.0 - cPlain);\n${darkGlossF({ dark: 'cmpDark' })}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.62, cHair.x), 0.45, cWet);');
    // (cartes : chaque mèche d'une teinte un peu à elle, ses bords un peu plus sombres que son milieu — une mèche ronde,
    // pas un ruban de papier d'une seule teinte vu de près)
    // (cartes : éclairées comme la peau où elles poussent, des deux côtés ; sinon le revers d'une carte est noir)
    // (et tournées vers la caméra et le ciel, comme un poil que la lumière traverse : la crinière vue de face, éclairée
    // par-devant, ne montre plus le revers sombre de ses mèches, ni la gorge le vert sombre du sol)
    // (bouts des brins : l'opacité de la texture devient une couverture partielle sur toute sa pente — le seuil d'origine
    // ne garde qu'un pixel de fondu au bord, des brins découpés au ciseau)
    addFineLight(sh);
    addFarCoat(sh, { species: 'rabbit', puff: card ? '0.0' : '(1.0 - cmpPart.z) * (1.0 - cmpPart.x) * (1.0 - 0.7 * cmpPart.w)' });
    sh.fragmentShader = rabbitTrim.trim(sh.fragmentShader, uniforms);
    if (a2c) sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a = smoothstep(0.1, 0.75, diffuseColor.a);\nif (diffuseColor.a < 0.04) discard;');
    if (card) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + vec3(0.0, 0.0, 0.9) + (viewMatrix * vec4(0.0, 0.6, 0.0, 0.0)).xyz);');
  };
  const cardKey = a2c ? 'rabbit-card-v18-a2c' : 'rabbit-card-v18';
  mat.customProgramCacheKey = () => `${card ? cardKey : 'rabbit-coat-v19'}|${rabbitTrim.keyOf(uniforms)}`;
  return mat;
}

// Une mèche vue à revers (bord des oreilles, silhouette) laisse passer la lumière : éclairée comme si elle nous faisait face.
const LOCK_LIGHT_V = /* glsl */ `
{
  vec3 lockV = normalize(-mvPosition.xyz);
  vNormal = normalize(vNormal + lockV * max(0.0, 0.3 - dot(normalize(vNormal), lockV)) * 1.5);
}`;

/**
 * Le pelage vu par ses mèches (furCards.js) : la matière coat, dont les sommets ne passent jamais sous le sol — la peau,
 * elle, n'est remontée que de l'épaisseur du poil de la race.
 */
export function rabbitLockCoat(coat) {
  return {
    get color() {
      return coat.color;
    },
    clone: () => coat.clone(),
    onBeforeCompile(sh, renderer) {
      coat.onBeforeCompile(sh, renderer);
      sh.vertexShader = sh.vertexShader.replace(GROUND_V, GROUND_CARD_V).replace('#include <fog_vertex>', `#include <fog_vertex>\n${LOCK_LIGHT_V}`);
    },
    customProgramCacheKey: () => `lock|${coat.customProgramCacheKey()}`,
  };
}
