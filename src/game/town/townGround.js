// 🏘️ Le sol de la ville : les pavés de la place et de la rue, l'enrobé du parking. Posés à plat (la ville est plate),
// juste au-dessus du terrain, qui passe un peu dessous (World.makeTerrain, world.paved).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mat } from '../models/interiorKit.js';
import { facadeMaterial } from '../models/facade.js';
import { PARKING_LOT, PAVED, ROAD_IN } from './townPlaces.js';
import { roadBand } from './townRoadIn.js';
import { townTarMaterial } from './townTar.js';

const LIFT = 0.004; // (m)
const ROAD_FAR_LIFT = 0.05; // (m)
const ROAD_ACROSS = 4; // (bandes dans la largeur, pour suivre les bosses)
const GROUND_ORDER = 1; // (dessiné après ce qui le cache, comme le terrain)
const COBBLE = 0x857e73;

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

/** Les pavés. La brume du matin s'y calcule point par point (grandes dalles : airLight.js). */
function cobbles() {
  const m = facadeMaterial('cobble', COBBLE, { roughness: 0.92 }) ?? mat(COBBLE, 0.95);
  m.defines = { ...m.defines, MIST_PER_PIXEL: '' };
  return m;
}

export function townGround(world, g) {
  lay(g, PAVED.map(slab), cobbles());
  const half = (ROAD_IN.x1 - ROAD_IN.x0) / 2;
  const road = roadBand(world, [-half, half], { lift: LIFT, far: ROAD_FAR_LIFT, across: ROAD_ACROSS });
  lay(g, [slab(PARKING_LOT), road], townTarMaterial());
}
