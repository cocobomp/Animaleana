// Le fondu d'une forme d'arbre à la suivante (grove.js) : tramé, sans transparence, en un tiers de seconde quand l'arbre
// change de distance ; caméra arrêtée, on ne voit que des formes entières. Où en est chaque arbre voyage dans le rouge
// de sa teinte d'instance : la teinte elle-même reste bien en dessous de CODE.

import * as THREE from 'three';

const CODE = 8;
const STEPS = 16;

/** Ce qui s'ajoute au rouge d'un arbre : part (0 à 1) du fondu passée, isLeaving pour la forme qui s'en va. 0 : entier. */
export function fadeCode(part, isLeaving = false) {
  if (part >= 1) return 0;
  const step = Math.round(part * (STEPS - 1));
  if (!isLeaving) return (STEPS + step) * CODE;
  return step ? (STEPS - step) * CODE : 0;
}

// (vShown : 1, entier ; de 0 à 1, la part arrivée ; négatif, la part déjà partie)
const VERTEX = `#include <common>
varying float vShown;
#ifdef USE_INSTANCING_COLOR
  #define shownTint vec3(mod(instanceColor.r, ${CODE.toFixed(1)}), instanceColor.gb)
#endif`;

const SHOWN = `#include <fog_vertex>
vShown = 1.0;
#ifdef USE_INSTANCING_COLOR
{
  float shownCode = floor(instanceColor.r / ${CODE.toFixed(1)});
  if (shownCode > 0.5) vShown = (shownCode - ${STEPS.toFixed(1)}) / ${STEPS.toFixed(1)};
}
#endif`;

// La trame, fixe à l'écran (bruit en dégradé entrelacé) : ce que l'une des formes laisse, l'autre le prend.
const FRAGMENT = `#include <clipping_planes_fragment>
{
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vShown < 0.0 ? grain < -vShown : grain > vShown) discard;
}`;

/** Greffe le fondu sur une matière d'arbres instanciés (cartes, écorce, silhouettes). */
export function fadeByInstance(m) {
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.vertexShader = sh.vertexShader
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex)
      .replaceAll('instanceColor', 'shownTint')
      .replace('#include <common>', VERTEX)
      .replace('#include <fog_vertex>', SHOWN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vShown;')
      .replace('#include <clipping_planes_fragment>', FRAGMENT);
  };
  m.customProgramCacheKey = () => `${beforeKey.call(m)}-fondu`;
  return m;
}
