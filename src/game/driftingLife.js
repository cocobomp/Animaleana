// Feuilles qui tombent et vol d'oiseaux (ambientLife.js) : quelques triangles par élément, animés dans les shaders.

import * as THREE from 'three';

import { mulberry32 } from '../sim/rng.js';
import { gfx } from './gfx.js';

// Boîte (m) des feuilles, autour de la caméra : largeur et hauteur.
const LEAF_BOX = [34, 9];
const BIRDS = { count: 9, radius: 46, height: 27 };

/** GLSL : replace un point dans une boîte [largeur, hauteur] qui suit la caméra, posée sur le sol (uGround). */
export const wrapBox = ([w, h]) => `
vec3 wrapBox(vec3 p) {
  vec3 size = vec3(${w.toFixed(1)}, ${h.toFixed(1)}, ${w.toFixed(1)});
  vec3 c = vec3(cameraPosition.x, uGround + size.y * 0.5, cameraPosition.z);
  return mod(p - c + size * 0.5, size) - size * 0.5 + c;
}`;

/** Feuilles qui tombent en tournoyant : un petit losange plié par feuille. */
export function fallingLeaves(count) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.055, 0.03, 0.012, 0, 0, 0, 0.055, -0.03, 0.012, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const rng = mulberry32(611);
  const seeds = new Float32Array(count * 4).map((_, i) => rng() * [LEAF_BOX[0], LEAF_BOX[1], LEAF_BOX[0], 1][i % 4]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: gfx.time, uWind: gfx.wind, uGround: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `
attribute vec4 aSeed;
uniform float uTime;
uniform float uWind;
uniform float uGround;
varying vec3 vColor;
${wrapBox(LEAF_BOX)}
void main() {
  float k = aSeed.w;
  float t = uTime + k * 60.0;
  vec3 fall = vec3(uTime * 0.5 * uWind + sin(t * 1.3) * 0.5, -uTime * (0.55 + k * 0.4), cos(t * 1.1) * 0.45);
  vec3 p = wrapBox(aSeed.xyz + fall);
  float a = t * (1.4 + k);
  float b = t * (0.9 + k * 0.7);
  // (tout près de l'œil, une feuille boucherait l'image : elle rapetisse)
  vec3 q = position * (0.8 + k * 0.7) * smoothstep(0.8, 3.0, distance(p, cameraPosition));
  q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz;
  q.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xz;
  vColor = mix(vec3(0.55, 0.2, 0.04), vec3(0.72, 0.5, 0.1), fract(k * 7.1));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.0);
}`,
    fragmentShader: `
uniform vec3 uLight;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uLight, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

/** Un vol d'oiseaux qui tourne au-dessus des prés : deux ailes battantes et un corps par oiseau. */
export function birdFlock() {
  const rng = mulberry32(77);
  const geo = new THREE.InstancedBufferGeometry();
  // (x : envergure, signe de l'aile ; z : l'avant)
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, 0, 0, -0.22, 0.34, 0, 0.02, 0.72, 0, -0.1, -0.34, 0, 0.02, -0.72, 0, -0.1], 3));
  geo.setIndex([0, 2, 1, 2, 3, 1, 0, 1, 4, 4, 1, 5]);
  const seeds = [];
  for (let i = 0; i < BIRDS.count; i++) seeds.push((i + rng()) * 0.075, (rng() - 0.5) * 9, (rng() - 0.5) * 5, rng());
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: gfx.time, uColor: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: `
attribute vec4 aSeed;
uniform float uTime;
void main() {
  float a = uTime * 0.11 + aSeed.x;
  float r = ${BIRDS.radius.toFixed(1)} + aSeed.y + sin(uTime * 0.07) * 9.0;
  vec3 c = vec3(cos(a) * r, ${BIRDS.height.toFixed(1)} + aSeed.z + sin(a * 2.0) * 3.0, sin(a) * r);
  // (des battements, puis un temps de vol plané)
  float beat = sin(uTime * (8.0 + aSeed.w * 2.0) + aSeed.w * 20.0) * smoothstep(-0.2, 0.4, sin(uTime * 0.8 + aSeed.w * 6.0));
  vec3 p = position;
  p.y += abs(p.x) * (0.18 + beat * 0.75);
  p.x *= 1.0 - abs(beat) * 0.18;
  vec3 ahead = vec3(-sin(a), 0.0, cos(a));
  vec3 side = vec3(cos(a), 0.22, sin(a));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + ahead * p.z + side * p.x + vec3(0.0, p.y, 0.0), 1.0);
  // (vue d'ensemble, au-dessus d'eux : des losanges gris posés sur l'herbe ; on les sort de l'image)
  if (cameraPosition.y > ${(BIRDS.height - 8).toFixed(1)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
    fragmentShader: `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}
