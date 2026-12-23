// Le public des concours et des spectacles, assis dans les tribunes : de vraies silhouettes (épaules, bras posés sur les
// genoux, jambes pliées, cheveux) aux habits sobres. Trois instances pour tout le monde — le haut, la peau, le sombre
// (pantalon, chaussures et cheveux) — et environ 400 triangles par personne : on les voit de loin.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Couleurs (sRGB) des manteaux et des pulls, des peaux, puis des pantalons et des cheveux (une teinte par personne).
const TOPS = [0x7a3b34, 0x3d5470, 0xb89a62, 0x4c6249, 0x5b4a63, 0xa8674a, 0xd8d2c6, 0x2c3331, 0x8c7f73, 0x6d8597];
const SKINS = [0xf1c7a5, 0xe8b796, 0xc68a62, 0x8d5a3b, 0x5a3a26, 0xf6d7bd];
const DARKS = [0x3a2c22, 0x23211f, 0x5d4630, 0x2c3444, 0x8a6a44, 0x4a4744];
// Profil du buste assis (rayon, hauteur), aplati d'avant en arrière.
const TORSO = [[0.001, 0], [0.15, 0.02], [0.145, 0.2], [0.195, 0.4], [0.17, 0.47], [0.06, 0.52]];
const FLAT = 0.68;
// Les sauts d'une ovation, et le balancement au repos (m).
const JUMP = 0.16;
const SWAY = 0.008;

const UP = new THREE.Vector3(0, 1, 0);

/** Un membre droit de a à b, de rayon r. */
function limb(a, b, r, sides = 5) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const axis = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r * 0.85, r, axis.length() + r, sides, 1, true); // (bouts cachés dans le voisin)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, axis.normalize()));
  return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
}

const both = (part) => [-1, 1].map(part);
const merge = (parts) => {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  return g;
};

/** Les trois morceaux d'une personne assise sur y = 0, tournée vers +z. */
function seatedPerson() {
  const torso = new THREE.LatheGeometry(TORSO.map(([r, y]) => new THREE.Vector2(r, y)), 8).scale(1, 1, FLAT);
  const top = merge([torso, ...both((s) => limb([s * 0.2, 0.42, 0], [s * 0.21, 0.22, 0.06], 0.05)), ...both((s) => limb([s * 0.21, 0.22, 0.06], [s * 0.1, 0.27, 0.27], 0.042))]);
  const skin = merge([
    new THREE.SphereGeometry(0.105, 7, 6).scale(0.9, 1.15, 1).translate(0, 0.68, 0.01),
    new THREE.CylinderGeometry(0.045, 0.05, 0.12, 6, 1, true).translate(0, 0.55, 0),
    ...both((s) => new THREE.SphereGeometry(0.042, 5, 4).translate(s * 0.08, 0.28, 0.3)),
  ]);
  const dark = merge([
    new THREE.SphereGeometry(0.118, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(0.95, 1.12, 1).rotateX(-0.28).translate(0, 0.69, -0.008),
    // (les bancs sont bas : genoux relevés, pieds sur le plancher)
    ...both((s) => limb([s * 0.08, 0.06, 0.02], [s * 0.11, 0.2, 0.34], 0.075)),
    ...both((s) => limb([s * 0.11, 0.2, 0.35], [s * 0.11, -0.05, 0.4], 0.055)),
    ...both((s) => new THREE.BoxGeometry(0.085, 0.07, 0.21).translate(s * 0.11, -0.075, 0.45)),
  ]);
  return { top, skin, dark };
}

/**
 * Le public assis aux places seats ([x, y, z]), tourné vers la piste (-z, comme les tribunes : arenaDecor.js).
 * userData.cheer(time, power) : l'ovation (power 0 à 1).
 */
export function spectators(seats, rng = Math.random) {
  const g = new THREE.Group();
  const shapes = seatedPerson();
  const colors = { top: TOPS, skin: SKINS, dark: DARKS };
  const c = new THREE.Color();
  const people = seats.map(([x, y, z]) => ({
    at: new THREE.Vector3(x + (rng() - 0.5) * 0.08, y, z), phase: rng() * 10, beat: 0.6 + rng() * 0.8,
    turn: new THREE.Quaternion().setFromAxisAngle(UP, Math.PI + (rng() - 0.5) * 0.7), size: 0.88 + rng() * 0.2,
  }));
  const meshes = Object.entries(shapes).map(([part, geo]) => {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), seats.length);
    people.forEach((_, i) => mesh.setColorAt(i, c.setHex(colors[part][Math.floor(rng() * colors[part].length)])));
    mesh.frustumCulled = false; // (les places bougent à chaque image)
    g.add(mesh);
    return mesh;
  });
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3();
  const update = (time = 0, power = 0) => {
    people.forEach((p, i) => {
      const lift = power > 0 ? Math.max(0, Math.sin(time * 9 * p.beat + p.phase)) * JUMP * power : Math.sin(time * 1.3 + p.phase) * SWAY;
      m4.compose(pos.copy(p.at).setY(p.at.y + lift), p.turn, size.setScalar(p.size));
      for (const mesh of meshes) mesh.setMatrixAt(i, m4);
    });
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };
  update();
  g.userData.cheer = update;
  return g;
}
