// 🏮 Le décor fixe de la vallée (src/sim/valley.js), posé par World.build à la ferme : le lavoir, le grand chêne, le
// moulin, les pierres levées, le vallon et son mur, la grille, le relais, les lanternes. Ce qui bouge ou change avec
// l'histoire est rendu dans world.valley et animé par src/game/Valley.js.

import * as THREE from 'three';

import { GREAT_LANTERN, HOLLOW, LANTERNS, RACES, SPOTS } from '../sim/valley.js';
import { t } from '../i18n.js';
import { gable, stoneBlock } from './valleyShapes.js';
import { facadeMaterial } from './models/facade.js';
import { hayBale, lodge, trough } from './models/buildings.js';
import { beam, rawStone, rod, WOOD, wood as timber } from './models/propKit.js';
import { MeshBatch } from './models/shapes.js';
import { yardKit } from './models/yardKit.js';
import { stillWater } from './stillWater.js';

const WALL = { segment: 3.4, height: 1.25, depth: 0.6, sink: 0.6 };
const CLEARINGS = [
  { ...SPOTS.washhouse, r: 11 }, { ...SPOTS.oak, r: 14 }, { ...SPOTS.mill, r: 12 }, { ...SPOTS.stones, r: 12 },
  { x: HOLLOW.x, z: HOLLOW.z, r: HOLLOW.r + 3 }, { ...SPOTS.gate, r: 9 },
];
const GATE_CLEARING = 5;
/** Le grand chêne (planté par World.build avec la forêt). */
export const GREAT_OAK = { x: SPOTS.oak.x, z: SPOTS.oak.z, scale: 2.5, rot: 0.8 };

const flat = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function materials() {
  return {
    stone: facadeMaterial('stone', 0xb3aa9b) ?? flat(0xa39a8b, 0.95),
    menhir: rawStone(0x8b8880),
    roof: facadeMaterial('slate', 0x59616b, { roughness: 0.75 }) ?? flat(0x59616b, 0.75),
    wood: timber(WOOD.mid, { rotate: true }),
    spar: flat(0x6a5038, 0.85), // (les ailes tournent : pas de photo posée dans le repère du monde)
    iron: flat(0x2c2c30, 0.5, { metalness: 0.5 }),
    sail: flat(0xd6cbb2, 0.95, { side: THREE.DoubleSide }),
    water: stillWater({ color: 0x3f6470, half: [2.07, 0.92], depth: 0.45, floor: 0x5e5a4c, wall: 0x7f7867, photo: 'lavoir' }),
  };
}

/** Une lanterne sur son poteau. Rend aussi sa flamme (une matière et un halo, éteints au départ). */
function lantern(M, scale = 1) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  b.add(new THREE.CylinderGeometry(0.07, 0.1, 2, 8), M.wood, [0, 1, 0]);
  b.add(new THREE.BoxGeometry(0.4, 0.06, 0.4), M.iron, [0, 2.03, 0]);
  b.add(new THREE.ConeGeometry(0.34, 0.26, 4), M.iron, [0, 2.66, 0], [0, Math.PI / 4, 0]);
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) b.add(new THREE.BoxGeometry(0.035, 0.5, 0.035), M.iron, [x * 0.16, 2.3, z * 0.16]);
  b.build(g);
  const glass = flat(0x4a4436, 0.3, { emissive: 0xffa43a, emissiveIntensity: 0 });
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.28), glass);
  pane.position.y = 2.3;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: 0xffb454, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  halo.position.y = 2.3;
  halo.scale.setScalar(2.2);
  g.add(pane, halo);
  g.scale.setScalar(scale);
  return { group: g, glass, halo };
}

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Le lavoir : un bassin de pierre sous un toit d'ardoise porté par six poteaux. */
function washhouse(M) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  for (const x of [-2.7, 0, 2.7]) {
    for (const z of [-1.8, 1.8]) {
      b.add(beam(0.2, 3, 0.2, 0.02), M.wood, [x, 1.3, z]);
      for (const s of [-1, 1]) if (Math.abs(x + s) < 2.7) rod(b, M.wood, [x, 2.05, z], [x + s * 0.55, 2.68, z], 0.05, 6);
    }
    b.add(beam(0.16, 0.18, 3.8), M.wood, [x, 2.78, 0]);
  }
  for (const z of [-1.8, 1.8]) b.add(new THREE.BoxGeometry(6, 0.2, 0.22), M.wood, [0, 2.75, z]);
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(4.6, 1.1, 0.35), M.stone, [0, 0.1, s * 1.15]);
    b.add(new THREE.BoxGeometry(0.35, 1.1, 2.6), M.stone, [s * 2.3, 0.1, 0]);
  }
  b.add(new THREE.BoxGeometry(7, 0.5, 4.8), M.stone, [0, -0.2, 0]);
  // margelle de pierre plate, usée par les laveuses
  for (const s of [-1, 1]) {
    b.add(beam(5, 0.09, 0.5, 0.03), M.menhir, [0, 0.68, s * 1.15]);
    b.add(beam(0.5, 0.09, 1.9, 0.03), M.menhir, [s * 2.3, 0.68, 0]);
  }
  b.add(gable(6.8, 4.8, 1.5), M.roof, [0, 2.8, 0]);
  b.build(g);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.1).rotateX(-Math.PI / 2), M.water);
  water.position.y = 0.5;
  g.add(water);
  return g;
}

/** Le moulin : une tour ronde, un toit pointu et quatre ailes qui tournent (rendues à part). */
function mill(M) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  b.add(new THREE.CylinderGeometry(2.1, 2.8, 8, 20), M.stone, [0, 3.6, 0]);
  b.add(new THREE.ConeGeometry(2.6, 2.4, 20), M.roof, [0, 8.8, 0]);
  b.add(beam(1.2, 2.1, 0.3), M.wood, [0, 1.05, 2.72]);
  for (const s of [-1, 1]) b.add(beam(0.22, 2.3, 0.36), M.menhir, [s * 0.72, 1.1, 2.72]);
  b.add(beam(1.9, 0.3, 0.42), M.menhir, [0, 2.32, 2.7]);
  b.add(beam(0.7, 0.9, 0.2), M.wood, [0, 5, 2.4]);
  b.add(beam(1.05, 0.14, 0.4), M.menhir, [0, 4.5, 2.42]);
  b.add(new THREE.CylinderGeometry(2.28, 2.2, 0.35, 20), M.wood, [0, 7.65, 0]);
  rod(b, M.wood, [0, 9.8, 0], [0, 10.6, 0], 0.05);
  b.add(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 8), M.wood, [0, 7, 2.6], [Math.PI / 2, 0, 0]);
  b.build(g);
  const sails = new THREE.Group();
  const s = new MeshBatch();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const out = (d, side = 0) => [Math.sin(a) * d + Math.cos(a) * side, Math.cos(a) * d - Math.sin(a) * side, 0];
    // (une vergue, un treillis de lattes, et la toile tendue sur les deux tiers)
    s.add(beam(0.14, 5.6, 0.12), M.spar, out(2.8), [0, 0, -a]);
    s.add(beam(0.05, 4.4, 0.05), M.spar, out(3.3, 1.12), [0, 0, -a]);
    s.add(beam(0.04, 4.4, 0.04), M.spar, out(3.3, 0.6), [0, 0, -a]);
    for (let k = 0; k <= 9; k++) s.add(beam(1.12, 0.04, 0.04), M.spar, out(1.15 + k * 0.478, 0.58), [0, 0, -a]);
    s.add(new THREE.PlaneGeometry(1.02, 3.1).translate(0, 0, 0.035), M.sail, out(3.85, 0.6), [0, 0, -a]);
  }
  s.build(sails);
  sails.position.set(0, 7, 3.45);
  g.add(sails);
  return { group: g, sails };
}

/** Cinq pierres levées en arc, la plus haute au milieu. */
function standingStones(M, groundAt) {
  const b = new MeshBatch();
  const stones = [[-5, 1.6, 2.1], [-2.6, 2.6, 0.4], [0, 3.6, 0], [2.7, 2.4, 0.5], [5.1, 1.9, 2.2]];
  const put = yardKit(b);
  stones.forEach(([x, h, z], i) => {
    // (un vrai rocher dressé ; sinon un bloc taillé)
    if (put) put('stone', [x, groundAt(x, z) - 0.6, z], [0.04 * (i - 2), i * 1.3, (i - 2) * 0.05], [4.6, (h + 0.9) / 0.2, 3.1]);
    else b.add(stoneBlock(0.95, h + 0.8, 0.6, i + 1), M.menhir, [x, groundAt(x, z) + h / 2 - 0.4, z], [0, i * 0.5, (i - 2) * 0.03]);
  });
  const g = new THREE.Group();
  b.build(g);
  return { group: g, stones };
}

/** Le mur du vallon : des tronçons qui suivent le terrain, sauf devant la grille. Chacun est un obstacle (clôture). */
function hollowWall(world, M, g) {
  const b = new MeshBatch();
  const count = Math.round((2 * Math.PI * HOLLOW.r) / WALL.segment);
  const gateAngle = Math.atan2(SPOTS.gate.x - HOLLOW.x, SPOTS.gate.z - HOLLOW.z);
  const shrubs = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const away = Math.abs(Math.atan2(Math.sin(a - gateAngle), Math.cos(a - gateAngle))) * HOLLOW.r;
    if (away < HOLLOW.gateWidth / 2 + WALL.segment / 2 - 0.3) continue;
    const x = HOLLOW.x + Math.sin(a) * HOLLOW.r;
    const z = HOLLOW.z + Math.cos(a) * HOLLOW.r;
    const y = world.heightAt(x, z);
    b.add(stoneBlock(WALL.segment + 0.5, WALL.height + WALL.sink, WALL.depth, i + 20), M.stone, [x, y + (WALL.height - WALL.sink) / 2, z], [0, a, 0]);
    const half = WALL.segment / 2 + 0.2;
    world.colliders.push({ x, z, hw: Math.abs(Math.cos(a)) * half + 0.35, hd: Math.abs(Math.sin(a)) * half + 0.35, fence: true });
    for (const k of [-0.3, 0.3]) shrubs.push({ x: x + Math.sin(a) * 0.9 + Math.cos(a) * k * WALL.segment, z: z + Math.cos(a) * 0.9 - Math.sin(a) * k * WALL.segment, s: 1 + ((i * 7) % 5) * 0.12, r: i + k });
  }
  b.build(g);
  return shrubs.map((s) => ({ ...s, y: world.heightAt(s.x, s.z) }));
}

/** La grille : deux piliers et deux battants de fer. shut : les obstacles à retirer quand elle s'ouvre. */
function hollowGate(world, M, g) {
  const { x, z, turn } = SPOTS.gate;
  const root = new THREE.Group();
  root.position.set(x, world.heightAt(x, z), z);
  root.rotation.y = turn;
  const half = HOLLOW.gateWidth / 2;
  const b = new MeshBatch();
  for (const s of [-1, 1]) {
    b.add(stoneBlock(0.9, 3.4, 0.9, s + 3), M.stone, [s * (half + 0.3), 1.1, 0]);
    b.add(new THREE.ConeGeometry(0.75, 0.5, 4), M.roof, [s * (half + 0.3), 3.05, 0], [0, Math.PI / 4, 0]);
  }
  b.build(root);
  const leaves = [-1, 1].map((s) => {
    const leaf = new THREE.Group();
    const bars = new MeshBatch();
    for (let i = 0; i <= 8; i++) bars.add(new THREE.CylinderGeometry(0.03, 0.03, 2 + Math.sin((i / 8) * Math.PI) * 0.4, 6), M.iron, [-s * (i / 8) * (half - 0.2), 1.25, 0]);
    for (const y of [0.45, 1.9]) bars.add(new THREE.BoxGeometry(half - 0.1, 0.07, 0.06), M.iron, [-s * (half / 2 - 0.1), y, 0]);
    bars.build(leaf);
    leaf.position.x = s * (half - 0.15);
    root.add(leaf);
    return { leaf, side: s };
  });
  g.add(root);
  // (la grille est en biais : une file de petits carrés plutôt qu'un grand)
  const shut = [];
  for (let k = -half; k <= half; k += 1) shut.push({ x: x + Math.cos(turn) * k, z: z - Math.sin(turn) * k, hw: 0.55, hd: 0.55, fence: true, valleyGate: true });
  world.colliders.push(...shut);
  return { leaves, shut };
}

function put(world, g, obj, spot) {
  obj.position.set(spot.x, world.heightAt(spot.x, spot.z), spot.z);
  obj.rotation.y = spot.turn ?? 0;
  g.add(obj);
}

/** Construit la vallée autour de la ferme. Écrit world.valley ; rend les arbustes du mur (posés avec ceux du lieu). */
export function buildValley(world, g) {
  const M = materials();
  world.clearZones.push(...CLEARINGS, ...RACES.flatMap((r) => r.points.map((p) => ({ ...p, r: GATE_CLEARING }))));
  const group = new THREE.Group();
  g.add(group);
  put(world, group, washhouse(M), SPOTS.washhouse);
  const windmill = mill(M);
  put(world, group, windmill.group, SPOTS.mill);
  const { stones: at } = SPOTS;
  const local = (x, z) => ({ x: at.x + Math.cos(at.turn) * x + Math.sin(at.turn) * z, z: at.z - Math.sin(at.turn) * x + Math.cos(at.turn) * z });
  const base = world.heightAt(at.x, at.z);
  const circle = standingStones(M, (x, z) => { const p = local(x, z); return world.heightAt(p.x, p.z) - base; });
  put(world, group, circle.group, at);
  const relay = lodge(t('va_relaySign'), 'countryside');
  put(world, group, relay.group, SPOTS.relay);
  for (const [model, x, z, turn] of [[trough(), -108, -96, 0.8], [hayBale(), -112, -100, 0.4], [hayBale(), -113.6, -101.4, 1.1]]) put(world, group, model, { x, z, turn });
  world.colliders.push(
    { ...SPOTS.washhouse, hw: 2.9, hd: 2 }, { x: SPOTS.mill.x, z: SPOTS.mill.z, hw: 2.6, hd: 2.6 }, { x: SPOTS.oak.x, z: SPOTS.oak.z, hw: 0.9, hd: 0.9 },
    { x: SPOTS.relay.x, z: SPOTS.relay.z, hw: 5, hd: 5 }, ...circle.stones.map(([x, , z]) => ({ ...local(x, z), hw: 0.6, hd: 0.6 })),
  );
  const shrubs = hollowWall(world, M, group);
  const gate = hollowGate(world, M, group);
  const lanterns = Object.fromEntries(Object.entries({ ...LANTERNS, relay: GREAT_LANTERN }).map(([id, spot]) => {
    const l = lantern(M, id === 'relay' ? 1.5 : 1);
    put(world, group, l.group, spot);
    return [id, l];
  }));
  world.valley = { sails: windmill.sails, gate, lanterns };
  return shrubs;
}
