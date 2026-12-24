// Les rochers de granit du bord de mer : des blocs aux arêtes émoussées, posés en chaos ; gris-rose et tachés de lichen
// en haut, noirs d'algues au ras de l'eau. Trois formes, instanciées ; la pierre est peinte par la carte graphique.

import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { terrainDetail } from '../textures.js';
import { noise3 } from './shapes.js';

const SHAPES = 3;
const CUTS = 12; // (pans taillés dans chaque bloc)
const GRANITE = new THREE.Color(0xa3958a);
const LICHEN = new THREE.Color(0.5, 0.36, 0.1);

/** Un bloc d'un mètre de rayon environ : une boule bosselée, taillée de quelques pans. */
function boulder(seed) {
  const rng = mulberry32(seed * 131 + 7);
  const cuts = Array.from({ length: CUTS }, () => {
    const n = new THREE.Vector3(rng() * 2 - 1, rng() * 1.6 - 0.6, rng() * 2 - 1).normalize();
    return { n, d: 0.52 + rng() * 0.26 };
  });
  const geo = mergeVertices(new THREE.IcosahedronGeometry(1, gfx.quality === 'high' ? 6 : 4).deleteAttribute('uv').deleteAttribute('normal'));
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.92 + (noise3(v.x * 1.4 + seed * 9, v.y * 1.4, v.z * 1.4) - 0.5) * 0.5);
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over * 0.97);
    }
    v.multiplyScalar(1 + (noise3(v.x * 4 + seed, v.y * 4, v.z * 4) - 0.5) * 0.06);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Granit du bord de mer. waterline : hauteur (m) de l'eau, sous laquelle et juste au-dessus la pierre est noire et luisante. */
function graniteMaterial(waterline, color, moss) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tGrain = { value: terrainDetail() };
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.uniforms.uTide = { value: waterline };
    sh.uniforms.uMoss = { value: moss };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone;\nvarying vec3 vFace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 stoneAt = vec4(transformed, 1.0);
vec3 stoneN = objectNormal;
#ifdef USE_INSTANCING
stoneAt = instanceMatrix * stoneAt;
stoneN = mat3(instanceMatrix) * stoneN;
#endif
vStone = (modelMatrix * stoneAt).xyz;
vFace = mat3(modelMatrix) * stoneN;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tGrain;
uniform float gSnowTop;
uniform float uTide;
uniform vec3 uMoss;
varying vec3 vStone;
varying vec3 vFace;
float gDamp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 face = abs(normalize(vFace));
vec2 flat2 = face.y > 0.6 ? vStone.xz : (face.x > face.z ? vStone.zy : vStone.xy);
vec4 big = texture2D(tGrain, flat2 * 0.11);
vec4 grain = texture2D(tGrain, flat2 * 0.55 + 0.3);
// (fentes sombres, grain, plaques de lichen ocre sur le dessus)
float stoneTone = 0.55 + big.g * 0.5 + (grain.g - 0.47) * 0.7;
stoneTone *= mix(0.45, 1.0, smoothstep(0.2, 0.36, grain.a * 0.6 + big.a * 0.4));
// (le granit se fend en gros blocs : joints presque verticaux, et bancs presque plats)
vec2 split = vec2(flat2.x * 0.42 + big.r * 0.5, vStone.y * 0.6 + big.b * 0.45 + flat2.x * 0.07);
vec2 joint = abs(fract(split) - 0.5);
stoneTone *= mix(1.0, 0.42, max(smoothstep(0.462, 0.494, joint.x), smoothstep(0.455, 0.49, joint.y)) * smoothstep(0.42, 0.56, big.a * 0.5 + grain.r * 0.5));
diffuseColor.rgb *= stoneTone;
float lichen = smoothstep(0.56, 0.66, big.r * 0.7 + grain.r * 0.3) * smoothstep(0.3, 0.8, vFace.y);
diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * stoneTone, lichen * 0.6);
// (la frange des algues : noire et luisante)
gDamp = 1.0 - smoothstep(0.35, 1.05, vStone.y - uTide + (big.g - 0.47) * 1.6);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.034, 0.018) * (0.6 + grain.r), gDamp * 0.9);
diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE}, gSnowTop * smoothstep(0.55, 0.85, normalize(vFace).y + (grain.r - 0.5) * 0.4) * (1.0 - gDamp));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.35, gDamp * 0.8);');
  };
  mat.customProgramCacheKey = () => 'granite';
  return mat;
}

/**
 * Des rochers. list : { x, y, z, s (rayon, m), flat (hauteur / largeur), r (lacet) } ; waterline : niveau de l'eau (m).
 * moss : couleur du lichen (ou de la mousse) sur le dessus. Renvoie un groupe (une instance par rocher, un appel de dessin par forme).
 */
export function boulders(list, waterline, color = GRANITE, moss = LICHEN) {
  const g = new THREE.Group();
  const mat = graniteMaterial(waterline, color, moss);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let k = 0; k < SHAPES; k++) {
    const mine = list.filter((_, i) => i % SHAPES === k);
    if (!mine.length) continue;
    const mesh = new THREE.InstancedMesh(boulder(k + 1), mat, mine.length);
    mine.forEach((p, i) => {
      q.setFromEuler(new THREE.Euler(Math.sin(p.x * 3) * 0.16, p.r ?? p.x * 2.3 + p.z, Math.cos(p.z * 2) * 0.16));
      mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s * (p.flat ?? 0.7), p.s * (0.8 + 0.3 * Math.abs(Math.sin(p.z * 5))))));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
