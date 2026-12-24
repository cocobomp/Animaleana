// Le ciel des scènes de soin : les mêmes vrais nuages qu'à la ferme (cloudSprites.js), et, sous la pluie, la neige ou le
// brouillard, un plafond gris derrière eux : un bruit fractal projeté sur un plafond, qui dérive avec le temps du jeu
// (gfx.time), éclairé dessus, ombré dessous. Le plafond se greffe sur la matière du dôme du ciel (outdoor.js skySphere),
// qui garde ses couleurs de l'heure.

import * as THREE from 'three';

import { createClouds } from '../cloudSprites.js';
import { gfx } from '../gfx.js';

// Octaves du bruit (moins en qualité basse : le téléphone).
const OCTAVES = { high: 5, low: 3 };
// Part du ciel couverte à partir de laquelle il y a un plafond ; en dessous, des nuages dans le bleu.
const CEILING_FROM = 0.7;
// Le soleil des soins est de notre côté (outdoorLights) : les nuages du fond sont éclairés de face. Brume de l'horizon.
const SUN = new THREE.Vector3(-3.2, 6.5, 4).normalize();
const HAZE = 0.2;

/**
 * Les vrais nuages du ciel de soin : { mesh, set({ crowd (0 à 1 : combien), lit, shade, haze (couleur de l'horizon) }),
 * startDay(day) }. keep : ce que la scène libère en se fermant.
 */
export function careCumulus(keep) {
  const u = {
    cloudTime: gfx.time,
    cloudCrowd: { value: 0 },
    cloudLit: { value: new THREE.Color(1, 1, 1) },
    cloudShade: { value: new THREE.Color(0.62, 0.64, 0.7) },
    hazeColor: { value: new THREE.Color(1, 1, 1) },
    hazeAmount: { value: HAZE },
    sunPosition: { value: SUN },
  };
  const { mesh, startDay } = createClouds(u, { isFading: false });
  keep(mesh.geometry);
  keep(mesh.material);
  const set = ({ crowd, lit, shade, haze }) => {
    if (crowd !== undefined) u.cloudCrowd.value = crowd;
    if (lit !== undefined) u.cloudLit.value.set(lit);
    if (shade !== undefined) u.cloudShade.value.set(shade);
    if (haze !== undefined) u.hazeColor.value.set(haze);
  };
  return { mesh, startDay, set };
}

/**
 * Ajoute le plafond de nuages à mat (MeshBasicMaterial du dôme, sommets autour de l'origine). Renvoie ses réglages :
 * { cover (0 à 1 : la part du ciel couverte), lit (couleur du dessus), shade (du dessous) }.
 */
export function addSkyClouds(mat, high = gfx.quality === 'high') {
  const u = {
    uCloudCover: { value: 0.3 },
    uCloudLit: { value: new THREE.Color(1, 1, 1) },
    uCloudShade: { value: new THREE.Color(0.62, 0.64, 0.7) },
    uCloudTime: gfx.time,
  };
  const octaves = high ? OCTAVES.high : OCTAVES.low;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vSkyDir;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSkyDir = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSkyDir;
uniform float uCloudCover;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudTime;
float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int o = 0; o < ${octaves}; o++) {
    v += a * cloudNoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
    a *= 0.5;
  }
  return v;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 dir = normalize(vSkyDir);
  if (uCloudCover > 0.001 && dir.y > 0.0) {
    // (le plafond : plus serré vers l'horizon, comme vu en perspective ; il dérive avec le vent)
    vec2 cUv = dir.xz / (dir.y + 0.1) * 0.55 + vec2(uCloudTime * 0.006, uCloudTime * 0.0022);
    float cN = clamp((cloudFbm(cUv) - 0.5) * 2.4 + 0.5, 0.0, 1.0);
    float edge = 1.0 - uCloudCover;
    float cA = smoothstep(edge - 0.08, edge + 0.16, cN);
    float thick = smoothstep(edge, edge + 0.3, cN);
    vec3 cCol = mix(uCloudLit, uCloudShade * 0.8, thick);
    diffuseColor.rgb = mix(diffuseColor.rgb, cCol, cA * smoothstep(0.0, 0.08, dir.y) * 0.92);
  }
}`);
  };
  mat.customProgramCacheKey = () => `care-sky-clouds-${octaves}`;
  return {
    set(cover, lit, shade) {
      u.uCloudCover.value = cover >= CEILING_FROM ? cover : 0;
      if (lit !== undefined) u.uCloudLit.value.set(lit);
      if (shade !== undefined) u.uCloudShade.value.set(shade);
    },
    uniforms: u,
  };
}
