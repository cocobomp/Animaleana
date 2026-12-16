// Matières photographiques des bâtiments (enduit, tuiles, ardoises, bardage, planches, moellons, pavés : ambientCG,
// CC0, textureAssets.js BUILDING_TEX), posées « en boîte » dans le repère du monde : chaque face prend la photo à
// l'échelle réelle (en mètres), quels que soient les UV de sa géométrie. Les murs d'une ferme agrandie ou d'un
// bâtiment tourné gardent des pierres et des tuiles de la bonne taille. Sans les photos : null (la matière peinte reste).

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { BUILDING_TEX, sharedTexture } from '../textureAssets.js';

// Pente à partir de laquelle la neige tient l'hiver (World.dressForSeason) : les toits la gardent, les murs seulement
// sur leurs rebords.
const SNOW = { tiles: 0.3, slate: 0.3, sand: 2 };
const SNOW_LEDGES = 0.78;

// Taille d'une répétition de chaque photo (m) : [largeur, hauteur].
const TILE = {
  plaster: [2.4, 2.4], tiles: [2.2, 2.2], slate: [2.0, 2.0], siding: [2.6, 2.6], planks: [1.6, 1.6],
  stone: [2.2, 1.1], cobble: [1.6, 1.6], sand: [3, 3],
};

/** Vrai si les photos des bâtiments sont chargées. */
export const hasFacades = () => !!sharedTexture(BUILDING_TEX.plaster.color);

/**
 * Projection « en boîte » : la face prend les axes du monde les plus proches de son plan (le toit garde ses rangs de
 * tuiles à l'horizontale), et son relief suit ces mêmes axes.
 */
function boxMapping(sh, { tile, rotate, mean }) {
  sh.uniforms.facadeTile = { value: new THREE.Vector2(1 / tile[0], 1 / tile[1]) };
  sh.uniforms.facadeMean = { value: new THREE.Vector3(...mean) };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
varying vec3 vFacadePos;
varying vec3 vFacadeN;`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{
  vec4 fw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fw = instanceMatrix * fw;
  #endif
  fw = modelMatrix * fw;
  vFacadePos = fw.xyz;
  vFacadeN = normalize(mat3(modelMatrix) * objectNormal);
}`);
  // (rotate : la photo tournée d'un quart de tour, pour un bardage ou des planches verticales)
  const swap = rotate ? 'fUv = fUv.yx;' : '';
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform vec2 facadeTile;
uniform vec3 facadeMean;
varying vec3 vFacadePos;
varying vec3 vFacadeN;
vec2 fUv;
vec3 fT;
vec3 fB;`)
    .replace('#include <map_fragment>', `{
  vec3 an = abs(vFacadeN);
  if (an.y > an.x && an.y > an.z) {
    fUv = vFacadePos.xz; fT = vec3(1.0, 0.0, 0.0); fB = vec3(0.0, 0.0, 1.0);
    // (pente du toit : les rangs de tuiles suivent la gouttière)
    if (an.x > an.z) { fUv = vFacadePos.zx; fT = vec3(0.0, 0.0, 1.0); fB = vec3(1.0, 0.0, 0.0); }
  } else if (an.x > an.z) {
    fUv = vec2(vFacadePos.z * sign(vFacadeN.x), vFacadePos.y); fT = vec3(0.0, 0.0, sign(vFacadeN.x)); fB = vec3(0.0, 1.0, 0.0);
  } else {
    fUv = vec2(-vFacadePos.x * sign(vFacadeN.z), vFacadePos.y); fT = vec3(-sign(vFacadeN.z), 0.0, 0.0); fB = vec3(0.0, 1.0, 0.0);
  }
  ${swap}
  fUv *= facadeTile;
  // (la photo divisée par sa couleur moyenne : la matière prend en moyenne la couleur demandée)
  vec4 fTex = texture2D(map, fUv);
  diffuseColor.rgb *= fTex.rgb / facadeMean;
}`);
  if (sh.fragmentShader.includes('#include <normal_fragment_maps>') && sh.defines?.FACADE_RELIEF) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `{
  vec3 nm = texture2D(normalMap, fUv).xyz * 2.0 - 1.0;
  nm.xy *= normalScale;
  vec3 t = normalize((viewMatrix * vec4(fT, 0.0)).xyz);
  vec3 b = normalize((viewMatrix * vec4(fB, 0.0)).xyz);
  normal = normalize(normal * nm.z + t * nm.x + b * nm.y);
}`);
  }
}

/**
 * Matière photographique kind (plaster, tiles, slate, siding, planks, stone, cobble) de couleur moyenne color (la
 * photo n'apporte que ses variations : joints, veines, ombres), ou null sans les photos. opts : roughness, relief (force du relief, qualité haute), rotate (photo tournée), et toute option de
 * MeshStandardMaterial.
 */
export function facadeMaterial(kind, color = 0xffffff, { relief = 0.8, rotate = false, roughness = 0.9, ...extra } = {}) {
  const def = BUILDING_TEX[kind];
  const map = def && sharedTexture(def.color);
  if (!map) return null;
  const high = gfx.quality === 'high';
  const normalMap = high && def.normal ? sharedTexture(def.normal) : null;
  const m = new THREE.MeshStandardMaterial({ color, map, roughness, ...extra });
  if (normalMap) {
    m.normalMap = normalMap;
    m.normalScale = new THREE.Vector2(relief, relief);
    m.defines = { ...(m.defines ?? {}), FACADE_RELIEF: '' };
  }
  const tile = TILE[kind] ?? [2, 2];
  if ((SNOW[kind] ?? SNOW_LEDGES) <= 1) m.userData.snow = SNOW[kind] ?? SNOW_LEDGES;
  m.onBeforeCompile = (sh) => boxMapping(sh, { tile, rotate, mean: def.mean });
  m.customProgramCacheKey = () => `facade-${kind}-${rotate}-${!!normalMap}`;
  return m;
}
