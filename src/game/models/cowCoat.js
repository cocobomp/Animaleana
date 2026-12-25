// Robe des vaches réalistes (cowReal.js), peinte par le shader de leur matière.
//
// La photo d'origine de la robe (pie rouge pour la vache de Lyndon Daniels, brun uni pour le taureau Rocketbox) n'est
// plus recolorée telle quelle : tools/vache/tex.mjs en a tiré une carte de GRAIN (chaque texel rapporté à la moyenne
// locale de sa classe — poil foncé, poil clair, peau, corne, onglon — : ni taches ni ombres de la photo ne restent ;
// gris neutre 0,5) et un MASQUE (rangé dans l'emplacement « occlusion » du GLB : R champ des taches de la photo, G peau
// rose du mufle et des oreilles, B couleurs gardées — bouche, cils, yeux peints du taureau). La robe est donc peinte ici,
// d'après la race, sur des régions propres :
// - unie (Charolaise, Highland, Hérens, Wagyu, Angus, Retinta ; Canadienne avec son mufle clair) ;
// - pie (Prim'Holstein, Normande, Bretonne pie noire) : taches du champ R, seuil de la race (plus ou moins de couleur,
//   bord net, un peu dentelé) ; sur le taureau, qui n'a pas de taches, taches calculées sur la position de repos.
//   Normande : lunettes foncées autour des yeux, bringé en fines stries verticales dans les taches. Prim'Holstein :
//   bas des pattes, ventre et toupillon blancs ;
// - Hereford : rouge ; tête, crête de l'encolure, fanon et poitrail, ventre, bas des pattes et toupillon blancs.
// Puis : mufle (peau, couleur de la race), intérieur des oreilles, mamelle, cornes (claires, pointe foncée), onglons.
// Poil long (Highland) : le tronc gonfle et pend un peu (avant le squelette), mèches dessinées par le shader et par les
// cartes de ruminantHair.js (cowReal.js).
// La matière garde son shader quand on la clone (Beauty.js : robe lustrée) : uniformes partagés, clé de programme.

import * as THREE from 'three';
import { ruminantTrim } from './coatFeatures.js';
import { eyeShineF } from './eyeShine.js';
import { addFarCoat } from './farCoat.js';
import { addBackLight } from './furLight.js';
import { OWN_MARKS_F, makeMarkUniforms, ownMarksCall } from './ownMarks.js';
import { addBelly, bellyUniforms } from './roundBelly.js';
import { addWet, wetUniforms } from './wetCoat.js';
import { addRuminantLook, FAR_SLOT, ruminantLookUniforms } from './ruminantLook.js';
import { addSelfShadow, SELF_SHADOW_GAP } from './ruminantShadow.js';

// (modelé commun des ruminants : occlusion cuite, lumière enveloppante, liseré, mufle humide — ruminantLook.js)
const COW_LOOK = ruminantLookUniforms('cow');

export const COW_PATTERNS = { solid: 0, pie: 1, hereford: 2 };

/**
 * Facteur du grain hors des taches puis dans les taches (× sur detail). 1 partout : la carte de la vache est peinte
 * (tools/vache/hd/peindre.py), à la même moyenne partout, et la photo du taureau n'a pas de taches. (La photo d'avant
 * demandait un rapport de 1,10 : ses taches se devinaient sous les robes unies.)
 */
export const COW_GRAIN = { cow: [1, 1], bull: [1, 1] };

/** Uniformes d'une vache (partagés par sa matière, son ombre et leurs clones). */
export function makeCowUniforms() {
  return {
    ...makeMarkUniforms(), // (ses vraies marques, ownMarks.js)
    ...bellyUniforms(), // (ventre d'une femelle qui attend des petits, roundBelly.js)
    ...wetUniforms(), // (nouveau-né tout mouillé, wetCoat.js)
    cBase: { value: new THREE.Color(0x6b3f25) },
    cWhite: { value: new THREE.Color(0xf2eee6) },
    cTan: { value: new THREE.Color(0x3b2316) },
    cNose: { value: new THREE.Color(0xd8a596) },
    cHoof: { value: new THREE.Color(0x2c2522) },
    cHorn: { value: new THREE.Color(0xd8cbb0) },
    cHornTip: { value: new THREE.Color(0x3a3028) },
    cUdder: { value: new THREE.Color(0xe0aa9c) },
    // x : motif (COW_PATTERNS), y : poil long (m), z : veau (0-1), w : couchée (0-1)
    cStyle: { value: new THREE.Vector4(0, 0, 0, 0) },
    // x : seuil des taches (0,5 : la photo), y : lunettes, z : bringé, w : bas des pattes et toupillon blancs
    cPie: { value: new THREE.Vector4(0.5, 0, 0, 0) },
    // x : mufle clair, y : taches du masque (1) ou calculées (0), z : graine des taches calculées, w : robe claire (0-1)
    cMark: { value: new THREE.Vector4(0, 1, 0, 0) },
    // grain : facteur hors des taches de la photo (x) et dans les taches (y) — COW_GRAIN
    cGrain: { value: new THREE.Vector4(1, 1, 0, 0) },
    // repères de repos : x ventre, y dos (hauteurs), z hanches, w épaules (en long)
    cLand: { value: new THREE.Vector4(0.6, 1.3, -0.7, 0.5) },
    // genou (carpe), jarret, boulet (hauteurs de repos), w : haut du toupillon (hauteur)
    cKnee: { value: new THREE.Vector4(0.45, 0.55, 0.12, 0.6) },
    // tête : x en long des yeux, y hauteur des yeux, z bout du nez (en long), w hauteur du dessus du crâne
    cHead: { value: new THREE.Vector4(0.85, 1.25, 1.05, 1.35) },
    // œil gauche au repos (x > 0) et rayon des lunettes
    cEye: { value: new THREE.Vector4(0.14, 1.25, 0.85, 0.07) },
    // mèches du gros plan (cowCards.js) : w 1 quand elles couvrent la peau, x clarté de la peau dessous ; y 1 pour la robe
    // peinte sur les mèches, z leur clarté dans les creux du corps
    cCard: { value: new THREE.Vector4(1, 0, 1, 0) },
  };
}

/** Couleurs et réglages d'une race (cowBuild, src/sim/cowLook.js) dans les uniformes. */
export function setCowCoat(u, B, kind = 'cow') {
  const c = B.colors;
  u.cBase.value.setHex(c.base);
  u.cWhite.value.setHex(c.white);
  u.cTan.value.setHex(c.tan);
  u.cNose.value.setHex(c.nose);
  u.cHoof.value.setHex(c.hoof);
  u.cHorn.value.setHex(c.horn);
  u.cHornTip.value.setHex(c.hornTip);
  u.cUdder.value.setHex(c.udder);
  u.cStyle.value.x = COW_PATTERNS[B.pattern] ?? 0;
  // (le corps ne gonfle qu'un peu : ce sont les mèches en cartes, cowReal.js, qui font le poil long)
  u.cStyle.value.y = (B.hair ?? 0) * 0.32;
  u.cStyle.value.z = B.calf ? 1 : B.stage === 'young' ? 0.45 : 0;
  // (taureau : taches calculées, plus claires en moyenne que celles de la photo — seuil abaissé, sinon la Prim'Holstein
  // était presque toute blanche ; seuil propre à la race s'il le faut : la Bretonne pie noire était toute noire)
  u.cPie.value.set(kind === 'bull' ? B.bullPie ?? (B.pie ?? 0.5) - 0.15 : B.pie ?? 0.5, B.lunettes ?? 0, B.brindle ?? 0, B.whiteLegs ?? 0);
  const l = (h) => 0.2126 * ((h >> 16) & 255) / 255 + 0.7152 * ((h >> 8) & 255) / 255 + 0.0722 * (h & 255) / 255;
  const k = COW_GRAIN[kind] ?? COW_GRAIN.cow;
  u.cGrain.value.set(k[0], k[1], 0, 0);
  u.cMark.value.set(B.muzzleRing ?? 0, kind === 'bull' ? 0 : 1, (B.breed?.length ?? 3) * 1.7, B.pattern === 'solid' ? Math.min(1, Math.max(0, (l(c.base) - 0.3) / 0.4)) : 0);
}

const COMMON_V = /* glsl */ `
attribute vec4 cowMask;
attribute vec4 cowPart;
attribute vec4 cowAux;
uniform vec4 cStyle;
uniform vec4 cLand;
varying vec4 vCMask;
varying vec4 vCPart;
varying vec4 vCAux;
varying vec3 vCRest;
float cHashV(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}`;

const BEGIN_V = /* glsl */ `
vCMask = cowMask;
vCPart = cowPart;
vCAux = cowAux;
vCRest = position;`;

// Poil long (Highland) : après les cibles de forme, avant le squelette (il suit le corps) : le tronc et le haut des
// membres gonflent, le bas des flancs pend en jupe, la culotte à l'arrière des cuisses.
const LONG_V = /* glsl */ `
if (cStyle.y > 0.0) {
  float h = (position.y - cLand.x) / max(0.02, cLand.y - cLand.x);
  float trunk = smoothstep(0.3, 0.85, cowPart.w) * (1.0 - cowMask.y) * (1.0 - cowMask.z) * (1.0 - cowPart.y) * (1.0 - cowPart.z);
  float skirt = 1.0 - smoothstep(-0.25, 0.9, h);
  float rump = smoothstep(cLand.z + 0.15, cLand.z - 0.1, position.z);
  float len = cStyle.y * trunk * (0.35 + 0.65 * max(skirt, rump * 0.8)) * (0.7 + 0.6 * cHashV(floor(position * 30.0)));
  transformed += vec3(sign(position.x) * len * 0.45, -len * (0.25 + 0.75 * skirt) * (1.0 - 0.7 * cStyle.w), -len * 0.25 * rump);
}`;

const COMMON_F = /* glsl */ `
uniform vec3 cBase;
uniform vec3 cWhite;
uniform vec3 cTan;
uniform vec3 cNose;
uniform vec3 cHoof;
uniform vec3 cHorn;
uniform vec3 cHornTip;
uniform vec3 cUdder;
uniform vec4 cStyle;
uniform vec4 cPie;
uniform vec4 cMark;
uniform vec4 cGrain;
uniform vec4 cLand;
uniform vec4 cKnee;
uniform vec4 cHead;
uniform vec4 cEye;
uniform vec4 cCard;
varying vec4 vCMask;
varying vec4 vCPart;
varying vec4 vCAux;
varying vec3 vCRest;
float cUnder = 0.0;
float cNoHair = 0.0;
float cHashF(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
${OWN_MARKS_F}
float cNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHashF(i), cHashF(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(cHashF(i + vec3(0.0, 1.0, 0.0)), cHashF(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(cHashF(i + vec3(0.0, 0.0, 1.0)), cHashF(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(cHashF(i + vec3(0.0, 1.0, 1.0)), cHashF(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
// Mèches du poil long : bruit étiré vers le bas.
float cLocks(vec3 p) {
  return cNoise(vec3(p.x * 60.0, p.y * 5.0, p.z * 60.0)) * 0.55 + cNoise(vec3(p.x * 140.0, p.y * 11.0, p.z * 140.0)) * 0.45;
}
float cFade(vec3 p) {
  return 1.0 - smoothstep(0.12, 0.4, length(fwidth(p)) * 40.0);
}`;

const COLOR_F = /* glsl */ `
{
  vec3 c0 = diffuseColor.rgb;
  vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  #ifdef USE_AOMAP
  // (mèches : le masque à sa pleine finesse, elles s'arrêtent au bord exact des taches et du mufle)
  vec3 mk = cCard.y > 0.5 ? textureLod(aoMap, vAoMapUv, 1.0).rgb : texture2D(aoMap, vAoMapUv).rgb;
  #else
  vec3 mk = vec3(0.5, 0.0, 0.0);
  #endif
  vec3 p = vCRest;
  float head = smoothstep(0.3, 0.7, vCMask.y);
  float leg = smoothstep(0.3, 0.7, vCMask.z) * (1.0 - head);
  // Poil couché vers l'arrière et le bas (vers le bas sur les membres) : bord des taches en touffes, traînées fines.
  vec3 hairDir = normalize(mix(vec3(0.0, -0.4, -1.0), vec3(0.0, -1.0, -0.1), leg));
  fcRead(p, hairDir);
  // (de loin, farCoat.js : le bord des taches suit les touffes, de 2 à 4 cm)
  float farEdge = fcFar * (1.0 - cCard.y) * (fcA.x * 0.7 + fcA.w * 0.3 - 0.5);
  float hoof = smoothstep(0.35, 0.7, vCMask.w);
  float horn = smoothstep(0.3, 0.7, vCPart.x);
  float udder = smoothstep(0.25, 0.7, vCPart.y);
  float tail = smoothstep(0.3, 0.7, vCPart.z);
  float ear = smoothstep(0.3, 0.7, vCAux.x);
  float skin = smoothstep(0.35, 0.75, mk.g) * (1.0 - horn) * (1.0 - hoof);
  float keep = smoothstep(0.3, 0.7, mk.b);
  float muzzle = head * (1.0 - ear) * smoothstep(cHead.z - 0.14, cHead.z - 0.05, vCRest.z);
  // (mèches : de la couleur du poil, même sur la peau des oreilles et des paupières ; aucune sur le mufle ni en bouche)
  skin *= mix(1.0, muzzle, cCard.y);
  cNoHair = cCard.y * step(0.12, max(skin, keep) * muzzle);
  // Grain (carte de tools/vache/tex.mjs : 0,5 = la moyenne de sa classe), même moyenne dans les anciennes taches de la
  // photo et hors taches (COW_GRAIN : plus de taches fantômes sur les robes unies).
  float detail = clamp(dot(c0, LUM) * 2.0, 0.45, 1.7) * mix(cGrain.x, cGrain.y, smoothstep(0.4, 0.6, mk.r));
  // (repères : le tronc entre les épaules et les hanches ; dessous du ventre ; bas des pattes sous le genou / jarret)
  float L = max(0.1, cLand.w - cLand.z);
  float trunkZ = smoothstep(cLand.z - 0.06, cLand.z + 0.1, p.z) * (1.0 - smoothstep(cLand.w - 0.1, cLand.w + 0.06, p.z));
  float hl = (p.y - cLand.x) / max(0.02, cLand.y - cLand.x);
  float front = step(mix(cLand.z, cLand.w, 0.5), p.z);
  float kneeY = mix(cKnee.y, cKnee.x, front);
  float n2 = cNoise(p * 9.0 + 5.0);
  // (bas des pattes blanc : bord net, un peu irrégulier — sur 9 cm, il faisait une bande grise au genou)
  float lowLeg = leg * (1.0 - smoothstep(kneeY - 0.012, kneeY + 0.012, p.y + (n2 - 0.5) * 0.05 + farEdge * 0.09));
  // Ventre blanc (Prim'Holstein, Hereford) : une ligne nette et irrégulière, plus haute au milieu du ventre, qui s'efface
  // vers la mamelle et remonte un peu sous le poitrail ; ni les membres ni la tête (ils passent sous la ligne d'un coup).
  // La rampe d'avant (28 % de la hauteur du tronc, tache effacée à 80 %) faisait un dégradé gris sale au bas du flanc.
  float zr = (p.z - cLand.z) / L;
  float wbH = (cStyle.x > 1.5 ? 0.3 : 0.22) * smoothstep(-0.05, 0.3, zr) * (1.0 - smoothstep(1.1, 1.45, zr));
  // (il descend un peu sur le haut du membre et s'y arrête sans ligne : coupé net au masque des pattes, la tache noire du
  // coude finissait en triangle au bord droit)
  float legIn = leg * smoothstep(0.02, 0.3, (n2 - 0.5) * 0.5 - hl);
  float wb = wbH + (cNoise(p * vec3(2.4, 2.0, 3.4) + 7.0) - 0.5) * 0.3 + (cNoise(p * vec3(6.0, 4.0, 8.0) + 3.0) - 0.5) * 0.14
    + (n2 - 0.5) * 0.04 + farEdge * 0.16 - hl - legIn * 0.8 - head * 2.0 - tail * 2.0;
  float bellyEdge = mix(0.012, 0.045, fcFar);
  float bellyW = smoothstep(-bellyEdge, bellyEdge, wb) * (1.0 - udder);
  float tuft = tail * (1.0 - smoothstep(cKnee.w - 0.04, cKnee.w + 0.08, p.y));
  vec3 hairQ = p - hairDir * dot(p, hairDir) * 0.88;
  float hairFw = length(fwidth(p));
  float hairN = 0.0;
  float hairEdge = 0.0;
  // (brins de près seulement : de loin, ils sont effacés, autant ne pas les calculer)
  if (fcFar < 1.0) {
    hairN = (cNoise(hairQ * 300.0 + 2.0) - 0.5) * (1.0 - smoothstep(0.35, 1.1, hairFw * 300.0));
    hairEdge = ((cNoise(hairQ * 85.0) - 0.5) * 0.9 + hairN) * (1.0 - smoothstep(1.0, 2.4, hairFw * 85.0)) * (1.0 - cCard.y) * (1.0 - fcFar);
  }
  vec3 col = cBase;
  float pat = cStyle.x;
  float lun = 0.0;
  if (pat > 0.5 && pat < 1.5) {
    // Pie : taches du masque (la photo de la vache) ou calculées (taureau), seuil de la race, bord net un peu dentelé.
    float f;
    if (cMark.y > 0.5) {
      // (oreilles de la couleur des taches, comme les vraies ; mouchetées, leur creux faisait une plaie)
      f = max(mk.r + (n2 - 0.5) * 0.05, ear);
    } else {
      // (taches de 25 à 50 cm sur le corps du taureau, trois octaves ; à la fréquence d'avant — p × (2,4 ; 2,0 ; 1,6), deux
      // octaves —, une seule tache couvrait le dos : selle noire de la Prim'Holstein, Normande brune unie à ventre blanc)
      vec3 q = p * vec3(4.4, 3.6, 2.9) + vec3(cMark.z, 1.3, 2.7);
      f = cNoise(q) * 0.58 + cNoise(q * 2.1 + 4.0) * 0.28 + cNoise(q * 4.3 + 9.0) * 0.14 + (n2 - 0.5) * 0.05;
      // (calculées : ventre blanc sous sa ligne nette — la rampe sur le bas du tronc blanchissait toute la moitié basse —,
      // liste blanche sur la face, oreilles de couleur)
      f -= bellyW * 0.6 + head * (1.0 - smoothstep(0.03, 0.07, abs(p.x))) * smoothstep(cHead.x - 0.05, cHead.x + 0.05, p.z) * 0.8;
      f = max(f, ear);
    }
    // (de loin : un bord fondu sur 2 cm quelle que soit la pente du masque, dentelé par les touffes)
    float slope = length(vec2(dFdx(f), dFdy(f))) / max(1e-5, fcPx);
    float soft = mix(0.025, clamp(slope * 0.012, 0.035, 0.13), fcFar);
    f += hairEdge * 0.045 * (1.0 - 0.5 * head) + farEdge * 0.4 * (1.0 - 0.6 * head);
    float spot = smoothstep(cPie.x - soft, cPie.x + soft, f);
    // (Prim'Holstein : bas des pattes, ventre et toupillon blancs)
    spot *= 1.0 - cPie.w * max(lowLeg, max(tuft, bellyW));
    vec3 sc = cBase;
    if (cPie.z > 0.0) {
      // Bringé (Normande) : fines stries verticales, irrégulières, plus foncées, dans les taches.
      float s = cNoise(vec3(p.x * 9.0, p.y * 2.2, p.z * 26.0)) * 0.7 + cNoise(vec3(p.x * 20.0, p.y * 4.0, p.z * 55.0)) * 0.3;
      sc = mix(cBase, cTan, smoothstep(0.52, 0.72, s) * cPie.z);
    }
    col = mix(cWhite, sc, spot);
    if (cPie.y > 0.0) {
      // Lunettes (Normande) : le tour des yeux foncé, bord irrégulier.
      vec3 e = vec3(abs(p.x), p.y, p.z);
      float dE = distance(e, cEye.xyz) + (n2 - 0.5) * cEye.w * 0.4;
      // (taureau : tache allongée vers l'arrière et le haut, bord irrégulier — ronde et nette autour de l'œil, elle
      // faisait un monocle)
      float bull = 1.0 - cMark.y;
      vec3 dv = e - cEye.xyz;
      dv.z *= dv.z < 0.0 ? 0.62 : 1.15;
      dv.y *= dv.y > 0.0 ? 0.85 : 1.25;
      float dB = length(dv) + (cNoise(p * 24.0 + 3.0) - 0.5) * cEye.w * 0.8 + (n2 - 0.5) * cEye.w * 0.3;
      dE = mix(dE, dB, bull);
      lun = head * (1.0 - ear) * (1.0 - smoothstep(cEye.w * mix(0.75, 0.8, bull), cEye.w * mix(1.0, 1.25, bull), dE)) * cPie.y;
      col = mix(col, cTan, lun);
    }
  } else if (pat > 1.5) {
    // Hereford : rouge ; tête, crête de l'encolure, fanon et poitrail, ventre, bas des pattes et toupillon blancs.
    // (membres franchement retirés du poitrail et du ventre blancs, dès leur attache — legU — : l'avant-bras et la cuisse
    // restent rouges jusqu'au genou et au jarret, chaussette blanche dessous ; retirés à 70 % et seulement au-delà de la
    // moitié du masque, le blanc du poitrail et du ventre descendait sur le haut du membre, puis une bande rouge
    // au-dessus du genou, puis la chaussette : un bracelet rouge sur une patte blanche)
    float legU = smoothstep(0.14, 0.42, vCMask.z) * (1.0 - head);
    float neck = (1.0 - head) * (1.0 - tail) * (1.0 - legU) * smoothstep(cLand.w - 0.1 * L, cLand.w + 0.06 * L, p.z);
    float brisket = neck * (1.0 - smoothstep(0.4, 0.66, hl + (n2 - 0.5) * 0.2));
    float crest = neck * smoothstep(cLand.w + 0.25 * L, cLand.w + 0.45 * L, p.z) * smoothstep(0.86, 1.0, hl + (n2 - 0.5) * 0.1);
    float face = head * (1.0 - ear * 0.85);
    float bellyH = smoothstep(-0.012, 0.012, wb - legU * 1.2) * (1.0 - udder);
    float w = max(max(face, max(brisket, crest)), max(bellyH, max(lowLeg, tuft)));
    col = mix(cBase, cWhite, smoothstep(0.43 - 0.08 * fcFar, 0.57 + 0.08 * fcFar, w + (n2 - 0.5) * 0.12 + hairEdge * 0.1 + farEdge * 0.4));
  }
  // Mufle clair (Canadienne) : un anneau fauve autour du nez, le nez reste sombre.
  if (cMark.x > 0.0) {
    float hz = (p.z - cHead.x) / max(0.02, cHead.z - cHead.x);
    float ring = head * (1.0 - ear) * smoothstep(0.55, 0.72, hz + (n2 - 0.5) * 0.08);
    col = mix(col, cTan, ring * cMark.x);
  }
  ${ownMarksCall('col', 'p', 'vec4(ear, tail, head, leg)')}
  // Robe foncée ou rousse : jamais unie — dos, cou et bas des membres plus soutenus, flancs et ventre plus clairs, plages
  // roussies par le soleil sur le poil noir. Le blanc n'y touche pas (il paraîtrait sale).
  {
    float tone = 1.0 - smoothstep(0.25, 0.5, dot(col, LUM));
    float plage = cNoise(p * vec3(3.4, 2.6, 2.6) + 11.0) * 0.65 + n2 * 0.35 - 0.5;
    float body = (1.0 - head) * (1.0 - leg) * (1.0 - tail);
    float shade = mix(0.18, -0.2, smoothstep(0.1, 0.95, hl)) * body - 0.16 * lowLeg - 0.06 * head;
    col *= 1.0 + (shade + plage * 0.45) * tone;
    float black = 1.0 - smoothstep(0.02, 0.09, dot(col, LUM));
    // (de loin, ces plages faisaient des panneaux bruns sur le noir : un voile plus léger, cassé par les touffes)
    float sun = mix(smoothstep(-0.12, 0.28, plage + hairN * 0.25), 0.42 * smoothstep(-0.45, 0.6, plage + farEdge * 0.7), fcFar);
    col += vec3(0.02, 0.0105, 0.005) * black * body * sun;
  }
  // Peau : nez (couleur de la race) et intérieur des oreilles (rosé, assombri sur une robe sombre).
  float lc = dot(col, LUM);
  vec3 earSkin = mix(col * 1.25 + vec3(0.03, 0.01, 0.01), vec3(0.78, 0.52, 0.48), smoothstep(0.1, 0.5, lc));
  // (paupières des lunettes de la Normande : foncées comme le tour des yeux, pas roses ; ailleurs, plus sombres que le nez :
  // un liseré rose vif cerclait l'œil)
  float lid = 1.0 - smoothstep(0.05, 0.08, distance(vec3(abs(p.x), p.y, p.z), cEye.xyz));
  vec3 bareSkin = cNose * mix(vec3(1.0), vec3(0.16, 0.13, 0.12), lid);
  col = mix(col, mix(mix(bareSkin, cTan, lun), earSkin, ear), skin);
  col = mix(col, cUdder, udder);
  // (base de la corne : le poil remonte dessus en touffes, puis un bourrelet plus sombre et des anneaux — nette, la
  // corne semblait plantée)
  float along = vCAux.z + hairEdge * 0.05 + (n2 - 0.5) * 0.05;
  float bare = smoothstep(0.05, 0.1, along);
  float rings = 1.0 - (1.0 - smoothstep(0.12, 0.4, along)) * (0.3 + 0.18 * sin(vCAux.z * 170.0));
  col = mix(col, mix(cHorn, cHornTip, smoothstep(0.5, 1.0, vCAux.z)) * rings, horn * bare);
  col = mix(col, cHoof, hoof * (1.0 - horn));
  col *= 1.0 + 0.34 * hairN * (1.0 - horn) * (1.0 - hoof) * (1.0 - udder) * (1.0 - skin);
  // Poil long : mèches sur le tronc, plus marquées vers le bas ; reflets un peu plus clairs au bout.
  if (cStyle.y > 0.0) {
    float tr = smoothstep(0.3, 0.85, vCPart.w) * (1.0 - head) * (1.0 - leg) * (1.0 - udder);
    float lk = cLocks(p);
    col *= mix(1.0, 0.82 + 0.3 * lk, tr * cFade(p) * (0.55 + 0.45 * (1.0 - smoothstep(0.1, 0.9, hl))));
  }
  // Grain : entier sur le poil foncé, adouci sur le poil clair (la photo du poil blanc a des ombres de poils marquées ;
  // plancher : jamais de zone grise sale sur une robe blanche).
  float l = dot(col, LUM);
  float light = smoothstep(0.3, 0.75, l);
  float d = mix(detail, sqrt(detail), light * 0.75);
  d = mix(d, max(d, 0.9), light * 0.8 * (1.0 - hoof) * (1.0 - horn));
  // (tête claire — face blanche du taureau Hereford, Charolais, Prim'Holstein… — : grain resserré autour de 1 ; celui de
  // la photo du taureau marbrait la face de crème et de gris, avec un croissant clair autour de l'œil)
  d = mix(d, clamp(d, 0.95, 1.02), head * (1.0 - ear) * light * (1.0 - horn));
  // (veau : poil plus doux, grain adouci)
  d = mix(d, sqrt(d), cStyle.z * 0.5);
  // (creux du grain d'une robe claire un peu réchauffés : gris neutres, ils viraient au bleu sous le ciel — face du
  // taureau « marbrée de bleu », flancs gris sales)
  col = min(col * d * mix(vec3(1.0), vec3(1.05, 1.0, 0.9), clamp((1.0 - d) * 4.0, 0.0, 1.0) * light), vec3(1.0));
  diffuseColor.rgb = mix(col, c0, keep);
  // (modelé, ruminantLook.js : mufle et bouche humides, cornes et onglons satinés, pas de liseré sur la peau nue)
  float nose = skin * muzzle;
  ruWet = max(nose, keep * head * 0.6);
  ruHorn = horn;
  ruHoof = hoof * (1.0 - horn);
  ruBare = max(max(nose, udder), max(horn, ruHoof));
  ruSkin = max(ruBare, keep);
  // (poil foncé : lustré, le ciel s'y reflète un peu — il était noir mat, comme du feutre)
  ruGloss = (1.0 - smoothstep(0.03, 0.3, dot(col, LUM))) * (1.0 - ruBare) * (1.0 - keep);
  // (mèches du gros plan : dans les creux du corps, elles sont à l'ombre ; la peau dessous aussi)
  vec2 open = clamp(vRuAO / vec2(0.9, 0.85), 0.0, 1.0);
  diffuseColor.rgb *= mix(mix(1.0, cCard.x, 1.0 - ruBare), mix(cCard.z, 1.0, max(ear, open.x * mix(0.6, 1.0, open.y))), cCard.y);
  // (sous les mèches, la peau est éclairée comme elles : ni lustre, ni liseré, ni reflet du ciel)
  cUnder = cCard.w * (1.0 - ruBare) * (1.0 - keep);
  ruGloss *= 1.0 - cUnder;
  // (robe de loin : poil seul ; poussière du sabot au genou ; dessous et dessus du tronc)
  ruFar = fcFar * (1.0 - cUnder);
  fcBody = vec4((1.0 - ruBare) * (1.0 - keep) * (1.0 - skin) * (1.0 - cUnder) * (1.0 - cCard.y),
    leg * (1.0 - smoothstep(0.06, 0.4, p.y)), smoothstep(-0.9, -0.3, hl) * (1.0 - smoothstep(-0.05, 0.42, hl)) * (1.0 - head),
    smoothstep(0.6, 1.0, hl) * (1.0 - head) * (1.0 - leg));
  fcEdge = (1.0 - ear) * (1.0 - head) * (1.0 - tail);
  ruBare = max(ruBare, cUnder);
  // (robe unie de loin : encolure et bas des membres plus foncés, flancs et ventre plus clairs — d'un seul ton, une vache
  // rousse avait l'air en terre cuite)
  float plain = fcFar * fcBody.x * (1.0 - smoothstep(0.12, 0.3, dot(diffuseColor.rgb, LUM)));
  float deep = 0.24 * smoothstep(cLand.w - 0.15, cLand.w + 0.3, p.z) * (1.0 - 0.5 * head) + 0.3 * leg * (1.0 - smoothstep(0.15, 0.7, p.y));
  float pale = (1.0 - head) * (1.0 - 0.6 * leg) * (1.0 - smoothstep(0.0, 0.62, hl + (n2 - 0.5) * 0.25));
  diffuseColor.rgb *= 1.0 + plain * (vec3(0.42, 0.38, 0.3) * pale - deep);
}`

// Après la carte de normales de la matière : face claire du taureau adoucie, relief des mèches du poil long (dérivées
// d'écran).
const BUMP_F = /* glsl */ `
if (cMark.y < 0.5) {
  // (taureau à face claire — Hereford, Charolais, Holstein… — : les plis de la carte de normales du Rocketbox autour de
  // l'œil, éclairés par le ciel, faisaient un croissant et des stries gris-bleu sous et derrière l'œil ; ils sont
  // adoucis sur la tête claire)
  float hk = smoothstep(0.3, 0.7, vCMask.y) * smoothstep(0.4, 0.7, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
  normal = normalize(mix(normal, nonPerturbedNormal, 0.8 * hk));
}
if (cStyle.y > 0.0) {
  float cW = smoothstep(0.3, 0.85, vCPart.w) * (1.0 - smoothstep(0.3, 0.7, vCMask.y)) * (1.0 - smoothstep(0.3, 0.7, vCMask.z)) * cFade(vCRest);
  float cH = cLocks(vCRest) * cW;
  vec2 dH = vec2(dFdx(cH), dFdy(cH)) * 1.2;
  vec3 sp = -vViewPosition;
  vec3 sx = normalize(dFdx(sp));
  vec3 sy = normalize(dFdy(sp));
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  normal = normalize(abs(det) * normal - grad);
}`;

/**
 * Matière de la vache : la carte de grain du GLB (src : matière d'origine ; ses textures sont partagées), son masque
 * (src.aoMap, jamais utilisé comme occlusion : aoMapIntensity 0) et sa carte de normales, peinte par le shader.
 * Renvoie { mat, depth } (depth : matière de l'ombre, même poil long, cils découpés).
 */
export function cowMaterial(src, uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    map: src?.map ?? null,
    normalMap: src?.normalMap ?? null,
    aoMap: src?.aoMap ?? null,
    aoMapIntensity: 0,
    roughness: 0.86,
    metalness: 0,
    name: 'cow_coat',
    // (oreilles, cils : lambeaux minces vus des deux côtés ; cils découpés)
    side: THREE.DoubleSide,
    alphaTest: src?.alphaTest > 0 ? src.alphaTest : 0.5,
  });
  if (src?.normalScale) mat.normalScale.copy(src.normalScale);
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
    addRuminantLook(sh, COW_LOOK);
    addBackLight(sh, { ear: 'smoothstep(0.3, 0.7, vCAux.x)' });
    addFarCoat(sh, { species: 'cow', slot: FAR_SLOT, puff: 'cowPart.w * (1.0 - cowMask.y) * (1.0 - cowMask.z)' });
    // (la retenue des robes claires, posée derrière cette étape, passe devant : les mèches prennent la robe ici)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphamap_fragment>', '')
      .replace('#include <alphatest_fragment>', '#include <alphamap_fragment>\n#include <alphatest_fragment>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1.0 - 0.7 * cUnder;\nmaterial.specularF90 *= 1.0 - 0.75 * cUnder;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(max(0.02, roughnessFactor), 0.0, cNoHair);');
    sh.fragmentShader = ruminantTrim.trim(sh.fragmentShader, uniforms);
  };
  mat.customProgramCacheKey = () => `cow-coat-v17${ruminantTrim.keyOf(uniforms)}`;
  mat.userData.cowUniforms = uniforms;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: src?.map ?? null, alphaTest: 0.5 });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    vert(sh);
    // (ombre des cornes et des oreilles reculée : plus de strie sur la tête claire — ruminantShadow.js)
    addSelfShadow(sh, 'max(smoothstep(0.15, 0.5, cowPart.x), smoothstep(0.15, 0.5, cowAux.x))', SELF_SHADOW_GAP.cow);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCMask;\nvarying vec4 vCPart;\nvarying vec4 vCAux;\nvarying vec3 vCRest;');
  };
  depth.customProgramCacheKey = () => 'cow-coat-depth-v2';
  return { mat, depth };
}

/** Matière des yeux de la vache (primitive à part du GLB de Lyndon Daniels) : la texture de l'œil, brillante. */
export function cowEyeMaterial(src) {
  const mat = new THREE.MeshStandardMaterial({ map: src?.map ?? null, roughness: 0.22, metalness: 0, name: 'cow_eye' });
  // (iris brun : la photo tire sur l'orange ; reflets d'un œil mouillé : sans eux, un trou noir dans une tête blanche)
  mat.color.setHex(src?.map ? 0xb4b098 : 0x1a120c);
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${eyeShineF('0.9')}`);
  };
  mat.customProgramCacheKey = () => 'cow-eye-shine';
  return mat;
}
