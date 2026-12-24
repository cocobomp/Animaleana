// Matière du sol de la ferme : herbe, chemins de terre, gravier, sable, roche, neige et feuilles mortes, mélangés par
// le relief de chaque matière (les touffes d'herbe mordent sur le chemin, le gravier perce la terre). Photos ambientCG
// (CC0, textureAssets.js : GROUND_TEX) ; sans elles (fichiers absents, tests), le sol peint par le code (textures.js).
// Attributs du terrain : color (herbe de la saison, sable, roche, neige), splat (tassé, sable, roche, neige).

import * as THREE from 'three';
import { FROM_ABOVE, SUN_AT } from './aboveGround.js';
import { gfx } from './gfx.js';
import { carpetReach, GROUND_EDGE } from './groundEdge.js';
import { snowMap, SNOW_FIELD, SNOW_WHITE } from './groundSnow.js';
import { MEADOW_LOOK, MEADOW_TINT, meadowUniforms } from './meadowPatches.js';
import { terrainDetail } from './textures.js';
import { ARENA_TEX, GROUND_TEX, sharedTexture } from './textureAssets.js';
import { calmWetGlare } from './wetGlare.js';
import { SHORE_SAND } from './shoreSand.js';
import { WET_GROUND } from './wetGround.js';

// Échelles des photos (répétitions par mètre).
const SCALE = { grass: 1 / 2.4, grassFar: 0.13, path: 0.42, pathFar: 0.11, gravel: 0.46, snow: 0.22, leaves: 0.3 };
// Distance (m) où le relief des photos s'efface (au-delà, il ne fait que scintiller).
const RELIEF_FAR = 38;
// Le givre (gfx.snow faible) blanchit la pointe des brins au plus de cette part.
const FROST_MAX = 0.55;
// La terre et le gravier des photos sont relevés d'autant (sol sec, vu en plein air).
const PATH_GAIN = 2.35;
const GRAVEL_GAIN = 0.86;
// Teinte du sol tassé (carte du sol, canal A) : du plus sombre au plus clair.
const PACKED_TONE = [0.7, 1.2];

// Part de la couleur de la photo d'herbe gardée dans le détail (le reste : sa seule luminosité).
const GRASS_CHROMA = 0.7;
// Lisière herbe / sol tassé (groundEdge.js), de près puis de loin (m) : netteté (pente du mélange) et part qu'y prend le
// relief des photos. De près, elle se découpe brin par brin ; de loin, chaque brin grésillerait sur un écran de téléphone.
const EDGE = { near: 9, far: 42, sharp: [8.5, 5], grain: [2.1, 0.8] };
// L'herbe qui surplombe la terre lui fait de l'ombre.
const EDGE_SHADE = 0.34;
// Entre les brins du tapis (nearGrass.js), le sol est à l'ombre d'autant.
const CARPET_SHADE = 0.42;
// Au-delà du tapis, la photo s'efface et le pré devenait lisse : ses touffes y sont dessinées par le grain du détail
// (contraste de près, puis au loin ; distances en m).
const TUFTS = { near: 7, far: 17, contrast: [0.25, 1.15] };
// Reflets du ciel gardés par l'herbe : vue en biais, un sol lisse les renvoie et pâlit ; des brins les avalent.
const GRASS_SHEEN = 0.3;
// Lumière en plus à contre-jour : le soleil traverse les brins.
const GRASS_GLOW = 0.55;
// La même chose au bord des plaques de neige.
const SNOW_GRAIN = 0.26;
// Relief du pré que dessine la lumière (hautes herbes, bosses, ornières) : hauteur des bosses de 1 m et de 5 m, des
// ornières (m), pente la plus forte, distances (m) où il s'efface.
const BUMPS = { small: 0.1, wide: 0.34, rut: 0.12, slope: 0.5, near: 70, far: 180 };
const LUMA_W = [0.2126, 0.7152, 0.0722];
// Fleurs des champs semées dans l'herbe (look.flowers) : cellules par mètre (une fleur au plus par cellule), et
// couleurs (linéaires) : marguerites, boutons d'or, trèfles et vesces.
const FLOWER_CELLS = 3.6;
const FLOWER_WHITE = [0.86, 0.84, 0.76];
const FLOWER_YELLOW = [0.86, 0.6, 0.07];
const FLOWER_PURPLE = [0.6, 0.24, 0.52];
const FLOWER_VEIL = 0.3; // (part de leur couleur dans le pré, vu de loin)

const vec3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const luma = (a) => a.reduce((sum, v, i) => sum + v * LUMA_W[i], 0).toFixed(4);

/** Les photos du sol, si toutes sont chargées (sinon null : le sol peint). Les feuilles mortes, elles, peuvent manquer (null). */
export function groundPhotos() {
  const out = {};
  for (const [k, d] of Object.entries(GROUND_TEX)) {
    const tex = sharedTexture(d.file);
    if (!tex && k !== 'leaves') return null;
    out[k] = tex;
  }
  out.prints = sharedTexture(ARENA_TEX.color); // (empreintes de sabots, dans la neige)
  if (!out.prints) return null;
  return out;
}

const VERTEX_HEAD = `#include <common>
attribute vec4 splat;
varying vec4 vSplat;
varying vec2 vTUv;`;
const VERTEX_BODY = `#include <begin_vertex>
vSplat = splat;
vTUv = position.xz;`;

// Détail peint (3 échelles : 5 m, 14 m tournée de 30°, 53 m) : variations de teinte, bords irréguliers.
const DETAIL = `
vec4 dA = texture2D(terrainDetail, vTUv * 0.2);
vec4 dB = texture2D(terrainDetail, vec2(vTUv.x * 0.866 - vTUv.y * 0.5, vTUv.x * 0.5 + vTUv.y * 0.866) * 0.071 + 0.37);
vec4 dC = texture2D(terrainDetail, vTUv * 0.019 + 0.61);
float wSand = vSplat.y;
float wRock = vSplat.z;
float wSnow = vSplat.w;`;

/** Relief en espace vue à partir d'une pente (x, y) d'une carte de normales posée à plat (u le long de x, v de z). */
const RELIEF = `
vec3 groundRelief(vec3 n, vec2 slope, float k) {
  vec3 t = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vec3 b = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  return normalize(n + (t * slope.x + b * slope.y) * k);
}
// Relief de deux hauteurs (m : pré, sol tassé) connues seulement en chaque point de l'écran : leur pente vient des points
// voisins ; k : la part de chacune. (La part n'est pas dans la hauteur : la lisière, brin par brin, basculait la lumière
// d'un pixel à l'autre et bordait les chemins de grains jaunes et bleus.)
vec3 heightRelief(vec3 n, vec2 rise, vec2 k) {
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, n);
  vec3 r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 grad = (dot(dFdx(rise), k) * r1 + dot(dFdy(rise), k) * r2) / (det < 0.0 ? min(det, -1e-7) : max(det, 1e-7));
  return normalize(n - grad * min(1.0, ${BUMPS.slope.toFixed(2)} / max(length(grad), 1e-4)));
}`;

/** La lumière sur l'herbe : peu de reflets du ciel, et le soleil à travers les brins quand on le regarde en face. */
const TURF_LIGHT = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  float through = max(0.0, dot(-geometryViewDir, directionalLights[0].direction));
  reflectedLight.directDiffuse *= 1.0 + ${GRASS_GLOW.toFixed(2)} * through * through * gTurf;
}
#endif
reflectedLight.indirectSpecular *= mix(1.0, ${GRASS_SHEEN.toFixed(2)}, gTurf);
reflectedLight.directSpecular *= mix(1.0, ${GRASS_SHEEN.toFixed(2)}, gTurf);`;

/** Sol peint par le code (l'ancien sol, sans photo) : détail à trois échelles et relief tiré de sa hauteur (high). */
function paintedShader(sh, { high, dirt }) {
  sh.uniforms.terrainDetail = { value: terrainDetail() };
  sh.uniforms.dirtColor = { value: dirt };
  sh.uniforms.gWet = gfx.wet;
  sh.uniforms.gSnow = gfx.snow;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D terrainDetail;
uniform vec3 dirtColor;
uniform float gWet;
uniform float gSnow;
varying vec4 vSplat;
varying vec2 vTUv;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
${DETAIL}
float edgeN = dB.g * 0.55 + dC.r * 0.45;
float wDirt = smoothstep(0.12, 0.62, vSplat.x * (0.5 + edgeN)) * (1.0 - wSnow);
float wGrass = max(0.0, 1.0 - wDirt - wSand - wRock - wSnow);
float gTone = (dA.r - 0.5) * 0.45 + (dB.r - 0.5) * 0.5 + (dC.r - 0.5) * 0.35;
vec3 grassTint = mix(vec3(0.9, 1.0, 0.86), vec3(1.1, 1.03, 0.74), smoothstep(0.3, 0.7, dC.r * 0.6 + dB.r * 0.4));
float sTone = (dA.b - 0.5) * 0.3 + (dB.b - 0.5) * 0.25;
float tone = gTone * 0.5 * wGrass + sTone * (wSand + 0.5 * wSnow) + (dB.g - 0.5) * 0.4 * wRock;
vec3 col = diffuseColor.rgb * mix(vec3(1.0), grassTint, wGrass) * (1.0 + tone);
float dTone = (dA.g - 0.5) * 0.5 + (dB.g - 0.5) * 0.35 + (dC.g - 0.5) * 0.25;
vec3 dirtCol = dirtColor * (1.0 + dTone * 0.8) * mix(vec3(1.0), vec3(0.85, 0.9, 0.8), wSand);
diffuseColor.rgb = mix(col, dirtCol, wDirt);
diffuseColor.rgb *= 1.0 - gWet * 0.36 * (1.0 - wSnow);
// Neige tombée ou givre (gSnow, src/game/seasonGround.js) : par plaques d'abord, puis partout.
float gs = clamp(gSnow * 1.35 - (dB.r - 0.5) * 0.6 - (dC.g - 0.5) * 0.3, 0.0, 1.0) * step(0.001, gSnow) * (1.0 - wSnow);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97) * (1.0 + sTone * 0.6), gs);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.55, vSplat.w * 0.6);
roughnessFactor = mix(roughnessFactor, 0.5, gWet * (1.0 - vSplat.w) * (0.6 + 0.4 * (vSplat.x + vSplat.y)));`);
  if (!high) return;
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float tb = dA.a * (wGrass + wDirt * 0.9 + wSand * 0.35 + wSnow * 0.3 + wRock * 0.6) * (1.0 - smoothstep(6.0, 32.0, length(vViewPosition)));
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  float hx = dFdx(tb);
  float hy = dFdy(tb);
  vec3 r1 = cross(dpy, normal);
  vec3 r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (hx * r1 + hy * r2);
  normal = normalize(abs(det) * normal - grad * 0.12);
}`);
}

/**
 * Sol en photos. look : { mask ({ texture, rect } : groundMask.js), leaves (0 à 1 : feuilles mortes d'automne), flowers
 * (0 à 1 : fleurs des champs dans l'herbe), season (couleurs du pré, meadowPatches.js), snow
 * (1 : lieu enneigé, tout le pré blanc ; sinon 0 et la neige suit gfx.snow) }. Les feuilles et la neige ne coûtent
 * rien là où il n'y en a pas (le shader ne les lit pas).
 */
function photoShader(sh, { high, dirt, photos, look }) {
  const u = sh.uniforms;
  u.terrainDetail = { value: terrainDetail() };
  u.tGrass = { value: photos.grass };
  u.tPath = { value: photos.path };
  u.tGravel = { value: photos.gravel };
  u.tSnow = { value: photos.snow };
  u.tPrints = { value: photos.prints };
  u.tSnowMap = { value: snowMap() };
  u.tLeaves = { value: photos.leaves };
  u.tNormA = { value: photos.normalA };
  u.tNormB = { value: photos.normalB };
  u.tMask = { value: look.mask.texture };
  u.maskRect = { value: look.mask.rect };
  u.dirtColor = { value: dirt };
  u.leafCover = { value: look.leaves ?? 0 };
  u.snowCover = { value: look.snow ?? 0 };
  u.flowerCover = { value: look.flowers ?? 0 };
  u.gWet = gfx.wet;
  u.carpetReach = carpetReach;
  u.gSnow = gfx.snow;
  Object.assign(u, meadowUniforms(look.season));
  const ears = (MEADOW_LOOK[look.season] ?? MEADOW_LOOK.summer).relief;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D terrainDetail;
uniform sampler2D tGrass;
uniform sampler2D tPath;
uniform sampler2D tGravel;
uniform sampler2D tSnow;
uniform sampler2D tPrints;
uniform sampler2D tLeaves;
uniform sampler2D tNormA;
uniform sampler2D tNormB;
uniform sampler2D tMask;
uniform vec4 maskRect;
uniform vec3 dirtColor;
uniform vec2 carpetReach;
uniform float leafCover;
uniform float snowCover;
uniform float flowerCover;
uniform float gWet;
uniform float gSnow;
varying vec4 vSplat;
varying vec2 vTUv;
const vec3 LUMA = ${vec3(LUMA_W)};
float gPacked;
float gSnowW;
float gGravelW;
float gLeafW;
float gPool;
float gTurf;
vec2 gRise;
vec2 gSoaked;
${SNOW_FIELD}
${MEADOW_TINT}
${WET_GROUND}
${GROUND_EDGE}
${look.sea ? SHORE_SAND : ''}
${FROM_ABOVE}
${RELIEF}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
${DETAIL}
// Carte des lieux (groundSnow.js) : neige, sentes, hauteur de l'herbe, trèfle.
vec4 place = texture2D(tSnowMap, snowMapUv(vTUv));
// Carte fine de la ferme (groundMask.js) ; au-delà, les sommets du terrain.
vec2 mUv = (vTUv - maskRect.xy) * maskRect.zw;
float inMask = step(0.0, mUv.x) * step(mUv.x, 1.0) * step(0.0, mUv.y) * step(mUv.y, 1.0);
vec4 mk = texture2D(tMask, clamp(mUv, 0.0, 1.0));
float packedBase = mix(smoothstep(0.12, 0.62, vSplat.x * (0.5 + dB.g * 0.55 + dC.r * 0.45)), mk.r, inMask);
float gravelShare = mk.g * inMask;
float ao = mix(1.0, mk.b, inMask);

// Herbe : deux échelles (3 m et 8 m, tournée) mêlées par une tache de 14 m ; la photo n'est qu'un détail autour de
// sa couleur moyenne : la teinte reste celle du lieu et de la saison.
vec2 uvG = vTUv * ${SCALE.grass.toFixed(4)};
vec4 g1 = texture2D(tGrass, uvG);
${high ? `vec4 g2 = texture2D(tGrass, vec2(vTUv.x * 0.5 - vTUv.y * 0.866, vTUv.x * 0.866 + vTUv.y * 0.5) * ${SCALE.grassFar.toFixed(3)} + 0.31);
vec4 gT = mix(g1, g2, smoothstep(0.3, 0.7, dB.r));` : 'vec4 gT = g1;'}
// (le relief de la photo par sa luminosité ; sa couleur n'est qu'un soupçon : divisé par la moyenne très verte de la
// photo, le moindre brin gris virait au bleu givré)
float gLum = dot(gT.rgb, LUMA) / ${luma(GROUND_TEX.grass.mean)};
vec3 gChroma = clamp(gT.rgb / ${vec3(GROUND_TEX.grass.mean)} / max(gLum, 0.05), vec3(0.75), vec3(1.25));
vec3 gDetail = mix(1.0, pow(gLum, 1.15), 0.92) * mix(vec3(1.0), gChroma, ${GRASS_CHROMA.toFixed(2)});
// (la couleur du pré et ses plaques : meadowTint, la même que pour les brins qui le couvrent)
${look.sea ? '// (bord de mer : ni dégradé ni vert citron, des touffes sur le sable)\nwSand = shoreEdge(wSand, dA, dB);\n' : ''}float wGrass = max(0.0, 1.0 - wSand - wRock);
vec3 meadow = meadowTint(diffuseColor.rgb, dA, dB, dC, place) * (1.0 + (dA.r - 0.5) * mix(${TUFTS.contrast.map((v) => v.toFixed(2)).join(', ')}, smoothstep(${TUFTS.near.toFixed(1)}, ${TUFTS.far.toFixed(1)}, length(vViewPosition))));
vec3 turf = meadow * gDetail;
vec3 col = mix(diffuseColor.rgb, turf, wGrass);
${look.sea ? `gShoreWet = 0.0;
gShoreRise = 0.0;
if (wSand > 0.01) col = mix(turf, shoreSand(vTUv, dA, dB, dC), wSand);` : ''}

// Sol tassé : terre battue (chemins) et gravier (cour, tour des bâtiments), mêlés par leur relief. Rien à lire dans le pré.
gPacked = 0.0;
gGravelW = 0.0;
float hPacked = 0.5;
if (packedBase > 0.004) {
  // (la terre à deux échelles, la grande tournée : ses taches cassent la répétition)
  vec4 pT = texture2D(tPath, vTUv * ${SCALE.path.toFixed(3)});
  vec4 pW = texture2D(tPath, vec2(vTUv.x * 0.8 - vTUv.y * 0.6, vTUv.x * 0.6 + vTUv.y * 0.8) * ${SCALE.pathFar.toFixed(3)} + 0.19);
  vec4 vT = texture2D(tGravel, vTUv * ${SCALE.gravel.toFixed(3)});
  gGravelW = clamp((gravelShare - 0.5) * 2.6 + (vT.a - pT.a) * 1.2 + 0.5, 0.0, 1.0);
  float pWide = dot(pW.rgb, LUMA) / ${luma(GROUND_TEX.path.mean)};
  vec3 pathCol = pT.rgb * mix(1.0, pWide, 0.6) * mix(vec3(1.0), dirtColor / ${vec3(GROUND_TEX.path.mean)}, 0.18) * ${PATH_GAIN.toFixed(2)};
  // (terre de cour : un brun gris, pas rouille)
  pathCol = mix(vec3(dot(pathCol, LUMA)), pathCol, 0.88);
  vec3 gravelCol = vT.rgb * mix(1.0, pWide, 0.3) * mix(vec3(1.0), dirtColor / ${vec3(GROUND_TEX.gravel.mean)}, 0.32) * ${GRAVEL_GAIN.toFixed(2)};
  vec3 packedCol = mix(pathCol, gravelCol, gGravelW);
  // (teinte de la carte : terre sombre et humide par endroits, poussière claire ailleurs)
  packedCol *= mix(1.0, ${PACKED_TONE[0].toFixed(2)} + mk.a * ${(PACKED_TONE[1] - PACKED_TONE[0]).toFixed(2)}, inMask);
  hPacked = mix(pT.a, vT.a, gGravelW);
  // (lisière : l'herbe s'avance en langues et en touffes sur la terre, et la terre perce entre les dernières ; tout
  // au long, l'herbe piétinée est plus rase, plus sèche et poussiéreuse)
  float gEdge = groundEdge(packedBase, dA, dB);
  float gAway = smoothstep(${EDGE.near.toFixed(1)}, ${EDGE.far.toFixed(1)}, length(vViewPosition));
  gPacked = clamp((gEdge - 0.5) * mix(${EDGE.sharp.map((v) => v.toFixed(1)).join(', ')}, gAway) + (hPacked - gT.a) * mix(${EDGE.grain.map((v) => v.toFixed(1)).join(', ')}, gAway) + 0.5, 0.0, 1.0);
  float gRim = smoothstep(0.02, 0.5, packedBase) * (1.0 - gPacked);
  col = mix(col, mix(vec3(dot(col, LUMA)) * vec3(1.18, 1.04, 0.66), packedCol, 0.2), gRim * 0.42);
  packedCol *= 1.0 - ${EDGE_SHADE.toFixed(2)} * smoothstep(0.85, 0.55, gEdge) * (1.0 - gAway * 0.6);
  col = mix(col, packedCol, gPacked * (1.0 - wRock));
}
${SUN_AT}
float above = seenFromAbove();
col = fromAbove(col, vTUv, sunAt, dA, vec2(wGrass * (1.0 - gPacked), gPacked), above);

gLeafW = 0.0;
gSnowW = 0.0;
#ifdef GROUND_LEAVES
// Feuilles mortes (automne) : par plaques, plus sur l'herbe que sur les chemins.
vec4 lT = texture2D(tLeaves, vTUv * ${SCALE.leaves.toFixed(3)});
gLeafW = leafCover * smoothstep(0.42, 0.62, dB.b * 0.55 + dC.g * 0.45 + (lT.a - 0.5) * 0.5) * (1.0 - gPacked * 0.75) * (1.0 - wSand);
col = mix(col, lT.rgb * 1.35, gLeafW);
#endif
#ifdef GROUND_FLOWERS
// Fleurs des champs (printemps, été) : des points blancs, jaunes et mauves, serrés dans des plaques de prairie ; au
// loin (une cellule plus petite qu'un pixel ou deux), la seule teinte moyenne de la plaque, sans scintillement.
{
  vec2 fc = vTUv * ${FLOWER_CELLS.toFixed(2)};
  vec2 fi = floor(fc);
  float fh = fract(sin(dot(fi, vec2(12.9898, 78.233))) * 43758.5453);
  float fh2 = fract(fh * 17.31);
  // (en nappes, chacune de son espèce : marguerites, boutons-d'or, trèfle ; aucune dans l'herbe rase)
  float meadow = smoothstep(0.44, 0.62, dC.b * 0.55 + dB.g * 0.45) * smoothstep(0.15, 0.4, place.b);
  float here = step(1.0 - flowerCover * meadow, fh);
  vec2 fo = vec2(fh2, fract(fh * 7.7)) - 0.5;
  float dotM = 1.0 - smoothstep(0.05, 0.11, length(fract(fc) - 0.5 - fo * 0.5));
  float kin = (dC.r - 0.5) * 2.2 + (dC.a - 0.5) * 1.4 + 0.5;
  float sharp = 1.0 - smoothstep(0.2, 0.6, length(fwidth(fc)));
  vec3 fCol = mix(${vec3(FLOWER_WHITE)}, ${vec3(FLOWER_YELLOW)}, smoothstep(0.42, 0.52, kin + (fh2 - 0.5) * 0.5 * sharp));
  fCol = mix(fCol, ${vec3(FLOWER_PURPLE)}, max(step(0.93, fh2) * sharp, smoothstep(0.5, 0.9, place.a)));
  float fW = mix(flowerCover * meadow * ${FLOWER_VEIL.toFixed(2)}, dotM * here, sharp) * wGrass * (1.0 - gPacked) * (1.0 - gLeafW) * (1.0 - 0.7 * above);
  col = mix(col, fCol, fW);
}
#endif
// Neige : celle du lieu (sommets, lieu enneigé) et celle qui tombe et fond (gSnow : src/game/seasonGround.js), en
// plaques (groundSnow.js) ; l'herbe et les cailloux percent à leurs bords. Rien à lire là où il n'y en a pas.
float cover = max(snowCover, gSnow);
gPool = 0.0;
if (max(cover, wSnow) > 0.02) {
  vec4 sT = texture2D(tSnow, vTUv * ${SCALE.snow.toFixed(3)});
  float sLum = dot(sT.rgb, LUMA) / ${luma(GROUND_TEX.snow.mean)};
  // (sur les passages, elle est tassée puis dégagée ; elle s'attarde au pied des murs, à l'ombre)
  float trod = gPacked * (0.3 + 0.35 * (1.0 - mk.a) * inMask) - (1.0 - ao) * 0.5;
  float hGround = mix(gT.a, hPacked, gPacked);
  // (pistes des bêtes dans le pré : la neige y est foulée, l'herbe reparaît au fond des empreintes)
  float trail = place.g * (1.0 - gPacked);
  vec4 print = texture2D(tPrints, vTUv * 0.25);
  float pressed = (0.5 - print.a) * trail;
  float field = snowField(cover, dB, dC, place) - trod - max(pressed, 0.0) * 1.6 - trail * 0.07 + (0.5 - hGround) * ${SNOW_GRAIN.toFixed(2)} + (sLum - 1.0) * 0.4;
  gSnowW = max(smoothstep(-0.08, 0.14, field), wSnow);
  // Givre et neige poudreuse : la pointe des brins et les creux du gravier, entre les plaques.
  float frost = clamp(cover * 2.2, 0.0, 1.0) * ${FROST_MAX.toFixed(2)} * mix(smoothstep(0.35, 0.8, gT.a), smoothstep(0.5, 0.15, hPacked) * 0.15, gPacked);
  // Au bord d'une plaque, le sol boit la neige qui fond : plus sombre.
  float melt = smoothstep(-0.4, -0.02, field) * (1.0 - wSnow);
  // (terre froide et humide : moins rousse que l'été)
  col = mix(col, vec3(dot(col, LUMA)) * vec3(1.04, 1.0, 0.95), gPacked * 0.4 * min(1.0, cover * 2.0));
  // (herbe couchée et jaunie par la neige : foin terne, ni le vert de l'été ni un semis de grains jaunes ; couchée, son
  // relief s'aplatit)
  float dull = (1.0 - gPacked) * min(1.0, cover * 2.0) * (1.0 - snowCover);
  col = mix(col, meadow, dull * wGrass * 0.6);
  col = mix(col, vec3(dot(col, LUMA)) * vec3(1.24, 1.09, 0.76), dull * 0.72);
  col *= mix(1.0, 0.74, melt);
  col = mix(col, vec3(0.64, 0.66, 0.68), frost * (1.0 - melt * 0.5));
  // (la nappe ondule : bosses claires, creux bleutés)
  float drift = clamp(0.5 + (dA.r - 0.5) * 0.9 + (dA.g - 0.5) * 0.6 + (dB.b - 0.5) * 1.2, 0.0, 1.0);
  vec3 snowCol = ${SNOW_WHITE} * mix(vec3(0.84, 0.865, 0.905), vec3(1.0), drift) * mix(1.0, sLum, 1.1) * (0.9 + 0.1 * smoothstep(0.0, 0.5, field));
  snowCol *= mix(1.0, clamp(print.r / ${ARENA_TEX.mean.toFixed(3)}, 0.55, 1.12) * 0.94, trail);
  // (neige tassée des chemins : un peu de terre dedans)
  snowCol = mix(snowCol, snowCol * vec3(0.86, 0.82, 0.76), gPacked * smoothstep(0.45, 0.7, hPacked) * 0.8);
  col = mix(col, snowCol, gSnowW);
}
// Pluie : la terre fonce peu à peu, puis l'eau monte dans les creux (ornières, taches sombres de la carte).
float hollow = (0.47 - dB.g) * 1.7 + (0.5 - mk.a) * 0.8 * inMask + (0.5 - hPacked) * 0.16;
gSoaked = wetGround(gWet, hollow) * (1.0 - gSnowW);
gPool = gPacked * gSoaked.y;

// Hauteur (m) des herbes et des bosses, puis des ornières : la lumière la dessine (heightRelief).
gRise = vec2((place.b * ${ears.toFixed(2)} + dB.a * ${BUMPS.small.toFixed(2)} + dC.a * ${BUMPS.wide.toFixed(2)}) * wGrass${look.sea ? ' + gShoreRise * wSand' : ''}, mk.a * ${BUMPS.rut.toFixed(2)} * inMask);

gTurf = wGrass * (1.0 - gPacked) * (1.0 - gSnowW) * (1.0 - gLeafW);
diffuseColor.rgb = col * ao * (1.0 - ${CARPET_SHADE.toFixed(2)} * gTurf * (1.0 - smoothstep(carpetReach.x, carpetReach.y, length(vViewPosition))));
// (mouillé : plus sombre, satiné — à 0,32 de rugosité, il renvoyait le ciel comme une flaque au soleil)
diffuseColor.rgb *= mix(1.0 - gWet * 0.32 * (1.0 - gSnowW), wetTone(gSoaked), gPacked);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, mix(0.92, 0.85, gGravelW), gPacked);
roughnessFactor = mix(roughnessFactor, 0.62, gSnowW);
roughnessFactor = mix(roughnessFactor, 0.5, mix(gWet * (1.0 - gSnowW) * (0.6 + 0.4 * wSand), gSoaked.x, gPacked));
roughnessFactor = mix(roughnessFactor, 0.07, gPool);
${look.sea ? 'roughnessFactor = mix(roughnessFactor, 0.3, gShoreWet * wSand);' : ''}`);
  // Relief des photos (de près) : herbe, terre, gravier, neige, chacun à son échelle ; en qualité basse, la terre et le
  // gravier seulement (la cour remplit l'écran d'un téléphone), l'herbe et la neige restent à plat.
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec2 nG = ${high ? 'texture2D(tNormA, uvG).rg * 2.0 - 1.0' : 'vec2(0.0)'};
  vec2 slope = nG * 0.7 * (1.0 - gPacked);
  if (gPacked > 0.0) {
    vec2 nP = texture2D(tNormA, vTUv * ${SCALE.path.toFixed(3)}).ba * 2.0 - 1.0;
    vec2 nV = texture2D(tNormB, vTUv * ${SCALE.gravel.toFixed(3)}).rg * 2.0 - 1.0;
    slope += mix(nP, nV, gGravelW) * gPacked * (1.0 - gPool);
  }
  ${high ? `if (gSnowW > 0.0) {
    vec2 nS = texture2D(tNormB, vTUv * ${SCALE.snow.toFixed(3)}).ba * 2.0 - 1.0;
    slope = mix(slope, nS * 0.7, gSnowW);
  }` : 'slope *= 1.0 - gSnowW;'}
  float away = length(vViewPosition);
  normal = heightRelief(normal, gRise, vec2(1.0 - gPacked, gPacked * (1.0 - gPool)) * (1.0 - smoothstep(${BUMPS.near.toFixed(1)}, ${BUMPS.far.toFixed(1)}, away)) * (1.0 - 0.7 * gSnowW));
  normal = groundRelief(normal, slope, 1.1 * (1.0 - smoothstep(8.0, ${RELIEF_FAR.toFixed(1)}, away)));
}`);
}

/**
 * Matière du terrain. opts : { high, dirt (THREE.Color), look ({ mask, leaves, snow }, voir photoShader) }.
 * Sans les photos (ou sans carte du sol), le sol peint par le code.
 */
export function terrainMaterial({ high, dirt, look }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const photos = look?.mask ? groundPhotos() : null;
  const wantsLeaves = (look?.leaves ?? 0) > 0;
  // (en automne sans les feuilles encore : World.refreshGroundPhotos refait la matière à leur arrivée)
  mat.userData.photo = !!photos && (!wantsLeaves || !!photos.leaves);
  if (photos) {
    const leaves = wantsLeaves && !!photos.leaves;
    const flowers = (look.flowers ?? 0) > 0;
    if (leaves) mat.defines = { ...mat.defines, GROUND_LEAVES: '' };
    if (flowers) mat.defines = { ...mat.defines, GROUND_FLOWERS: '' };
    mat.onBeforeCompile = (sh) => {
      photoShader(sh, { high, dirt, photos, look });
      calmWetGlare(sh, 'gPool');
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', TURF_LIGHT);
    };
    mat.customProgramCacheKey = () => `terrain-photo-${high}-${leaves}-${flowers}-${!!look.sea}`;
  } else {
    mat.onBeforeCompile = (sh) => {
      paintedShader(sh, { high, dirt });
      calmWetGlare(sh);
    };
    mat.customProgramCacheKey = () => `terrain-${high}`;
  }
  return mat;
}
