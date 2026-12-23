// 🏘️ Le sol de la ville : les pavés de la place et de la rue, le gravier du parking. Posés à plat (la ville est plate),
// juste au-dessus du terrain, qui passe un peu dessous (World.makeTerrain, world.paved).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mat } from '../models/interiorKit.js';
import { facadeMaterial } from '../models/facade.js';
import { PARKING_LOT, PAVED } from './townPlaces.js';

const LIFT = 0.004; // (m)
const GROUND_ORDER = 1; // (dessiné après ce qui le cache, comme le terrain)

/** Un rectangle du sol. */
function slab({ x0, x1, z0, z1 }) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
  return geo.translate((x0 + x1) / 2, LIFT, (z0 + z1) / 2);
}

function lay(g, geos, material) {
  const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], material);
  mesh.receiveShadow = true;
  mesh.renderOrder = GROUND_ORDER;
  mesh.userData.noOccluder = true;
  g.add(mesh);
  return mesh;
}

export function townGround(world, g) {
  lay(g, PAVED.map(slab), facadeMaterial('cobble', 0x9a948a, { roughness: 0.92 }) ?? mat(0x9a948a, 0.95));
  lay(g, [slab(PARKING_LOT)], facadeMaterial('plaster', 0x8d8a84, { roughness: 0.96, scale: 2.2 }) ?? mat(0x8d8a84, 0.97));
}
