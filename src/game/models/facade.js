// Matières photographiques des bâtiments (enduit, tuiles, ardoises, bardage, planches, moellons, pavés : ambientCG,
// CC0, textureAssets.js BUILDING_TEX), posées « en boîte » dans le repère du monde : chaque face prend la photo à
// l'échelle réelle (en mètres), quels que soient les UV de sa géométrie. Les murs d'une ferme agrandie ou d'un
// bâtiment tourné gardent des pierres et des tuiles de la bonne taille. Sans les photos : null (la matière peinte reste).

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { BUILDING_TEX, sharedTexture } from '../textureAssets.js';
import { shadeBounce } from './shadeBounce.js';

// Pente à partir de laquelle la neige tient l'hiver (World.dressForSeason) : les toits la gardent, les murs seulement
// sur leurs rebords.
const SNOW = { tiles: 0.3, slate: 0.3 };
const SNOW_LEDGES = 0.78;
const ROOFS = new Set(['tiles', 'slate']);
// Palette des toits de la ferme (en sRGB, comme on la voit) : tous les toits d'une même sorte prennent la même famille
// de couleur, quelle que soit celle demandée par le bâtiment. Ardoise : gris de schiste à peine bleuté (le ciel qui
// l'éclaire d'en haut et s'y reflète lui donne le reste de son bleu ; l : clarté au moins, jamais bleu nuit).
// Tuiles : terre cuite patinée, moins vive qu'une tuile neuve (teinte gardée entre hMin et hMax, saturation au plus
// s, clarté entre lMin et lMax).
const GREY = { slate: { h: 0.6, s: 0.02, l: 0.5 } };
const TERRACOTTA = { tiles: { hMin: 0.025, hMax: 0.055, s: 0.36, lMin: 0.36, lMax: 0.42 } };
// Ardoises : presque mates, avec un léger reflet du ciel (rugosité au moins, reflets, relief au plus).
const MATTE = { slate: { roughness: 0.8, envMapIntensity: 0.38, relief: 0.85 } };
// Patine (0 à 1) : taches plus sombres et plus grises (mousse, lichen, suie) qui vieillissent les tuiles.
const PATINA = { tiles: 0.55 };
// Rangs (« cours ») d'ardoises de la photo : rangs par répétition et position des joints (fraction d'un rang). Chaque
// rang est décalé au hasard le long de la gouttière : plus de damier, et la photo ne se répète plus.
const COURSES = { slate: { rows: 13, joint: 0.62 } };
// Taches douces (bruit à deux échelles, 2,5 m et 0,6 m) : casse la répétition des tuiles et des ardoises.
const PATCHES = { slate: 0.55, tiles: 0.55, plaster: 0.34, siding: 0.5 };
// Salissures (0 à 1) au bas des murs (éclaboussures de terre, à hauteur irrégulière) et coulures de pluie : la base du
// mur (userData.base) est donnée par groundFacades, une fois le bâtiment posé.
// Les planches (niche, clapier, bergerie, portes) sont petites : la terre y monte moins haut (GRIME_REACH, m).
const GRIME = { plaster: 0.6, siding: 0.6, stone: 0.4, planks: 0.5 };
const GRIME_REACH = { planks: 0.45 };
const WALL_REACH = 1.35;
const NO_BASE = -1000;
// Bois peint des bardages : un brun-rouge de grange patiné, jamais orange vif (bornes comme TERRACOTTA).
const BARN = { siding: { hMin: 0.02, hMax: 0.05, s: 0.4, lMin: 0.28, lMax: 0.36 } };

// Part de la couleur propre de la photo gardée (le reste : sa clarté seule) : peint ou teinté, un bois n'a plus les
// planches bleutées et orangées de la photo.
const CHROMA = { planks: 0.35, siding: 0.45 };

// Taille d'une répétition de chaque photo (m) : [largeur, hauteur].
const TILE = {
  plaster: [2.4, 2.4], tiles: [2.2, 2.2], slate: [2.0, 2.0], siding: [2.6, 2.6], planks: [1.6, 1.6],
  stone: [2.2, 1.1], cobble: [1.6, 1.6], hay: [0.95, 0.95], metal: [0.8, 0.8],
};

/** La couleur c ramenée dans la famille de la terre cuite patinée (bornes : TERRACOTTA). */
function terracotta(c, { hMin, hMax, s, lMin, lMax }) {
  const hsl = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  return new THREE.Color().setHSL(clamp(hsl.h, hMin, hMax), Math.min(hsl.s, s), clamp(hsl.l, lMin, lMax), THREE.SRGBColorSpace);
}

/** Vrai si les photos des bâtiments sont chargées. */
export const hasFacades = () => !!sharedTexture(BUILDING_TEX.plaster.color);

/**
 * Projection « en boîte » : la face prend les axes du monde les plus proches de son plan (le toit garde ses rangs de
 * tuiles à l'horizontale), et son relief suit ces mêmes axes.
 */
function boxMapping(sh, { base, grime = 0, reach = WALL_REACH, tile, rotate, mean, patches = 0, courses = null, patina = 0, chroma = 1 }) {
  sh.uniforms.facadeBase = base;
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
uniform float facadeBase;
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
    .replace('#include <lights_fragment_end>', shadeBounce('smoothstep(0.75, 0.35, abs(vFacadeN.y))'))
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
  ${chroma < 1 ? `diffuseColor.rgb *= mix(vec3(dot(fTex.rgb, vec3(0.2126, 0.7152, 0.0722)) / dot(facadeMean, vec3(0.2126, 0.7152, 0.0722))), fTex.rgb / facadeMean, ${chroma.toFixed(2)});`
    : 'diffuseColor.rgb *= fTex.rgb / facadeMean;'}
  ${patches > 0 ? `float fVar = fNoise(fUv * 0.8) * 0.6 + fNoise(fUv * 3.1 + 5.0) * 0.4;
  diffuseColor.rgb *= mix(1.0, 0.78 + 0.44 * fVar, ${patches.toFixed(2)});` : ''}
  ${grime > 0 ? `// (au pied du mur : la terre éclaboussée ; plus haut, quelques coulures sous les toits)
  float fAlong = an.x > an.z ? vFacadePos.z : vFacadePos.x;
  float fUp = vFacadePos.y - facadeBase;
  float fMud = smoothstep(${reach.toFixed(2)}, ${(reach * 0.11).toFixed(3)}, fUp + ((fNoise(vec2(fAlong * 1.6, 3.0)) - 0.5) * 0.9 + (fNoise(vec2(fAlong, vFacadePos.y) * 7.0) - 0.5) * 0.35) * ${(reach / WALL_REACH).toFixed(3)});
  float fRun = smoothstep(0.55, 0.9, fNoise(vec2(fAlong * 5.0, vFacadePos.y * 0.45 + 9.0))) * 0.35;
  float fDirt = clamp(fMud + fRun, 0.0, 1.0) * ${grime.toFixed(2)} * step(-10.0, fUp) * step(fUp, 30.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.44, 0.36), fDirt);` : ''}
  ${patina > 0 ? `// (patine : taches de mousse et de suie, à deux échelles)
  float fAge = smoothstep(0.45, 0.85, fNoise(fUv * 0.45 + 11.0) * 0.7 + fNoise(fUv * 2.3) * 0.3);
  vec3 fMoss = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.78, 0.8, 0.66);
  diffuseColor.rgb = mix(diffuseColor.rgb, fMoss, fAge * ${patina.toFixed(2)});` : ''}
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
 * photo n'apporte que ses variations : joints, veines, ombres), ou null sans les photos. opts : roughness, relief (force du relief, qualité haute), rotate (photo tournée), scale (taille
 * de la photo : en dessous de 1 pour un petit objet), et toute option de MeshStandardMaterial.
 */
export function facadeMaterial(kind, color = 0xffffff, { relief = 0.8, rotate = false, roughness = 0.9, scale = 1, ...extra } = {}) {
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
  const family = TERRACOTTA[kind] ?? BARN[kind];
  if (family) c.copy(terracotta(c, family));
  const m = new THREE.MeshStandardMaterial({ color: c, map, roughness, ...extra });
  if (normalMap) {
    m.normalMap = normalMap;
    m.normalScale = new THREE.Vector2(relief, relief);
    m.defines = { ...(m.defines ?? {}), FACADE_RELIEF: '' };
  }
  const tile = (TILE[kind] ?? [2, 2]).map((m) => m * scale);
  m.userData.snow = SNOW[kind] ?? SNOW_LEDGES;
  const patches = PATCHES[kind] ?? 0;
  const courses = COURSES[kind] ?? null;
  const patina = PATINA[kind] ?? 0;
  const grime = GRIME[kind] ?? 0;
  const base = { value: NO_BASE };
  if (grime > 0) m.userData.base = base;
  if (ROOFS.has(kind)) m.userData.roofSpan = { value: new THREE.Vector2(0, -1) }; // (sa neige : snowCap.js)
  m.onBeforeCompile = (sh) => boxMapping(sh, { base, grime, reach: GRIME_REACH[kind], tile, rotate, mean: def.mean, patches, courses, patina, chroma: CHROMA[kind] ?? 1 });
  m.customProgramCacheKey = () => `facade-${kind}-${rotate}-${!!normalMap}-${patches}-${!!courses}-${patina}`;
  return m;
}

/**
 * Donne à chaque mur de root la hauteur de son pied (pour ses salissures) et à chaque toit celles de sa gouttière et de
 * son faîte (userData.rise : de l'une à l'autre), une fois les bâtiments posés.
 */
export function groundFacades(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  const lowest = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const { base, roofSpan, rise } = o.material?.userData ?? {};
    if (roofSpan && rise) {
      const top = box.setFromObject(o).max.y;
      if (top > roofSpan.value.y || roofSpan.value.y < roofSpan.value.x) roofSpan.value.set(top - rise, top);
    }
    if (!base) return;
    const { y } = box.setFromObject(o).min;
    lowest.set(base, Math.min(y, lowest.get(base) ?? Infinity));
  });
  for (const [base, y] of lowest) base.value = y;
}
