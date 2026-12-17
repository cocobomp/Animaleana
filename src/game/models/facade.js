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
// Teinte imposée (en sRGB, comme on la voit) : les ardoises en gris de schiste un peu chaud, assez clair (l : clarté au
// moins) pour que le ciel bleu qui les éclaire d'en haut ne les rende pas bleu nuit.
const GREY = { slate: { h: 0.08, s: 0.06, l: 0.36 } };
// Les ardoises restent mates : un schiste ne renvoie presque pas le bleu du ciel (rugosité au moins, reflets, relief au plus).
const MATTE = { slate: { roughness: 0.94, envMapIntensity: 0.3, relief: 0.85 } };
// Rangs (« cours ») d'ardoises de la photo : rangs par répétition et position des joints (fraction d'un rang). Chaque
// rang est décalé au hasard le long de la gouttière : plus de damier, et la photo ne se répète plus.
const COURSES = { slate: { rows: 13, joint: 0.62 } };
// Taches douces (bruit à deux échelles, 2,5 m et 0,6 m) : casse la répétition des tuiles, des ardoises et du sable.
const PATCHES = { slate: 0.45, tiles: 0.3, sand: 0.4 };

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
function boxMapping(sh, { tile, rotate, mean, patches = 0, courses = null }) {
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
vec2 fGx;
vec2 fGy;
vec3 fT;
vec3 fB;
float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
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
  // (dérivées prises avant le décalage des rangs : pas de liseré flou au bord de chaque rang)
  fGx = dFdx(fUv);
  fGy = dFdy(fUv);
  ${courses ? `float fRow = floor(fUv.y * ${courses.rows.toFixed(1)} - ${courses.joint.toFixed(2)});
  float fRowSeed = fHash(vec2(fRow, 7.3));
  fUv.x += fRowSeed * 3.7;` : ''}
  // (la photo divisée par sa couleur moyenne : la matière prend en moyenne la couleur demandée)
  vec4 fTex = textureGrad(map, fUv, fGx, fGy);
  diffuseColor.rgb *= fTex.rgb / facadeMean;
  ${patches > 0 ? `float fVar = fNoise(fUv * 0.8) * 0.6 + fNoise(fUv * 3.1 + 5.0) * 0.4;
  diffuseColor.rgb *= mix(1.0, 0.78 + 0.44 * fVar, ${patches.toFixed(2)});` : ''}
  ${courses ? `// (ardoises plus ou moins neuves : chaque bout de rang un peu plus clair ou plus sombre, un peu plus chaud ou plus froid)
  float fSl = fHash(vec2(floor(fUv.x * ${(courses.rows / 2).toFixed(1)}), fRow));
  diffuseColor.rgb *= (0.88 + 0.24 * fSl) * mix(vec3(1.0), vec3(1.04, 1.0, 0.94), fHash(vec2(fRow, fSl)));` : ''}
}`);
  if (sh.fragmentShader.includes('#include <normal_fragment_maps>') && sh.defines?.FACADE_RELIEF) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `{
  vec3 nm = textureGrad(normalMap, fUv, fGx, fGy).xyz * 2.0 - 1.0;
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
  const matte = MATTE[kind];
  if (matte) {
    roughness = Math.max(roughness, matte.roughness);
    relief = Math.min(relief, matte.relief);
    extra.envMapIntensity ??= matte.envMapIntensity;
  }
  const c = new THREE.Color(color);
  if (GREY[kind]) {
    const { h, s, l = 0 } = GREY[kind];
    c.setHSL(h, s, Math.max(l, c.getHSL({}, THREE.SRGBColorSpace).l), THREE.SRGBColorSpace);
  }
  const m = new THREE.MeshStandardMaterial({ color: c, map, roughness, ...extra });
  if (normalMap) {
    m.normalMap = normalMap;
    m.normalScale = new THREE.Vector2(relief, relief);
    m.defines = { ...(m.defines ?? {}), FACADE_RELIEF: '' };
  }
  const tile = TILE[kind] ?? [2, 2];
  if ((SNOW[kind] ?? SNOW_LEDGES) <= 1) m.userData.snow = SNOW[kind] ?? SNOW_LEDGES;
  const patches = PATCHES[kind] ?? 0;
  const courses = COURSES[kind] ?? null;
  m.onBeforeCompile = (sh) => boxMapping(sh, { tile, rotate, mean: def.mean, patches, courses });
  m.customProgramCacheKey = () => `facade-${kind}-${rotate}-${!!normalMap}-${patches}-${!!courses}`;
  return m;
}
