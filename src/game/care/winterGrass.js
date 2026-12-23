// L'herbe de l'hiver dans les scènes de soin : un pré jauni, paille et olive par grandes plaques, pas le vert vif de la
// photo d'un gazon d'été. La photo (ou l'herbe peinte) ne garde que sa luminosité — le dessin des brins — et prend la
// couleur de l'herbe sèche ; une plaque sur deux reste un peu plus olive. Se greffe sur une MeshStandardMaterial
// (après sa texture), seulement tant qu'elle a sa texture d'herbe : sous la neige, la matière la perd (ambience.js ;
// la scène lui donne alors une texture blanche, stage.js unify) et le sol reste blanc ; en voyage, le sable non plus.

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';

// Couleurs (linéaires) de l'herbe sèche : la paille claire et l'olive terne, mélangées par plaques.
const STRAW = [0.36, 0.29, 0.115];
const OLIVE = [0.2, 0.2, 0.075];
// Taille des plaques (par m) et part de la couleur de la photo gardée.
const PATCH_FREQ = 0.16;
const PHOTO_KEEP = 0.1;

/** Luminosité moyenne (linéaire) des textures d'herbe : la photo « Grass 004 », l'herbe peinte, une touffe. */
export const GRASS_LUMA = { photo: 0.143, painted: 0.29, tuft: 0.22 };

const vec3 = (c) => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`;

/**
 * Jaunit la matière d'herbe mat (l'hiver) : luma, la luminosité moyenne de sa texture (GRASS_LUMA) ; gain, plus ou
 * moins clair (les touffes sèches, plus pâles que le sol) ; isTuft : des touffes debout, absentes là où la vieille neige
 * couvre le sol (blanchies, elles faisaient des plaques grises découpées). Renvoie mat.
 */
export function strawGrass(mat, { luma = GRASS_LUMA.photo, gain = 1, isTuft = false } = {}) {
  const before = mat.onBeforeCompile;
  const grass = mat.map;
  const onGrass = () => !!grass && mat.map === grass;
  mat.onBeforeCompile = (sh, renderer) => {
    before?.call(mat, sh, renderer);
    if (!onGrass()) return;
    sh.uniforms.gSnow = gfx.snow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec2 vStrawPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec4 strawW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    strawW = instanceMatrix * strawW;
  #endif
  vStrawPos = (modelMatrix * strawW).xz;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vStrawPos;
uniform float gSnow;
float strawHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float strawNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(strawHash(i), strawHash(i + vec2(1.0, 0.0)), f.x), mix(strawHash(i + vec2(0.0, 1.0)), strawHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 sp = vStrawPos * ${PATCH_FREQ.toFixed(3)};
  float patchK = strawNoise(sp) * 0.65 + strawNoise(sp * 3.1 + 7.0) * 0.35;
  vec3 dry = mix(${vec3(OLIVE)}, ${vec3(STRAW)}, smoothstep(0.3, 0.7, patchK));
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${luma.toFixed(3)};
  diffuseColor.rgb = mix(dry * lum * ${gain.toFixed(3)}, diffuseColor.rgb, ${PHOTO_KEEP.toFixed(2)});
  // (vieille neige en plaques, comme au pré de la ferme : les brins percent à leurs bords)
  if (gSnow > 0.02) {
    float field = gSnow * 1.55 - 0.78 + (strawNoise(vStrawPos * 0.7 + 3.0) - 0.5) * 0.8 + (strawNoise(vStrawPos * 2.3) - 0.5) * 0.35 - (lum - 1.0) * 0.16;
    float lies = smoothstep(-0.05, 0.1, field);
    ${isTuft ? 'if (lies > 0.3) discard;' : ''}
    diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(-0.3, 0.0, field);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.86 + 0.14 * strawNoise(vStrawPos * 5.0)), lies);
  }
}
#endif`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${key.call(mat)}-straw${onGrass() ? `${luma}-${gain}-${isTuft}` : 'off'}`;
  mat.userData.straw = true;
  return mat;
}
