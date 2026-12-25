// La matière commune des arbres en cartes (treeCards.js, atlas treeAtlas.js) : teinte de l'arbre sur les feuilles seules,
// neige posée sur le dessus des branches, soleil à travers les feuilles, ondulation au vent (le fût ploie à peine, les
// bouts frémissent).

import * as THREE from 'three';

import { gfx, keepFrameAlpha } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { WOOD_SKY } from './barkMaterial.js';
import { cellOf, treeAtlas } from './treeAtlas.js';
import { lightAtVertices } from './vertexLight.js';

// (exportés : l'outil des silhouettes, tools/arbres/rendu.mjs, dessine comme le jeu)
export const ALPHA_CUT = 0.42;
// Au loin, les réductions de l'image moyennent les trous : l'alpha remonte d'autant par niveau, la couronne garde sa masse.
export const ALPHA_MIP_BOOST = 0.18;
// Des rameaux nus, bien plus : ce sont des traits d'un point de large, qui sinon se coupent en miettes noires.
const TWIG_MIP_BOOST = 0.6;
// Lumière du soleil qui traverse les feuilles : à contre-jour, et un peu de tous côtés ; dorée par les feuilles, faible et
// blanche à travers la neige.
export const THROUGH = { against: 0.5, wrap: 0.12, leaf: 'vec3(1.15, 1.08, 0.55)', snow: 'vec3(0.22, 0.24, 0.28)' };
// Au cœur et sous la couronne, les feuilles se renvoient la lumière et le ciel les traverse : sans cela, un arbre d'été vu
// d'en dessous était noir. Part du ciel et du soleil qui arrive jusque-là ; ce qu'on en voit de côté (d'en dessous : tout) ;
// sa couleur, plus verte que le soleil à contre-jour.
const INSIDE = { sky: 0.6, sun: 0.2, aside: 0.35, tint: 'vec3(0.85, 1.0, 1.1)', deep: 0.3 };
// De loin, un rameau nu tient dans une part de point : il ne le couvre qu'à cette part (gain), dès que l'image se réduit de
// tant de niveaux (from, full) ; la neige n'y fait plus qu'un givre (snow : ce qu'il en garde).
export const HAZE = { from: 0.3, full: 1.3, gain: 1.4, snow: 0.45 };
// Une carte vue par la tranche s'efface (cosinus de l'angle) : pas de traits étirés dans le houppier.
export const EDGE_ON = [0.16, 0.44];
// Dessous d'une branche ou d'une grappe : ce qu'il perd de clarté.
export const UNDER_SHADE = 0.3;
// Vent : flexion du haut du fût et frémissement du bout des branches (m).
const SWAY = { bend: 0.05, flutter: 0.045 };

const VERTEX_COLOR = `
vTree = color;
vec3 treeTint = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  treeTint = instanceColor;
#endif
vColor = mix(vec3(1.0), treeTint, color.b) * color.r;`;

const VERTEX_WIND = `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec3 wo = instanceMatrix[3].xyz;
  float ph = gTime * 1.25 + wo.x * 0.23 + wo.z * 0.19;
  float high = clamp(position.y / 9.0, 0.0, 1.2);
  float reach = min(length(position.xz) * 0.55, 1.4);
  float gust = 0.65 + 0.35 * sin(gTime * 0.43 + wo.x * 0.05);
  float bend = (sin(ph) * 0.7 + sin(ph * 2.3 + wo.z) * 0.3) * high * high * uSway.x;
  float shake = sin(ph * 2.9 + position.x * 1.9 + position.y * 2.3) * reach * uSway.y * gust;
  transformed.x += (bend + shake * 0.6) * gWind;
  transformed.z += (bend * 0.6 + shake * 0.5) * gWind;
  transformed.y += sin(ph * 2.2 + position.z * 2.1 + position.x * 1.3) * reach * uSway.y * gust * gWind;
}
#endif`;

/**
 * L'orientation de la carte vue : cardFace, sa normale vers la caméra ; skyward, 1 si on en voit le dessus, 0 si elle est
 * debout, -1 si on en voit le dessous (plus sombre).
 */
const FACE = `
vec3 cardFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
cardFace *= dot(cardFace, vViewPosition) < 0.0 ? -1.0 : 1.0;
float skyward = dot(cardFace, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
float under = 1.0 - smoothstep(-0.65, 0.05, skyward);
diffuseColor.rgb *= 1.0 - ${UNDER_SHADE.toFixed(2)} * under * vTree.b;`;

/**
 * Neige : sur le dessus des branches (mesure G du sommet), trouée par plaques. Elle tient sur les rameaux du dessus (clairs
 * dans l'image) ; entre eux, les creux restent sombres : un sapin poudré, pas des galettes blanches. Les branches
 * blanchissent avant le pré (fall) : la vieille neige y tient encore quand l'herbe perce.
 */
const SNOW = `
float treeSnow = 0.0;
if (gSnowTop > 0.01) {
  vec3 q = vTreeAt * 2.6;
  float drift = 0.5 + 0.28 * sin(q.x + 1.7 * sin(q.z * 0.8)) * sin(q.z * 1.1 + q.y) + 0.22 * sin(q.x * 2.7 + q.y * 3.1) * sin(q.z * 2.9);
  float holds = mix(-0.42, (sampledDiffuseColor.g - 0.42) * 1.5 - 0.5, vTree.b);
  float fall = gSnowTop * (2.0 - gSnowTop);
  float lies = smoothstep(0.0, 0.3, fall * vTree.g * (1.0 - 0.55 * under) * 1.05 - drift * 0.55 + holds) * mix(1.0, ${HAZE.snow.toFixed(2)}, haze);
  float clump = 0.72 + 0.75 * sampledDiffuseColor.g; // (les rameaux se devinent dessous)
  diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.5 + 0.5 * clamp(vTree.r, 0.0, 1.0)) * clump, lies);
  treeSnow = lies;
}`;

/** GLSL : le soleil qui traverse les feuilles, là où leur normale (vue de la caméra) est normal. */
export const sunThrough = (normal) => `directionalLights[0].color * RECIPROCAL_PI
    * (${THROUGH.against.toFixed(2)} * pow(clamp(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0, 1.0), 3.0)
    + ${THROUGH.wrap.toFixed(2)} * clamp(0.5 - 0.5 * dot(${normal}, directionalLights[0].direction), 0.0, 1.0))`;

/**
 * La lumière d'une carte, faite à ses coins (vertexLight.js) : vLight se multiplie par la couleur de la feuille, vThrough est
 * le soleil qui la traverse.
 */
const LIT_CARD = `
vLight = sun + sky * mix(${WOOD_SKY}, vec3(1.0), vTree.b);
vThrough = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
vThrough = clamp(vTree.r, 0.0, 1.0) * ${sunThrough('vNormal')};
float upTo = dot(-normalize(vViewPosition), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
vThrough += (sky * ${INSIDE.sky.toFixed(2)} + directionalLights[0].color * RECIPROCAL_PI * ${INSIDE.sun.toFixed(2)}) * ${INSIDE.tint}
  * mix(${INSIDE.aside.toFixed(2)}, 1.0, smoothstep(0.0, 0.6, upTo)) / max(${INSIDE.deep.toFixed(2)}, vTree.r);
vThrough *= vTree.b;
#endif`;

/** Dans les pixels, il ne reste qu'à poser cette lumière sur la photo des feuilles. */
const lightCard = (sh, capped) => {
  const through = capped ? `mix(${THROUGH.leaf}, ${THROUGH.snow}, treeSnow)` : THROUGH.leaf;
  for (const part of ['physical_fragment', 'fragment_begin', 'fragment_maps']) sh.fragmentShader = sh.fragmentShader.replace(`#include <lights_${part}>`, '');
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `reflectedLight.directDiffuse = diffuseColor.rgb * (vLight + vThrough * ${through});`);
};

/** GLSL : vrai dans la case name de l'atlas. */
function inCell(name) {
  const { u, v, w, h } = cellOf(name);
  const at = (x, y) => `vec2(${x.toFixed(5)}, ${y.toFixed(5)})`;
  return `all(greaterThan(vMapUv, ${at(u, v)})) && all(lessThan(vMapUv, ${at(u + w, v + h)}))`;
}

// Une carte est surtout faite de vide : autant s'arrêter là, avant la neige et la lumière. mip : de combien de niveaux
// l'image se réduit ici ; twig : 1 sur un rameau nu ; haze : à quel point il n'est plus qu'une brume.
const EMPTY = () => `vec2 mipUv = vMapUv * vec2(textureSize(map, 0));
vec2 mdx = dFdx(mipUv);
vec2 mdy = dFdy(mipUv);
float mip = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
#include <map_fragment>
if (diffuseColor.a < 0.04) discard;
float twig = ${inCell('brushwood')} ? 1.0 : 0.0;
float haze = twig * smoothstep(${HAZE.from.toFixed(2)}, ${HAZE.full.toFixed(2)}, mip);`;

/**
 * Le bord d'une carte. Net de près ; un rameau nu au loin ne couvre que sa part du point (sans anticrénelage : à la trame),
 * sinon ses brindilles se soudaient en paquets bruns.
 */
const COVER = `
float edgeOn = smoothstep(${EDGE_ON[0].toFixed(2)}, ${EDGE_ON[1].toFixed(2)}, dot(cardFace, normalize(vViewPosition)));
float shown = mix(1.0, edgeOn, max(twig, step(0.5, vTree.b)));
float share = min(1.0, diffuseColor.a * ${HAZE.gain.toFixed(2)}) * shown;
diffuseColor.a *= (1.0 + mip * mix(${TWIG_MIP_BOOST.toFixed(2)}, ${ALPHA_MIP_BOOST.toFixed(2)}, vTree.b)) * shown;
#ifdef ALPHA_TO_COVERAGE
diffuseColor.a = mix(smoothstep(alphaTest, alphaTest + fwidth(diffuseColor.a), diffuseColor.a), share, haze);
if (diffuseColor.a == 0.0) discard;
#else
float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (haze > 0.5 ? share <= grain : diffuseColor.a < alphaTest) discard;
#endif`;

/** Teinte, neige, vent et lumière traversante, greffés sur une MeshStandardMaterial. */
function dress(sh, { capped, sway }) {
  Object.assign(sh.uniforms, { gTime: gfx.time, gWind: gfx.wind, uSway: { value: sway } });
  if (capped) sh.uniforms.gSnowTop = gfx.snowTop;
  sh.uniforms.uTwig = (globalThis.__twig ??= { value: new THREE.Vector4(0.6, 0, 0, 0) });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
uniform float gTime;
uniform float gWind;
uniform vec2 uSway;
varying vec3 vTree;
varying vec3 vTreeAt;
varying vec3 vLight;
varying vec3 vThrough;`)
    .replace('#include <color_vertex>', VERTEX_COLOR)
    .replace('#include <begin_vertex>', `${VERTEX_WIND}
vTreeAt = position;
#ifdef USE_INSTANCING
  vTreeAt += instanceMatrix[3].xyz;
#endif`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vTree;
varying vec3 vTreeAt;
varying vec3 vLight;
varying vec3 vThrough;
uniform vec4 uTwig;
${capped ? 'uniform float gSnowTop;' : ''}`)
    .replace('#include <map_fragment>', EMPTY())
    .replace('#include <color_fragment>', `#include <color_fragment>${FACE}${capped ? SNOW : ''}`)
    .replace('#include <alphatest_fragment>', COVER);
  lightAtVertices(sh, LIT_CARD);
  lightCard(sh, capped);
}

/** Matière des arbres en cartes. capped : la neige peut s'y poser. */
export function treeMaterial({ capped }) {
  const m = new THREE.MeshStandardMaterial({
    map: treeAtlas(), alphaTest: ALPHA_CUT, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, envMapIntensity: 0.85,
  });
  if (gfx.msaa) {
    m.alphaToCoverage = true;
    keepFrameAlpha(m);
  }
  const sway = gfx.calm ? new THREE.Vector2(0, 0) : new THREE.Vector2(SWAY.bend, SWAY.flutter);
  m.onBeforeCompile = (sh) => dress(sh, { capped, sway });
  m.customProgramCacheKey = () => `arbre-${capped}`;
  return m;
}
