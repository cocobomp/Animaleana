// Outils communs aux décors de pays : poser sur le terrain, maison à pignons, église, clôtures. Tout va dans un lot par
// matière (MeshBatch) : un décor entier tient en une dizaine d'appels de dessin.

import * as THREE from 'three';

import { stoneBlock } from '../../valleyShapes.js';
import { windowMaterials } from '../buildings.js';
import { beam, iron, painted, plain } from '../propKit.js';
import { GATE, openLine, rideLegs } from './fieldGates.js';
import { houseShade, towerShade } from './houseShade.js';
import { sails } from './movers.js';

/** Où se dresse le repère de chaque direction (m), et la place à garder libre autour. La ferme est au milieu. */
export const SOUTH = { x: 3, z: 84, r: 15 };
export const EAST = { x: 67, z: 15, r: 13 };
export const WEST = { x: -93, z: 37, r: 15 };
export const NORTH = { x: 27, z: -42, r: 9 };
/** Le regard qui porte jusqu'à eux : ni arbre ni buisson en travers. */
export const SIGHT_LINES = [{ x: 4, z: 62, r: 8 }, { x: 50, z: 14, r: 7 }, { x: -76, z: 36, r: 7 }, { x: 26, z: -26, r: 8 }];

/** Point posé sur le terrain, à y m au-dessus. */
export const at = (world, x, z, y = 0) => [x, world.heightAt(x, z) + y, z];

/**
 * Dessine (draw) dans un repère posé en (x, z), tourné de turn, au plus haut de son terrain ; base : la pierre du socle
 * qui rattrape la pente sous une emprise w × d (m). L'obstacle est posé avec. Renvoie la hauteur (m) du repère.
 */
export function onGround(world, b, { x, z, turn = 0, w, d, base = null }, draw) {
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const [lx, lz] = [(sx * w) / 2, (sz * d) / 2];
    return world.heightAt(x + lx * Math.cos(turn) + lz * Math.sin(turn), z - lx * Math.sin(turn) + lz * Math.cos(turn));
  }));
  const top = Math.max(...corners);
  const drop = top - Math.min(...corners) + 0.5;
  b.local([x, top, z], turn, () => {
    if (base) b.add(new THREE.BoxGeometry(w + 0.3, drop, d + 0.3), base, [0, -drop / 2 + 0.08, 0]);
    draw();
  });
  const swap = Math.abs(Math.sin(turn)) > 0.7;
  world.colliders.push({ x, z, hw: (swap ? d : w) / 2 + 0.3, hd: (swap ? w : d) / 2 + 0.3 });
  return top;
}

/** Vitres d'un décor : éclairées la nuit comme celles de la ferme. */
export function glass() {
  const m = new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: 0.25, emissive: 0xffc67a, emissiveIntensity: 0 });
  windowMaterials.push(m);
  return m;
}

const triangle = (half, h) => new THREE.ShapeGeometry(new THREE.Shape([[-half, 0], [half, 0], [0, h]].map((p) => new THREE.Vector2(...p))));

/** Toit à deux pans, faîte selon x : posé sur des murs de w × d hauts de h ; over : le débord (m). */
export function gableRoof(b, roof, [w, d, h], roofH, over = 0.35, thick = 0.16) {
  const pitch = Math.atan2(roofH, d / 2);
  const slope = (d / 2 + over) / Math.cos(pitch);
  for (const s of [-1, 1]) {
    const y = h + roofH - (Math.sin(pitch) * slope) / 2 + thick * 0.4;
    b.add(beam(w + over * 2, thick, slope), roof, [0, y, (s * (d / 2 + over)) / 2], [s * pitch, 0, 0]);
  }
}

/**
 * Une maison à pignons de w × d, murs hauts de h, posée sur y = 0, la façade vers +z. M : { wall, roof, trim, door, glass,
 * gable (pignons ; sinon wall) }. cols : fenêtres par étage ; floors ; door : place de la porte (part de la largeur, null : aucune) ;
 * chimneys : places des cheminées sur le faîte.
 */
export function house(b, M, [w, d, h], { roofH = 2, over = 0.35, cols = 3, floors = 1, door = 0, chimneys = [] } = {}) {
  b.add(new THREE.BoxGeometry(w, h, d), M.wall, [0, h / 2, 0]);
  for (const s of [-1, 1]) b.add(triangle(d / 2, roofH), M.gable ?? M.wall, [(s * w) / 2, h, 0], [0, (s * Math.PI) / 2, 0]);
  gableRoof(b, M.roof, [w, d, h], roofH, over);
  houseShade(b, [w, d, h], roofH);
  const storey = h / floors;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const x = ((i + 0.5) / cols - 0.5) * w * 0.92;
      if (f === 0 && door !== null && Math.abs(x - door * w) < 0.95) continue;
      for (const s of [-1, 1]) paneAt(b, M, [x, storey * f + storey * 0.56, s * (d / 2)], s);
    }
  }
  if (door !== null) {
    b.add(beam(1.3, 2.25, 0.1), M.trim, [door * w, 1.1, d / 2 + 0.02]);
    b.add(beam(1, 2.05, 0.12), M.door, [door * w, 1.02, d / 2 + 0.04]);
  }
  for (const k of chimneys) b.add(new THREE.BoxGeometry(0.75, 1.9, 0.75), M.chimney ?? M.wall, [k * w, h + roofH + 0.15, 0]);
}

/** Une fenêtre sur la façade s (1 : +z, -1 : -z), à croisillons. */
export function paneAt(b, M, [x, y, z], s = 1, [w, h] = [0.8, 1.05]) {
  b.add(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.08), M.trim, [x, y, z + s * 0.02]);
  b.add(new THREE.BoxGeometry(w, h, 0.08), M.glass, [x, y, z + s * 0.05]);
  b.add(new THREE.BoxGeometry(0.05, h, 0.08), M.trim, [x, y, z + s * 0.065]);
  b.add(new THREE.BoxGeometry(w, 0.05, 0.08), M.trim, [x, y + h * 0.12, z + s * 0.065]);
}

/** Les ouïes d'un clocher (un trait sombre par face), à la hauteur y. */
function louvres(b, dark, half, y, [w, h]) {
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    b.add(new THREE.BoxGeometry(w, h, 0.1), dark, [Math.sin(a) * half, y, Math.cos(a) * half], [0, a, 0]);
  }
}

const TOPS = {
  /** Flèche à quatre pans. */
  spire(b, M, w, y, tall) {
    b.add(new THREE.ConeGeometry(w * 0.86, tall, 4), M.roof, [0, y + tall / 2, 0], [0, Math.PI / 4, 0]);
  },
  /** Créneaux d'une tour anglaise. */
  battlements(b, M, w, y) {
    b.add(new THREE.BoxGeometry(w + 0.3, 0.35, w + 0.3), M.trim, [0, y + 0.1, 0]);
    for (let i = 0; i < 12; i++) {
      const [side, k] = [Math.floor(i / 3), (i % 3) - 1];
      const a = (side * Math.PI) / 2;
      b.add(new THREE.BoxGeometry(0.62, 0.8, 0.3), M.wall, [Math.sin(a) * w * 0.5 + Math.cos(a) * k * w * 0.36, y + 0.6, Math.cos(a) * w * 0.5 - Math.sin(a) * k * w * 0.36], [0, a, 0]);
    }
  },
  /** Bulbe des clochers alpins. */
  bulb(b, M, w, y) {
    const prof = [[0.72, 0], [0.5, 0.25], [0.46, 0.5], [0.68, 0.95], [0.7, 1.3], [0.42, 1.85], [0.14, 2.3], [0.05, 3.1], [0, 3.2]];
    b.add(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r * w * 0.92, h * w * 0.42)), 16), M.roof, [0, y, 0]);
  },
};

/** Le cadran d'un clocher : fond clair, cercle et heures sombres, dix heures dix. */
function clock(b, dark, [x, y, z]) {
  b.add(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 22).rotateX(Math.PI / 2), painted(0xf0ece2), [x, y, z]);
  b.add(new THREE.TorusGeometry(0.72, 0.06, 5, 26), dark, [x, y, z + 0.05]);
  for (let i = 0; i < 12; i++) b.add(new THREE.BoxGeometry(0.05, 0.14, 0.03), dark, [x + Math.sin(i * 0.524) * 0.56, y + Math.cos(i * 0.524) * 0.56, z + 0.06], [0, 0, -i * 0.524]);
  for (const [a, len] of [[-1.05, 0.36], [1.05, 0.5]]) b.add(new THREE.BoxGeometry(0.06, len, 0.03), dark, [x + (Math.sin(a) * len) / 2, y + (Math.cos(a) * len) / 2, z + 0.07], [0, 0, -a]);
}

/**
 * Une église, la nef derrière sa tour, l'entrée vers +z. nave : [w, longueur, h] ; tower : [côté, hauteur] ; top : spire,
 * battlements ou bulb. M : { wall, roof, trim, door, glass, dark }.
 */
export function church(b, M, { nave: [w, len, h], roofH, tower: [tw, th], top, tall = 6 }) {
  b.local([0, 0, -len / 2], Math.PI / 2, () => {
    house(b, M, [len, w, h], { roofH, cols: 0, door: null, over: 0.3 });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) paneAt(b, M, [((i + 0.5) / 4 - 0.5) * len * 0.86, h * 0.55, (s * w) / 2], s, [0.62, 1.7]);
  });
  b.local([0, 0, tw / 2 - 0.3], 0, () => {
    b.add(new THREE.BoxGeometry(tw, th, tw), M.wall, [0, th / 2, 0]);
    towerShade(b, tw, th);
    louvres(b, M.dark, tw / 2, th - 1.3, [0.75, 1.4]);
    b.add(beam(1.6, 2.7, 0.12), M.trim, [0, 1.3, tw / 2 + 0.02]);
    b.add(beam(1.25, 2.45, 0.14), M.door, [0, 1.2, tw / 2 + 0.04]);
    clock(b, M.dark, [0, th * 0.66, tw / 2 + 0.05]);
    TOPS[top](b, M, tw, th, tall);
    if (top === 'battlements') return;
    const cross = th + (top === 'bulb' ? tw * 1.34 : tall);
    b.add(new THREE.BoxGeometry(0.09, 1.1, 0.09), iron(), [0, cross + 0.4, 0]);
    b.add(new THREE.BoxGeometry(0.6, 0.09, 0.09), iron(), [0, cross + 0.55, 0]);
  });
}

/** Une ligne des champs (muret, clôture) le long de points [x, z], ouverte là où passent les balades (fieldGates.js). */
export function fieldLine(world, points) {
  const line = openLine(points, rideLegs(world.place));
  world.fieldLines?.push(...line.runs);
  world.clearZones?.push(...line.gates.map((gate) => ({ ...gate, r: GATE.half + 1 }))); // (rien ne pousse au milieu)
  return line;
}

/** Les côtés d'un morceau [[x, z]] : [[a, b]]. */
export const sidesOf = (run) => run.slice(1).map((b, i) => [run[i], b]);

/** Un muret de pierres sèches le long de points [x, z], posé sur le terrain. */
export function dryWall(world, b, points, material, height = 1.35) {
  let seed = 3;
  const { runs, ends } = fieldLine(world, points);
  for (const [[ax, az], [bx, bz]] of runs.flatMap(sidesOf)) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 2.2));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const [x, y, z] = at(world, ax + (bx - ax) * t, az + (bz - az) * t);
      b.add(stoneBlock(len / n + 0.15, height, 0.5, seed++), material, [x, y + height * 0.2, z], [0, -Math.atan2(bz - az, bx - ax), 0]);
    }
  }
  const [w, h, d] = [0.62, height + 0.45, 0.72]; // (deux grosses pierres debout au bord des ouvertures)
  for (const { x, z, turn } of ends) b.add(stoneBlock(w, h, d, seed++), material, at(world, x, z, h * 0.25), [0, turn, 0]);
}

const LEAF = { long: 3.4, low: 0.35, high: 1.28, rails: 4, tall: 0.1, thick: 0.04, aside: 0.16 }; // (barrière, m)

/** Au bord { x, z, turn, side } d'une ouverture : un gros poteau, et d'un côté la barrière, rabattue contre la clôture. */
export function openGate(world, b, { x, z, turn, side }, material) {
  const { long, low, high, rails, tall, thick, aside } = LEAF;
  const reach = side * long;
  const foot = at(world, x, z);
  const rise = world.heightAt(x + Math.cos(turn) * reach, z - Math.sin(turn) * reach) - foot[1];
  b.local(foot, turn, () => {
    b.add(beam(0.22, 2.1, 0.22), material, [0, 0.75, 0]);
    if (side > 0) return;
    const bar = (from, to) => b.add(new THREE.BoxGeometry(Math.hypot(reach, to - from), tall, thick), material, [reach / 2, (from + to) / 2, aside], [0, 0, Math.atan2(to - from, reach)]);
    for (let i = 0; i < rails; i++) {
      const h = low + ((high - low) * i) / (rails - 1);
      bar(h, h + rise);
    }
    bar(low, high + rise);
    for (const t of [0.03, 0.97]) b.add(new THREE.BoxGeometry(tall, high - low + 0.2, thick * 1.6), material, [reach * t, (low + high) / 2 + rise * t, aside]);
  });
}

/**
 * Une clôture de planches le long de points [x, z]. every : écart des poteaux (m) ; post : [largeur, hauteur] ;
 * rails : hauteurs des lisses (m) ; rail : [hauteur, épaisseur] d'une lisse.
 */
export function boardFence(world, b, points, { material, every = 3, post = [0.13, 1.5], rails = [0.45, 0.87, 1.29], rail = [0.13, 0.04] }) {
  const { runs, ends } = fieldLine(world, points);
  for (const end of ends) openGate(world, b, end, material);
  for (const [[ax, az], [bx, bz]] of runs.flatMap(sidesOf)) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / every));
    for (let k = 0; k < n; k++) {
      const p = at(world, ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      const q = at(world, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n);
      b.add(new THREE.BoxGeometry(post[0], post[1], post[0]), material, [p[0], p[1] + post[1] * 0.47, p[2]]);
      const flat = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const turn = new THREE.Euler(0, -Math.atan2(q[2] - p[2], q[0] - p[0]), Math.atan2(q[1] - p[1], flat), 'YZX');
      for (const h of rails) b.add(new THREE.BoxGeometry(Math.hypot(flat, q[1] - p[1]), rail[0], rail[1]), material, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + h, (p[2] + q[2]) / 2], turn);
    }
  }
}

/** Des poteaux télégraphiques et leurs fils, le long de points [x, z]. */
export function poles(world, b, points, { wood, height = 7.5 }) {
  const wire = plain(0x2c2c2c, 0.7);
  let last = null;
  for (const [x, z] of points) {
    const p = at(world, x, z);
    b.add(new THREE.CylinderGeometry(0.1, 0.15, height + 0.8, 7), wood, [p[0], p[1] + height / 2 - 0.4, p[2]], [0, 0, Math.sin(x * 3) * 0.03]);
    b.add(beam(1.7, 0.12, 0.12), wood, [p[0], p[1] + height - 0.6, p[2]]);
    if (last) for (const s of [-0.75, 0.75]) sagging(b, wire, [last[0] + s, last[1] + height - 0.5, last[2]], [p[0] + s, p[1] + height - 0.5, p[2]]);
    last = p;
  }
}

/** Un fil qui pend un peu entre deux points. */
export function sagging(b, material, a, c, sag = 0.7, r = 0.018) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...c)];
  const mid = from.clone().add(to).multiplyScalar(0.5);
  mid.y -= sag * 2;
  b.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 8, r, 3), material);
}

/**
 * Un moulin à vent : tour ronde (ou à pans : sides), toit, porte, et ses ailes qui tournent, ajoutées à group. radius :
 * [pied, haut] ; h : hauteur de la tour ; len, wide : les ailes ; cap : cone ou dome.
 */
export function mill(world, b, group, { x, z, turn, M, radius: [low, high], h, len, wide, sides = 18, cap = 'cone' }) {
  const y = onGround(world, b, { x, z, turn, w: low * 2, d: low * 2, base: M.base ?? null }, () => {
    b.add(new THREE.CylinderGeometry(high, low, h, sides), M.wall, [0, h / 2, 0]);
    if (cap === 'cone') b.add(new THREE.ConeGeometry(high * 1.22, high * 1.35, sides), M.roof, [0, h + high * 0.62, 0]);
    else b.add(new THREE.SphereGeometry(high * 1.08, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 1.12), M.roof, [0, h - 0.05, 0]);
    b.add(beam(1.1, 2.1, 0.3), M.door, [0, 1.02, low - 0.06]);
    for (const k of [0.45, 0.72]) paneAt(b, M, [0, h * k, low + (high - low) * k + 0.03], 1, [0.6, 0.8]);
    b.add(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 8).rotateX(Math.PI / 2), M.door, [0, h - 0.1, high + 0.3]);
  });
  const hub = new THREE.Group();
  hub.position.set(x, y, z);
  hub.rotation.y = turn;
  const wings = sails({ len, wide, cloth: M.cloth, frame: M.frame });
  wings.position.set(0, h - 0.1, high + 1);
  hub.add(wings);
  group.add(hub);
}
