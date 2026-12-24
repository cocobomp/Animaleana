// Le public des concours et des spectacles, assis dans les tribunes : trois silhouettes (seatedPeople.js), chacune en un
// seul appel de dessin, aux habits, peaux, cheveux et chapeaux tirés au sort pour chaque personne.

import * as THREE from 'three';

import { ZONES, seatedPeople } from './seatedPeople.js';

// Couleurs (sRGB) des vestes et des pulls, des peaux, des pantalons, des cheveux, des chapeaux et des chemises : des
// teintes de tous les jours, peu vives (en plein soleil, la lumière les ravive).
const COLORS = {
  top: [0x6b4a42, 0x46525f, 0x9a8c74, 0x525c4c, 0x595260, 0x86684f, 0xc9c4ba, 0x2c3032, 0x7d7871, 0x66788a, 0x76524f, 0x3f5357, 0x3a4356, 0xa39a8c],
  skin: [0xe9bfa0, 0xdcab8b, 0xb98260, 0x86573b, 0x573927, 0xeecab0],
  legs: [0x3a485e, 0x2b303c, 0x574a3d, 0x25272a, 0x68635a, 0x48566a],
  hair: [0x3a2c22, 0x1f1a17, 0x5a4632, 0x83684a, 0x74716c, 0x9d8059, 0x663f2c],
  hat: [0xc4ae82, 0x54402f, 0xab9372, 0xdcd3c0, 0x393330],
  shirt: [0xd9d5cc, 0xb9c1c8, 0x8f9aa3, 0xc9b8a4, 0x3c4046],
};
// Les sauts d'une ovation, et le balancement au repos (m) ; chacun se tient un peu à sa façon (rad).
const JUMP = 0.16;
const SWAY = 0.008;
const LEAN = 0.09;

const tintName = (zone) => `tint${zone[0].toUpperCase()}${zone.slice(1)}`;

/** Une matière mate : la couleur de la zone (de la personne), assombrie par l'ombre propre du corps. */
function clothMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.88 });
  const pick = ZONES.reduceRight((rest, zone, i) => (i === ZONES.length - 1 ? tintName(zone) : `look.x < ${i}.5 ? ${tintName(zone)} : ${rest}`), '');
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 look;\n${ZONES.map((z) => `attribute vec3 ${tintName(z)};`).join('\n')}\nvarying vec3 vTint;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = (${pick}) * look.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;');
  };
  material.customProgramCacheKey = () => 'spectators';
  return material;
}

/** Une personne à sa place : où, comment elle se tient, et son rythme dans l'ovation. */
function personAt([x, y, z], rng) {
  const spread = (amount) => (rng() - 0.5) * 2 * amount;
  return {
    at: new THREE.Vector3(x + spread(0.04), y, z), phase: rng() * 10, beat: 0.6 + rng() * 0.8,
    turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(spread(LEAN), Math.PI + spread(0.35), spread(LEAN * 0.6), 'YXZ')), size: 0.88 + rng() * 0.2,
  };
}

/** Les gens d'une même silhouette, avec leurs couleurs. */
function groupOf(geometry, material, { people, rng }) {
  const mesh = new THREE.InstancedMesh(geometry, material, people.length);
  const c = new THREE.Color();
  for (const zone of ZONES) {
    const tints = people.flatMap(() => c.setHex(COLORS[zone][Math.floor(rng() * COLORS[zone].length)]).toArray());
    geometry.setAttribute(tintName(zone), new THREE.InstancedBufferAttribute(new Float32Array(tints), 3));
  }
  mesh.frustumCulled = false; // (les places bougent à chaque image)
  return { mesh, people };
}

/**
 * Le public assis aux places seats ([x, y, z]), tourné vers la piste (-z, comme les tribunes : arenaDecor.js).
 * userData.cheer(time, power) : l'ovation (power 0 à 1).
 */
export function spectators(seats, rng = Math.random) {
  const g = new THREE.Group();
  const shapes = seatedPeople();
  const material = clothMaterial();
  const kinds = shapes.map(() => []);
  for (const seat of seats) kinds[Math.floor(rng() * kinds.length)].push(personAt(seat, rng));
  const groups = shapes.map((geometry, k) => groupOf(geometry, material, { people: kinds[k], rng }));
  g.add(...groups.map((x) => x.mesh));
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3();
  const liftOf = (p, time, power) => (power > 0 ? Math.max(0, Math.sin(time * 9 * p.beat + p.phase)) * JUMP * power : Math.sin(time * 1.3 + p.phase) * SWAY);
  const update = (time = 0, power = 0) => {
    for (const { mesh, people } of groups) {
      people.forEach((p, i) => mesh.setMatrixAt(i, m4.compose(pos.copy(p.at).setY(p.at.y + liftOf(p, time, power)), p.turn, size.setScalar(p.size))));
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update();
  g.userData.cheer = update;
  return g;
}
