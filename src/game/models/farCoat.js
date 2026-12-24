// La robe vue de loin : à la ferme, un animal est à 8 ou 12 m de la caméra, un pixel de téléphone couvre 1 cm de poil.
//
// Le détail des robes (brins, grain, relief fin) y est effacé exprès — il scintillerait — : il ne restait qu'un aplat,
// des taches au bord de papier découpé et une silhouette de plastique. Ce module ajoute ce qui se voit à cette
// distance, et rien que là (fcFar vaut 0 dans les gros plans des soins) :
// - des touffes de 3 à 10 cm couchées dans le sens du poil, claires et foncées, qui penchent la lumière ;
// - de grandes plages (20 à 40 cm) et des muscles à peine bosselés ;
// - des blancs retenus, crème, rosés dessous, jamais plats ; un dos plus soutenu, un ventre plus terne ; un peu de
//   poussière au bas des membres ;
// - un contour duveteux : la peau gonfle par touffes, plus ou moins ; sur ordinateur, le bord de la silhouette est aussi
//   percé de brins (couverture alpha de l'anticrénelage). Aucun maillage ni appel de dessin en plus.
// Tout vient d'une seule petite texture 3D qui se répète (bruit lu à la position de repos, avec ses mipmaps : rien ne
// scintille), lue deux fois par pixel.

import * as THREE from 'three';

import { gfx, keepFrameAlpha } from '../gfx.js';
import { OFF_GROUND } from '../groundShade.js';
import { farNoiseTexture } from './farNoise.js';

/**
 * Réglages par espèce : tuft, largeur des touffes (m) ; long, part d'étirement dans le sens du poil (0 à 1) ; relief,
 * hauteur des touffes (m) ; muscle, hauteur des plages (m) ; fringe, part du bord percée de brins (0 : contour net) ;
 * puff, poil ajouté sous ce bord (m) ; tint, contraste des touffes ; patch, celui des plages ; white, retenue du blanc ;
 * isCurly : des grappes rondes (laine, bouclettes) au lieu de touffes couchées. curly : les chiens bouclés.
 */
export const FAR_COATS = {
  horse: { tuft: 0.034, long: 0.74, relief: 0.0008, muscle: 0.003, fringe: 0, puff: 0, tint: 0.06, patch: 0.08, white: 0.04 },
  cow: { tuft: 0.036, long: 0.68, relief: 0.0024, muscle: 0.013, fringe: 0, puff: 0.003, tint: 0.15, patch: 0.09, white: 0.08 },
  goat: { tuft: 0.03, long: 0.7, relief: 0.0032, muscle: 0.006, fringe: 0, puff: 0.005, tint: 0.15, patch: 0.09, white: 0.08 },
  sheep: { tuft: 0.05, long: 0.15, relief: 0.011, muscle: 0.012, fringe: 0.22, puff: 0.012, tint: 0.16, patch: 0.12, white: 0.1, isCurly: true },
  dog: { tuft: 0.024, long: 0.66, relief: 0.002, muscle: 0.003, fringe: 0.32, puff: 0.006, tint: 0.14, patch: 0.05, white: 0.02 },
  curly: { tuft: 0.03, long: 0.1, relief: 0.006, muscle: 0.003, fringe: 0.3, puff: 0.007, tint: 0.2, patch: 0.08, white: 0.03, isCurly: true },
  cat: { tuft: 0.018, long: 0.6, relief: 0.0016, muscle: 0.002, fringe: 0.36, puff: 0.004, tint: 0.13, patch: 0.08, white: 0.03 },
  rabbit: { tuft: 0.018, long: 0.55, relief: 0.0018, muscle: 0.002, fringe: 0.38, puff: 0.004, tint: 0.15, patch: 0.09, white: 0.04 },
};

/** Cellules de bruit d'une période de la texture (farNoise.js). */
const CELLS = 8;
/** Taille d'un pixel sur la robe (m) où la robe de loin apparaît, puis où elle est entière. */
const PIXEL = [0.0026, 0.0055];
/** Distance de l'animal (m) où sa peau commence à gonfler sous le duvet, puis où elle l'est tout à fait. */
const PUFF_FROM = 3;
const PUFF_FULL = 5;
/** Part de la largeur d'une plage par rapport à une touffe, et d'un brin du contour. */
const PATCH = 6;
const STRAND = 0.75;
/** Finesse des touffes qui gonflent le contour, par rapport à celles de la robe (les sommets sont écartés de 2 à 4 cm). */
const LUMP = 0.5;

/** Teintes communes à toutes les robes : x rose du dessous, y poussière des membres, z dos plus soutenu, w ventre plus terne. */
export const farTone = { value: new THREE.Vector4(0.75, 0.34, 0.16, 0.2) };

/** Uniformes de la robe de loin d'une espèce (partagés par toutes ses matières). */
const uniformsBySpecies = new Map();
export function farUniforms(species) {
  if (!uniformsBySpecies.has(species)) {
    const c = FAR_COATS[species];
    uniformsBySpecies.set(species, {
      fcTex: { value: farNoiseTexture() },
      fcLook: { value: new THREE.Vector4(c.tint, c.patch, c.white, c.isCurly ? 1 : 0) },
      fcTone: farTone,
      fcSize: { value: new THREE.Vector4(1 / (CELLS * c.tuft), 1 / (CELLS * c.tuft * PATCH), 1 / (CELLS * c.tuft * STRAND), c.long) },
      fcForm: { value: new THREE.Vector4(c.relief, c.muscle, c.fringe, c.puff) },
    });
  }
  return uniformsBySpecies.get(species);
}

/**
 * Contour percé de brins : sur ordinateur seulement. Une matière percée ne profite plus du tri de la carte graphique :
 * mesuré, un chien de près coûte trois fois plus à dessiner, trop pour un téléphone.
 */
export const hasFringe = (quality = gfx.quality) => quality === 'high';

/**
 * Robe de loin allégée : chien, chat et lapin sur téléphone. À 8 m, leurs triangles sont plus petits qu'un pixel, et
 * chaque calcul s'y refait plusieurs fois : mesuré, un chat y coûtait moitié plus cher. Il reste l'essentiel : touffes,
 * blanc crème et rosé, mèches du poil noir, poussière. Valeurs : bosses du contour, de part et d'autre de la peau (0 :
 * aucune, un chat ou un lapin est trop petit pour qu'on les voie).
 */
const LIGHT_LUMPS = { dog: 0.8, curly: 1.4, cat: 0, rabbit: 0 };
export const isLightCoat = (species, quality = gfx.quality) => species in LIGHT_LUMPS && !hasFringe(quality);

/**
 * Prépare une matière de robe au contour percé de brins (bêtes poilues et petites : chien, chat, lapin, mouton).
 * Renvoie mat.
 */
export function withFringe(mat) {
  if (!hasFringe()) return mat;
  mat.alphaToCoverage = true;
  return keepFrameAlpha(mat);
}

const VERT_PARS = /* glsl */ `
uniform highp sampler3D fcTex;
uniform vec4 fcSize;
uniform vec4 fcForm;`;

// (le gonflement suit de grosses touffes, de from à to : la silhouette n'est plus lisse comme un ballon)
const FULL_LUMPS = [-0.4, 2.4];
const vertPuff = (mask, [from, to] = FULL_LUMPS) => /* glsl */ `
float fcAway = smoothstep(${PUFF_FROM.toFixed(1)}, ${PUFF_FULL.toFixed(1)}, length(modelViewMatrix[3].xyz));
if (fcAway > 0.0) {
  float fcTuft = textureLod(fcTex, position * fcSize.x * ${LUMP.toFixed(2)}, 0.0).x;
  transformed += normal * (fcForm.w * clamp(${mask}, 0.0, 1.0) * fcAway * mix(${from.toFixed(1)}, ${to.toFixed(1)}, fcTuft));
}`;
const lightPuff = (species, mask) => (LIGHT_LUMPS[species] ? vertPuff(mask, [-LIGHT_LUMPS[species], LIGHT_LUMPS[species]]) : '');

// Variables de la robe de loin, locales à main() : globales, elles passaient par la mémoire une fois le shader traduit pour
// la carte graphique d'un iPhone ou d'un Mac (WebGL y est réécrit en Metal), et un chat coûtait un tiers de plus.
// Posées par la robe de l'espèce : fcBody (x part de poil, y bas des membres, z dessous du corps, w dessus) et fcEdge (part
// du contour en brins : 0 sur les oreilles et les cornes, trop minces).
const FRAG_LOCALS = /* glsl */ `
vec4 fcBody = vec4(0.0);
float fcEdge = 1.0;
float fcFar = 0.0;
float fcPx = 0.0;
vec3 fcAt = vec3(0.0);
vec4 fcA = vec4(0.5);
vec4 fcB = vec4(0.5);`;

// Robe c peinte (k : part de robe de loin ; body, tufts, patches : fcBody, fcA, fcB).
const FULL_TINT = /* glsl */ `
void fcTint(inout vec3 c, float k, vec4 body, vec4 tufts, vec4 patches) {
  float white = smoothstep(0.2, 0.38, dot(c, vec3(0.2126, 0.7152, 0.0722)));
  float t = mix(tufts.x, tufts.z, fcLook.w) * 2.0 - 1.0;
  float b = patches.y * 2.0 - 1.0;
  float w = k * white;
  c *= 1.0 + k * (fcLook.x * t * (1.0 - 0.45 * white) + fcLook.y * b);
  // (blanc : crème au creux des touffes, rosé sous le ventre, un peu retenu — un vrai poil blanc n'est pas du papier)
  c *= mix(vec3(1.0), vec3(1.0, 0.925, 0.83), w * (0.8 - 0.3 * t - 0.25 * b));
  c *= mix(vec3(1.0), vec3(1.0, 0.865, 0.79), w * body.z * fcTone.x);
  c *= 1.0 - w * fcLook.z;
  // (robe de couleur : dos plus soutenu, ventre plus terne et plus clair)
  float dark = k * (1.0 - white);
  c *= 1.0 - dark * fcTone.z * body.w;
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.16, 1.02, 0.86), dark * fcTone.w * body.z);
  // (robe noire d'une bête poilue, fringe : ses mèches prennent la lumière, un peu rousses ; multipliée, une nuance ne se
  // verrait pas sur du noir. Cheval et vache ont leur propre lustre.)
  float lock = clamp(0.5 + 0.7 * t, 0.0, 1.0);
  float night = k * step(1e-4, fcForm.z) * (1.0 - smoothstep(0.015, 0.07, dot(c, vec3(0.2126, 0.7152, 0.0722))));
  c += night * lock * lock * vec3(0.021, 0.0172, 0.0142);
  // (poussière du sol, en remontant du sabot)
  c = mix(c, vec3(0.3, 0.232, 0.155) * (0.8 + 0.3 * b), k * fcTone.y * body.y * (0.55 + 0.45 * t));
}`;

// Teinte d'une petite bête sur téléphone (voir isLightCoat).
const LIGHT_TINT = /* glsl */ `
void fcTint(inout vec3 c, float k, vec4 body, vec4 tufts, vec4 patches) {
  float t = mix(tufts.x, tufts.z, fcLook.w) * 2.0 - 1.0;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float w = k * clamp((l - 0.2) * 5.5, 0.0, 1.0);
  c *= (1.0 + k * fcLook.x * t - w * fcLook.z) * (1.0 - w * (0.8 - 0.3 * t + body.z * fcTone.x) * vec3(0.0, 0.085, 0.18));
  c += k * clamp((0.07 - l) * 18.0, 0.0, 1.0) * max(t, 0.0) * vec3(0.021, 0.0172, 0.0142);
  c = mix(c, vec3(0.3, 0.232, 0.155), k * fcTone.y * body.y * 0.55);
}`;

const PATCH_READ = '  b = texture(fcTex, p * fcSize.y + 0.31);\n';
const fragPars = (isLight) => /* glsl */ `
uniform highp sampler3D fcTex;
uniform vec4 fcLook;
uniform vec4 fcTone;
uniform vec4 fcSize;
uniform vec4 fcForm;
// fcRead(p, d) : lit le bruit en p (position de repos, m), poil couché vers d. fcPaint(c), fcKnee(c) : peignent la robe c.
#define fcRead(p, d) fcAt = p; fcLoad(p, d, fcPx, fcFar, fcA, fcB)
#define fcPaint(c) fcTint(c, fcFar * fcBody.x, fcBody, fcA, fcB)
#define fcKnee(c) fcSoften(c, fcFar * fcBody.x)
void fcLoad(vec3 p, vec3 d, out float px, out float far, inout vec4 a, inout vec4 b) {
  px = min(length(dFdx(p)), length(dFdy(p)));
  far = smoothstep(${PIXEL[0]}, ${PIXEL[1]}, px);
  a = texture(fcTex, (p - d * dot(p, d) * fcSize.w) * fcSize.x);
${isLight ? '' : PATCH_READ}}${isLight ? LIGHT_TINT : FULL_TINT}
// Robe très claire ramenée dans le vrai (espèces sans la retenue de ruminantLook.js).
void fcSoften(inout vec3 c, float k) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (l > 0.3) c *= mix(1.0, (0.3 + (l - 0.3) * 0.74) / l, k);
}`;

// Relief des touffes et des muscles : la normale penche selon la pente de leur hauteur (comme une bumpMap).
const BUMP_F = /* glsl */ `
{
  float fcH = fcForm.x * mix(fcA.x, fcA.z, fcLook.w) + fcForm.y * fcB.x;
  vec2 fcD = vec2(dFdx(fcH), dFdy(fcH));
  vec3 fcX = dFdx(-vViewPosition);
  vec3 fcY = dFdy(-vViewPosition);
  // (rien là où la peau, ou le triangle qui la porte, tourne le dos à la caméra : la lumière du bord reste douce)
  vec3 fcSee = normalize(vViewPosition);
  float fcFace = fcFar * clamp(fcBody.x, 0.0, 1.0) * smoothstep(0.1, 0.4, min(dot(normal, fcSee), abs(dot(normalize(cross(fcX, fcY)), fcSee))));
  vec3 fcR1 = cross(fcY, normal);
  vec3 fcR2 = cross(normal, fcX);
  float fcDet = dot(fcX, fcR1);
  // (pente bornée, et nulle si elle s'emballe : à cheval sur un pli — paupière, naseau, jarret —, le pixel devenait blanc)
  vec3 fcG = (fcD.x * fcR1 + fcD.y * fcR2) * sign(fcDet) / max(abs(fcDet), 1e-9);
  float fcSlope = max(length(fcG), 1e-5);
  normal = normalize(normal - fcG * min(1.0, 0.55 / fcSlope) * (1.0 - smoothstep(0.6, 1.2, fcSlope)) * fcFace);
  // (envers de la laine, vu entre les brins du contour : éclairé comme l'endroit voisin — sa normale ramenée de profil —,
  // sinon un liseré noir sur le dos et des points blancs sous le ventre)
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing && fcBody.x * fcEdge > 0.02) {
    vec3 fcEye = normalize(vViewPosition);
    normal = normalize(-normal + fcEye * (0.12 + dot(normal, fcEye)));
    diffuseColor.rgb *= 0.8;
  }
  #endif
}`;

// Contour duveteux : là où la peau tourne le dos à la caméra, des brins plus ou moins longs. (Lecture à niveau choisi :
// au bord, la surface fuit, et les mipmaps n'y laisseraient qu'un gris moyen.)
const FRINGE_PARS = /* glsl */ `
float fcCover(float nv, float w, vec3 at) {
  if (w < 0.001 || nv > w * 1.5) return 1.0;
  float s = fcLook.w > 0.5 ? 1.0 - textureLod(fcTex, at * fcSize.x, 0.0).z : textureLod(fcTex, at * fcSize.z, 0.0).a;
  return smoothstep(0.0, 0.5, nv / w - s);
}`;

const FRINGE_F = /* glsl */ `
#ifdef ALPHA_TO_COVERAGE
{
  // (négatif au-delà du vrai bord, là où un triangle du maillage dépasse encore : rien, sinon un fil décollé)
  float fcNv = dot(normalize(vNormal), normalize(vViewPosition)) * (gl_FrontFacing ? 1.0 : -1.0);
  // (là où la peau se creuse — un pli, l'aine, l'aisselle —, aucun brin : le trou montrerait le pré à travers la bête)
  float fcRound = dot(dFdx(vNormal), dFdx(-vViewPosition)) + dot(dFdy(vNormal), dFdy(-vViewPosition));
  float fcW = fcForm.z * fcFar * fcBody.x * fcEdge * step(0.0, fcRound);
  // (l'envers s'arrête un peu avant le bord : les brins y restent à jour ; dans un pli, il bouche le trou)
  float fcCov = gl_FrontFacing ? fcCover(fcNv, fcW, fcAt) : smoothstep(0.9, 1.4, fcNv / max(fcW, 1e-4));
  if (fcCov < 0.05) discard;
  // (alpha de l'image d'origine : seulement s'il découpe déjà, comme les cils)
  #ifdef USE_ALPHATEST
    diffuseColor.a *= fcCov;
  #else
    diffuseColor.a = fcCov;
  #endif
}
#endif`;

/**
 * Ajoute la robe de loin au shader d'une matière de robe, dans onBeforeCompile, après les retouches de l'espèce : sa robe
 * appelle fcRead et pose fcBody. opts : species ; puff, part gonflée d'un sommet (GLSL, attributs de l'espèce) ; slot,
 * endroit du fragment shader où peindre.
 */
export function addFarCoat(sh, { species, puff = '0.0', slot = null }) {
  const isLight = isLightCoat(species);
  Object.assign(sh.uniforms, farUniforms(species));
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${isLight ? lightPuff(species, puff) : vertPuff(puff)}`);
  if (slot) sh.fragmentShader = sh.fragmentShader.replace(slot, 'fcPaint(diffuseColor.rgb);');
  sh.fragmentShader = OFF_GROUND + sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${fragPars(isLight)}`)
    .replace('void main() {', `void main() {\n${FRAG_LOCALS}`)
    .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${FRINGE_PARS}`)
    .replace('#include <emissivemap_fragment>', `${isLight ? '' : BUMP_F}\n#include <emissivemap_fragment>`)
    .replace('#include <opaque_fragment>', `${FRINGE_F}\n#include <opaque_fragment>`);
}
