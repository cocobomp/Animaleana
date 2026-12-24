// La matière commune des arbres en cartes (treeCards.js, atlas treeAtlas.js) : teinte de l'arbre sur les feuilles seules,
// neige posée sur le dessus des branches, soleil à travers les feuilles, ondulation au vent (le fût ploie à peine, les
// bouts frémissent), et fondu tramé d'une distance à l'autre (grove.js) : jamais d'arbre qui saute d'une forme à la
// suivante.

import * as THREE from 'three';

import { gfx, keepFrameAlpha } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { treeAtlas } from './treeAtlas.js';

const ALPHA_CUT = 0.42;
// Au loin, les réductions de l'image moyennent les trous : l'alpha remonte d'autant par niveau, la couronne garde sa masse.
const ALPHA_MIP_BOOST = 0.18;
// Lumière du soleil qui traverse les feuilles : à contre-jour, et un peu de tous côtés.
const THROUGH = { against: 0.5, wrap: 0.12 };
// Une carte vue par la tranche s'efface (cosinus de l'angle) : pas de traits étirés dans le houppier.
const EDGE_ON = [0.1, 0.34];
// Dessous d'une branche ou d'une grappe : ce qu'il perd de clarté.
const UNDER_SHADE = 0.42;
// Vent : flexion du haut du fût et frémissement du bout des branches (m).
const SWAY = { bend: 0.05, flutter: 0.045 };

/** Trame fixe à l'écran (bruit en dégradé entrelacé) : un fondu sans transparence. */
const DITHER = `
float treeDither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/**
 * Fondu tramé entre deux distances : band = { value: Vector4(début et fin d'entrée, début et fin de sortie) } en mètres
 * de la caméra. Se greffe sur n'importe quelle matière d'arbres instanciés (l'écorce des arbres proches aussi).
 */
export function fadeByDistance(m, band) {
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.uniforms.uBand = band;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uBand;\nvarying float vShown;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
#ifdef USE_INSTANCING
{
  float treeFar = distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, cameraPosition);
  vShown = smoothstep(uBand.x, uBand.y, treeFar) - smoothstep(uBand.z, uBand.w, treeFar);
  // (la forme qui part et celle qui arrive se partagent les points de l'écran : la trame de l'une est l'envers de l'autre)
  if (treeFar < (uBand.y + uBand.z) * 0.5) vShown = -vShown;
}
#else
  vShown = 1.0;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vShown;${DITHER}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  float grain = treeDither(gl_FragCoord.xy);
  if (vShown < 0.0 ? 1.0 - grain > -vShown : grain > vShown) discard;
}`);
  };
  m.customProgramCacheKey = () => `${beforeKey.call(m)}-fondu`;
  return m;
}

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
 * dans l'image) ; entre eux, les creux restent sombres : un sapin poudré, pas des galettes blanches.
 */
const SNOW = `
if (gSnowTop > 0.01) {
  vec3 q = vTreeAt * 2.6;
  float drift = 0.5 + 0.28 * sin(q.x + 1.7 * sin(q.z * 0.8)) * sin(q.z * 1.1 + q.y) + 0.22 * sin(q.x * 2.7 + q.y * 3.1) * sin(q.z * 2.9);
  float holds = mix(-0.5, (sampledDiffuseColor.g - 0.42) * 1.5 - 0.6, vTree.b);
  float lies = smoothstep(0.0, 0.3, gSnowTop * vTree.g * (1.0 - 0.8 * under) * 1.05 - drift * 0.55 + holds);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.5 + 0.5 * clamp(vTree.r, 0.0, 1.0)), lies);
}`;

const THROUGH_LEAVES = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunDir = directionalLights[0].direction;
  float against = pow(clamp(dot(normalize(-vViewPosition), sunDir), 0.0, 1.0), 3.0);
  float wrap = clamp(0.5 - 0.5 * dot(normal, sunDir), 0.0, 1.0);
  vec3 glow = diffuseColor.rgb * vec3(1.15, 1.08, 0.55) * directionalLights[0].color * vTree.b * clamp(vTree.r, 0.0, 1.0);
  reflectedLight.directDiffuse += glow * RECIPROCAL_PI * (${THROUGH.against.toFixed(2)} * against + ${THROUGH.wrap.toFixed(2)} * wrap);
}
#endif`;

/** Teinte, neige, vent et lumière traversante, greffés sur une MeshStandardMaterial. */
function dress(sh, { capped, sway }) {
  Object.assign(sh.uniforms, { gTime: gfx.time, gWind: gfx.wind, uSway: { value: sway } });
  if (capped) sh.uniforms.gSnowTop = gfx.snowTop;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
uniform float gTime;
uniform float gWind;
uniform vec2 uSway;
varying vec3 vTree;
varying vec3 vTreeAt;`)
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
${capped ? 'uniform float gSnowTop;' : ''}`)
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'))
    .replace('#include <color_fragment>', `#include <color_fragment>${FACE}${capped ? SNOW : ''}`)
    .replace('#include <alphatest_fragment>', `#ifdef USE_MAP
{
  vec2 mipUv = vMapUv * vec2(textureSize(map, 0));
  vec2 mdx = dFdx(mipUv);
  vec2 mdy = dFdy(mipUv);
  diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy)))) * ${ALPHA_MIP_BOOST.toFixed(2)};
  float edgeOn = smoothstep(${EDGE_ON[0].toFixed(2)}, ${EDGE_ON[1].toFixed(2)}, dot(cardFace, normalize(vViewPosition)));
  diffuseColor.a *= mix(1.0, edgeOn, step(0.5, vTree.b));
}
#endif
#include <alphatest_fragment>`)
    .replace('#include <lights_fragment_end>', THROUGH_LEAVES);
}

/** Matière des arbres en cartes. capped : la neige peut s'y poser ; band : voir fadeByDistance (null : toujours là). */
export function treeMaterial({ capped, band = null }) {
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
  return band ? fadeByDistance(m, band) : m;
}
