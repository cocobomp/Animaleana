// L'ombre d'un houppier au sol : tachetée. Le soleil passe entre les feuilles par des trouées inégales, rares au cœur,
// nombreuses au bord ; les grappes de l'arbre, trop serrées, donnaient une ombre pleine aux bords de papier découpé.
// Les trouées suivent les rayons du soleil (la même place à travers toutes les grappes), rapportées au milieu du
// houppier : quand le soleil tourne, elles glissent avec l'ombre.

import * as THREE from 'three';

// Le voile de feuilles vu du soleil : deux bruits, un gros et un fin (taches par mètre).
const GRAIN = { big: 2.6, fine: 6.5 };
// Une trouée là où le bruit dépasse ce seuil, du cœur au bord du houppier.
const OPEN = { heart: 0.6, edge: 0.34 };

const shades = new WeakMap();

const NOISE = `
varying vec4 vRay;
float veilHash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float veil(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(veilHash(i), veilHash(i + vec2(1.0, 0.0)), f.x), mix(veilHash(i + vec2(0.0, 1.0)), veilHash(i + 1.0), f.x), f.y);
}`;

// (vRay : la place du rayon, en mètres et propre à l'arbre ; puis la même, de 0 au cœur à 1 au bord)
const RAY = `
{
  mat4 stand = mat4(1.0);
  #ifdef USE_INSTANCING
    stand = instanceMatrix;
  #endif
  vec3 heart = (stand * vec4(uCrown.xyz, 1.0)).xyz;
  vec2 across = (mat3(viewMatrix) * ((stand * vec4(transformed, 1.0)).xyz - heart)).xy;
  vRay = vec4(across + heart.xz * 3.7, across / (uCrown.w * length(stand[1].xyz)));
}`;

const GAPS = `
{
  float leaves = 0.5 * veil(vRay.xy * ${GRAIN.big.toFixed(1)}) + 0.5 * veil(mat2(0.8, 0.6, -0.6, 0.8) * vRay.xy * ${GRAIN.fine.toFixed(1)});
  if (leaves > mix(${OPEN.heart.toFixed(2)}, ${OPEN.edge.toFixed(2)}, min(1.0, dot(vRay.zw, vRay.zw)))) discard;
}`;

/** Matière d'ombre du feuillage geo : à poser en customDepthMaterial. */
export function dappledShade(geo) {
  if (shades.has(geo)) return shades.get(geo);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const { center, radius } = geo.boundingSphere;
  const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shade.onBeforeCompile = (sh) => {
    sh.uniforms.uCrown = { value: new THREE.Vector4(center.x, center.y, center.z, radius) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uCrown;\nvarying vec4 vRay;')
      .replace('#include <project_vertex>', `#include <project_vertex>${RAY}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${GAPS}`);
  };
  shade.customProgramCacheKey = () => 'ombre-tachetee';
  shades.set(geo, shade);
  return shade;
}
