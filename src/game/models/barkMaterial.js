// L'écorce des arbres proches (la ramure de bareTree.js) : une photo projetée le long du bois, son relief, la mousse au
// pied, la neige sur le dessus des branches.

import * as THREE from 'three';

import { BARK_TEX, sharedTexture } from '../textureAssets.js';
import { snowCap } from './snowCap.js';

// Photo de l'écorce : répétitions par mètre, autour et le long du bois (GLSL).
const BARK_ACROSS = '1.5';
const BARK_ALONG = '0.75';
/**
 * Un fût à l'ombre n'est ni noir ni vert : le ciel et le pré au soleil l'éclairent de tous côtés, plus que la lumière
 * d'ambiance du jeu, faite pour les murs et verdie par l'herbe. Sur le bois, elle est multipliée d'autant (GLSL) ; elle
 * s'éteint donc avec le jour.
 */
export const WOOD_SKY = 'vec3(2.0, 1.77, 1.62)';

/**
 * Écorce crevassée, dans le repère de l'arbre (la géométrie n'a pas d'UV : la photo est projetée de deux côtés et suit
 * la hauteur), et plaques de mousse au pied. Sans la photo : des sillons calculés.
 */
function grooves(sh) {
  const photo = sharedTexture(BARK_TEX);
  if (photo) sh.uniforms.tBark = { value: photo };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBark;\nvarying vec3 vBarkN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = position;\nvBarkN = normal;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vBark;
varying vec3 vBarkN;
${photo ? 'uniform sampler2D tBark;' : ''}
vec2 barkSlope;
float barkHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float barkNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(barkHash(i), barkHash(i + vec3(1, 0, 0)), barkHash(i + vec3(0, 1, 0)), barkHash(i + vec3(1, 1, 0)));
  vec4 b = vec4(barkHash(i + vec3(0, 0, 1)), barkHash(i + vec3(1, 0, 1)), barkHash(i + vec3(0, 1, 1)), barkHash(i + vec3(1, 1, 1)));
  vec4 m = mix(a, b, f.z);
  return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  // (au loin, les sillons se fondent en leur moyenne : pas de scintillement)
  float close = 1.0 - smoothstep(10.0, 34.0, length(vViewPosition));
  ${photo ? `vec3 side = abs(vBarkN);
  float face = smoothstep(0.35, 0.65, side.x / max(side.x + side.z, 1e-3));
  vec3 bark = mix(texture2D(tBark, vec2(vBark.x, vBark.y) * vec2(${BARK_ACROSS}, ${BARK_ALONG})).rgb, texture2D(tBark, vec2(vBark.z, vBark.y) * vec2(${BARK_ACROSS}, ${BARK_ALONG}) + 0.37).rgb, face);
  barkSlope = (bark.gb * 2.0 - 1.0) * close;
  diffuseColor.rgb *= mix(1.0, 0.35 + 1.3 * bark.r, max(close, 0.35)) * 1.12;`
    : `barkSlope = vec2(0.0);
  float ridge = abs(barkNoise(vBark * vec3(17.0, 2.6, 17.0)) - 0.5) * 2.0;
  diffuseColor.rgb *= mix(0.95, 0.62 + 0.6 * smoothstep(0.02, 0.5, ridge), close);`}
  // (la mousse tient d'un côté du fût, et monte des racines)
  float damp = 0.5 + 0.5 * dot(normalize(vBarkN), vec3(-0.64, 0.1, -0.76));
  float climb = 1.0 - smoothstep(0.1, 1.4 + 2.2 * damp, vBark.y);
  if (climb > 0.0) {
    float moss = smoothstep(0.36, 0.62, (barkNoise(vBark * 2.1 + 4.0) * 0.7 + barkNoise(vBark * 13.0) * 0.3) * (0.7 + 0.5 * damp) + 0.18 * climb) * climb;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.14, 0.04) * (0.6 + 0.8 * barkNoise(vBark * 31.0)), moss * 0.8);
  }
}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // (le relief suit le tour du tronc et sa hauteur)
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 around = normalize(cross(upV, normal) + vec3(1e-4));
  normal = normalize(normal + (around * barkSlope.x + upV * barkSlope.y) * 0.9);
}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= ${WOOD_SKY};`);
}

/** Matière de l'écorce nue (couleurs des sommets), avec la neige sur le dessus des branches si capped. */
export function barkMaterial(capped) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = grooves;
  m.customProgramCacheKey = () => `bark-${!!sharedTexture(BARK_TEX)}`;
  if (capped) snowCap(m, { threshold: 0.3 });
  return m;
}
