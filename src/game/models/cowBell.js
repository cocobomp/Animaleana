// 🔔 La cloche d'une vache : un collier de cuir mesuré sur son encolure, un peu détendu sous la gorge, et la cloche à son
// point bas. Chaque anneau prend les os de la peau qu'il longe : rien ne flotte quand la tête bouge.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { bodySlice, boneLine, boundPiece, boundStrap } from './bodyStrap.js';

const LEATHER = { color: 0x6b2f22, roughness: 0.8 };
const BRASS = { color: 0xb98a3a, roughness: 0.35, metalness: 0.75 };
const TURNS = 40; // (points autour de l'encolure)
const STRAP = { width: 0.024, thick: 0.004, gap: 0.012, hang: 0.045 }; // (m)
/** Où il passe, du garrot (0) à la nuque (1), et sa pente entre l'aplomb (0) et le travers de l'encolure (1). */
const PLACE = 0.52;
const LEAN = 0.6;
const HALF = 0.1; // (m) : le haut et le bas du plan de coupe, autour du milieu de l'encolure
const SWAY = 0.5; // (m) : l'encolure bouge, la cloche reste dessinée
/** Profil de la cloche, de l'attache au bord, puis l'intérieur : [rayon, hauteur] (m). */
const CUP = [[0.001, 0], [0.03, -0.004], [0.044, -0.022], [0.05, -0.062], [0.058, -0.1], [0.074, -0.132], [0.078, -0.142], [0.07, -0.14], [0.05, -0.1], [0.001, -0.06]];
const RING = { r: 0.018, tube: 0.005 };

/** Place d'un os au repos, dans le repère de la robe. */
function restOf({ skeleton }, name) {
  const i = skeleton.bones.findIndex((b) => b.name === name);
  return new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());
}

/** Les points du collier : [{ x, y, z }…], en partant de la crinière ; low : l'indice du plus bas ; side : sa largeur. */
export function bellLine(model) {
  const [from, to] = [restOf(model, 'neck1'), restOf(model, 'head')].map((p) => p.setX(0));
  const along = to.clone().sub(from).normalize();
  const middle = from.lerp(to, PLACE);
  const up = new THREE.Vector3(0, 1, 0).lerp(new THREE.Vector3(0, along.z, -along.y), LEAN).normalize();
  const cut = bodySlice(model, middle.clone().addScaledVector(up, HALF), middle.clone().addScaledVector(up, -HALF));
  const points = Array.from({ length: TURNS + 1 }, (_, i) => {
    const a = Math.PI / 2 - (i / TURNS) * Math.PI * 2;
    return cut.at(a, STRAP.gap + STRAP.hang * Math.max(0, -Math.sin(a)) ** 3);
  });
  return { points, low: TURNS / 2, side: cut.axis };
}

/** La cloche et l'anneau qui la tient, pendus en at. */
function bellGeometry(at, bones) {
  const straight = new THREE.Quaternion();
  const below = at.clone().setY(at.y - RING.r * 2);
  const pieces = [new THREE.LatheGeometry(CUP.map(([r, y]) => new THREE.Vector2(r, y)), 14), new THREE.TorusGeometry(RING.r, RING.tube, 5, 12).translate(0, RING.r, 0)];
  return mergeGeometries(pieces.map((g) => boundPiece(g, bones, below, straight)));
}

function worn(model, geometry, look) {
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial(look));
  mesh.bind(model.skeleton, new THREE.Matrix4());
  geometry.computeBoundingSphere();
  mesh.boundingSphere = geometry.boundingSphere.clone();
  mesh.boundingSphere.radius += SWAY;
  model.root.add(mesh);
  return mesh;
}

/** Met la cloche au cou de cette vache ; rend ses deux maillages (le collier, la cloche), ou [] sans squelette. */
export function wearBell(model) {
  if (!model.realCow) return [];
  const { points, low, side } = bellLine(model);
  const bones = boneLine(model, points);
  return [
    worn(model, boundStrap(points, bones, { ...STRAP, side }), LEATHER),
    worn(model, bellGeometry(points[low], bones[low]), BRASS),
  ];
}
