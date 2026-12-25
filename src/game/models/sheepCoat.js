// Toison et robe du mouton réaliste (sheepReal.js), peintes par le shader de sa matière.
//
// Le GLB porte quatre masques par sommet (tools/mouton/wool.py), réunis ici en un attribut sheepMask : x = toison
// (1) ou peau nue (0), y = tête et oreilles, z = bas des membres, w = onglons. La texture d'origine (une photo de
// toison blanche, face blanche, pattes brunes) ne garde que son grain : chaque texel est rapporté à la luminance
// moyenne de sa région (sMeans), puis multiplié par la couleur voulue — laine de la robe, tête et pattes de la race
// (noires du suffolk, face nue blanche du cheviot…), onglons. Truffe rose des faces
// claires gardée ; les yeux sont de vrais globes (ruminantEyes.js).
// Par-dessus : laine bouclée (relief de petites boucles serrées, nez noir du Valais, agneaux), mèches de la laine
// longue (islandais : la toison du bas pend en jupe, déplacée dans le shader avant le squelette), laine du front
// (mérinos), genoux, jarrets et pieds noirs (nez noir), laine tondue (grain adouci, un peu plus claire).
// La matière garde son shader quand on la clone (Beauty.js : robe lustrée) : uniformes partagés, defines, clé.

import * as THREE from 'three';

import { isHigh } from '../gfx.js';
import { ruminantTrim } from './coatFeatures.js';
import { addFarCoat, withFringe } from './farCoat.js';
import { addBackLight } from './furLight.js';
import { hideFlatLocks } from './furLocks.js';
import { OWN_MARKS_F, makeMarkUniforms, ownMarksCall } from './ownMarks.js';
import { HOOF_CLEFT } from './ruminantHooves.js';
import { addBelly, bellyUniforms } from './roundBelly.js';
import { addWet, wetUniforms } from './wetCoat.js';
import { addRuminantLook, FAR_SLOT, ruminantLookUniforms } from './ruminantLook.js';
import { addSelfShadow, SELF_SHADOW_GAP } from './ruminantShadow.js';
import { woolTile } from './woolTile.js';

// (modelé commun des ruminants : occlusion cuite, lumière enveloppante de la laine, liseré — ruminantLook.js)
const SHEEP_LOOK = ruminantLookUniforms('sheep');

/** Uniformes d'un mouton (partagés par sa matière, son ombre et leurs clones). */
export function makeSheepUniforms() {
  return {
    ...makeMarkUniforms(), // (ses vraies marques, ownMarks.js)
    ...bellyUniforms(), // (ventre d'une femelle qui attend des petits, roundBelly.js)
    ...wetUniforms(), // (nouveau-né tout mouillé, wetCoat.js)
    sWool: { value: new THREE.Color(0xeee6d6) },
    sFace: { value: new THREE.Color(0xe8dccb) },
    sLeg: { value: new THREE.Color(0xe2d6c4) },
    sHoof: { value: new THREE.Color(0x3a302a) },
    // x : laine bouclée, y : mèches (laine longue), z : laine du front, w : laine du haut des pattes
    sWoolK: { value: new THREE.Vector4(0, 0, 0, 0) },
    // x : laine tondue (0 à 1, couleur et grain), y : genoux noirs, z : longueur de la laine longue (m), w : couché (0 à 1)
    sState: { value: new THREE.Vector4(0, 0, 0, 0) },
    // luminance moyenne de la texture : laine, tête, pattes (grain = texel ÷ moyenne)
    sMeans: { value: new THREE.Vector3(0.5, 0.55, 0.3) },
    // repères de repos : x ventre, y dos (hauteurs), z hanches, w épaules (en long)
    sLand: { value: new THREE.Vector4(0.3, 0.7, 0.35, -0.25) },
    // genou (carpe), jarret, boulet (hauteurs de repos), w : limite avant / arrière (en long)
    sKnee: { value: new THREE.Vector4(0.2, 0.25, 0.08, 0) },
    // tête : x en long des yeux, y hauteur des yeux, z bout du nez (en long), w hauteur du dessus du crâne
    sHead: { value: new THREE.Vector4(0.4, 0.62, 0.48, 0.7) },
    // volume de la toison (gonflée le long de la normale, avant le squelette) : x épaisseur du moment (m), y plis du cou
    // (m, mérinos), z bosses (0 à 1), w fréquence des bosses (1/m)
    sPuff: { value: new THREE.Vector4(0, 0, 0, 9) },
    // œil gauche au repos (x > 0 ; le droit en miroir) : centre et rayon ; naseau gauche
    sEye: { value: new THREE.Vector4(0.06, 0.76, 0.385, 0.015) },
    // onglons : milieu des pieds avant, arrière, hauteur de la couronne (ruminantHooves.js)
    sClaw: { value: new THREE.Vector3(0.09, 0.09, 0.05) },
    sNostril: { value: new THREE.Vector3(0.0125, 0.6735, 0.5045) },
    // x : toupet blanc bouclé du front (nez noir), y : longue laine qui tombe (boucles étirées vers le bas),
    // z : force des boucles (0 à 1), w : boucles par mètre
    sTuft: { value: new THREE.Vector4(0, 0, 0, 0) },
    sTile: { value: woolTile() },
  };
}

/** Couleurs et réglages d'une race (sheepBuild, src/sim/sheepLook.js) dans les uniformes. */
export function setSheepCoat(u, B) {
  const c = B.colors;
  u.sWool.value.setHex(c.wool);
  u.sFace.value.setHex(c.face);
  u.sLeg.value.setHex(c.leg);
  u.sHoof.value.setHex(c.hoof);
  u.sWoolK.value.set(B.curl ?? 0, B.long > 0 ? 1 : 0, B.headWool ?? 0, B.legWool ?? 0);
  u.sState.value.y = B.knees ? 1 : 0;
  u.sState.value.z = (B.long ?? 0) * LONG_SKIRT; // (la jupe du shader ne fait plus que du volume sous les mèches, ruminantHair.js)
  // (épaisseur du moment : posée par RealSheepAnim.applyFleece selon la toison ; ici, plis, bosses et fréquence)
  u.sPuff.value.set(u.sPuff.value.x, B.folds ?? 0, B.lumps ?? 0.3, B.lumpFreq ?? 9);
  u.sTuft.value.set(B.forelock ?? 0, B.long > 0 ? 1 : 0, B.clump ?? 1, B.clumpFreq ?? 24);
}

/** Part de la laine longue que porte la peau elle-même (la « jupe » du shader), sous ses mèches. */
export const LONG_SKIRT = 0.3;

/** Bosses lisses (0 à 1) : sNoiseV sur le processeur. */
const bumpAt = (x, y, z) => 0.5 + 0.25 * (Math.sin(x + 1.7 * y + 1.3 * z + 1.3) + Math.sin((-1.4 * x + 0.9 * y + 1.1 * z) * 1.31 + 4.1));

/**
 * Déplacement du sommet i par mètre de volume de la toison (le même que LONG_V : normale lissée ×
 * bosses × masque du tronc), dans le repère de repos ; pos : positions du gabarit (celles du shader). Renvoie out.
 */
export function puffAt(P, pos, i, B, out) {
  if (!P.puffN || !P.puffW) return out.set(0, 0, 0);
  const pm = P.puffW[i];
  const f = B.lumpFreq ?? 9;
  const x = pos[i * 3] * f;
  const y = pos[i * 3 + 1] * f;
  const z = pos[i * 3 + 2] * f;
  const lump = 1 + (B.lumps ?? 0) * (bumpAt(x, y, z) * 2 - 1);
  // (dessous du ventre gonflé à moitié, comme le shader)
  const ny = -P.puffN[i * 3 + 1];
  const t = Math.min(1, Math.max(0, (ny - 0.35) / 0.55));
  const under = 1 - 0.5 * t * t * (3 - 2 * t);
  return out.set(P.puffN[i * 3], P.puffN[i * 3 + 1], P.puffN[i * 3 + 2]).multiplyScalar(lump * pm * under);
}

/** Pli du cou (0 à 1) à la place z du mouton de mesures M : le même que LONG_V. */
export function neckFold(z, { shZ, eye }) {
  const { smoothstep } = THREE.MathUtils;
  return smoothstep(z, shZ - 0.02, shZ + 0.07) * (1 - smoothstep(z, eye.z - 0.21, eye.z - 0.13)) * (0.5 + 0.5 * Math.sin(z * 105));
}

/** Épaisseur (m) du toupet du nez noir en un point de la tête du mouton de mesures M : la même que LONG_V. */
export function tuftAt(B, { eye }, [x, y, z]) {
  const { smoothstep } = THREE.MathUtils;
  const top = smoothstep(y, eye.y + 0.008, eye.y + 0.03) * (1 - smoothstep(Math.abs(x), 0.03, 0.055));
  const front = (1 - smoothstep(z, eye.z + 0.005, eye.z + 0.04)) * smoothstep(z, eye.z - 0.11, eye.z - 0.07);
  return 0.022 * (B.forelock ?? 0) * top * front * (0.55 + 0.9 * bumpAt(x * 60, y * 60, z * 60));
}

const COMMON_V = /* glsl */ `
attribute vec4 sheepMask;
attribute float sheepTrunk;
attribute vec3 sheepPuffN;
attribute float sheepPuffW;
attribute float sheepEar;
uniform vec4 sState;
uniform vec4 sLand;
uniform vec4 sHead;
uniform vec4 sPuff;
uniform vec4 sTuft;
varying vec4 vSMask;
varying vec3 vSRest;
varying float vSEar;
#ifdef WOOL_CARDS
// (mèches de laine, sheepFleeceCards.js : chemin de leur racine jusqu'à la toison tondue, coupe du mouton et de chaque mèche)
attribute vec4 woolMove;
uniform float woolBare;
uniform float woolStub;
uniform float woolWorn;
uniform sampler2D woolCut;
varying float vWoolKeep;
varying float vWoolWaves;
varying vec3 vWoolTone;
#endif
float sHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// (bosses lisses et identiques sur le processeur, puffAt : le mouton couché est posé sur sa toison)
float sNoiseV(vec3 p) {
  return 0.5 + 0.25 * (sin(dot(p, vec3(1.0, 1.7, 1.3)) + 1.3) + sin(dot(p, vec3(-1.4, 0.9, 1.1)) * 1.31 + 4.1));
}
`;

// Avant le squelette (après la cible de forme) : position de repos pour les motifs ; laine longue qui pend.
const BEGIN_V = /* glsl */ `
vSMask = sheepMask;
vSRest = position;
vSEar = sheepEar;`;
const LONG_V = /* glsl */ `
#ifdef WOOL_CARDS
{
  // Mèche de laine : elle rentre avec la peau et ne garde que sa racine ; rasée, plus rien. (Teintes : fleece.js, CUT_F.)
  float cut = texture2D(woolCut, cardAt.xy).r;
  float bare = clamp(max(woolBare, cut * 2.0), -0.3, 1.0);
  transformed += woolMove.xyz * bare;
  float isWool = step(0.01, woolMove.w);
  vWoolWaves = woolMove.w;
  vWoolKeep = mix(1.0, woolStub * (1.0 - smoothstep(0.55, 0.9, cut)), max(0.0, bare) * isWool);
  vWoolTone = mix(vec3(1.0), mix(vec3(0.99, 0.97, 0.9), vec3(1.05, 1.03, 0.98), smoothstep(0.05, 0.45, cut)), woolWorn * isWool);
}
#else
if (sState.z > 0.0) {
  // Laine longue : la toison du tronc pend, plus bas sous le ventre et sur les flancs qu'au dos ; mèches de longueurs
  // inégales (graine du sommet). Ni la tête, ni le bas des pattes, ni le dos.
  float h = (position.y - sLand.x) / max(0.02, sLand.y - sLand.x);
  // (sheepTrunk : part du sommet portée par les os du tronc ; la laine d'un membre qui se lève ne pend pas en drapeau)
  float trunk = smoothstep(0.35, 0.8, sheepMask.x) * (1.0 - sheepMask.y) * (1.0 - sheepMask.z) * smoothstep(0.55, 0.95, sheepTrunk);
  float skirt = 1.0 - smoothstep(-0.2, 1.05, h);
  // (mèches de longueurs inégales, d'un sommet à l'autre : le bas de la toison s'effrange)
  float len = sState.z * trunk * (0.3 + 0.7 * skirt) * (0.55 + 0.9 * sHash(floor(position * 45.0)));
  // (vers le bas, un peu vers l'extérieur sur les côtés)
  // (tondue : plus de mèches ; couché : la laine s'étale au sol au lieu de pendre)
  transformed += vec3(sign(position.x) * len * 0.3 * skirt, -len * (0.25 + 0.75 * skirt) * (1.0 - 0.7 * sState.w), 0.0) * (1.0 - sState.x);
}
if (sPuff.x > 0.0 || sPuff.y > 0.0) {
  // Volume de la toison : le tronc et l'encolure (pas la tête, ni le bas des pattes, ni le creux de l'aisselle, porté par
  // le membre) gonflent le long de la normale de repos, en grosses bosses ; plis du cou du mérinos (anneaux).
  // (part du volume, lissée sur 9 cm par sheepReal.js puffWeights : pente douce vers l'épaule et la cuisse)
  float pm = sheepPuffW;
  float lump = 1.0 + sPuff.z * (sNoiseV(position * sPuff.w) * 2.0 - 1.0);
  float neckZ = smoothstep(sLand.w - 0.02, sLand.w + 0.07, position.z) * (1.0 - smoothstep(sHead.x - 0.21, sHead.x - 0.13, position.z));
  float fold = sPuff.y * neckZ * (0.5 + 0.5 * sin(position.z * 105.0));
  // (dessous du ventre : gonflé à moitié — le gabarit y a peu de sommets, et la toison poussée tout droit vers le bas en
  // faisait un ventre en facettes droites, vu du bas et au galop)
  float under = 1.0 - 0.5 * smoothstep(0.35, 0.9, -sheepPuffN.y);
  transformed += sheepPuffN * (sPuff.x * lump * under + fold) * pm;
}
if (sTuft.x > 0.0) {
  // Toupet du front (nez noir) : une touffe de laine bouclée entre les cornes, au-dessus des yeux.
  float tz = smoothstep(sHead.y + 0.008, sHead.y + 0.03, position.y) * (1.0 - smoothstep(0.03, 0.055, abs(position.x)))
    * (1.0 - smoothstep(sHead.x + 0.005, sHead.x + 0.04, position.z)) * smoothstep(sHead.x - 0.11, sHead.x - 0.07, position.z);
  transformed += normal * 0.022 * sTuft.x * tz * smoothstep(0.3, 0.7, sheepMask.y) * (0.55 + 0.9 * sNoiseV(position * 60.0));
}
#endif`;

const COMMON_F = /* glsl */ `
uniform vec3 sWool;
uniform vec3 sFace;
uniform vec3 sLeg;
uniform vec3 sHoof;
uniform vec4 sWoolK;
uniform vec4 sState;
uniform vec3 sMeans;
uniform vec4 sLand;
uniform vec4 sKnee;
uniform vec4 sHead;
uniform vec4 sEye;
uniform vec3 sClaw;
uniform vec3 sNostril;
uniform vec4 sTuft;
uniform sampler2D sTile;
varying vec4 vSMask;
varying vec3 vSRest;
varying float vSEar;
${HOOF_CLEFT}
float sHashF(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
${OWN_MARKS_F}
float sNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHashF(i), sHashF(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(sHashF(i + vec3(0.0, 1.0, 0.0)), sHashF(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(sHashF(i + vec3(0.0, 0.0, 1.0)), sHashF(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(sHashF(i + vec3(0.0, 1.0, 1.0)), sHashF(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
// Boucles de la toison (woolTile.js) : pente (xy, dans le repère des UV), hauteur (z), creux (w : 0 au fond). La peau du
// modèle est dépliée à plat, 1 UV ≈ 1,5 m ; la laine longue étire les boucles vers le bas.
vec4 sWoolAt(vec2 uv) {
  vec2 k = sTuft.w * 0.25 * mix(vec2(1.0), vec2(1.5, 0.45), sTuft.y);
  vec4 t = texture2D(sTile, uv * k);
  vec4 w = vec4(t.xy * 2.0 - 1.0, t.zw);
#ifdef SHEEP_CLUMP_FINE
  // (de près : les brins, une deuxième fois plus petits)
  vec4 f = texture2D(sTile, uv.yx * k.yx * 3.1 + 0.37);
  w += vec4((f.yx * 2.0 - 1.0) * 0.5, (f.z - 0.5) * 0.25, (f.w - 1.0) * 0.35);
#endif
  return w;
}
vec4 sWoolT = vec4(0.0, 0.0, 0.5, 1.0);
float sWoolS = 0.0;
`;

const COLOR_F = /* glsl */ `
{
  vec3 c0 = diffuseColor.rgb;
  vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float lum0 = dot(c0, LUM);
  vec3 p = vSRest;
  float wool = smoothstep(0.3, 0.7, vSMask.x);
  float head = smoothstep(0.3, 0.7, vSMask.y) * (1.0 - wool);
  float leg = smoothstep(0.3, 0.7, vSMask.z) * (1.0 - wool);
  float hoof = smoothstep(0.4, 0.7, vSMask.w);
  float dEye = length(vec3(abs(p.x), p.yz) - sEye.xyz) / sEye.w;
  // Laine du front et des joues (mérinos) : derrière les yeux, au-dessus d'eux.
  if (sWoolK.z > 0.0) {
    float cap = smoothstep(sHead.y - 0.01, sHead.y + 0.03, p.y) * (1.0 - smoothstep(sHead.x - 0.035, sHead.x + 0.005, p.z));
    float cheek = (1.0 - smoothstep(sHead.x - 0.07, sHead.x - 0.02, p.z));
    float hw = clamp(max(cap, cheek * 0.8) * sWoolK.z * 1.4, 0.0, 1.0) * head;
    wool = max(wool, hw);
    head *= 1.0 - hw;
  }
  // La laine de l'encolure commence juste derrière les oreilles et la mâchoire, dans toutes les races.
  {
    vec2 back = sHead.xy - p.zy;
    float nape = max(smoothstep(0.06, 0.08, back.x + 0.35 * back.y), smoothstep(0.01, 0.03, 0.75 * back.x + back.y - 0.063)) * head;
    wool = max(wool, nape);
    head *= 1.0 - nape;
  }
  // Nez noir du Valais : laine blanche sur le front et les joues ; museau, tour des yeux et oreilles noirs.
  if (sTuft.x > 0.0) {
    float muzzle = smoothstep(0.025, 0.045, p.z - sHead.x + 0.25 * (sHead.y - p.y) - max(0.0, sHead.y - p.y - 0.1));
    float ring = 1.0 - smoothstep(2.2, 3.0, dEye);
    float ear = smoothstep(0.068, 0.078, abs(p.x));
    float tuft = head * sTuft.x * (1.0 - max(max(muzzle, ring), ear));
    wool = max(wool, tuft);
    head *= 1.0 - tuft;
  }
  // Laine du haut des pattes (mérinos) : jusqu'au-dessus du genou / du jarret.
  if (sWoolK.w > 0.0) {
    float front = step(sKnee.w, p.z);
    float kneeY = mix(sKnee.y, sKnee.x, front);
    float lw = smoothstep(kneeY + 0.01, kneeY + 0.07, p.y) * sWoolK.w * leg;
    wool = max(wool, lw);
    leg *= 1.0 - lw;
  }
  // Grain de la texture rapporté à la moyenne de sa région.
  float mean = mix(mix(sMeans.x, sMeans.z, leg), sMeans.y, head);
  float detail = clamp(lum0 / max(0.05, mean), 0.35, 1.6);
  // (l'œil peint de la photo s'efface sous le vrai : ruminantEyes.js)
  detail = mix(1.0, detail, smoothstep(2.0, 3.6, dEye));
  vec3 skin = mix(sLeg, sFace, head / max(0.001, head + leg));
  skin = head + leg > 0.001 ? skin : sFace;
  if (sState.y > 0.5) {
    // Nez noir du Valais : genoux (devant) et jarrets (derrière), pieds noirs.
    float front = step(sKnee.w, p.z);
    float kneeY = mix(sKnee.y, sKnee.x, front);
    float knee = 1.0 - smoothstep(0.03, 0.055, abs(p.y - kneeY));
    float foot = 1.0 - smoothstep(sKnee.z * 0.8, sKnee.z * 1.25, p.y);
    skin = mix(skin, sFace, max(knee, foot) * leg);
  }
  float sh = sState.x * wool;
  vec3 wc = sWool;
  // (la tête et les membres du gabarit : la laine qui les couvre en fait partie)
  float ownHead = smoothstep(0.3, 0.7, vSMask.y);
  ${ownMarksCall(['wc', 'skin'], 'p', 'vec4(ownHead * smoothstep(0.068, 0.078, abs(p.x)), 0.0, ownHead, smoothstep(0.3, 0.7, vSMask.z))')}
  // Boucles : creux plus sombres et plus chauds (suint), bout des mèches plus clair ; salissures par grandes plages, le
  // dessous plus terreux que le dos.
  sWoolS = mix(0.8, 1.0, sTuft.z) * (1.0 + 0.35 * sWoolK.x) * wool * (1.0 - 0.75 * sh);
  sWoolT = sWoolAt(vMapUv);
  fcRead(p, vec3(0.0, -1.0, 0.0));
  {
    float hollow = (1.0 - clamp(sWoolT.w, 0.0, 1.0)) * min(1.0, sWoolS);
    wc = mix(wc, wc * vec3(0.5, 0.43, 0.34), min(1.0, hollow * 1.35));
    wc *= 1.0 + (sWoolT.z - 0.55) * 0.6 * min(1.0, sWoolS);
    float low = 1.0 - smoothstep(sLand.x - 0.03, mix(sLand.x, sLand.y, 0.55), p.y);
    float soil = smoothstep(0.35, 0.8, sNoise(p * 7.0) * 0.6 + sNoise(p * 19.0 + 5.0) * 0.4) * 0.35 + low * 0.45;
    wc *= mix(vec3(1.0), vec3(0.86, 0.78, 0.66), soil * wool * (1.0 - 0.6 * sh));
  }
  // (laine tondue : rase, un peu plus claire, grain adouci)
  wc = mix(wc, wc * 1.05 + 0.012, sh);
  vec3 col = mix(skin, wc, wool);
  col = mix(col, sHoof, hoof);
  col *= 1.0 - 0.85 * hoof * hoofCleft(vSRest, sClaw, sKnee.w);
  // (la laine garde tout son grain, c'est lui qui la rend laineuse ; tondue, peau claire : grain adouci)
  float l = dot(col, LUM);
  float d = mix(detail, sqrt(detail), max(sh, smoothstep(0.35, 0.8, l) * (1.0 - wool) * 0.6));
  // (laine en grappes : le grain froissé de la photo s'efface sous les grappes)
  d = mix(d, sqrt(sqrt(d)), wool * 0.75);
  col = min(col * d, vec3(1.0));
  // Truffe rose des faces claires : couleur du fichier.
  float pink = smoothstep(0.3, 0.7, vSMask.y) * smoothstep(0.05, 0.12, c0.r - c0.g) * step(0.45, dot(sFace, LUM)) * smoothstep(2.0, 3.6, dEye);
  diffuseColor.rgb = mix(col, c0, pink * 0.85);
  // Naseau : fente sombre qui remonte vers l'extérieur.
  {
    vec3 q = vec3(abs(p.x), p.yz) - sNostril;
    float slit = length(vec2(q.y - q.x * 0.55, q.x + q.y * 0.55) / vec2(0.0036, 0.0075));
    float hole = (1.0 - smoothstep(0.55, 1.1, slit)) * (1.0 - smoothstep(0.012, 0.02, length(q))) * smoothstep(0.3, 0.7, vSMask.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.008, 0.008), hole * 0.92);
  }
  // (modelé, ruminantLook.js : truffe humide, onglons satinés, pas de liseré sur la face rase)
  float nose = smoothstep(0.3, 0.7, vSMask.y) * (1.0 - wool) * smoothstep(sHead.z - 0.035, sHead.z - 0.01, p.z);
  ruWet = nose * 0.85;
  ruHoof = hoof;
  ruBare = max(nose, hoof) + (1.0 - wool) * 0.4 * (1.0 - max(nose, hoof));
  ruSkin = max(nose, hoof);
  // (robe de loin, farCoat.js : laine en grappes ; face et pattes rases, à moitié ; dessous terreux)
  ruFar = fcFar;
  float hl = (p.y - sLand.x) / max(0.02, sLand.y - sLand.x);
  fcBody = vec4(mix(0.35, 1.0, wool) * (1.0 - 0.7 * sh) * (1.0 - max(nose, hoof)), leg * (1.0 - smoothstep(0.02, 0.2, p.y)),
    (1.0 - smoothstep(-0.05, 0.45, hl)) * wool, smoothstep(0.65, 1.0, hl) * wool);
  fcEdge = wool * (1.0 - 0.8 * sh) * (1.0 - head);
}`;

// Relief de la laine en grappes, bouclée ou longue, après la carte de normales de la matière (dérivées d'écran) ; les
// plis de la photo (carte de normales) s'effacent sous les grappes.
const BUMP_F = /* glsl */ `
if (sWoolS > 0.001) {
  normal = normalize(mix(normal, nonPerturbedNormal, 0.75 * min(1.0, sWoolS)));
  mat3 sFrame = getTangentFrame(-vViewPosition, normal, vMapUv);
  normal = normalize(sFrame * vec3(sWoolT.xy * sWoolS * 1.5, 1.0));
}`;

/**
 * Matière du mouton : la photo de toison du GLB (src : matière d'origine, sa texture et sa carte de normales sont
 * partagées), recolorée par le shader. Renvoie { mat, depth } (depth : matière de l'ombre, même laine longue).
 */
export function sheepMaterial(src, uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    map: src?.map ?? null,
    normalMap: src?.normalMap ?? null,
    roughness: 0.92,
    metalness: 0,
    name: 'sheep_wool',
    // (comme le GLB : les oreilles sont des lambeaux minces, vus des deux côtés)
    side: THREE.DoubleSide,
  });
  if (src?.normalScale) mat.normalScale.copy(src.normalScale);
  withFringe(mat);
  // (grappes de laine en deux tailles en qualité haute ; une seule sur téléphone)
  const fine = isHigh();
  if (fine) mat.defines = { SHEEP_CLUMP_FINE: '' };
  const vert = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEGIN_V}`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\n${LONG_V}`);
    addBelly(sh);
    addWet(sh);
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    vert(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_F}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR_F}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP_F}`);
    addRuminantLook(sh, SHEEP_LOOK);
    addBackLight(sh, { ear: 'smoothstep(0.3, 0.7, vSEar)' });
    addFarCoat(sh, { species: 'sheep', slot: FAR_SLOT, puff: 'sheepPuffW * (1.0 - sState.x)' });
    hideFlatLocks(sh);
    sh.fragmentShader = ruminantTrim.trim(sh.fragmentShader, uniforms);
  };
  mat.customProgramCacheKey = () => `sheep-wool-v14${fine ? '-fine' : ''}${ruminantTrim.keyOf(uniforms)}`;
  mat.userData.sheepUniforms = uniforms;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    vert(sh);
    // (ombre des oreilles reculée : plus de strie sur la tête claire — ruminantShadow.js)
    addSelfShadow(sh, 'smoothstep(0.15, 0.5, sheepEar)', SELF_SHADOW_GAP.sheep);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSMask;\nvarying vec3 vSRest;');
  };
  depth.customProgramCacheKey = () => 'sheep-wool-depth-v6';
  return { mat, depth };
}

/** Cornes : couleur de la race, anneaux de croissance le long de la corne (u de la texture : le long de la corne). */
export function hornMaterial(color) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, name: 'sheep_horn' });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHornUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHornUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHornUv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // anneaux serrés près de la base, plus espacés vers la pointe ; pointe plus claire
  float u = vHornUv.x;
  float ring = 0.5 + 0.5 * sin(u * 70.0 + sin(u * 9.0) * 2.0);
  diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.2, 0.8, ring)) * mix(0.85, 1.12, smoothstep(0.55, 1.0, u));
}`);
  };
  mat.customProgramCacheKey = () => 'sheep-horn-v1';
  return mat;
}

/**
 * Matière de l'ombre des cornes : reculée comme celle des oreilles (ruminantShadow.js). unit : 1 / échelle des cornes
 * dans le repère du mouton (maillage à part, enfant de l'os de la tête).
 */
export function hornDepthMaterial(unit) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.rUnit = { value: unit };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float rUnit;');
    addSelfShadow(sh, '1.0', SELF_SHADOW_GAP.sheep, 'rUnit');
  };
  depth.customProgramCacheKey = () => 'sheep-horn-depth-v1';
  return depth;
}
