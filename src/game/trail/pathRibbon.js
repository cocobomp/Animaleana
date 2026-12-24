// Le chemin d'une balade : une sente de terre battue par les sabots, posée sur le terrain, qui se perd dans l'herbe sur ses
// bords. L'hiver, de la neige tassée. Un seul appel de dessin.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { GROUND_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail } from '../textures.js';

const ORDER = 0.4; // (sur le sol, sous le ruisseau : brook.js)
const COLUMNS = [-0.85, -0.45, 0, 0.45, 0.85]; // (m de part et d'autre du milieu)
const RIM = 0.012; // (m au-dessus du sol dessiné)
const FADE = 4; // (m : il commence et finit doucement)

const VERTEX_HEAD = `#include <common>
attribute vec3 aPath;
varying vec3 vPath;
varying vec3 vAt;`;
const VERTEX_BODY = `#include <begin_vertex>
vPath = aPath;
vAt = (modelMatrix * vec4(position, 1.0)).xyz;`;
const HEAD = `#include <common>
uniform float gSnow;
uniform float gWet;
uniform sampler2D tEarth;
uniform sampler2D tGrain;
varying vec3 vPath;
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
vec3 soil = mix(vec3(dot(earth.rgb, vec3(0.3, 0.6, 0.1))), earth.rgb, 0.72) * vec3(2.12, 2.14, 2.2) * (0.76 + 0.4 * wide.g) * mix(1.0, 0.6, gWet);
soil *= 1.0 - print * 0.42;
// (la neige tassée : plus grise que la neige fraîche, les fers marqués, la terre qui ressort par endroits)
float packed = smoothstep(0.12, 0.45, gSnow) * smoothstep(0.75, 0.5, grain.g * 0.5 + earth.a * 0.35);
soil = mix(soil, ${SNOW_WHITE} * vec3(0.74, 0.77, 0.82) * (0.86 + 0.2 * earth.a - print * 0.22), packed);
diffuseColor.rgb = soil;
diffuseColor.a = smoothstep(0.3, 0.66, kept) * 0.93;`;

/** La sente des points (routeLine.js) ; shown(x, z) : 0 là où le sol est déjà de terre, 1 ailleurs. */
export function pathRibbon(points, { ground, shown }) {
  const [position, path, index] = [[], [], []];
  const total = points[points.length - 1].s;
  points.forEach((p, i) => {
    const [nx, nz] = [Math.cos(p.dir), -Math.sin(p.dir)];
    const fade = Math.min(1, p.s / FADE, (total - p.s) / FADE) * shown(p.x, p.z);
    COLUMNS.forEach((across, j) => {
      const [x, z] = [p.x + nx * across, p.z + nz * across];
      position.push(x, ground(x, z) + RIM, z);
      path.push(across, p.s, fade);
      if (i === points.length - 1 || j === COLUMNS.length - 1) return;
      const a = i * COLUMNS.length + j;
      const b = a + COLUMNS.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, pathMaterial());
  Object.assign(mesh, { renderOrder: ORDER, receiveShadow: true });
  mesh.userData.noOccluder = true;
  return mesh;
}

function pathMaterial() {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.96, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      gSnow: gfx.snow, gWet: gfx.wet, tGrain: { value: terrainDetail() }, tEarth: { value: sharedTexture(GROUND_TEX.path.file) ?? terrainDetail() },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD).replace('#include <color_fragment>', PAINT);
  };
  material.customProgramCacheKey = () => 'ride-path';
  return material;
}
