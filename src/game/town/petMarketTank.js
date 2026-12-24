// Le grand aquarium du fond : sable, galets, plantes et bois peints avec le reste du magasin, l'eau et la vitre en une
// matière, les poissons en un seul maillage instancié.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { ball, shade } from '../models/petToyShapes.js';
import { FLOOR, TANK } from './petMarketPlan.js';

const FISH = 18;
const TINTS = [0xff8a2a, 0xffd23a, 0x3ab0ff, 0xff5a6a, 0xf2f2f2, 0x8a6aff];
const WEED = [0x3f8a4a, 0x5aa352, 0x2f6f4a];
const FRAME = 0x2c2f31;

/** Ce qui ne bouge pas : le meuble, le cadre, le fond de l'eau. */
function dress(set) {
  const { at: [x, z], w, d, y, h } = TANK;
  const base = FLOOR + y;
  set.box([w + 0.1, y, d + 0.06], 0xf4ecdd, [x, FLOOR + y / 2, z]);
  for (let k = 0; k < 4; k++) set.box([w / 4 - 0.06, y - 0.16, 0.02], 0x4f8f8a, [x - w / 2 + (k + 0.5) * (w / 4), FLOOR + y / 2, z + d / 2 + 0.034]);
  set.box([w + 0.02, 0.05, d + 0.02], FRAME, [x, base + 0.025, z]);
  set.box([w + 0.02, 0.07, d + 0.02], FRAME, [x, base + h + 0.035, z]);
  for (const s of [-1, 1]) for (const v of [-1, 1]) set.box([0.02, h, 0.02], FRAME, [x + s * (w / 2), base + h / 2, z + v * (d / 2)]);
  set.box([w - 0.03, h, 0.01], 0x2a6f8f, [x, base + h / 2, z - d / 2 + 0.012]);
  set.box([w - 0.04, 0.05, d - 0.04], 0xdcc79a, [x, base + 0.07, z]);
  for (let i = 0; i < 9; i++) set.add(ball(0.035 + (i % 3) * 0.02, true), [0x8f8a80, 0xa79f90, 0x75726c][i % 3], [x - w / 2 + 0.2 + i * 0.29, base + 0.1, z + ((i * 7) % 5 - 2) * 0.06], [0, i, 0], [1.3, 0.75, 1]);
  for (let i = 0; i < 16; i++) weed(set, [x - w / 2 + 0.14 + i * ((w - 0.28) / 15), base + 0.09, z - 0.12 + ((i * 5) % 4) * 0.045], i);
}

/** Une plante d'eau : trois rubans qui montent en s'ouvrant. */
function weed(set, [x, y, z], i) {
  const h = 0.24 + ((i * 7) % 5) * 0.06;
  for (const k of [-1, 0, 1]) {
    const g = new THREE.PlaneGeometry(0.026, h, 1, 5);
    const p = g.attributes.position;
    for (let n = 0; n < p.count; n++) {
      const up = p.getY(n) / h + 0.5;
      p.setXYZ(n, p.getX(n) * (1 - up * 0.7) + k * up * up * 0.075, up * h, Math.sin(up * 4 + i) * 0.02);
    }
    g.computeVertexNormals();
    const back = g.clone();
    back.index.array.reverse();
    set.add(g, WEED[i % 3], [x, y, z], [0, i * 0.7, 0]);
    set.add(back, shade(WEED[i % 3], 0.8), [x, y, z], [0, i * 0.7, 0]);
  }
}

/** Un poisson : le corps en amande, la queue en éventail, la nageoire. */
function fishShape() {
  const body = new THREE.SphereGeometry(0.03, 10, 7).scale(1.7, 1, 0.5);
  const tail = new THREE.ConeGeometry(0.026, 0.036, 6).rotateZ(-Math.PI / 2).translate(-0.062, 0, 0).scale(1, 1, 0.25);
  const fin = new THREE.ConeGeometry(0.013, 0.026, 5).translate(-0.004, 0.034, 0).scale(1.3, 1, 0.25);
  const shape = mergeGeometries([body, tail, fin]);
  for (const g of [body, tail, fin]) g.dispose();
  return shape;
}

/** L'aquarium : le décor va dans set (peint) ; renvoie { group, update(t) }. */
export function bigTank(set) {
  dress(set);
  const { at: [x, z], w, d, y, h } = TANK;
  const group = new THREE.Group();
  group.position.set(x, FLOOR + y, z);
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.02, h - 0.04, d - 0.02),
    new THREE.MeshStandardMaterial({ color: 0x7cc7dc, emissive: 0x2f88a6, emissiveIntensity: 0.35, roughness: 0.04, transparent: true, opacity: 0.26, depthWrite: false }),
  );
  water.position.y = h / 2 + 0.03;
  const fishes = new THREE.InstancedMesh(fishShape(), new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.06 }), FISH);
  for (let i = 0; i < FISH; i++) fishes.setColorAt(i, new THREE.Color(TINTS[(i * 5) % TINTS.length]));
  fishes.frustumCulled = false;
  group.add(fishes, water);
  for (const o of group.children) o.userData.noOccluder = true;
  const o = new THREE.Object3D();
  const swim = (t) => {
    for (let i = 0; i < FISH; i++) {
      // (chacun sa boucle : longue, plate, à sa hauteur ; il regarde où il va)
      const a = t * (0.22 + (i % 5) * 0.07) * (i % 2 ? -1 : 1) + i * 2.1;
      const rx = (w / 2 - 0.16) * (0.35 + ((i * 3) % 7) / 11);
      const cx = ((i * 0.37) % 1 - 0.5) * (w - 2 * rx - 0.24);
      o.position.set(cx + Math.cos(a) * rx, 0.2 + ((i * 0.21) % (h - 0.32)) + Math.sin(t * 0.8 + i) * 0.015, Math.sin(a) * (d / 2 - 0.09));
      const side = i % 2 ? -1 : 1;
      o.rotation.set(0, Math.atan2(-Math.cos(a) * (d / 2) * side, -Math.sin(a) * rx * side) + Math.sin(t * 9 + i) * 0.12, 0);
      o.scale.setScalar(0.8 + (i % 4) * 0.18);
      o.updateMatrix();
      fishes.setMatrixAt(i, o.matrix);
    }
    fishes.instanceMatrix.needsUpdate = true;
  };
  swim(0);
  return { group, update: swim };
}
