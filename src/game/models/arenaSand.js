// Sable des carrières (paddock, terrain de concours, manège) : du sable fin piétiné, avec ses empreintes de sabots
// (sand-arena : relief et creux, tools/decor/sols.mjs), ratissé par endroits, plus sombre et plus creusé le long de la
// barrière, là où passent les chevaux. Deux échelles tournées l'une par rapport à l'autre : aucun carreau ne se voit.
// La pluie y laisse des flaques, la neige des plaques où les traces percent. Sans la photo : null.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { snowMap, SNOW_FIELD, SNOW_WHITE } from '../groundSnow.js';
import { ARENA_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail } from '../textures.js';
import { calmWetGlare } from '../wetGlare.js';
import { WET_GROUND } from '../wetGround.js';

// Taille d'un carreau de la photo (m), et de sa seconde lecture, tournée.
const TILE = 3;
const TILE_WIDE = 4.9;
// La piste des chevaux longe la barrière : distance (m) de son milieu, demi-largeur.
const TRACK = { at: 1.5, half: 1.35 };
// Écart entre deux dents de la herse (m).
const RAKE_STEP = 0.13;

const f = (v) => v.toFixed(4);

function arenaShader(sh, { size, raked, mean, textures }) {
  Object.assign(sh.uniforms, {
    tSand: { value: textures.color }, tSandN: { value: textures.normal }, terrainDetail: { value: terrainDetail() },
    uArena: { value: size }, uRaked: { value: raked }, gWet: gfx.wet, gSnow: gfx.snowTop, tSnowMap: { value: snowMap() },
  });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nvarying vec2 vIn;\nuniform vec2 uArena;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vAt = (modelMatrix * vec4(position, 1.0)).xz;
vIn = (uv - 0.5) * uArena;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D tSand;
uniform sampler2D tSandN;
uniform sampler2D terrainDetail;
uniform vec2 uArena;
uniform float uRaked;
uniform float gWet;
uniform float gSnow;
varying vec2 vAt;
varying vec2 vIn;
vec2 aSlope;
float aSnow;
float aPool;
vec2 aSoaked;
${SNOW_FIELD}
${WET_GROUND}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec4 mid = texture2D(terrainDetail, snowDetailUv(vAt));
  vec4 wide = texture2D(terrainDetail, vAt * 0.019 + 0.61);
  vec2 uvA = vAt / ${f(TILE)};
  vec2 uvB = vec2(vAt.x * 0.8 - vAt.y * 0.6, vAt.x * 0.6 + vAt.y * 0.8) / ${f(TILE_WIDE)} + 0.37;
  vec4 a = texture2D(tSand, uvA);
  vec4 b = texture2D(tSand, uvB);
  float pick = smoothstep(0.35, 0.65, 0.5 + (mid.g - 0.5) * 1.6 + (a.a - b.a) * 0.6);
  vec4 s = mix(a, b, pick);
  vec2 nA = texture2D(tSandN, uvA).rg * 2.0 - 1.0;
  vec2 nB = texture2D(tSandN, uvB).rg * 2.0 - 1.0;
  // (la seconde lecture est tournée : son relief aussi)
  vec2 slope = mix(nA, vec2(nB.x * 0.8 + nB.y * 0.6, -nB.x * 0.6 + nB.y * 0.8), pick);
  // Distance à la barrière : une piste plus creusée et plus sombre, puis le sable tassé et humide du bord.
  vec2 rim = uArena * 0.5 - abs(vIn);
  // (le bord de la piste ondule et s'effrange : tout droit, il coupait la neige au couteau)
  vec4 fray = texture2D(terrainDetail, vAt.yx * 0.21 + 0.13);
  // (arrondi dans les coins)
  float bend = max(3.0 - abs(rim.x - rim.y), 0.0) / 3.0;
  float edge = min(rim.x, rim.y) - bend * bend * 0.75 * smoothstep(0.3, 1.5, min(rim.x, rim.y));
  edge += ((mid.r - 0.5) * 2.2 + (wide.g - 0.5) * 1.8 + (fray.r - 0.5) * 1.5) * smoothstep(0.2, 1.4, edge);
  float track = 1.0 - smoothstep(0.0, ${f(TRACK.half)}, abs(edge - ${f(TRACK.at)}));
  float damp = 1.0 - smoothstep(0.05, 0.75, edge);
  // Zones calmes : le passage de la herse y est resté.
  float far = length(vViewPosition);
  float calm = smoothstep(0.38, 0.6, 0.5 + (wide.r - 0.5) * 1.4 + (mid.b - 0.5) * 0.8 + uRaked * 0.25 - track * 0.3) * uRaked;
  float tooth = sin((vAt.y + (mid.r - 0.5) * 0.5) * ${f((Math.PI * 2) / RAKE_STEP)});
  float seen = 1.0 - smoothstep(5.0, 15.0, far);
  // (piétiné par endroits, presque lisse ailleurs)
  float busy = smoothstep(0.3, 0.7, 0.5 + (mid.r - 0.5) * 1.3 + (wide.b - 0.5) * 1.5 + track * 0.35);
  float depth = mix(0.35, 0.85, busy) * mix(1.0, 0.5, calm) * (1.0 + track * 0.2);
  float l = mix(1.0, s.r / ${f(mean)}, clamp(depth, 0.0, 1.2));
  l *= 1.0 + tooth * 0.03 * calm * seen;
  slope = slope * depth + vec2(0.0, cos((vAt.y + (mid.r - 0.5) * 0.5) * ${f((Math.PI * 2) / RAKE_STEP)}) * 0.09 * calm * seen);
  // Teinte : sable sec et clair, plus brun là où il est remué ; taches larges.
  float tone = 1.0 + (wide.g - 0.5) * 0.5 + (mid.r - 0.5) * 0.35;
  vec3 col = diffuseColor.rgb * l * tone;
  col *= mix(vec3(1.0), vec3(0.8, 0.77, 0.73), track * 0.7);
  col *= mix(vec3(1.0), vec3(0.6, 0.57, 0.54), damp * 0.8);
  // Pluie : le sable fonce, l'eau reste dans les creux.
  aSoaked = wetGround(gWet, (0.5 - s.a) * 0.3 + (0.47 - mid.g) * 1.3 + (0.47 - wide.g) * 0.7 + track * 0.16);
  aPool = aSoaked.y;
  col *= wetTone(aSoaked);
  // Neige : des plaques, piétinées au milieu et sur la piste. Dans une empreinte elle est tassée, grise et mêlée de sable ;
  // le sable n'y perce que là où la couche est mince.
  float bed = snowField(gSnow, mid, wide, texture2D(tSnowMap, snowMapUv(vAt))) - 0.2 - track * 0.2 + damp * 0.25 + (fray.g - 0.5) * 0.35;
  float hoof = 1.0 - smoothstep(0.24, 0.46, s.a);
  float field = bed + (s.a - 0.5) * mix(0.75, 0.15, smoothstep(-0.12, 0.12, bed));
  aSnow = smoothstep(-0.05, 0.12, field) * step(0.02, gSnow);
  float melt = smoothstep(-0.3, 0.0, field) * step(0.02, gSnow);
  col = mix(col, col * 0.74, melt);
  vec3 packed = mix(${SNOW_WHITE} * vec3(0.66, 0.69, 0.73), col, 0.08 + 0.3 * smoothstep(0.5, 0.75, fray.b));
  col = mix(col, mix(${SNOW_WHITE} * (0.8 + 0.2 * l), packed, hoof * 0.8), aSnow);
  aSlope = slope * (1.0 - aPool) * mix(1.0, 0.85, aSnow);
  diffuseColor.rgb = col;
}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(1.0, 0.6, aSoaked.x), 0.6, aSnow);
roughnessFactor = mix(roughnessFactor, 0.08, aPool * (1.0 - aSnow));`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float near = 1.0 - smoothstep(10.0, 45.0, length(vViewPosition));
  vec3 t = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vec3 b = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  normal = normalize(normal + (t * aSlope.x + b * aSlope.y) * 0.9 * near);
}`);
}

/**
 * Matière du sable d'une carrière de w × d mètres, de couleur color. opts : raked (0 à 1 : part ratissée) et toute
 * option de MeshStandardMaterial. null si la photo n'est pas chargée.
 */
export function arenaSandMaterial(color, { w, d, raked = 0.3, ...extra }) {
  const textures = { color: sharedTexture(ARENA_TEX.color), normal: sharedTexture(ARENA_TEX.normal) };
  if (!textures.color || !textures.normal) return null;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
  m.onBeforeCompile = (sh) => {
    arenaShader(sh, { size: new THREE.Vector2(w, d), raked, mean: ARENA_TEX.mean, textures });
    calmWetGlare(sh, 'aPool');
  };
  m.customProgramCacheKey = () => 'arena-sand-v3';
  return m;
}
