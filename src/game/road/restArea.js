// La halte : l'aire de repos de la route (parking, panneau P, tables, abreuvoir, arbre) ou le coin d'herbe du chemin
// (abreuvoir, barre d'attache, foin) ; le soir, le relais aux fenêtres allumées. Les x sont donnés du côté +x, puis
// passés du côté de la halte (side).

import * as THREE from 'three';

import { L } from '../../i18n.js';
import * as B from '../models/buildings.js';
import { woodsOf } from '../models/essences.js';
import { hasNatureKit, kitForest } from '../models/natureKit.js';
import { forest } from '../models/nature.js';
import { snowCap } from '../models/snowCap.js';
import { roadsideHeight, tarMaterial } from './roadGround.js';
import { disposeDecor } from './roadside.js';

const LOT = { from: 3.55, to: 15.5, half: 21 };
const GATE = LOT.half + 6; // (le panneau P, avant l'entrée)

function parkingSign() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f3ee';
  ctx.beginPath();
  ctx.roundRect(1, 1, 126, 126, 14);
  ctx.fill();
  ctx.fillStyle = '#1d56a6';
  ctx.beginPath();
  ctx.roundRect(7, 7, 114, 114, 10);
  ctx.fill();
  ctx.fillStyle = '#f7f7f2';
  ctx.font = 'bold 96px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', 66, 69);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Le parking : enrobé plus clair, places marquées, entrée et sortie en biseau. */
function parkingLot(add, side) {
  const { from, to, half } = LOT;
  const corners = [[from, -half - 12], [to, -half], [to, half], [from, half + 12]];
  const shape = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x * side, -z)));
  const tar = tarMaterial({ marks: false });
  tar.polygonOffsetFactor = -3;
  tar.polygonOffsetUnits = -3;
  // (relevé d'un rien : il couvre le fossé)
  const lot = add(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), tar, 0, 0.012, 0);
  lot.castShadow = false;
  const paint = new THREE.MeshStandardMaterial({ color: 0xcfcdc4, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  for (let z = -16; z <= 16; z += 4) add(new THREE.PlaneGeometry(4.6, 0.1).rotateX(-Math.PI / 2), paint, to - 2.6, 0.02, z).castShadow = false;
}

function picnicTable(add, wood, x, z) {
  const y = roadsideHeight(x) - 0.02;
  for (const dx of [-0.3, 0, 0.3]) add(new THREE.BoxGeometry(0.27, 0.05, 1.9), wood, x + dx, y + 0.76, z);
  for (const dx of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.28, 0.05, 1.9), wood, x + dx, y + 0.46, z);
  for (const dz of [-0.65, 0.65]) {
    add(new THREE.BoxGeometry(1.7, 0.09, 0.06), wood, x, y + 0.4, z + dz);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.09, 0.85, 0.06), wood, x + s * 0.42, y + 0.4, z + dz).rotation.z = s * 0.42;
  }
}

function roadHalt(add, wood, side) {
  parkingLot(add, side);
  const metal = new THREE.MeshStandardMaterial({ color: 0x8b9196, roughness: 0.5, metalness: 0.6 });
  add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8), metal, 6, 1.1, -GATE);
  const face = add(new THREE.PlaneGeometry(0.72, 0.72).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: parkingSign(), alphaTest: 0.5, roughness: 0.45 }), 6, 2.1, -GATE - 0.05);
  face.castShadow = false;
  picnicTable(add, wood, 18.5, 3);
  picnicTable(add, wood, 18.5, 9);
  const bin = new THREE.MeshStandardMaterial({ color: 0x3c4a40, roughness: 0.7 });
  add(new THREE.CylinderGeometry(0.27, 0.24, 0.85, 14), bin, 17, roadsideHeight(17) + 0.42, 6);
}

function trailHalt(add, wood) {
  for (const z of [-3.5, -1]) add(new THREE.CylinderGeometry(0.07, 0.085, 1.4, 9), wood, 3.2, 0.7, z);
  add(new THREE.CylinderGeometry(0.05, 0.055, 2.8, 9).rotateX(Math.PI / 2), wood, 3.2, 1.18, -2.25);
}

/** La halte : un groupe, avec userData.stable (le relais du soir) et dispose() pour tout libérer. */
export function restArea({ isTrail, side, land, season }) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x * side, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
    return o;
  };
  const wood = snowCap(new THREE.MeshStandardMaterial({ color: 0x86684a, roughness: 0.9 }), { threshold: 0.5 });
  if (isTrail) trailHalt(add, wood);
  else roadHalt(add, wood, side);
  const put = (o, x, z, turn) => {
    o.position.set(x * side, roadsideHeight(x, isTrail), z);
    o.rotation.y = turn;
    g.add(o);
  };
  put(B.trough(), isTrail ? 3.4 : 17, isTrail ? 2.2 : -3, Math.PI / 2);
  put(B.hayBale(), isTrail ? 5.4 : 19, isTrail ? 4.6 : -6, 0.4);
  const at = (x, z, s) => ({ x: x * side, y: roadsideHeight(x, isTrail), z, s, r: z });
  const trees = isTrail ? [at(8, -2, 1.3), at(12, 8, 1.1)] : [at(22, -3, 1.35), at(24, 12, 1.15), at(21, -15, 1.2)];
  const type = land.place.trees;
  g.add(hasNatureKit() ? kitForest(type, trees, season, land.white, land.snowable, { lodFrom: Infinity }) : forest(woodsOf(type).like, trees, season, land.white));
  const lit = B.windowMaterials.length;
  const stable = B.lodge(L({ fr: 'Relais', en: 'Inn' }), land.place.biome).group;
  const windows = B.windowMaterials.slice(lit);
  put(stable, isTrail ? 14 : 27, isTrail ? 0 : 3, (-side * Math.PI) / 2);
  g.userData.stable = stable;
  g.userData.dispose = () => {
    g.removeFromParent();
    disposeDecor(g);
    for (const m of windows) {
      const i = B.windowMaterials.indexOf(m);
      if (i >= 0) B.windowMaterials.splice(i, 1);
    }
  };
  g.visible = false;
  return g;
}
