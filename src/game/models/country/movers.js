// Ce qui bouge dans les décors de pays : ailes de moulin, vapeur des geysers, télécabines. Chaque mouvement est calculé au
// moment où l'objet est dessiné (rien quand il est hors de l'image), et s'arrête si l'on a demandé moins d'animations.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../../gfx.js';

const STILL = 11; // (s : l'instant montré quand rien ne doit bouger)
const now = () => (gfx.calm ? STILL : gfx.time.value);

const box = (w, h, d, x, y, z, color) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const c = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};

/** Les quatre ailes d'un moulin (axe z), de longueur len, larges de wide ; cloth : la toile, frame : le bois. */
export function sails({ len, wide, cloth, frame, turns = 0.05 }) {
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const arm = [box(0.16, len, 0.14, 0, len / 2, 0, frame)];
    const from = len * 0.2;
    const tall = len - from - 0.15;
    arm.push(box(wide * 0.94, tall * 0.98, 0.02, wide * 0.5, from + tall / 2, -0.05, cloth));
    for (let i = 0; i <= 6; i++) arm.push(box(wide, 0.05, 0.05, wide * 0.5, from + (tall * i) / 6, 0, frame));
    arm.push(box(0.05, tall, 0.05, wide, from + tall / 2, 0, frame));
    parts.push(...arm.map((g) => g.rotateZ((k * Math.PI) / 2)));
  }
  parts.push(box(0.6, 0.6, 0.5, 0, 0, 0, frame));
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  parts.forEach((g) => g.dispose());
  mesh.userData.noOccluder = true;
  mesh.onBeforeRender = () => {
    mesh.rotation.z = -now() * turns * Math.PI * 2;
    mesh.updateMatrixWorld(true);
  };
  return mesh;
}

const PUFF_VERTEX = `
#include <begin_vertex>
float seed = fract(sin(dot(instanceMatrix[3].xz + float(gl_InstanceID), vec2(12.9898, 78.233))) * 43758.5453);
float age = fract(uTime * uPace + seed);
vPuff = vec3(uv - 0.5, age);
vSeed = seed;`;
const PUFF_PLACE = `
vec4 mvPosition = vec4(0.0, uTall * uGate * (age * (1.6 - 0.6 * age)), 0.0, 1.0);
mvPosition.xz += vec2(cos(seed * 40.0), sin(seed * 57.0)) * uWide * 0.35 * age + vec2(uDrift, uDrift * 0.4) * age * age;
mvPosition = modelViewMatrix * mvPosition;
float spin = seed * 6.28 + age * 0.8;
vec2 card = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
mvPosition.xy += card * mix(uWide * 0.35, uWide * 1.9, age);
gl_Position = projectionMatrix * mvPosition;`;
const PUFF_COLOUR = `#include <color_fragment>
float d = length(vPuff.xy) * 2.0;
float rag = 0.5 + 0.5 * sin(atan(vPuff.y, vPuff.x) * 5.0 + vSeed * 30.0) * 0.35;
diffuseColor.a = smoothstep(1.0, 0.1, d + rag * 0.25) * smoothstep(0.0, 0.08, vPuff.z) * pow(1.0 - vPuff.z, 1.3) * uThick * smoothstep(0.02, 0.15, uGate);
if (diffuseColor.a < 0.01) discard;`;

/**
 * Un panache de vapeur ou un jet d'eau : count bouffées qui montent de tall m en s'étalant. thick : opacité ; pace : tours
 * par seconde ; drift : poussée du vent (m) ; gate() : force du moment, 0 à 1 (1 : toujours).
 */
export function plume({ count, tall, wide, thick, pace, drift = 0, color = 0xf4f8fa, gate = () => 1 }) {
  const u = { uTime: { value: 0 }, uGate: { value: 1 }, uTall: { value: tall }, uWide: { value: wide }, uThick: { value: thick }, uPace: { value: pace }, uDrift: { value: drift } };
  const mat = new THREE.MeshLambertMaterial({ color, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    const names = 'uniform float uTime, uGate, uTall, uWide, uPace, uDrift;';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${names}\nvarying vec3 vPuff;\nvarying float vSeed;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', PUFF_VERTEX)
      .replace('#include <project_vertex>', PUFF_PLACE);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGate, uThick;\nvarying vec3 vPuff;\nvarying float vSeed;')
      .replace('#include <color_fragment>', PUFF_COLOUR);
  };
  mat.customProgramCacheKey = () => 'plume';
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.userData.noOccluder = true;
  mesh.userData.tall = tall;
  mesh.onBeforeRender = () => {
    u.uTime.value = now();
    u.uGate.value = gate(now());
  };
  return mesh;
}

/** Des cabines qui montent et descendent le long d'un câble de from à to ([x, y, z]) ; geometry et material : une cabine. */
export function shuttles({ from, to, count, speed, geometry, material, apart = 1.6 }) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const [a, c] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const length = a.distanceTo(c);
  const side = new THREE.Vector3(c.z - a.z, 0, a.x - c.x).normalize().multiplyScalar(apart / 2);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(c.x - a.x, c.z - a.z));
  const [m4, p, one] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  mesh.frustumCulled = false;
  mesh.userData.noOccluder = true;
  mesh.onBeforeRender = () => {
    for (let i = 0; i < count; i++) {
      // (un aller, un retour : la moitié des cabines monte, l'autre descend)
      const t = (i / count + (now() * speed) / (2 * length)) % 1;
      const up = t < 0.5;
      p.lerpVectors(a, c, up ? t * 2 : 2 - t * 2).addScaledVector(side, up ? 1 : -1);
      mesh.setMatrixAt(i, m4.compose(p, turn, one));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}
