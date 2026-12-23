// Matières des mèches de poil (furCards.js) : celle qui peint la couleur de la robe à la racine de chaque mèche, et celle
// des mèches elles-mêmes. Toutes deux partent de la matière du pelage de l'espèce : mêmes sommets (embonpoint, souffle,
// coupe du salon, collier), même robe.
import * as THREE from 'three';

import { DARK_FUR_F, darkGlossF } from './darkFur.js';
import { CARD_KINDS } from './furSow.js';

/** Finesse à laquelle la texture du pelage est lue en un point (niveau de réduction). */
const PAINT_LOD = 4;
/** Clarté moyenne d'une mèche de l'atlas (CLARTE dans tools/poil/meches.mjs). */
const ATLAS_LIGHT = 0.75;

/** Robe sombre : pente d'un brin et d'une mèche hors de leur sens moyen (le reflet se casse en brins au lieu d'un voile). */
const DARK_TILT = { strand: 1.2, lock: 0.25 };

/** Clarté qu'il reste à la peau au fond d'un poil long. */
const UNDER_LIGHT = 0.42;

const glsl = (x) => x.toFixed(3);

/** Donne à la matière m les programmes de la matière bare, retouchés par edit ; key : leur nom dans le cache de three.js. */
function redress(m, bare, key, edit) {
  m.onBeforeCompile = (sh, renderer) => {
    bare.onBeforeCompile.call(bare.coat, sh, renderer);
    edit(sh);
  };
  m.customProgramCacheKey = () => `${key}|${bare.customProgramCacheKey.call(bare.coat)}`;
  return m;
}

/** Les programmes des pelages qui portent des mèches, avant qu'elles ne les mettent à l'ombre. */
const bareCoats = new WeakMap();
const programsOf = (coat) => bareCoats.get(coat) ?? { coat, onBeforeCompile: coat.onBeforeCompile, customProgramCacheKey: coat.customProgramCacheKey };

/** Copie de la matière coat dont edit retouche les programmes. */
const derive = (coat, key, edit) => redress(coat.clone(), programsOf(coat), key, edit);

/** Met la peau du pelage à l'ombre des mèches (attribut furShade, furSkin.js). bareCoat la remet au jour. */
export function shadeCoat(coat) {
  const bare = programsOf(coat);
  bareCoats.set(coat, bare);
  redress(coat, bare, 'card-under-v1', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 furShade;\nvarying float vFurShade;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFurShade = furShade.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFurShade;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\ndiffuseColor.rgb *= mix(1.0, ${glsl(UNDER_LIGHT)}, vFurShade);`);
  });
  coat.needsUpdate = true;
}

/** Retire l'ombre des mèches de la peau. */
export function bareCoat(coat) {
  const bare = bareCoats.get(coat);
  if (!bare) return;
  bareCoats.delete(coat);
  Object.assign(coat, { onBeforeCompile: bare.onBeforeCompile, customProgramCacheKey: bare.customProgramCacheKey, needsUpdate: true });
}

/**
 * Peint la robe à la racine de chaque mèche, un point chacune (couleur en racine carrée : les robes sombres sont
 * gardées ; rugosité dans l'alpha). plain(uniforms) : retire les mèches peintes de la robe (chaque mèche prend la teinte
 * de l'endroit, pas celle d'un brin au hasard).
 */
export function cardPaint(coat, plain) {
  const m = derive(coat, 'card-paint-v3', (sh) => {
    plain?.(sh.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bakeAt;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position = vec4(bakeAt, 0.0, 1.0);\ngl_PointSize = 1.0;');
    sh.fragmentShader = sh.fragmentShader
      // (un point n'a pas de voisins : la texture serait lue à pleine finesse, un brin clair ou sombre au hasard)
      .replace('#include <common>', `#include <common>\n#undef texture2D\n#define texture2D(map, at) textureLod(map, at, ${glsl(PAINT_LOD)})`)
      // (la robe seule : la suite du programme y ajoute la lisière claire du poil, selon la lumière et la vue)
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\nvec3 cardCoat = diffuseColor.rgb;')
      .replace('#include <dithering_fragment>', 'gl_FragColor = vec4(sqrt(clamp(cardCoat, 0.0, 1.0)), clamp(roughnessFactor, 0.0, 1.0));');
  });
  return Object.assign(m, { blending: THREE.NoBlending, depthTest: false, depthWrite: false, fog: false, envMap: null });
}

const VARYINGS = /* glsl */ `
varying vec2 vCardUv;
varying vec4 vCardTint;
varying vec3 vCardT;
varying vec3 vCardS;
varying vec3 vCardOwn;`;

const HEAD_V = /* glsl */ `
attribute vec4 cardAt;
attribute vec4 cardT;
uniform sampler2D cardTint;
${VARYINGS}`;

const MAIN_V = /* glsl */ `
vCardUv = uv;
vCardTint = texture2D(cardTint, cardAt.xy);
// (alpha nul : la robe dit qu'il n'y a pas de poil ici — mufle, bouche)
if (vCardTint.a < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
vCardOwn = vec3(fract((1.0 - uv.y) * ${glsl(CARD_KINDS)}), cardAt.z, cardAt.w * 2.0 - 1.0);
vec3 cardDir = cardT.xyz;
#ifdef USE_SKINNING
cardDir = (skinMatrix * vec4(cardDir, 0.0)).xyz;
#endif
vCardT = normalize(normalMatrix * cardDir);
vCardS = normalize(cross(normalize(vNormal), vCardT));`;

const HEAD_F = /* glsl */ `
uniform sampler2D cardAtlas;
uniform vec4 cardLook;
uniform vec3 cardMore;
${VARYINGS}
${DARK_FUR_F}`;

// La mèche : sa découpe (nette même petite à l'écran), sa couleur, plus sombre au fond du pelage quand le poil est long.
const COLOR_F = /* glsl */ `
vec4 hair = texture2D(cardAtlas, vCardUv);
vec2 cardPx = vCardUv * vec2(textureSize(cardAtlas, 0));
float cardLod = max(0.0, 0.5 * log2(max(dot(dFdx(cardPx), dFdx(cardPx)), dot(dFdy(cardPx), dFdy(cardPx)))));
float cardA = hair.a * (1.0 + 0.22 * cardLod);
// (racines effilochées, brin par brin : couchée, une mèche courte montrait le bord droit de sa racine)
cardA *= mix(1.0, smoothstep(0.0, 1.0, vCardOwn.x * 4.5 + (hair.r - ${glsl(ATLAS_LIGHT)}) * 3.0), cardMore.x);
cardA = clamp((cardA - 0.42) / max(fwidth(cardA), 1e-3) + 0.5, 0.0, 1.0);
if (cardA < 0.08) discard;
diffuseColor.a = cardA;
float cardTip = smoothstep(0.0, 0.75, vCardOwn.x);
diffuseColor.rgb = vCardTint.rgb * vCardTint.rgb;
float cardDark = furDark(diffuseColor.rgb);
diffuseColor.rgb = furLift(diffuseColor.rgb, cardDark);
diffuseColor.rgb *= mix(1.0, hair.r * ${glsl(1 / ATLAS_LIGHT)}, cardLook.x) * mix(mix(1.0, cardLook.y, vCardOwn.y), 1.06, cardTip) * (1.0 + cardMore.z * vCardOwn.z);`;

// Lumière : une bande claire en travers des poils, dans la couleur de la robe ; le fond du pelage reste à l'ombre.
const LIGHT_F = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 cT = normalize(vCardT + normal * (hair.g - 0.5) * 0.5);
  vec3 cH = normalize(directionalLights[0].direction + normalize(vViewPosition));
  float cTh = dot(cT, cH);
  float band = pow(max(0.0, 1.0 - cTh * cTh), 22.0) * hair.r;
  vec3 lit = reflectedLight.directDiffuse;
  reflectedLight.directDiffuse += (lit * 0.6 + dot(lit, vec3(0.333)) * 0.4) * band * cardLook.z;
  // (poil lustré : un reflet du soleil, de la même force sur une robe noire)
  reflectedLight.directSpecular += lit / max(diffuseColor.rgb, vec3(0.008)) * band * cardMore.y;
}
#endif
reflectedLight.indirectDiffuse *= mix(mix(1.0, 0.62, vCardOwn.y), 1.05, cardTip);
${darkGlossF({
  dark: 'cardDark',
  // (chaque brin et chaque mèche un peu autrement couchés : le reflet se casse en brins)
  along: `vCardT + normal * ((hair.r - ${glsl(ATLAS_LIGHT)}) * ${glsl(DARK_TILT.strand)} + vCardOwn.z * ${glsl(DARK_TILT.lock)})`,
  sleek: '1.0 - smoothstep(0.25, 0.65, cardLook.w)',
  strand: `pow(hair.r * ${glsl(1 / ATLAS_LIGHT)}, 2.0)`,
  shade: 'mix(mix(1.0, 0.35, vCardOwn.y), 1.1, cardTip)',
})}`;

/**
 * Matière des mèches : les sommets du pelage, une matière ordinaire peu coûteuse, et la découpe par l'anticrénelage
 * (alpha to coverage) : elles écrivent leur profondeur, aucun tri. uniforms : { cardTint, cardAtlas, cardLook, cardMore
 * (voir FurCards) }.
 */
export function cardMaterial(coat, uniforms) {
  const m = derive(coat, 'card-worn-v9', (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD_V}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${MAIN_V}`);
    sh.fragmentShader = THREE.ShaderLib.standard.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD_F}`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', COLOR_F)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal + vCardS * (hair.g - 0.5) * cardLook.w);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', '')
      // (poil sec : mat ; mouillé, il brille)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vCardTint.a, max(0.62, vCardTint.a), smoothstep(0.4, 0.6, vCardTint.a));')
      // (le ciel ne se reflète presque pas dans un pelage : il y laissait un voile bleuté)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.3;\nmaterial.specularF90 *= 0.25;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT_F}`);
  });
  return Object.assign(m, { map: null, normalMap: null, aoMap: null, side: THREE.DoubleSide, transparent: false, alphaToCoverage: true });
}
