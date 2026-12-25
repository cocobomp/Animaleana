// Le bord de mer de Bretagne : la plage, ses cabines rayées et ses brise-lames de vieux chênes, le chaos de granit du cap,
// le phare sur son îlot, les voiles au large, les oyats des dunes. L'eau : sea.js ; la forme de la côte : src/sim/shore.js.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { headland, SEA_LEVEL, shoreX } from '../../sim/shore.js';
import { gfx } from '../gfx.js';
import { rowboat, sailboat } from './boats.js';
import { boulders } from './boulders.js';
import { outbuilding, windowMaterials } from './buildings.js';
import { foamRings } from './foamRings.js';
import { grassField } from './grassField.js';
import { beam, iron, painted, plain, wood } from './propKit.js';
import { makeSea } from './sea.js';
import { MeshBatch } from './shapes.js';
import { noise3 } from './noise3.js';

/** Le phare et son îlot (m) : dans l'axe de l'arrivée, au large du cap. */
const LIGHT = { x: 143, z: -27, ground: 1.4, size: 0.86 };
const ISLAND = { rocks: 26, spread: 12 };
/** Îlots plus lointains : [x, z, rayon]. */
const ISLETS = [[205, 22, 9], [262, -96, 16], [330, 74, 13], [168, -120, 8]];
/** Voiliers : [x, z, cap, taille, voiles, coque]. */
const SAILS = [[206, -14, 0.35, 1.15, 0x9c3d26, 0x2c3a44], [250, 40, -0.6, 1, 0xf2efe6, 0xf0eee8], [300, -170, 0.9, 1.2, 0xf2efe6, 0x35557a]];
/** Cabines de plage : [x, z], de la plus proche à la plus lointaine ; leurs rayures. */
const CABINS = [[48.4, -1], [49.4, -4.6], [50.3, -8.2], [51.1, -11.8]];
const STRIPES = [0xb0473a, 0x3f6f97, 0xd0a13e, 0x4c8a78];
/** Brise-lames : z de chaque file de pieux. */
const GROYNES = [-27, 31, 58];
const POST = { every: 0.62, from: -5, to: 13 };
/** Rayon (m) sous lequel la caméra passe par-dessus un rocher. */
const LOW_ROCK = 2.4;
/** Oyats : touffes selon la qualité, étendue (m, de part et d'autre), z du sentier qui descend. */
const OYATS = { high: 1100, low: 480, color: 0x93a06a, along: 80, path: 5 };

const ground = (world, x, z, y = 0) => [x, world.heightAt(x, z) + y, z];

/** Cabine de bain rayée, porte vers la mer (+x), sur son petit plancher. */
function cabin(b, at, color) {
  const [white, tint, roof, floor] = [painted(0xeae6dc), painted(color), painted(0x55606a), wood(0x9a8768)];
  const [w, h, n] = [1.9, 2.1, 7];
  b.local(at, 0, () => {
    b.add(beam(w + 0.9, 0.12, w + 0.3), floor, [0.3, 0.18, 0]);
    for (const [x, z] of [[-0.9, -0.9], [-0.9, 0.9], [1.1, -0.9], [1.1, 0.9]]) b.add(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6), floor, [x, -0.4, z]);
    for (let i = 0; i < n; i++) {
      const [at2, m] = [((i + 0.5) / n - 0.5) * w, i % 2 ? white : tint];
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(0.05, h, w / n), m, [(s * w) / 2, 0.24 + h / 2, at2]);
        b.add(new THREE.BoxGeometry(w / n, h, 0.05), m, [at2, 0.24 + h / 2, (s * w) / 2]);
      }
      // (le pignon : des planches coupées en pointe)
      const peak = (1 - Math.abs(at2) / (w / 2)) * 0.62;
      for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.05, peak + 0.06, w / n), m, [(s * w) / 2, 0.24 + h + peak / 2, at2]);
    }
    for (const s of [-1, 1]) b.add(beam(w + 0.36, 0.06, 1.24), roof, [0, 0.24 + h + 0.31, s * 0.52], [s * 0.58, 0, 0]);
    b.add(beam(0.05, 1.75, 0.76), white, [w / 2 + 0.03, 1.14, 0]);
    b.add(new THREE.SphereGeometry(0.035, 6, 5), iron(), [w / 2 + 0.08, 1.1, 0.28]);
  });
}

/** Le phare : tour blanche, galerie, lanterne rouge, et la maison du gardien sur sa terrasse ; son feu s'allume la nuit et tourne. */
function lighthouse(group) {
  const island = new THREE.Group();
  const home = outbuilding([7.5, 5, 2.9], { wallTex: 'stone', wall: 0xa79c8d, roof: 0x4d5560, roofTex: 'slate', roofH: 2.2, trimColor: 0xe8e2d4, doorColor: 0x2f5f86, overhang: 0.3 });
  home.b.build(home.g);
  home.g.position.set(-3.4, 0, 5);
  home.g.rotation.y = -Math.PI / 2;
  const b = new MeshBatch();
  const [white, red, dark, wall] = [painted(0xefece4), painted(0xa8342a), iron(), painted(0x8f867a)];
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff0c0, roughness: 0.2, emissive: 0xffdf9a, emissiveIntensity: 0 });
  windowMaterials.push(lamp);
  const put = (geo, m, y) => b.add(geo, m, [0, y, 0]);
  b.add(new THREE.BoxGeometry(8, 5, 12), wall, [-2.6, -2.5, 3.2]);
  put(new THREE.CylinderGeometry(2.5, 3, 5, 20), wall, -0.9);
  put(new THREE.CylinderGeometry(1.55, 2.3, 17, 20), white, 9.5);
  put(new THREE.CylinderGeometry(1.62, 1.68, 1.3, 20), red, 17.2);
  put(new THREE.CylinderGeometry(2.35, 1.7, 0.6, 20), white, 18.2);
  put(new THREE.TorusGeometry(2.25, 0.05, 5, 24).rotateX(Math.PI / 2), dark, 19.4);
  put(new THREE.CylinderGeometry(1.15, 1.15, 2, 12), lamp, 19.6);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.05, 1, 0.05), dark, [Math.cos(a) * 2.25, 18.9, Math.sin(a) * 2.25]);
    if (i % 2) b.add(new THREE.BoxGeometry(0.1, 2, 0.1), red, [Math.cos(a) * 1.17, 19.6, Math.sin(a) * 1.17]);
  }
  put(new THREE.ConeGeometry(1.55, 1.3, 12), red, 21.2);
  put(new THREE.SphereGeometry(0.22, 8, 6), red, 22);
  for (const [y, a] of [[5, 3.4], [9.5, 3.1], [14, 3.5]]) b.add(new THREE.BoxGeometry(0.12, 0.9, 0.55), dark, [Math.cos(a) * (2.28 - y * 0.044), y, Math.sin(a) * (2.28 - y * 0.044)], [0, -a, 0]);
  b.build(island, { shadow: false });
  island.add(home.g, beacon(lamp));
  island.position.set(LIGHT.x, LIGHT.ground, LIGHT.z);
  island.scale.setScalar(LIGHT.size);
  group.add(island);
}

/** Le faisceau du phare : deux longs cônes de lumière qui tournent, visibles la nuit seulement. */
function beacon(lamp) {
  const cone = new THREE.CylinderGeometry(7, 0.5, 130, 10, 1, true).translate(0, 65, 0).rotateZ(-Math.PI / 2);
  const p = cone.attributes.position;
  const fade = new Float32Array(p.count * 3).map((_, i) => 1 - p.getX(Math.floor(i / 3)) / 130);
  cone.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe7b0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(cone, mat);
  mesh.position.y = 19.6;
  mesh.frustumCulled = false;
  mesh.userData.noOccluder = true;
  mesh.onBeforeRender = () => {
    mat.opacity = Math.min(1, lamp.emissiveIntensity) * 0.11;
    mesh.rotation.y = gfx.calm ? 2.4 : gfx.time.value * 0.5;
    mesh.updateMatrixWorld(true);
  };
  return mesh;
}

/** Les rochers : le chaos du cap, les îlots, quelques blocs dans l'écume. */
function rockSpots(world) {
  const rng = mulberry32(77);
  const list = [];
  const put = (x, z, s, flat = 0.75, y = 0) => list.push({ x, z, s, flat, r: rng() * 6.28, y: Math.max(world.heightAt(x, z), SEA_LEVEL - 1.2) + y - s * 0.15 });
  for (let k = 0; k < 400 && list.length < 34; k++) {
    const [x, z] = [66 + rng() * 34, -100 + rng() * 42];
    if (headland(x, z) > 0.3 || (Math.abs(x - shoreX(z)) < 6 && rng() < 0.5)) put(x, z, 1 + rng() ** 2 * 3.4);
  }
  for (const [x, z, s] of [[66, 21, 1.1], [68.5, 23.5, 1.7], [66.5, 25.6, 0.8], [71, 20.5, 0.9], [61, -34, 1.4], [64, -37, 2.2], [59, -38, 1], [57, 47, 1.3], [68, 52, 1.8]]) put(x, z, s);
  // (l'îlot du phare : un socle plat, et des blocs de plus en plus petits et bas vers l'eau)
  list.push({ x: LIGHT.x - 1, z: LIGHT.z + 2, y: SEA_LEVEL + 0.8, s: 11, flat: 0.4, r: 1 });
  for (let i = 0; i < ISLAND.rocks; i++) {
    const out = 0.4 + 0.6 * rng();
    list.push({
      x: LIGHT.x + Math.cos(i * 2.4) * out * ISLAND.spread, z: LIGHT.z + 1.5 + Math.sin(i * 2.4) * out * ISLAND.spread, y: SEA_LEVEL + 0.1 + (1 - out) * 3,
      s: 1.4 + (1 - out) * 2.6 + rng() ** 2 * 2.4, flat: 0.6 + rng() * 0.35, r: rng() * 6.28,
    });
  }
  for (const [x, z, r] of ISLETS) for (let i = 0; i < 4; i++) list.push({ x: x + (rng() - 0.5) * r * 2, z: z + (rng() - 0.5) * r * 2, y: SEA_LEVEL + 0.2, s: r * (0.45 + rng() * 0.6), flat: 0.55, r: rng() * 6 });
  return list;
}

/** Ceux que la mer bat : posés sur l'eau, au large du ressac (là où la nappe est presque plate). */
const surfRocks = (rocks) => rocks.filter((r) => r.x > shoreX(r.z) + 14 && r.y - r.s * 0.5 < SEA_LEVEL);

/** Les pieux des brise-lames : de vieux troncs noircis, de plus en plus courts vers le large. */
function groynes(world, b) {
  const [old, wet] = [wood(0x6d5f50, { rotate: true }), plain(0x23231a, 0.45)];
  for (const z of GROYNES) {
    const coast = shoreX(z);
    for (let s = POST.from; s < POST.to; s += POST.every) {
      const [x, y, pz] = ground(world, coast + s, z + Math.sin(s * 7) * 0.09);
      const tall = SEA_LEVEL + 1.75 - s * 0.045 + Math.sin(s * 5.3) * 0.22;
      const lean = Math.sin(s * 3.1) * 0.05;
      b.add(new THREE.CylinderGeometry(0.13, 0.15, tall - y + 0.5, 7), old, [x, (tall + y - 0.5) / 2, pz], [lean, 0, lean]);
      b.add(new THREE.CylinderGeometry(0.165, 0.18, 1, 7), wet, [x, Math.max(y, SEA_LEVEL - 0.3) + 0.3, pz], [lean, 0, lean]);
    }
    // (small, ici et plus bas : trop bas pour gêner la caméra, qui passe au-dessus au lieu de grimper)
    world.colliders.push({ x: coast + (POST.from + POST.to) / 2, z, hw: (POST.to - POST.from) / 2, hd: 0.3, small: true });
  }
}

/** Les oyats : de hautes touffes grises en massifs, sur la dune et de part et d'autre de la descente vers la plage. */
function oyats(world) {
  const rng = mulberry32(5150);
  const spots = [];
  const wanted = OYATS[gfx.quality === 'high' ? 'high' : 'low'];
  for (let k = 0; k < wanted * 8 && spots.length < wanted; k++) {
    const z = (rng() * 2 - 1) * OYATS.along;
    const s = -11 - rng() * 21;
    const clump = noise3(z * 0.16, s * 0.2, 4.7) + (Math.abs(z - OYATS.path) < 4 ? -0.3 : 0.05);
    if (clump < 0.5) continue;
    const x = shoreX(z) + s;
    spots.push({ x, y: world.heightAt(x, z), z, s: 1.3 + rng() * 1.2, r: rng() * 6.28 });
  }
  return grassField(spots, OYATS.color, { dry: 0.4 });
}

/** Pose le bord de mer dans group. */
export function addSeaside(world, group) {
  const b = new MeshBatch();
  CABINS.forEach(([x, z], i) => {
    cabin(b, ground(world, x, z, 0.35), STRIPES[i]);
    world.colliders.push({ x, z, hw: 1.3, hd: 1.2 });
  });
  const [bx, bz] = [50.2, 5.4];
  rowboat(b, ground(world, bx, bz, 0.02), 0.7);
  world.colliders.push({ x: bx, z: bz, hw: 2.2, hd: 1.4, small: true });
  groynes(world, b);
  lighthouse(group);
  const rocks = rockSpots(world);
  group.add(boulders(rocks, { waterline: SEA_LEVEL }), foamRings(surfRocks(rocks), SEA_LEVEL));
  for (const r of rocks) if (r.x < shoreX(r.z) + 12) world.colliders.push({ x: r.x, z: r.z, hw: r.s * 0.8, hd: r.s * 0.8, small: r.s < LOW_ROCK });
  for (const [x, z, turn, size, sails, hull] of SAILS) {
    const boat = sailboat({ sails, hull });
    boat.position.set(x, SEA_LEVEL, z);
    boat.rotation.y = turn;
    boat.scale.setScalar(size);
    group.add(boat);
  }
  group.add(oyats(world), makeSea(world.fogColor));
  b.build(group);
}
