// Modelé commun des ruminants réalistes (vache et taureau : cowCoat.js ; mouton : sheepCoat.js ; chèvre : goatCoat.js).
//
// Leur robe est peinte par le shader de leur matière (MeshStandardMaterial) ; sans aide, elle restait « en plastique » :
// éclairage d'ambiance égal partout (le dessous du ventre, l'aine et le creux des oreilles aussi clairs que le dos),
// même rugosité du poil à la corne et au mufle, terminateur dur sur une laine qui diffuse la lumière, pas de liseré.
// Ce module ajoute, en quelques instructions par pixel et sans texture :
// - l'occlusion ambiante cuite par sommet (attribut _AO des GLB, tools/ruminants/bake-ao.mjs : R portée courte, creux ;
//   G portée longue, dessous du corps) : elle assombrit la lumière du ciel et un peu celle du soleil ;
// - une lumière enveloppante (le poil et surtout la laine diffusent : le terminateur s'adoucit) ;
// - un liseré de bord (Fresnel) teinté par la robe, éclairé par le ciel (gfx.skyRim) et plus fort en contre-jour ;
// - une rugosité par région : mufle humide et brillant, cornes et onglons satinés, poil foncé lustré (ruWet, ruHorn,
//   ruHoof, ruGloss, posés par l'espèce dans son color_fragment), pas de liseré sur la peau nue (ruBare) ni sur celle que
//   couvrent des mèches (ruUnder, furCards.js).
// Réglages par espèce : ruminantLookUniforms({ rim, wrap, ao }) ; la matière garde son shader quand on la clone.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { DARK_FUR_F, darkGlossF } from './darkFur.js';

/** Réglages par espèce : liseré (rim), lumière enveloppante (wrap, 0 à 1), force de l'occlusion (ao, 0 à 1). */
export const RUMINANT_LOOK = {
  cow: { rim: 0.55, wrap: 0.35, ao: 1 },
  sheep: { rim: 0.7, wrap: 0.45, ao: 1 },
  goat: { rim: 0.6, wrap: 0.35, ao: 1 },
};

/** Albédo (luminance linéaire) au-delà duquel une robe claire est comprimée, et pente au-delà. */
const ALBEDO_KNEE = 0.26;
const ALBEDO_SLOPE = 0.34;

/** La même retenue pour une couleur posée hors du shader de robe (paupières) : renvoie la couleur, modifiée. */
export function softenAlbedo(color) {
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  if (lum > ALBEDO_KNEE) color.multiplyScalar((ALBEDO_KNEE + (lum - ALBEDO_KNEE) * ALBEDO_SLOPE) / lum);
  return color;
}

/** Rugosité du mufle humide, des cornes et des onglons. */
const ROUGH = { wet: 0.3, horn: 0.42, hoof: 0.5 };

/**
 * Part occultée par sommet d'une géométrie de GLB (attribut _ao, octets normalisés : x portée courte, y longue ;
 * occlusion = 1 − valeur), sur ses n premiers sommets : Float32Array(n × 2), des 0 si le fichier n'en a pas. Rangée
 * en attribut ruOcc : une géométrie sans cet attribut lit (0, 0), donc aucune occlusion.
 */
export function vertexOcclusion(geometry, n = geometry.attributes.position.count) {
  const out = new Float32Array(n * 2);
  const a = geometry.attributes._ao;
  if (!a || a.count < n) return out;
  for (let i = 0; i < n; i++) {
    out[i * 2] = 1 - a.getX(i);
    out[i * 2 + 1] = 1 - a.getY(i);
  }
  return out;
}

/** Uniformes du modelé d'une espèce (partagés par toutes ses matières ; la lumière du ciel suit gfx.skyRim). */
export function ruminantLookUniforms(species) {
  const o = RUMINANT_LOOK[species] ?? RUMINANT_LOOK.cow;
  return {
    ruLook: { value: new THREE.Vector4(o.rim, o.wrap, o.ao, 0) },
    ruRough: { value: new THREE.Vector3(ROUGH.wet, ROUGH.horn, ROUGH.hoof) },
    ruSkyRim: gfx.skyRim,
  };
}

const VERT_PARS = /* glsl */ `
attribute vec2 ruOcc;
varying vec2 vRuAO;`;

const VERT_MAIN = /* glsl */ `
vRuAO = 1.0 - ruOcc;`;

const FRAG_PARS = /* glsl */ `
uniform vec4 ruLook;
uniform vec3 ruRough;
uniform vec3 ruSkyRim;
varying vec2 vRuAO;
float ruWet = 0.0;
float ruHorn = 0.0;
float ruHoof = 0.0;
float ruBare = 0.0;
float ruUnder = 0.0;
float ruSkin = 0.0;
float ruDark = 0.0;
float ruGloss = 0.0;
float ruFar = 0.0;
vec3 ruWrapAcc = vec3(0.0);
vec3 ruBackAcc = vec3(0.0);
${DARK_FUR_F}`;

/** Place de la robe vue de loin (farCoat.js) dans le shader : après la retenue des blancs, avant le relevé des noirs. */
export const FAR_SLOT = '// (robe de loin)';

// Robe presque noire : relevée, et ses reflets préparés (darkFur.js).
const DARK_F = /* glsl */ `
ruDark = furDark(diffuseColor.rgb) * (1.0 - max(ruSkin, ruWet));
diffuseColor.rgb = furLift(diffuseColor.rgb, ruDark);`;

// Albédo des robes très claires ramené dans le vrai (laine, poil blanc : environ 0,45) : dans le jeu, au
// soleil, un blanc plus clair saturait à l'écran — aplat crème, la laine sans aucun relief au téléphone.
const ALBEDO_F = /* glsl */ `
{
  float ruL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float ruT = ${ALBEDO_KNEE.toFixed(2)};
  if (ruL > ruT) {
    diffuseColor.rgb *= (ruT + (ruL - ruT) * ${ALBEDO_SLOPE.toFixed(2)}) / ruL;
    // (blanc un peu crème, comme un vrai poil blanc : en gris neutre, il bleuissait à l'ombre)
    diffuseColor.rgb *= mix(vec3(1.0), vec3(1.01, 1.0, 0.97), smoothstep(ruT, 0.85, ruL));
  }
}`;

const FRAG_ROUGH = /* glsl */ `
roughnessFactor = mix(roughnessFactor, ruRough.y + 0.28, ruGloss);
roughnessFactor = mix(roughnessFactor, ruRough.x, ruWet);
roughnessFactor = mix(roughnessFactor, ruRough.y, ruHorn);
roughnessFactor = mix(roughnessFactor, ruRough.z, ruHoof);`;

// Après aomap_fragment : toute la lumière est réunie dans reflectedLight.
const FRAG_LIGHT = /* glsl */ `
{
  // (rapportée à une surface dégagée — dos, flanc : environ 0,9 et 0,85 — : seuls les creux et le dessous foncent, la
  // robe ne s'assombrit pas toute par temps couvert)
  vec2 ruOpen = clamp(vRuAO / vec2(0.9, 0.85), 0.0, 1.0);
  float ruAo = mix(1.0, ruOpen.x * mix(0.6, 1.0, ruOpen.y), ruLook.z);
  // (de loin, ce sont les creux qui dessinent le corps : plus marqués, et chauds — un creux gris paraît sale)
  ruAo = mix(ruAo, ruAo * ruAo, ruFar);
  reflectedLight.indirectDiffuse *= ruAo * mix(vec3(1.0), vec3(1.08, 0.98, 0.84), ruFar * (1.0 - ruAo));
  reflectedLight.indirectSpecular *= ruAo * ruAo;
  // (reflet du ciel sur le poil : désaturé et retenu — le ciel n'est pas masqué par les ombres portées, un poil noir
  // lustré virait au gris bleu sous l'abri)
  float ruFurK = 1.0 - ruBare;
  vec3 ruSpec = reflectedLight.indirectSpecular;
  reflectedLight.indirectSpecular = mix(ruSpec, vec3(dot(ruSpec, vec3(0.2126, 0.7152, 0.0722))) * 0.75, ruFurK * 0.7);
  // (les creux restent un peu plus sombres même au soleil)
  reflectedLight.directDiffuse *= mix(1.0, ruOpen.x, (0.45 + 0.35 * ruFar) * ruLook.z);
  vec3 ruV = normalize(vViewPosition);
  float ruFur = ruFurK;
  // Lumière enveloppante (cumulée lampe par lampe, ombres portées comprises : RU_DIRECT) : le terminateur s'adoucit
  // (poil, laine), sans éclaircir le côté au soleil.
  reflectedLight.directDiffuse += ruWrapAcc * BRDF_Lambert(diffuseColor.rgb) * ruFur * ruAo;
  // Liseré de bord teinté par la robe : ciel sur le dos et les flancs, soleil en contre-jour.
  float ruF = pow(1.0 - clamp(dot(normal, ruV), 0.0, 1.0), 3.0);
  float ruMax = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.03));
  vec3 ruTint = mix(vec3(1.0), diffuseColor.rgb / ruMax, 0.6);
  // (lumière du ciel à demi désaturée : un liseré bleu sur une robe noire faisait du métal)
  vec3 ruSky = mix(vec3(dot(ruSkyRim, vec3(0.2126, 0.7152, 0.0722))), ruSkyRim, 0.45);
  vec3 ruRimL = ruSky * 0.8;
#if NUM_HEMI_LIGHTS > 0
  ruRimL = ruSky * clamp(dot(normal, hemisphereLights[0].direction) * 0.5 + 0.6, 0.0, 1.0);
#endif
  ruRimL += ruBackAcc;
  reflectedLight.indirectSpecular += ruRimL * ruTint * ruF * ruFur * (1.0 - ruUnder) * ruLook.x * mix(0.6, 1.0, ruOpen.y);
  ${darkGlossF({ dark: 'ruDark', shade: 'ruAo * ruAo' })}
}`;

// Après chaque lampe directe (directLight : couleur déjà atténuée par son ombre portée) : part enveloppante en plus du
// N·L de three.js, et lumière de contre-jour du liseré.
const RU_DIRECT = /* glsl */ `
{
  float ruNL = dot(geometryNormal, directLight.direction);
  ruWrapAcc += directLight.color * (clamp((ruNL + ruLook.y) / (1.0 + ruLook.y), 0.0, 1.0) - clamp(ruNL, 0.0, 1.0));
  float ruBack = clamp(dot(directLight.direction, -geometryViewDir), 0.0, 1.0);
  ruBackAcc += directLight.color * clamp(ruNL * 0.6 + 0.4, 0.0, 1.0) * (0.05 + 0.3 * ruBack * ruBack);
}`;

const RE_DIRECT_CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** lights_fragment_begin de three.js, RU_DIRECT après chaque lampe directe. */
function lightsBegin() {
  return THREE.ShaderChunk.lights_fragment_begin.split(RE_DIRECT_CALL).join(`${RE_DIRECT_CALL}\n${RU_DIRECT}`);
}

// Mèches (furCards.js) : la lumière enveloppante d'un poil clair qui la diffuse, un peu chaude, lampe par lampe.
const CARD_DIRECT = /* glsl */ `
{
  float ruNL = dot(geometryNormal, directLight.direction);
  ruWrap += directLight.color * (clamp((ruNL + ruSoft) / (1.0 + ruSoft), 0.0, 1.0) - clamp(ruNL, 0.0, 1.0));
}`;

/**
 * Le même modelé pour les mèches d'un ruminant, sans quoi elles étaient plus blanches au soleil et plus grises à l'ombre
 * que la peau qui les porte : albédo retenu, lumière enveloppante (wrap, 0 à 1). sh : le programme des mèches.
 */
export function addCardLook(sh, { wrap }) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvec3 ruWrap = vec3(0.0);\nconst float ruSoft = ${wrap.toFixed(2)};`)
    .replace('#include <alphamap_fragment>', ALBEDO_F)
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.split(RE_DIRECT_CALL).join(`${RE_DIRECT_CALL}\n${CARD_DIRECT}`))
    .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse += ruWrap * BRDF_Lambert(diffuseColor.rgb) * vec3(1.0, 0.95, 0.86);');
}

/**
 * Ajoute le modelé au shader d'une matière de robe (onBeforeCompile, après les remplacements de l'espèce : son
 * color_fragment doit poser ruWet, ruHorn, ruHoof, ruGloss et ruBare s'il le faut). uniforms : ruminantLookUniforms(…).
 */
export function addRuminantLook(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
    .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n${ALBEDO_F}\n${FAR_SLOT}\n${DARK_F}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
    .replace('#include <lights_fragment_begin>', lightsBegin())
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${FRAG_LIGHT}`);
}
