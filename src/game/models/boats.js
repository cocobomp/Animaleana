// Les bateaux du bord de mer : la barque tirée au sec, et les voiliers au loin (un vieux gréement aux voiles rouges, un
// voilier blanc), en un seul maillage coloré par sommet : un appel de dessin chacun.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { beam, painted, rod, wood, WOOD } from './propKit.js';

const RIBS = 12;
const PLANKS = 10;

/** Coque creuse de length m, des couples de la poupe carrée à l'étrave relevée : { tris, rail }. */
function hullShape(length) {
  const pos = [];
  const rail = [[], []];
  for (let i = 0; i <= RIBS; i++) {
    const t = i / RIBS;
    const half = 0.86 * Math.sin(Math.PI * (0.3 + 0.7 * t)) ** 0.75 * (t > 0.985 ? 0.05 : 1);
    const top = 0.72 + 0.4 * t ** 3;
    for (let j = 0; j <= PLANKS; j++) {
      const a = (j / PLANKS) * Math.PI;
      pos.push([-Math.cos(a) * half, top - Math.sin(a) ** 0.7 * (top - 0.3 * t ** 5), (t - 0.5) * length]);
    }
    rail[0].push(pos[pos.length - PLANKS - 1]);
    rail[1].push(pos[pos.length - 1]);
  }
  const tris = [];
  for (let i = 0; i < RIBS; i++) {
    for (let j = 0; j < PLANKS; j++) {
      const k = i * (PLANKS + 1) + j;
      for (const v of [k, k + 1, k + PLANKS + 1, k + 1, k + PLANKS + 2, k + PLANKS + 1]) tris.push(...pos[v]);
    }
  }
  return { tris, rail };
}

/** Géométrie d'une liste de triangles (coordonnées à la suite). */
function fromTriangles(tris) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((tris.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return geo;
}

/** Barque de pêche posée en `at`, ses avirons en travers. b : un MeshBatch. */
export function rowboat(b, at, turn, color = 0x3f6486) {
  const rim = painted(0xe2ddd2);
  const inside = wood(WOOD.light);
  b.local(at, turn, () => {
    const { tris, rail } = hullShape(4.6);
    b.add(fromTriangles(tris), painted(color, { side: THREE.DoubleSide }));
    for (const side of rail) for (let i = 0; i < RIBS; i++) rod(b, rim, side[i], side[i + 1], 0.035, 5);
    for (const z of [-1.1, 0.2, 1.3]) b.add(beam(1.5 - Math.max(0, z) * 0.25, 0.05, 0.26), inside, [0, 0.55, z]);
    b.add(beam(1.4, 0.55, 0.05), rim, [0, 0.42, -2.28]);
    for (const s of [-1, 1]) rod(b, inside, [s * 0.35, 0.68, -2.1], [s * 0.2, 0.86, 1.6], 0.025, 6);
  });
}

/** Voile gonflée entre trois points (belly : creux, m). */
function sail(a, b, c, belly) {
  const N = 5;
  const [A, B, C] = [a, b, c].map((p) => new THREE.Vector3(...p));
  const at = (u, v) => A.clone().lerp(B, u).lerp(C, v).add(new THREE.Vector3(belly * Math.sin(Math.PI * u) * (1 - v) * (0.4 + v), 0, 0));
  const tris = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const q = [at(i / N, j / N), at((i + 1) / N, j / N), at((i + 1) / N, (j + 1) / N), at(i / N, (j + 1) / N)];
      for (const k of [0, 1, 2, 0, 2, 3]) tris.push(...q[k].toArray());
    }
  }
  return fromTriangles(tris);
}

function tinted(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
}

/**
 * Voilier de 9 m environ, étrave vers +z. sails : couleur des voiles ; hull : de la coque. Il roule doucement et croise
 * au large de `drift` m (immobile si l'on a demandé moins d'animations).
 */
export function sailboat({ sails = 0xf2efe6, hull = 0xf0eee8, drift = 30 } = {}) {
  const body = tinted(fromTriangles(hullShape(4.6).tris).scale(1.5, 1.35, 1.95), hull);
  const deck = tinted(new THREE.BoxGeometry(1.7, 0.1, 6.4).translate(0, 0.86, -0.6), 0xb89a72);
  const cabin = tinted(new THREE.BoxGeometry(1.1, 0.5, 2.2).translate(0, 1.1, -0.2), 0xe9e4d8);
  const mast = tinted(new THREE.CylinderGeometry(0.06, 0.09, 10.4, 6).translate(0, 6, 0.5), 0x6b4a30);
  const boom = tinted(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6).rotateX(Math.PI / 2).translate(0.35, 1.9, -1.8), 0x6b4a30);
  const main = tinted(sail([0, 2, 0.42], [0.6, 2, -3.9], [0, 10.8, 0.42], 0.75), sails);
  const jib = tinted(sail([0, 1.5, 4.3], [0.3, 1.9, 0.9], [0, 9.6, 0.62], 0.6), sails);
  const geo = mergeGeometries([body, deck, cabin, mast, boom, main, jib]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }));
  mesh.userData.noOccluder = true;
  const group = new THREE.Group();
  group.add(mesh);
  mesh.onBeforeRender = () => {
    const t = gfx.calm ? 0 : gfx.time.value;
    mesh.position.set(0, Math.sin(t * 0.8) * 0.12 - 0.35, (Math.sin(t * 0.02) * drift) / 2);
    mesh.rotation.set(Math.sin(t * 0.63) * 0.03, 0, 0.1 + Math.sin(t * 0.5) * 0.045);
    mesh.updateMatrixWorld(true);
  };
  return group;
}
