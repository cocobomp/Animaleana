// Le ruisseau, peint par la carte graphique sur sa nappe (brookRibbon.js) : des galets mouillés vus à travers une eau qui
// court, ride et mousse, ceux des berges qui se perdent dans l'herbe. L'hiver, la glace gagne depuis les bords.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { GROUND_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail, waterNormalTexture } from '../textures.js';

const SHINE = { high: 0.09, low: 0.15 }; // (rugosité de l'eau ; plus lisse, elle scintillerait sur un petit écran)
const FROST = 0.78; // (part de gel d'un hiver sans neige)
const RIPPLES = 6; // (les derniers sabots posés dans l'eau)
const LONG_AGO = -99;

const VERTEX_HEAD = `#include <common>
attribute vec2 aRun;
attribute vec3 aLook;
varying vec2 vRun;
varying vec3 vLook;
varying vec3 vAt;`;
const VERTEX_BODY = `#include <begin_vertex>
vRun = aRun;
vLook = aLook;
vAt = (modelMatrix * vec4(position, 1.0)).xyz;`;

const HEAD = `#include <common>
uniform float gTime;
uniform float gSnow;
uniform float uCold;
uniform sampler2D tPebbles;
uniform sampler2D tWaves;
uniform sampler2D tGrain;
uniform vec3 uHoofs[${RIPPLES}];
varying vec2 vRun;
varying vec3 vLook;
varying vec3 vAt;
float gWater;
float gFoam;
float gIce;
vec2 gRipple;`;

const PAINT = `#include <color_fragment>
vec4 grain = texture2D(tGrain, vAt.xz * 0.31);
vec4 pools = texture2D(tGrain, vAt.xz * 0.11 + 0.2);
// (des creux et des hauts-fonds : le bord de l'eau n'est jamais une ligne)
float wet = vLook.x + (pools.r - 0.5) * 0.13 + (grain.r - 0.5) * 0.05;
gWater = smoothstep(-0.004, 0.014, wet);
// Deux trains de rides descendent le courant.
vec2 slow = texture2D(tWaves, vec2(vRun.x * 0.34, vRun.y * 0.17 - gTime * 0.11)).xy * 2.0 - 1.0;
vec2 quick = texture2D(tWaves, vec2(vRun.x * 0.9 + 0.4, vRun.y * 0.44 - gTime * 0.36)).xy * 2.0 - 1.0;
gRipple = slow * 0.5 + quick * 0.5;
// Les ronds des sabots, au gué seulement.
if (vLook.z > 0.01) for (int i = 0; i < ${RIPPLES}; i++) {
  vec2 off = vAt.xz - uHoofs[i].xy;
  float age = gTime - uHoofs[i].z;
  float far = length(off) - 0.1 - age * 0.85;
  gRipple += off / max(length(off), 0.05) * sin(far * 26.0) * exp(-far * far * 34.0 - age * 2.1) * 1.5;
}
// Les galets : sous l'eau, le fond glisse avec le regard, il paraît creux.
vec3 eye = normalize(cameraPosition - vAt);
vec2 sunk = eye.xz / max(eye.y, 0.28) * max(wet, 0.0) - gRipple * 0.035 * gWater;
vec4 pebble = texture2D(tPebbles, (vAt.xz - sunk) * 0.27);
float depth = max(wet, 0.0);
vec3 stones = pebble.rgb * vec3(0.92, 0.88, 0.8) * mix(0.74, 0.44, smoothstep(-0.09, 0.0, wet));
stones = stones * exp(-depth * vec3(5.0, 3.2, 4.2)) + vec3(0.009, 0.015, 0.009) * smoothstep(0.02, 0.16, depth);
// L'écume : des filets le long du courant, et le gué que l'on remue.
float streak = texture2D(tGrain, vec2(vRun.x * 0.42, vRun.y * 0.05 - gTime * 0.035)).r;
float fleck = texture2D(tGrain, vec2(vRun.x * 1.1, vRun.y * 0.3 - gTime * 0.26)).g;
gFoam = smoothstep(0.55, 0.7, streak * 0.62 + fleck * 0.42 + vLook.z * 0.03) * 0.6 * gWater;
stones = mix(stones, vec3(0.74, 0.8, 0.81), gFoam);
// La glace gagne depuis les bords et laisse un filet d'eau au milieu ; au gué, les sabots l'ont cassée.
float cold = max(uCold, gSnow);
float freeze = cold * 0.16 - depth * (1.0 + vLook.z * 1.6) + (grain.g - 0.5) * 0.1;
gIce = gWater * smoothstep(0.0, 0.016, freeze) * step(0.01, cold);
float crack = 1.0 - smoothstep(0.0, 0.03, abs(texture2D(tGrain, vAt.xz * 0.13 + 0.4).g - 0.47));
vec3 ice = mix(vec3(0.24, 0.28, 0.29), vec3(0.46, 0.5, 0.51), smoothstep(0.3, 0.7, grain.b)) + crack * 0.12;
float drift = smoothstep(0.62, 0.42, grain.r - gSnow * 0.5 + 0.5) * smoothstep(0.15, 0.4, gSnow);
ice = mix(ice, ${SNOW_WHITE}, drift * (1.0 - smoothstep(0.03, 0.12, depth) * 0.75));
stones = mix(stones, ice, gIce);
// Les berges se perdent dans l'herbe, caillou par caillou ; sous la neige, on ne les voit plus.
float shore = smoothstep(-0.27, -0.07, wet) * (1.0 - smoothstep(0.1, 0.4, gSnow) * (1.0 - gWater));
float kept = min(shore, vLook.y) + (pebble.a - 0.5) * 0.7;
// (juste sous l'herbe, la terre de la berge : un trait sombre qui la fait paraître creusée)
stones = mix(vec3(0.05, 0.036, 0.022), stones, max(smoothstep(0.5, 0.86, kept), gWater));
diffuseColor.rgb = stones;
diffuseColor.a = smoothstep(0.4, 0.55, kept) * mix(1.0, 0.92, gWater * (1.0 - gIce));`;

const RELIEF = `#include <normal_fragment_maps>
vec2 swell = mix(gRipple * 0.36, (texture2D(tGrain, vAt.xz * 0.4).rg - 0.5) * 0.12, gIce);
normal = normalize(mix(normal, (viewMatrix * vec4(normalize(vec3(swell.x, 1.0, swell.y)), 0.0)).xyz, gWater));`;

/** La matière du ruisseau ; isCold : l'hiver, dans un pays où il gèle. */
export function brookMaterial(isCold) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  });
  const shine = SHINE[gfx.quality === 'high' ? 'high' : 'low'];
  const hoofs = Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 0, LONG_AGO));
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      gTime: gfx.time, gSnow: gfx.snowTop, uCold: { value: isCold ? FROST : 0 }, uHoofs: { value: hoofs }, tWaves: { value: waterNormalTexture() }, tGrain: { value: terrainDetail() },
      tPebbles: { value: sharedTexture(GROUND_TEX.gravel.file) ?? terrainDetail() },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', HEAD)
      .replace('#include <color_fragment>', PAINT)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(0.92, 0.4, smoothstep(-0.12, 0.0, vLook.x)), ${shine.toFixed(2)}, gWater);
roughnessFactor = mix(mix(roughnessFactor, 0.8, gFoam), 0.55, gIce);`)
      .replace('#include <normal_fragment_maps>', RELIEF);
  };
  material.customProgramCacheKey = () => `brook-${shine}`;
  /** Un sabot se pose en (x, z) : le plus vieux des ronds repart de là. */
  material.userData.ripple = (x, z) => {
    hoofs.push(hoofs.shift().set(x, z, gfx.time.value));
  };
  return material;
}
