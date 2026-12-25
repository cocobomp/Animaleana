// L'ombre d'un arbre au sol : tachetée et douce. Le soleil passe entre les feuilles par des trouées inégales, rares au
// cœur, nombreuses au bord ; les grappes de l'arbre, trop serrées, donnaient une ombre pleine aux bords de papier
// découpé. Les rameaux nus et les branches fines ne font qu'un demi-jour. Un demi-jour, dans une carte d'ombre, c'est une
// part des points qui laisse passer le soleil, en trame de deux sur deux : le filtre des ombres, large de deux points, en
// fait un gris uni.
// Tout suit les rayons du soleil (la même place à travers toutes les grappes), rapporté au milieu du houppier : quand le
// soleil tourne, les taches glissent avec l'ombre.

import * as THREE from 'three';

import { BARK_TONE } from './bareTree.js';
import { cellOf } from './treeAtlas.js';

// Le voile de feuilles vu du soleil : deux bruits, un gros et un fin (taches par mètre).
const GRAIN = { big: 5, fine: 12 };
// Une trouée là où le bruit dépasse ce seuil, du cœur au bord du houppier ; son bord est flou sur SOFT de part et d'autre.
const OPEN = { heart: 0.64, edge: 0.46 };
const SOFT = 0.2;
// Part du soleil qui passe : entre des rameaux nus (au moins, puis selon les trouées), de part et d'autre d'un rameau.
const TWIGS = { least: 0.25, more: 0.5 };
const THIN = 0.6;
// Âge du bois (0 au pied, 1 aux rameaux) d'une branche assez grosse pour une ombre franche, puis d'un rameau.
const AGE = { branch: 0.45, twig: 0.8 };

// Dans un arbre nu dessiné en cartes : 1 sur un rameau, 0 sur le bois. La case des rameaux est tout à droite de l'atlas.
const ON_TWIG = `step(${(cellOf('brushwood').u - 0.01).toFixed(3)}, uv.x)`;

/** Part du soleil qui passe (GLSL), par sorte de maillage ; gap : une trouée, de 0 à 1. (Le fût garde une ombre franche.) */
const SUNNY = {
  leaves: 'gap * vLeaf',
  twigs: `${TWIGS.least.toFixed(2)} * vLeaf + ${TWIGS.more.toFixed(2)} * vLeaf * gap`,
  bark: `${THIN.toFixed(2)} * vThin`,
};
/** Ce qui laisse passer le soleil, d'après les couleurs du maillage (GLSL) : les feuilles ; nu, tout sauf le bois. */
const LEAFY = { leaves: 'color.b', twigs: `max(color.b, ${ON_TWIG})`, bark: 'color.b' };

const shades = new WeakMap();

const NOISE = `
varying vec4 vRay;
varying float vThin;
varying float vLeaf;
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
const ray = (kind) => `
{
  mat4 stand = mat4(1.0);
  #ifdef USE_INSTANCING
    stand = instanceMatrix;
  #endif
  vec3 heart = (stand * vec4(uCrown.xyz, 1.0)).xyz;
  vec2 across = (mat3(viewMatrix) * ((stand * vec4(transformed, 1.0)).xyz - heart)).xy;
  vRay = vec4(across + heart.xz * 3.7, across / (uCrown.w * length(stand[1].xyz)));
  float age = (color.r - ${BARK_TONE.foot.toFixed(4)}) / ${(BARK_TONE.tip - BARK_TONE.foot).toFixed(4)};
  vThin = smoothstep(${AGE.branch.toFixed(2)}, ${AGE.twig.toFixed(2)}, age);
  vLeaf = ${LEAFY[kind]};
}`;

const gaps = (kind) => `
{
  float leaves = 0.5 * veil(vRay.xy * ${GRAIN.big.toFixed(1)}) + 0.5 * veil(mat2(0.8, 0.6, -0.6, 0.8) * vRay.xy * ${GRAIN.fine.toFixed(1)});
  float open = mix(${OPEN.heart.toFixed(2)}, ${OPEN.edge.toFixed(2)}, min(1.0, dot(vRay.zw, vRay.zw)));
  float gap = smoothstep(open - ${SOFT.toFixed(2)}, open + ${SOFT.toFixed(2)}, leaves);
  ivec2 at = ivec2(gl_FragCoord.xy) & 1;
  float step4 = (float((at.x ^ at.y) * 2 + at.y) + 0.5) / 4.0;
  if (step4 < ${SUNNY[kind]}) discard;
}`;

/** Matière d'ombre d'une géométrie d'arbre (customDepthMaterial) ; kind : 'leaves', 'twigs' (rameaux nus) ou 'bark'. */
export function treeShade(geo, kind) {
  if (shades.has(geo)) return shades.get(geo);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const { center, radius } = geo.boundingSphere;
  const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shade.onBeforeCompile = (sh) => {
    sh.uniforms.uCrown = { value: new THREE.Vector4(center.x, center.y, center.z, radius) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color;\nuniform vec4 uCrown;\nvarying vec4 vRay;\nvarying float vThin;\nvarying float vLeaf;')
      .replace('#include <project_vertex>', `#include <project_vertex>${ray(kind)}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${gaps(kind)}`);
  };
  shade.customProgramCacheKey = () => `ombre-arbre-${kind}`;
  shades.set(geo, shade);
  return shade;
}
