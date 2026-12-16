// Surface du cuir de la sellerie : grain photographié (« Leather 037 » d'ambientCG, CC0 : relief et rugosité dans
// une seule image, public/textures/leather037-nr.webp) posé en projection sur trois plans (triplanaire). Les pièces
// de sellerie sont faites par le code (lofts, plaques, sangles) avec des UV de 0 à 1 quelle que soit leur taille :
// le grain y serait étiré le long d'une rêne et écrasé sur un bouton. Projeté dans le repère de la pièce, il garde
// la même taille partout (GRAIN_PER_M grains de texture par mètre) et suit la pièce quand elle bouge (squelette compris).
//
// Sans la texture (tests, fichier absent, avant le chargement), la matière garde son petit grain peint par le code.

import * as THREE from 'three';

import { loadTexture } from '../textureAssets.js';

export const LEATHER_FILE = 'leather037-nr.webp';
/** Répétitions de l'image par mètre (une image ≈ 14 cm de cuir : grain de 3 à 5 mm). */
export const GRAIN_PER_M = 7;
/** Rugosité du cuir : celle de l'image (bleu, 0 à 1) ramenée entre ces deux bornes, × la rugosité de la matière. */
export const LEATHER_ROUGH = [0.4, 1.7];

const waiting = new Set();
let leatherTex = null;
let asked = false;

function askTexture() {
  if (asked) return;
  asked = true;
  loadTexture(LEATHER_FILE).then((tex) => {
    if (!tex) return;
    leatherTex = tex;
    for (const m of waiting) applyTexture(m);
    waiting.clear();
  });
}

function applyTexture(m) {
  const u = m.userData.leatherUniforms;
  u.tackGrain.value = leatherTex;
  m.bumpMap = null; // (le petit grain peint par le code : remplacé)
  m.defines = { ...(m.defines ?? {}), TACK_GRAIN: '' };
  m.needsUpdate = true;
}

const VERTEX_PARS = /* glsl */ `
varying vec3 vTkPos;
varying vec3 vTkNrm;
varying vec3 vTkAx;
varying vec3 vTkAy;
varying vec3 vTkAz;`;

// (après defaultnormal_vertex : axes du repère de la pièce vus de la caméra, tournés par le squelette)
const VERTEX = /* glsl */ `
#ifdef TACK_GRAIN
{
  vTkPos = position;
  vTkNrm = normal;
  mat3 tkM = normalMatrix;
#ifdef USE_SKINNING
  tkM = normalMatrix * mat3( skinMatrix );
#endif
  vTkAx = tkM * vec3( 1.0, 0.0, 0.0 );
  vTkAy = tkM * vec3( 0.0, 1.0, 0.0 );
  vTkAz = tkM * vec3( 0.0, 0.0, 1.0 );
}
#endif`;

const FRAGMENT_PARS = /* glsl */ `
#ifdef TACK_GRAIN
uniform sampler2D tackGrain;
uniform float tackScale;
uniform float tackBump;
uniform vec2 tackRough;
varying vec3 vTkPos;
varying vec3 vTkNrm;
varying vec3 vTkAx;
varying vec3 vTkAy;
varying vec3 vTkAz;
vec3 tkGrainN; // pente du grain (repère de la pièce) et rugosité de l'image
float tkGrainR;
#endif`;

// (avant roughnessmap_fragment : lecture des trois plans, pondérés par la normale de la pièce)
const SAMPLE = /* glsl */ `
#ifdef TACK_GRAIN
{
  vec3 tkW = pow( abs( normalize( vTkNrm ) ), vec3( 4.0 ) );
  tkW /= max( tkW.x + tkW.y + tkW.z, 1e-4 );
  vec3 tkP = vTkPos * tackScale;
  vec3 tx = texture2D( tackGrain, tkP.zy ).xyz;
  vec3 ty = texture2D( tackGrain, tkP.xz ).xyz;
  vec3 tz = texture2D( tackGrain, tkP.xy ).xyz;
  vec2 nx = tx.xy * 2.0 - 1.0;
  vec2 ny = ty.xy * 2.0 - 1.0;
  vec2 nz = tz.xy * 2.0 - 1.0;
  tkGrainN = vec3( 0.0, nx.y, nx.x ) * tkW.x + vec3( ny.x, 0.0, ny.y ) * tkW.y + vec3( nz.x, nz.y, 0.0 ) * tkW.z;
  tkGrainR = tx.z * tkW.x + ty.z * tkW.y + tz.z * tkW.z;
  // (le cuir est un peu plus sombre dans les creux du grain)
  diffuseColor.rgb *= 0.86 + 0.28 * tkGrainR;
}
#endif`;

const ROUGH = /* glsl */ `
#ifdef TACK_GRAIN
roughnessFactor = clamp( roughnessFactor * mix( tackRough.x, tackRough.y, tkGrainR ), 0.05, 1.0 );
#endif`;

// (après les cartes de normales : la pente du grain, ramenée dans le repère de la caméra, penche la normale)
const NORMAL = /* glsl */ `
#ifdef TACK_GRAIN
normal = normalize( normal + ( vTkAx * tkGrainN.x + vTkAy * tkGrainN.y + vTkAz * tkGrainN.z ) * tackBump * faceDirection );
#endif`;

/**
 * Grain de cuir projeté sur une matière de sellerie (MeshStandardMaterial). o.scale : répétitions par mètre ; o.bump :
 * force du relief ; o.rough : bornes de la rugosité. Renvoie la matière.
 */
export function leatherGrain(m, { scale = GRAIN_PER_M, bump = 1.8, rough = LEATHER_ROUGH } = {}) {
  const u = {
    tackGrain: { value: null },
    tackScale: { value: scale },
    tackBump: { value: bump },
    tackRough: { value: new THREE.Vector2(rough[0], rough[1]) },
  };
  m.userData.leatherUniforms = u;
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n${VERTEX}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <roughnessmap_fragment>', `${SAMPLE}\n#include <roughnessmap_fragment>\n${ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`);
  };
  m.customProgramCacheKey = () => 'tackLeather';
  if (leatherTex) applyTexture(m);
  else {
    waiting.add(m);
    askTexture();
  }
  return m;
}
