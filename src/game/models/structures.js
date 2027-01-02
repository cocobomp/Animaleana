// Modèles 3D des constructions du joueur : niche, clapier, paddocks, pré, abri, grange, carrière,
// nouvelle écurie, ranch et décorations (celles des niveaux 12 à 23 : yardDecor.js). Tout est généré par le code.
// Repère local : la façade (ou l'ouverture) regarde vers +z, comme les autres bâtiments.
// ground(lx, lz) donne la hauteur du sol par rapport au centre (pour que les clôtures suivent le terrain).
// Les pièces fixes sont fusionnées par matériau (un appel de rendu par matériau).

import * as THREE from 'three';
import { signTexture } from '../textures.js';
import { MeshBatch } from './shapes.js';
import { boardFence, fencePosts } from './boardFence.js';
import { boardGrain } from './boardGrain.js';
import { hutch as hutchModel, kennel as kennelModel } from './equipment.js';
import { facadeMaterial } from './facade.js';
import { veilFence } from './fenceVeil.js';
import { beam, dryHay, hay, hayPatch, iron, painted, paintedBoard, PAINT, plain, rod, roofing as smallRoof, roundBale, stone as propStone, tub, wood, WOOD, zinc } from './propKit.js';
import { yardKit } from './yardKit.js';
import { STRUCTURES } from '../../sim/construction.js';
import { salonModel } from './salon.js'; // salon de toilettage (métier Toiletteur)
import { coopModel } from './coop.js'; // 🐔 le poulailler
import { LEVEL_DECOR_MODELS } from './yardDecor.js'; // décorations des niveaux 12 à 23
import { sandGeometry, sandMaterial } from './buildings.js'; // sable des carrières au ras du terrain

const mat = plain;
const FLAT = () => 0;

/** Bardage ou planches (photos de facade.js) ; les couleurs demandées sont celles de l'ancien bois peint. */
const planks = (color) => wood(color, { rotate: true });
const stone = (color = 0xd0cac0) => propStone(color);

/** Les pièces d'un groupe s'accumulent dans un lot, construit par flush(). */
function batchOf(parent) {
  if (!parent.userData.batch) parent.userData.batch = new MeshBatch();
  return parent.userData.batch;
}

function add(parent, geo, material, pos, rot, scale) {
  batchOf(parent).add(geo, material, pos, rot, scale);
}

function flush(parent) {
  parent.userData.batch?.build(parent);
  delete parent.userData.batch;
  return parent;
}

/** Boîte dont les UV suivent les mètres (une tuile de texture = `tile` mètres). */
function box(w, h, d, tile = 2) {
  const g = beam(w, h, d);
  const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile);
    }
  }
  return g;
}

/** Toit à deux pans (faîte le long de x), avec son épaisseur. */
function gableGeo(w, d, h, overhang = 0.3) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2 - overhang, -0.1);
  shape.lineTo(d / 2 + overhang, -0.1);
  shape.lineTo(d / 2 + overhang, 0);
  shape.lineTo(0, h);
  shape.lineTo(-d / 2 - overhang, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w + overhang * 2, bevelEnabled: false });
  geo.translate(0, 0, -(w + overhang * 2) / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** Toit complet : pans, faîtage et pignons (triangles de mur). */
function roof(parent, w, d, h, y, material, wallMat, overhang = 0.3, tile = 1.6) {
  add(parent, gableGeo(w, d, h, overhang), material, [0, y, 0]);
  add(parent, beam(w + overhang * 2 + 0.1, 0.14, 0.3), mat(new THREE.Color(material.color).multiplyScalar(0.8).getHex(), 0.7), [0, y + h + 0.02, 0]);
  if (wallMat) {
    const gable = new THREE.Shape();
    gable.moveTo(-d / 2, 0);
    gable.lineTo(d / 2, 0);
    gable.lineTo(0, h * (d / 2) / (d / 2 + overhang));
    gable.closePath();
    for (const s of [-1, 1]) {
      const g = new THREE.ShapeGeometry(gable);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
      add(parent, g, wallMat, [s * w / 2, y, 0], [0, s * Math.PI / 2, 0]);
    }
  }
}

/** Panneau avec un texte (nom de la construction). */
function sign(parent, text, pos, width = 2.4, bg = '#4a3a2c') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshStandardMaterial({ map: signTexture(text, bg), roughness: 0.7 }));
  m.position.set(...pos);
  parent.add(m);
  return m;
}

/** Socle en pierre sous un bâtiment, pour qu'il ne flotte pas sur une petite pente. */
function foundation(parent, w, d) {
  add(parent, box(w + 0.3, 1.4, d + 0.3, 1.6), stone(0x9c948a), [0, -0.55, 0]);
}

const GATE_POST = { tall: 0.3, wide: 0.2, cap: 0.28 }; // (m) : de plus que les autres poteaux, son côté, son chapeau
const RANCH_POST = 1.45;
const WHITE_POST = 1.36;

/** Clôture de ranch : poteaux ronds en instances, trois lisses de bois brut. */
function ranchFence(parent, pts, wood, ground) {
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.12, RANCH_POST, 8), wood, pts.length);
  const m4 = new THREE.Matrix4();
  pts.forEach(([x, z], i) => posts.setMatrixAt(i, m4.makeTranslation(x, ground(x, z) + RANCH_POST / 2 - 0.05, z)));
  posts.castShadow = true;
  posts.receiveShadow = true;
  parent.add(posts);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const ya = ground(ax, az);
    const yb = ground(bx, bz);
    const flat = Math.hypot(bx - ax, bz - az);
    const rot = new THREE.Euler(0, -Math.atan2(bz - az, bx - ax), Math.atan2(yb - ya, flat), 'YZX');
    for (const y of [0.35, 0.75, 1.15]) add(parent, beam(Math.hypot(flat, yb - ya), 0.12, 0.05), wood, [(ax + bx) / 2, (ya + yb) / 2 + y, (az + bz) / 2], rot);
  }
}

/**
 * Clôture rectangulaire avec une ouverture au milieu du côté avant (+z) : planches peintes en blanc (boardFence.js) ou
 * bois brut (style ranch). Les poteaux et les lisses suivent le sol.
 */
function fenceRect(parent, w, d, gate, ground, style = 'white') {
  const isWhite = style === 'white';
  const wood = veilFence(isWhite ? paintedBoard() : planks(0x7f6c55));
  // Chemin : avant-droite de l'ouverture → coins → avant-gauche de l'ouverture.
  const pts = fencePosts([[gate / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2], [-gate / 2, d / 2]]);
  if (isWhite) boardFence(parent, batchOf(parent), { posts: pts, rails: [0.5, 1.05], ground, wood });
  else ranchFence(parent, pts, wood, ground);
  // Poteaux de l'ouverture un peu plus hauts, avec un chapeau.
  const tall = (isWhite ? WHITE_POST : RANCH_POST) + GATE_POST.tall;
  const upright = (geo) => (isWhite ? boardGrain(geo, { isUpright: true }) : geo);
  for (const sx of [-1, 1]) {
    const foot = ground((sx * gate) / 2, d / 2) - 0.05;
    add(parent, upright(beam(GATE_POST.wide, tall, GATE_POST.wide)), wood, [(sx * gate) / 2, foot + tall / 2, d / 2]);
    add(parent, upright(beam(GATE_POST.cap, 0.06, GATE_POST.cap)), wood, [(sx * gate) / 2, foot + tall + 0.02, d / 2]);
  }
}

function trough(parent, x, z, y = 0) {
  const b = batchOf(parent);
  const metal = zinc();
  b.local([x, y, z], 0, () => {
    b.local([0, 0.08, 0], 0, () => tub(b, metal, [1.8, 0.48, 0.7], 0.045, 0.012));
    for (const s of [-1, 1]) {
      rod(b, metal, [-0.9, 0.56, s * 0.34], [0.9, 0.56, s * 0.34], 0.026);
      b.add(beam(0.08, 0.1, 0.72), metal, [s * 0.65, 0.05, 0]);
    }
    b.add(new THREE.PlaneGeometry(1.72, 0.62).rotateX(-Math.PI / 2), plain(0x2b474c, 0.07, { envMapIntensity: 1.4 }), [0, 0.48, 0]);
  });
}

function hayBale(parent, x, z, y = 0, ry = 0) {
  add(parent, roundBale(0.62, 1.15, x), hay(), [x, y, z], [0, ry, 0]);
}

/** Panneau planté devant un enclos : l'enseigne sur ses deux poteaux. */
function fieldSign(parent, text, [x, y, z], width) {
  const g = new THREE.Group();
  const frame = planks(WOOD.dark);
  for (const s of [-1, 1]) add(g, beam(0.09, 1.65, 0.09), frame, [x + (s * width) / 2.3, y + 0.78, z - 0.06]);
  add(g, beam(width + 0.08, width / 4 + 0.08, 0.045), frame, [x, y + 1.35, z - 0.03]);
  flush(g);
  parent.add(g);
  sign(g, text, [x, y + 1.35, z], width);
}

// ---------------------------------------------------------------- abris pour animaux

/** Niche ou clapier posé par le joueur : le modèle de la ferme, avec son nom au fronton. */
function named(model, label, pos, width) {
  const g = new THREE.Group();
  g.add(model);
  sign(g, label, pos, width);
  return g;
}

function paddockModel(def, label, ground) {
  const g = new THREE.Group();
  fenceRect(g, def.w, def.d, def.gate, ground, 'white');
  trough(g, def.w / 2 - 1.6, -def.d / 2 + 1, ground(def.w / 2 - 1.6, -def.d / 2 + 1));
  flush(g);
  fieldSign(g, label, [def.gate / 2 + 1.4, ground(def.gate / 2 + 1.4, def.d / 2), def.d / 2 + 0.2], 1.5);
  return g;
}

function pastureModel(def, label, ground) {
  const g = new THREE.Group();
  fenceRect(g, def.w, def.d, def.gate, ground, 'wood');
  trough(g, -def.w / 2 + 1.6, -def.d / 2 + 1, ground(-def.w / 2 + 1.6, -def.d / 2 + 1));
  hayBale(g, def.w / 2 - 2, -def.d / 2 + 1.5, ground(def.w / 2 - 2, -def.d / 2 + 1.5));
  flush(g);
  fieldSign(g, label, [def.gate / 2 + 1.4, ground(def.gate / 2 + 1.4, def.d / 2), def.d / 2 + 0.2], 1.5);
  return g;
}

/** Abri de prairie : ouvert devant, un toit en pente sur des poteaux. */
function shelterModel(def, label) {
  const g = new THREE.Group();
  const { w, d } = def;
  const wood = planks(WOOD.dark);
  const plank = planks(WOOD.mid);
  for (const x of [-w / 2, 0, w / 2]) {
    add(g, beam(0.2, 2.8, 0.2), wood, [x, 1.4, d / 2 - 0.1]);
    add(g, beam(0.2, 2.3, 0.2), wood, [x, 1.15, -d / 2 + 0.1]);
  }
  add(g, box(w, 2.2, 0.12, 1.6), plank, [0, 1.1, -d / 2 + 0.06]);
  add(g, box(0.12, 2.2, d - 0.3, 1.6), plank, [-w / 2 + 0.06, 1.1, 0]);
  add(g, box(0.12, 2.2, d - 0.3, 1.6), plank, [w / 2 - 0.06, 1.1, 0]);
  for (let i = 0; i <= 6; i++) add(g, beam(0.08, 0.12, d + 0.7), wood, [-w / 2 + (i * w) / 6, 2.52, 0], [-0.12, 0, 0]);
  add(g, beam(w + 0.7, 0.03, d + 0.7), planks(WOOD.dark), [0, 2.6, 0], [-0.12, 0, 0]);
  add(g, beam(w + 0.8, 0.06, d + 0.8), smallRoof(0x5a5f63, 'slate', { scale: 0.8 }), [0, 2.65, 0], [-0.12, 0, 0]);
  add(g, hayPatch(w - 0.3, d - 0.2, 0.1, 1), dryHay(), [0, 0.03, 0]);
  flush(g);
  sign(g, label, [0, 2.35, d / 2 + 0.02], 1.8);
  return g;
}

/** Grange rouge avec une grande porte double, trappe de fenil et finitions blanches. */
function barnModel(def, label, scale = 1) {
  const g = new THREE.Group();
  const w = def.w * scale;
  const d = def.d * scale;
  const h = 4.2 * Math.min(1, scale + 0.15);
  foundation(g, w, d);
  const wall = facadeMaterial('siding', 0x8a4a38, { rotate: true }) ?? planks(0x8a4a38);
  add(g, box(w, h, d, 1.6), wall, [0, h / 2, 0]);
  const rh = 2.8 * scale + 0.4;
  roof(g, w, d, rh, h, smallRoof(0x5a5f63, 'slate', { scale: 1 }), wall, 0.4);
  const white = painted();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, beam(0.2, h, 0.2), white, [sx * (w / 2 + 0.01), h / 2, sz * (d / 2 + 0.01)]);
  const doorW = Math.min(4, w * 0.35);
  add(g, beam(doorW, 3, 0.1), planks(0x5f3a2c), [0, 1.5, d / 2 + 0.04]);
  add(g, beam(doorW + 0.2, 0.14, 0.14), white, [0, 3.05, d / 2 + 0.07]);
  for (const s of [-1, 1]) {
    add(g, beam(0.12, 3.1, 0.14), white, [s * (doorW / 2 + 0.05), 1.55, d / 2 + 0.07]);
    add(g, beam(0.1, 3.4, 0.12), white, [s * doorW / 4, 1.5, d / 2 + 0.09], [0, 0, s * 0.72]);
  }
  add(g, beam(0.08, 3.0, 0.14), white, [0, 1.5, d / 2 + 0.09]);
  // Trappe du fenil dans le pignon avant.
  add(g, beam(1.2, 1, 0.1), white, [0, h + 0.9 * scale, d / 2 + 0.2]);
  add(g, beam(1.0, 0.8, 0.1), mat(0x2a1a14, 0.9), [0, h + 0.9 * scale, d / 2 + 0.22]);
  hayBale(g, -w / 2 + 0.9, d / 2 + 1);
  flush(g);
  sign(g, label, [0, h - 0.5, d / 2 + 0.06], Math.min(3, w * 0.3), '#4a2c22');
  return g;
}

/** Nouvelle écurie : quatre box avec portes de box. */
function stableModel(def, label) {
  const g = new THREE.Group();
  const { w, d } = def;
  const h = 3.3;
  foundation(g, w, d);
  const wall = facadeMaterial('siding', 0x9a7a58, { rotate: true }) ?? planks(0x9a7a58);
  add(g, box(w, h, d, 1.6), wall, [0, h / 2, 0]);
  roof(g, w, d, 1.8, h, smallRoof(0x5a5f63, 'slate', { scale: 1 }), wall, 1);
  const doorMat = planks(0x3c5a4b);
  const trim = painted();
  const dark = plain(0x1d2420, 1);
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 2 + i * 4;
    add(g, beam(1.6, 1.3, 0.1), doorMat, [x, 0.65, d / 2 + 0.05]);
    add(g, beam(1.6, 0.9, 0.06), dark, [x, 1.8, d / 2 + 0.02]);
    add(g, beam(1.7, 0.08, 0.14), trim, [x, 1.32, d / 2 + 0.06]);
    add(g, beam(1.7, 0.08, 0.14), trim, [x, 2.28, d / 2 + 0.06]);
    for (const s of [-1, 1]) add(g, beam(0.08, 2.3, 0.14), trim, [x + s * 0.82, 1.15, d / 2 + 0.06]);
    add(g, beam(0.08, 1.3, 0.14), trim, [x, 0.65, d / 2 + 0.07], [0, 0, 0.9]);
  }
  flush(g);
  sign(g, label, [0, 2.75, d / 2 + 0.06], 3, '#2f4a3c');
  return g;
}

/** Carrière : sable, lettres de dressage et deux obstacles. */
function arenaModel(def, label, ground) {
  const g = new THREE.Group();
  const { w, d } = def;
  fenceRect(g, w, d, def.gate, ground, 'white');
  // (sable au ras du terrain, maille fine et décalage de profondeur, comme le paddock : buildings.js)
  const sand = new THREE.Mesh(sandGeometry(w - 0.3, d - 0.3, ground), sandMaterial(0xb09a75, { w: w - 0.3, d: d - 0.3, raked: 0.6 }));
  sand.receiveShadow = true;
  g.add(sand);
  const red = painted(PAINT.oxblood);
  const white = painted();
  for (const z of [-d / 4, d / 6]) {
    const y = ground(0, z);
    add(g, beam(0.15, 1.3, 0.15), white, [-1.6, y + 0.65, z]);
    add(g, beam(0.15, 1.3, 0.15), white, [1.6, y + 0.65, z]);
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), red, [0, y + 0.85, z], [0, 0, Math.PI / 2]);
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), white, [0, y + 0.45, z], [0, 0, Math.PI / 2]);
  }
  flush(g);
  // Lettres de dressage
  const letters = [['A', 0, d / 2 - 0.6], ['C', 0, -d / 2 + 0.6], ['E', -w / 2 + 0.6, 0], ['B', w / 2 - 0.6, 0]];
  for (const [txt, x, z] of letters) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshStandardMaterial({ map: signTexture(txt, '#e6e0d3', '#1b211e'), roughness: 0.7, side: THREE.DoubleSide }));
    m.position.set(x, ground(x, z) + 0.7, z);
    m.lookAt(new THREE.Vector3(0, m.position.y, 0));
    g.add(m);
  }
  fieldSign(g, label, [def.gate / 2 + 1.5, ground(def.gate / 2 + 1.5, d / 2), d / 2 + 0.2], 1.6);
  return g;
}

/** Ranch : grande clôture rustique, arche d'entrée, grange au fond, abri et abreuvoir. */
function ranchModel(def, label, ground) {
  const g = new THREE.Group();
  const { w, d } = def;
  fenceRect(g, w, d, def.gate, ground, 'ranch');
  const wood = planks(WOOD.dark);
  // Arche d'entrée avec le panneau du ranch
  const gy = ground(0, d / 2);
  for (const s of [-1, 1]) add(g, beam(0.3, 4, 0.3), wood, [s * (def.gate / 2 + 0.2), gy + 2, d / 2]);
  add(g, beam(def.gate + 1.2, 0.3, 0.3), wood, [0, gy + 3.9, d / 2]);
  // (places par rapport aux bords : le ranch peut être agrandi)
  trough(g, w / 2 - 6, 2, ground(w / 2 - 6, 2));
  hayBale(g, -2, -4, ground(-2, -4), 0.5);
  hayBale(g, w / 2 - 2, 6, ground(w / 2 - 2, 6), 1.2);
  flush(g);
  const s1 = sign(g, label, [0, gy + 3.25, d / 2 + 0.17], 3.4, '#5a3a22');
  const s2 = s1.clone();
  s2.rotation.y = Math.PI;
  s2.position.z = d / 2 - 0.17;
  g.add(s2);
  // Grange au fond à gauche, abri au fond à droite
  const barn = barnModel(STRUCTURES.barn, label, 0.85);
  const rb = ranchBarn(w, d);
  barn.position.set(rb.x, ground(rb.x, rb.z), rb.z);
  g.add(barn);
  const shelter = shelterModel(STRUCTURES.shelter, label);
  shelter.position.set(w / 2 - 6, ground(w / 2 - 6, -d / 2 + 2.6), -d / 2 + 2.6);
  g.add(shelter);
  return g;
}

/** Position locale de la grange du ranch (pour sa collision), dans le coin du fond à gauche. */
export function ranchBarn(w = STRUCTURES.ranch.w, d = STRUCTURES.ranch.d) {
  return { x: -w / 2 + 7, z: -d / 2 + 5, hw: (12 * 0.85) / 2 + 0.2, hd: (8 * 0.85) / 2 + 0.2 };
}
export const RANCH_BARN = ranchBarn();

// ---------------------------------------------------------------- décorations

/** Massif fleuri dans son cadre de planches. */
function flowerBed() {
  const g = new THREE.Group();
  const b = batchOf(g);
  const frame = wood(WOOD.grey);
  for (const s of [-1, 1]) {
    b.add(beam(2, 0.24, 0.07), frame, [0, 0.12, s * 0.47]);
    b.add(beam(0.07, 0.24, 0.9), frame, [s * 0.97, 0.12, 0]);
  }
  b.add(hayPatch(1.95, 0.95, 0.12, 3), mat(0x4b3a2b, 1), [0, 0.14, 0]);
  const put = yardKit(b);
  const leaf = plain(0x4c7038, 0.85);
  leaf.userData.plant = 'leaf';
  for (let i = 0; i < 10; i++) {
    const at = [-0.76 + (i % 5) * 0.38, 0.2, i < 5 ? -0.22 : 0.2];
    if (!put) b.add(new THREE.IcosahedronGeometry(0.16, 1), leaf, at);
    else if (i % 4 === 1) put('fern', at, i * 1.3, 0.8);
    else put('gazania', at, i * 2.1, 2);
  }
  return flush(g);
}

function tree() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.16, 0.26, 2.4, 8), mat(0x5b3f2b, 0.95), [0, 1.2, 0]);
  const leaf = mat(0x4f8a32, 0.9);
  for (const [x, y, z, r] of [[0, 3, 0, 1.3], [0.7, 2.6, 0.3, 0.9], [-0.6, 2.7, -0.3, 0.9], [0.1, 3.7, -0.2, 0.8]]) {
    add(g, new THREE.IcosahedronGeometry(r, 1), leaf, [x, y, z]);
  }
  return flush(g);
}

function bench() {
  const g = new THREE.Group();
  const put = yardKit(batchOf(g));
  if (put) put('bench', [0, 0, 0], 0, [0.8, 1, 0.9]);
  else {
    const seat = wood(WOOD.light);
    add(g, beam(1.8, 0.08, 0.45), seat, [0, 0.45, 0]);
    add(g, beam(1.8, 0.4, 0.06), seat, [0, 0.75, -0.2], [-0.15, 0, 0]);
    for (const x of [-0.8, 0.8]) add(g, beam(0.08, 0.45, 0.45), iron(), [x, 0.22, 0]);
  }
  return flush(g);
}

function fenceSegment(ground) {
  const g = new THREE.Group();
  const wood = veilFence(planks(0x7f6c55));
  for (const x of [-2, 0, 2]) add(g, beam(0.14, 1.2, 0.14), wood, [x, ground(x, 0) + 0.55, 0]);
  for (const y of [0.45, 0.95]) {
    for (const [a, b] of [[-2, 0], [0, 2]]) {
      const ya = ground(a, 0);
      const yb = ground(b, 0);
      add(g, beam(2, 0.1, 0.06), wood, [(a + b) / 2, (ya + yb) / 2 + y, 0], [0, 0, Math.atan2(yb - ya, 2)]);
    }
  }
  return flush(g);
}

// ---------------------------------------------------------------- point d'entrée

/**
 * Construit le modèle d'une structure. label : nom affiché sur le panneau.
 * size : { w, d } d'un enclos agrandi (vue construction), sinon la taille du catalogue.
 */
export function buildStructureModel(type, label = '', ground = FLAT, size = null) {
  const def = size ? { ...STRUCTURES[type], w: size.w, d: size.d } : STRUCTURES[type];
  switch (type) {
    case 'kennel': return named(kennelModel(), label, [0, 1.18, 0.81], 0.62);
    case 'hutch': return named(hutchModel(), label, [0, 1.17, 0.62], 0.56);
    case 'paddockSmall':
    case 'paddockLarge': return paddockModel(def, label, ground);
    case 'pasture': return pastureModel(def, label, ground);
    case 'shelter': return shelterModel(def, label);
    case 'barn': return barnModel(def, label);
    case 'arena': return arenaModel(def, label, ground);
    case 'newStable': return stableModel(def, label);
    case 'salon': return salonModel(def, label);
    case 'coop': return coopModel(def, label, ground);
    case 'ranch': return ranchModel(def, label, ground);
    case 'flowerBed': return flowerBed();
    case 'tree': return tree();
    case 'bench': return bench();
    case 'fence': return fenceSegment(ground);
    default: return LEVEL_DECOR_MODELS[type]?.() ?? new THREE.Group(); // (décorations des niveaux 12 à 23)
  }
}
