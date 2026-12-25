// 💡 La lueur des lampes, la nuit : un halo tourné vers l'œil autour de chacune (un cœur serré, une nappe large et pâle),
// et la lumière qu'elle pose sur le sol et sur le mur d'à côté. Tout un lieu en un seul dessin, sans vraie lumière
// (elle referait tous les programmes). La nappe et les taches suivent gfx.fine ; le cœur reste.

import * as THREE from 'three';

import { gfx } from './gfx.js';

const SIDES = 16; // (un disque presque rond : rien à peindre dans les coins)
const LIFT = { ground: 0.025, wall: 0.03 }; // (m : au sol, sous les semelles)
const FACING_EYE = 0;
const LAID = 1;

/** L'air autour des lampes : 0 par temps sec, 1 dans le brouillard (la nappe s'y étale). */
export const lampAir = { value: 0 };
const AIR = { fog: 1, storm: 0.8, rain: 0.7, snow: 0.5 };

export function aimLampAir(weather) {
  lampAir.value = AIR[weather] ?? 0;
}

const VERTEX = `
attribute vec2 aKind;
uniform float uFine;
uniform float uAir;
varying vec2 vAt;
varying float vLaid;
varying float vGain;
void main() {
  vAt = position.xy;
  vLaid = aKind.x;
  vGain = aKind.y;
  vec4 seen;
  if (aKind.x > 0.5) {
    vGain *= uFine;
    seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  } else {
    float size = length(instanceMatrix[0].xyz);
    seen = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    float far = length(seen.xyz);
    // (tout près, il couvrirait l'écran ; un peu avancé vers l'œil, le mur ne le coupe pas)
    vGain *= smoothstep(0.8, 3.0, far);
    seen.xyz *= 1.0 - min(0.4 * size, 0.3 * far) / far;
    seen.xy += position.xy * size * (1.0 + 0.6 * uAir * uFine);
  }
  gl_Position = projectionMatrix * seen;
  if (vGain <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `
uniform float uOpacity;
uniform float uFine;
uniform float uAir;
varying vec2 vAt;
varying float vLaid;
varying float vGain;
void main() {
  float k = max(0.0, 1.0 - length(vAt));
  float wide = k * k;
  float a = vLaid > 0.5 ? wide * (3.0 - 2.0 * k) : 0.62 * wide * wide * wide * k + 0.28 * wide * uFine * (1.0 + 0.4 * uAir);
  gl_FragColor = vec4(1.0, 0.72, 0.4, a * vGain * uOpacity);
}`;

function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uFine: gfx.fine, uAir: lampAir },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    // (additif, sans toucher à l'alpha de l'image : la finition y lit ce qui éclaire, imageFinish.js)
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

const FACE = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** Un disque de rayon r posé en at, à plat contre ce qui regarde vers out. */
function laid(at, out, r) {
  const turn = new THREE.Quaternion().setFromUnitVectors(FACE, out);
  return new THREE.Matrix4().compose(at, turn, new THREE.Vector3(r, r, r));
}

/** Les disques d'une lampe : [matrice, genre, force]. */
function discsOf({ x, y, z, size, pool, wall }) {
  const r = size / 2;
  const discs = [[new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(r, r, r)), FACING_EYE, 1]];
  if (pool) discs.push([laid(new THREE.Vector3(pool.x ?? x, pool.y + LIFT.ground, pool.z ?? z), UP, pool.r), LAID, pool.gain]);
  if (wall) discs.push([laid(new THREE.Vector3(wall.x + wall.nx * LIFT.wall, y, wall.z + wall.nz * LIFT.wall), new THREE.Vector3(wall.nx, 0, wall.nz), wall.r), LAID, wall.gain]);
  return discs;
}

/**
 * Les lueurs d'un lieu. lamps : { x, y, z, size (diamètre du halo, m), pool: { y, r, gain, x, z } (la tache au sol ; sous la lampe sans x ni z),
 * wall: { x, z, nx, nz, r, gain } (la tache sur le mur) }. Éteintes : visible, et material.uniforms.uOpacity.
 */
export function lampGlow(lamps) {
  const discs = lamps.flatMap(discsOf);
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, SIDES), glowMaterial(), discs.length);
  discs.forEach(([matrix], i) => mesh.setMatrixAt(i, matrix));
  mesh.geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(discs.flatMap(([, kind, gain]) => [kind, gain])), 2));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}
