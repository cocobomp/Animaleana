// Le chemin d'une balade : une sente battue par les sabots, posée sur le terrain, qui se perd dans l'herbe sur ses bords. De
// la terre du pays ; du sable remué sur la plage, de la neige tassée l'hiver. Un seul appel de dessin.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { GROUND_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail } from '../textures.js';

const ORDER = 0.4; // (sur le sol, sous le ruisseau : brook.js)
const COLUMNS = [-0.85, -0.45, 0, 0.45, 0.85]; // (m de part et d'autre du milieu)
const RIM = 0.012; // (m au-dessus du sol dessiné)
const FADE = 4; // (m : il commence et finit doucement)
const EARTH = new THREE.Color(0x6f5339); // (la terre d'ici : World.js ; une terre rouge rougit le chemin)
const TINTED = 0.35; // (part de la couleur du pays)

const VERTEX_HEAD = `#include <common>
attribute vec4 aPath;
varying vec4 vPath;
varying vec3 vAt;`;
const VERTEX_BODY = `#include <begin_vertex>
vPath = aPath;
vAt = (modelMatrix * vec4(position, 1.0)).xyz;`;
const HEAD = `#include <common>
uniform float gSnow;
uniform float gWet;
uniform sampler2D tEarth;
uniform sampler2D tGrain;
uniform vec3 uSoil;
varying vec4 vPath;
varying vec3 vAt;
/** L'empreinte d'un sabot : un fer ouvert vers l'arrière, tous les 62 cm, à droite puis à gauche. */
float hoofPrint(vec2 at) {
  float n = floor(at.y / 0.62);
  float luck = fract(sin(n * 12.9898) * 43758.5453);
  vec2 p = vec2(at.x - (mod(n, 2.0) * 2.0 - 1.0) * 0.17 - (luck - 0.5) * 0.24, at.y - (n + 0.35 + luck * 0.3) * 0.62);
  float shoe = 1.0 - smoothstep(0.012, 0.03, abs(length(p * vec2(1.0, 0.86)) - 0.062));
  return shoe * smoothstep(-0.055, -0.03, p.y) * step(0.25, luck);
}`;
const PAINT = `#include <color_fragment>
vec4 grain = texture2D(tGrain, vAt.xz * 0.31);
vec4 wide = texture2D(tGrain, vAt.xz * 0.07 + 0.4);
vec4 earth = texture2D(tEarth, vAt.xz * 0.47);
float worn = 1.0 - smoothstep(0.05, 0.8, abs(vPath.x) + (wide.r - 0.5) * 0.9);
float kept = worn * vPath.z + (earth.a - 0.5) * 0.4 + (grain.r - 0.5) * 0.75;
float print = hoofPrint(vPath.xy);
vec3 soil = mix(vec3(dot(earth.rgb, vec3(0.3, 0.6, 0.1))), earth.rgb, 0.72) * vec3(2.12, 2.14, 2.2) * uSoil * (0.76 + 0.4 * wide.g);
soil = mix(soil, vec3(0.5, 0.385, 0.21) * (0.66 + 0.34 * earth.a + 0.3 * grain.r), vPath.w);
// (creusé par les sabots : le milieu tassé et clair, les bords dans l'ombre ; il se voit même sur la terre nue)
float side = abs(vPath.x + (wide.r - 0.5) * 0.5);
float rut = smoothstep(0.24, 0.5, side) * (1.0 - smoothstep(0.62, 0.86, side));
soil *= 1.1 - 0.42 * rut * (0.55 + 0.9 * grain.g);
soil *= mix(1.0, 0.6, gWet) * (1.0 - print * 0.42);
// (la neige tassée : grise, les fers marqués, la terre qui ressort par plaques)
float bare = smoothstep(0.4, 0.66, wide.g * 0.55 + earth.a * 0.25 + grain.g * 0.3);
float packed = smoothstep(0.12, 0.45, gSnow) * (0.84 - 0.52 * bare);
soil = mix(soil, ${SNOW_WHITE} * vec3(0.7, 0.7, 0.71) * (0.86 + 0.2 * earth.a - print * 0.3), packed);
diffuseColor.rgb = soil;
diffuseColor.a = smoothstep(0.3, 0.66, kept) * 0.93;`;

/**
 * La sente des points (routeLine.js). shown(x, z) : 0 là où le sol est déjà de terre, 1 ailleurs ; sand(x, z) : 1 sur le
 * sable ; dirt : la couleur de la terre du pays.
 */
export function pathRibbon(points, { ground, shown, sand, dirt }) {
  const [position, path, index] = [[], [], []];
  const total = points[points.length - 1].s;
  points.forEach((p, i) => {
    const [nx, nz] = [Math.cos(p.dir), -Math.sin(p.dir)];
    const fade = Math.min(1, p.s / FADE, (total - p.s) / FADE) * shown(p.x, p.z);
    COLUMNS.forEach((across, j) => {
      const [x, z] = [p.x + nx * across, p.z + nz * across];
      position.push(x, ground(x, z) + RIM, z);
      path.push(across, p.s, fade, sand(p.x, p.z));
      if (i === points.length - 1 || j === COLUMNS.length - 1) return;
      const a = i * COLUMNS.length + j;
      const b = a + COLUMNS.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, pathMaterial(dirt));
  Object.assign(mesh, { renderOrder: ORDER, receiveShadow: true });
  mesh.userData.noOccluder = true;
  return mesh;
}

function pathMaterial(dirt) {
  const tone = [dirt.r / EARTH.r, dirt.g / EARTH.g, dirt.b / EARTH.b].map((v) => 1 + (v - 1) * TINTED);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.96, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      gSnow: gfx.snowTop, gWet: gfx.wet, uSoil: { value: new THREE.Vector3(...tone) }, tGrain: { value: terrainDetail() }, tEarth: { value: sharedTexture(GROUND_TEX.path.file) ?? terrainDetail() },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD).replace('#include <color_fragment>', PAINT);
  };
  material.customProgramCacheKey = () => 'ride-path';
  return material;
}
