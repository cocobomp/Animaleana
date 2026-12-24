// L'écume au pied des rochers battus par la mer : un anneau de dentelle qui gonfle et retombe avec les vagues.
// Un seul appel de dessin pour tous les rochers.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { foamTexture } from './foamTexture.js';

const LIFT = 0.09; // (m au-dessus de la mer, plus que les rides du large)
const WIDE = 1.5; // (l'anneau, par rapport au rayon du rocher)
const CALM_PACE = 0.35;
const FOAM = new THREE.Color(0.8, 0.84, 0.86);

const LACE = `#include <color_fragment>
float r = length(vRing);
float beat = 0.5 + 0.5 * sin(uSea * 0.84 + vTurn * 6.28);
float lace = texture2D(tFoam, vSea * 0.16 + vTurn).r * 0.6 + texture2D(tFoam, vSea.yx * 0.4 - uSea * 0.01).r * 0.4;
float ring = smoothstep(1.0, 0.62 - 0.12 * beat, r) * smoothstep(0.3, 0.55, r);
diffuseColor.a = smoothstep(0.62, 0.86, lace + ring * (0.38 + 0.2 * beat)) * ring * 0.92;
if (diffuseColor.a < 0.02) discard;`;

function ringShader(sh, sea) {
  Object.assign(sh.uniforms, { tFoam: { value: foamTexture() }, uSea: sea });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vRing;\nvarying vec2 vSea;\nvarying float vTurn;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vRing = position.xz * 2.0;
vSea = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;
vTurn = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D tFoam;\nuniform float uSea;\nvarying vec2 vRing;\nvarying vec2 vSea;\nvarying float vTurn;')
    .replace('#include <color_fragment>', LACE);
}

/** Un anneau par rocher de la liste ({ x, z, s (rayon, m) }), au niveau level (m). */
export function foamRings(list, level) {
  const sea = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ color: FOAM, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => ringShader(sh, sea);
  mat.customProgramCacheKey = () => 'foam-rings';
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, list.length);
  const m4 = new THREE.Matrix4();
  list.forEach(({ x, z, s }, i) => {
    const wide = s * 2 * WIDE;
    mesh.setMatrixAt(i, m4.makeScale(wide, 1, wide).setPosition(x, level + LIFT, z));
  });
  mesh.frustumCulled = false;
  mesh.renderOrder = 1; // (après la nappe, elle aussi transparente)
  mesh.userData.noOccluder = true;
  mesh.onBeforeRender = () => {
    sea.value = gfx.time.value * (gfx.calm ? CALM_PACE : 1);
  };
  return mesh;
}
