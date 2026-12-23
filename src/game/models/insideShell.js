// L'intérieur d'un bâtiment vu en coupe, quand le joueur est dedans (src/game/insideView.js) : de vrais murs jusqu'au
// plafond, avec lambris, enduit, corniche, solives, fenêtres pleines de jour, appliques et cadres ; au sol, le jour des
// fenêtres, l'ombre des meubles et celle des coins ; tout autour, le noir. Quatre côtés séparés : insideView.js cache
// ceux qui sont entre la caméra et la pièce. Construit à la première entrée. Repère du bâtiment : la porte vers +Z.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { add, indoorMaterial, mat } from './interiorKit.js';
import { fadeTexture, wearTexture } from './insideFabrics.js';
import { surfaceMaterial } from './furnitureKit.js';
import {
  PICTURES, blotTexture, edgeTexture, glowTexture, outdoorTexture, panelTexture, pictureTexture, shaftTexture, sunPatchTexture,
} from './insideTextures.js';
import { bakeMeshes } from './tackModels.js';

const PANEL_H = 1.05; // hauteur du lambris (m)
const PANEL_TILE = 1.1; // largeur d'une répétition du lambris (m)
const JOIST_STEP = 1.05;
const WINDOW = { w: 0.95, h: 1.0, y: 1.95 };
const BACKDROP = 0x1e1a17;
const DUST = 14; // grains par fenêtre
const UP = new THREE.Vector3(0, 1, 0);
const ATTIC = 2.6; // (m) le mur continue au-dessus des solives, dans l'ombre du toit
const APRON = 3.6; // (m) le sol continue du côté ouvert, et se perd dans le noir
const CREASE = 1.1; // (m) l'ombre au pied d'un mur
const WEAR_TILE = 6.4; // (m) l'usure du parquet : une image
const OUT = 0.35; // (m) le jour, derrière une porte ouverte
/** Les côtés : place du mur, et de combien il tourne pour que +z regarde la pièce. */
const SIDES = {
  back: { rot: 0, len: (o) => o.w, at: (o) => [0, 0, -o.d / 2 + o.inset], along: (x) => x },
  front: { rot: Math.PI, len: (o) => o.w, at: (o) => [0, 0, o.d / 2 - o.inset], along: (x) => -x },
  left: { rot: Math.PI / 2, len: (o) => o.d, at: (o) => [-o.w / 2 + o.inset, 0, 0], along: (x, z) => -z },
  right: { rot: -Math.PI / 2, len: (o) => o.d, at: (o) => [o.w / 2 - o.inset, 0, 0], along: (x, z) => z },
};

const decal = (map, extra) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, ...extra });
const additive = (map, color) => decal(map, { color, blending: THREE.AdditiveBlending });

/** Les matières d'un intérieur (une par rôle : chaque côté se dessine en peu d'appels). */
function shellMaterials(o) {
  const wood = o.wood ?? 0x7a5636;
  return {
    wall: (o.planks ? indoorMaterial('planks', o.paint, { rotate: true, relief: 0.8, roughness: 0.85 }) : indoorMaterial('plaster', o.paint, { relief: 0.35, roughness: 0.95 })) ?? mat(o.paint, 0.95),
    panel: new THREE.MeshStandardMaterial({ map: panelTexture(), color: o.panel ?? 0xffffff, roughness: 0.62 }),
    wood: indoorMaterial('planks', wood, { relief: 0.7, roughness: 0.75 }) ?? mat(wood, 0.75),
    trim: mat(o.trim ?? 0xf1eadc, 0.55),
    outdoor: new THREE.MeshBasicMaterial({ map: outdoorTexture(), fog: false }),
    ceiling: mat(0xf6eedd, 0.95, { emissive: 0xf6eedd, emissiveIntensity: 0.22 }), // (la lumière du sol y remonte)
    edge: decal(edgeTexture(), { color: 0x120c08, opacity: 0.5 }),
    wear: decal(wearTexture()),
    fade: decal(fadeTexture(), { color: BACKDROP }),
    corner: decal(fadeTexture(), { color: 0x120c08, opacity: 0.42 }),
    dusk: decal(null, { color: BACKDROP, vertexColors: true }),
    blot: decal(blotTexture(), { color: 0x0e0906, opacity: 0.62 }),
    sun: additive(sunPatchTexture(), 0xffe2b4),
    shaft: additive(shaftTexture(), 0xffe2b4),
    glow: additive(glowTexture(), 0xffa468),
    dust: new THREE.PointsMaterial({ map: glowTexture(), color: 0xffe8c4, size: 0.026, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    lamp: mat(0xfff0d0, 0.4, { emissive: 0xffc67a, emissiveIntensity: 1.2 }),
    brass: mat(0xa8823e, 0.4, { metalness: 0.7 }),
    picture: new THREE.MeshStandardMaterial({ map: pictureTexture(), roughness: 0.8 }),
  };
}

/** Rectangle plein de la face d'un mur (u de a à b, y de y0 à y1), avec des UV en mètres si tile est donné. */
function face(g, m, [a, b, y0, y1], z, tile = null) {
  if (b - a < 0.02 || y1 - y0 < 0.02) return null;
  const geo = new THREE.PlaneGeometry(b - a, y1 - y0);
  if (tile) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) ? b : a) / tile, uv.getY(i));
  }
  return add(g, geo, m, [(a + b) / 2, (y0 + y1) / 2, z], null, false);
}

/** Fenêtre vue de dedans : le jour dans son ébrasement, encadrement, petits bois, tablette, rideaux. */
function innerWindow(g, M, u, o) {
  const { w, h, y } = { ...WINDOW, y: o.windowY ?? WINDOW.y };
  face(g, M.outdoor, [u - w / 2, u + w / 2, y - h / 2, y + h / 2], 0.012);
  const bar = (bw, bh, x, by, depth = 0.07) => add(g, new THREE.BoxGeometry(bw, bh, depth), M.trim, [u + x, by, depth / 2], null, false);
  for (const s of [-1, 1]) {
    bar(0.09, h + 0.18, s * (w / 2 + 0.045), y);
    bar(w, 0.09, 0, y + s * (h / 2 + 0.045));
  }
  bar(0.045, h, 0, y, 0.04);
  bar(w, 0.045, 0, y + h * 0.12, 0.04);
  bar(w + 0.34, 0.05, 0, y - h / 2 - 0.11, 0.2);
  if (!o.curtains) return;
  add(g, new THREE.CylinderGeometry(0.014, 0.014, w + 0.9, 8), M.brass, [u, y + h / 2 + 0.2, 0.12], [0, 0, Math.PI / 2], false);
  for (const s of [-1, 1]) {
    // (un rideau froncé : une bande ondulée)
    const geo = new THREE.PlaneGeometry(0.34, h + 0.5, 14, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.34) * Math.PI * 7) * 0.035);
    geo.computeVertexNormals();
    add(g, geo, M.curtain, [u + s * (w / 2 + 0.2), y - 0.05, 0.12], null, false);
  }
}

/** Le jour d'une fenêtre dans la pièce : une tache au sol, et le rai qui y descend. */
function daylight(g, M, u, o) {
  const w = WINDOW.w;
  const y = o.windowY ?? WINDOW.y;
  const [near, far, lean] = [0.5, 2.5, 0.55];
  const quad = (pts, m) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    geo.setIndex([0, 3, 2, 0, 2, 1]);
    geo.computeVertexNormals();
    add(g, geo, m, [0, 0, 0], null, false);
  };
  const f = o.floorY + 0.018;
  quad([[u - w / 2 + near * lean, f, near], [u + w / 2 + near * lean, f, near], [u + w / 2 + far * lean, f, far], [u - w / 2 + far * lean, f, far]], M.sun);
  if (o.shafts === false) return;
  const top = y + WINDOW.h / 2;
  quad([[u - w / 2, top, 0.05], [u + w / 2, top, 0.05], [u + w / 2 + far * lean, f, far], [u - w / 2 + far * lean, f, far]], M.shaft);
}

/** Applique : une coupelle de laiton, l'ampoule et son halo chaud sur le mur. */
function sconce(g, M, [u, y], { L, top }) {
  add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), M.brass, [u, y - 0.1, 0.02], [Math.PI / 2, 0, 0], false);
  add(g, new THREE.CylinderGeometry(0.07, 0.03, 0.05, 12), M.brass, [u, y - 0.07, 0.1], null, false);
  add(g, new THREE.CylinderGeometry(0.1, 0.075, 0.17, 14), M.lamp, [u, y + 0.03, 0.1], null, false);
  // (le halo s'arrête aux bords du mur)
  const r = 1.35;
  const [x0, x1] = [Math.max(-r, -L / 2 - u), Math.min(r, L / 2 - u)];
  const [y0, y1] = [-r, Math.min(r, top - y)];
  const halo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  const uv = halo.attributes.uv;
  const crop = (v, from, to) => (from + v * (to - from) + r) / (r * 2);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, crop(uv.getX(i), x0, x1), crop(uv.getY(i), y0, y1));
  add(g, halo, M.glow, [u + (x0 + x1) / 2, y + (y0 + y1) / 2, 0.05], null, false);
}

/** Cadre accroché : une image de PICTURES dans un cadre de bois. */
function framed(g, M, { u, y, size = 0.5, kind }) {
  const [cx, cy] = PICTURES[kind];
  add(g, new THREE.BoxGeometry(size + 0.08, size + 0.08, 0.035), M.wood, [u, y, 0.02], null, false);
  const geo = new THREE.PlaneGeometry(size, size);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / 4, 1 - (cy + 1 - uv.getY(i)) / 2);
  add(g, geo, M.picture, [u, y, 0.042], null, false);
}

/** Les pans d'un mur de part et d'autre de sa porte (ou le mur entier). */
function wallRuns(L, door) {
  if (!door) return [[-L / 2, L / 2]];
  return [[-L / 2, door.at - door.w / 2], [door.at + door.w / 2, L / 2]];
}

/** Un côté entier : enduit, lambris, plinthe, corniche, solives, fenêtres, décor. */
function wallSide(o, M, name) {
  const def = SIDES[name];
  const L = def.len(o) - o.inset * 2;
  const g = new THREE.Group();
  g.position.set(...def.at(o));
  g.rotation.y = def.rot;
  const door = name === 'front' ? { at: 0, w: o.doorW, h: o.doorH ?? 2.2 } : null;
  const [f, top] = [o.floorY, o.h];
  for (const [a, b] of wallRuns(L, door)) {
    face(g, M.wall, [a, b, f, top], 0);
    if (o.panel !== null) {
      face(g, M.panel, [a, b, f, f + PANEL_H], 0.03, PANEL_TILE);
      add(g, new THREE.BoxGeometry(b - a, 0.055, 0.075), M.wood, [(a + b) / 2, f + PANEL_H, 0.035], null, false);
    }
    add(g, new THREE.BoxGeometry(b - a, 0.13, 0.05), o.panel === null ? M.wood : M.trim, [(a + b) / 2, f + 0.065, 0.035], null, false);
  }
  if (door) {
    face(g, M.wall, [-door.w / 2, door.w / 2, door.h, top], 0);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.11, door.h, 0.09), M.trim, [s * (door.w / 2 + 0.05), door.h / 2, 0.04], null, false);
    add(g, new THREE.BoxGeometry(door.w + 0.32, 0.13, 0.1), M.trim, [0, door.h + 0.06, 0.045], null, false);
    face(g, M.outdoor, [-door.w / 2 - 0.3, door.w / 2 + 0.3, 0, door.h + 0.1], -OUT);
  }
  face(g, M.edge, [-L / 2, L / 2, f, top], 0.034);
  // (le creux au pied du mur : une bande au sol, plus sombre contre lui)
  add(g, new THREE.PlaneGeometry(L, CREASE), M.corner, [0, f + 0.012, CREASE / 2], [-Math.PI / 2, 0, 0], false);
  face(g, M.wall, [-L / 2, L / 2, top, top + ATTIC], 0);
  face(g, M.fade, [-L / 2, L / 2, top - 0.25, top + ATTIC], 0.036);
  // Sablière et solives : le plafond commence là.
  add(g, new THREE.BoxGeometry(L + 0.12, 0.2, 0.2), M.wood, [0, top - 0.02, 0.06]);
  const n = Math.round(L / JOIST_STEP);
  for (let k = 0; k <= n; k++) add(g, new THREE.BoxGeometry(0.13, 0.17, 0.62), M.wood, [-L / 2 + 0.08 + (k * (L - 0.16)) / n, top - 0.03, 0.31]);
  for (const [x, z] of o.windows[name] ?? []) {
    const u = def.along(x, z);
    innerWindow(g, M, u, o);
    daylight(g, M, u, o);
  }
  for (const [x, z, y] of o.sconces?.[name] ?? []) sconce(g, M, [def.along(x, z), y ?? 2.15], { L, top });
  for (const p of o.pictures?.[name] ?? []) framed(g, M, { ...p, u: def.along(p.x ?? 0, p.z ?? 0) });
  o.dress?.(g, M, name, (x, z) => def.along(x, z));
  bakeMeshes(g);
  if (o.mounts?.[name]) g.add(o.mounts[name]());
  return g;
}

/** Au sol : l'usure, l'ombre des meubles ; et le chaperon des cloisons basses. */
function groundWork(o, M) {
  const g = new THREE.Group();
  const flat = (m, x, z, w, d, y) => add(g, new THREE.PlaneGeometry(w, d), m, [x, o.floorY + y, z], [-Math.PI / 2, 0, 0], false);
  for (const r of o.furniture ?? []) flat(M.blot, r.lx, r.lz, r.hx * 2 + 0.5, r.hz * 2 + 0.5, 0.015);
  wear(g, M, o);
  for (const c of o.caps ?? []) {
    const len = c.b - c.a;
    const size = c.axis === 'x' ? [len, 0.07, 0.24] : [0.24, 0.07, len];
    add(g, new THREE.BoxGeometry(...size), M.wood, c.axis === 'x' ? [(c.a + c.b) / 2, c.y, c.fixed] : [c.fixed, c.y, (c.a + c.b) / 2], null, false);
  }
  bakeMeshes(g);
  return g;
}

/** Usure du parquet : des lames plus sombres par endroits, pour casser la répétition de la photo. */
function wear(g, M, o) {
  for (const f of o.floors ?? []) {
    if (f.name !== 'parquet') continue;
    const [w, d] = [f.x1 - f.x0, f.z1 - f.z0];
    const m = add(g, new THREE.PlaneGeometry(w, d), M.wear, [(f.x0 + f.x1) / 2, o.floorY + 0.006, (f.z0 + f.z1) / 2], [-Math.PI / 2, 0, 0], false);
    const uv = m.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / WEAR_TILE, (uv.getY(i) * d) / WEAR_TILE);
  }
}

/** Le noir gagne en s'éloignant du bord (y : de la pièce vers le dehors) et au-delà de ses deux bouts (half). */
function dusk(geo, half) {
  const p = geo.attributes.position;
  const c = new Float32Array(p.count * 4).fill(1);
  const ease = (v) => Math.min(1, Math.max(0, v)) ** 0.75;
  for (let i = 0; i < p.count; i++) {
    const out = 0.5 - p.getY(i) / APRON;
    const beside = (Math.abs(p.getX(i)) - half) / APRON;
    c[i * 4 + 3] = 1 - (1 - ease(out * 1.05)) * (1 - ease(beside * 1.3));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
}

/** Le mur d'à côté qui continue lui aussi, au bout s (-1, +1) de ce côté ouvert. */
function sideRun(parent, M, o, { name, s, edge, half }) {
  const run = new THREE.Group();
  const turn = SIDES[name].rot;
  const at = new THREE.Vector3(s * half, 0, -edge - APRON / 2).applyAxisAngle(UP, turn); // (repère du côté : +z vers la pièce)
  run.position.copy(at);
  run.rotation.y = turn - (s * Math.PI) / 2;
  const span = [-APRON / 2, APRON / 2];
  const [f, top] = [o.floorY, o.h];
  face(run, M.wall, [...span, f, top + ATTIC], 0);
  if (o.panel !== null) face(run, M.panel, [...span, f, f + PANEL_H], 0.03, PANEL_TILE);
  add(run, new THREE.BoxGeometry(APRON, 0.055, 0.075), M.wood, [0, f + PANEL_H, 0.035], null, false);
  add(run, new THREE.BoxGeometry(APRON, 0.13, 0.05), M.trim, [0, f + 0.065, 0.035], null, false);
  bakeMeshes(run);
  const veil = face(run, M.dusk, [...span, f, top + ATTIC], 0.08);
  const p = veil.geometry.attributes.position;
  const c = new Float32Array(p.count * 4).fill(1);
  for (let i = 0; i < p.count; i++) c[i * 4 + 3] = p.getX(i) * s > 0 ? 0 : 1;
  veil.geometry.setAttribute('color', new THREE.BufferAttribute(c, 4));
  parent.add(run);
}

/** Le sol qui continue au-delà d'un côté ouvert et se perd dans le noir (à la place d'un bord net sur le vide). */
function apron(o, M, name) {
  const g = new THREE.Group();
  const along = name === 'front' || name === 'back';
  const sign = name === 'front' || name === 'right' ? 1 : -1;
  const edge = (along ? o.d : o.w) / 2 - o.inset - 0.04; // (à cheval sur le sol de la pièce : pas de fente)
  const half = (along ? o.w : o.d) / 2 - o.inset;
  const slab = (material, a, b, y, cuts = [1, 1]) => {
    const m = add(g, new THREE.PlaneGeometry(b - a, APRON, ...cuts), material, [0, 0, 0], null, false);
    const mid = (a + b) / 2;
    m.position.set(along ? mid : sign * (edge + APRON / 2), y, along ? sign * (edge + APRON / 2) : mid);
    m.rotation.set(-Math.PI / 2, 0, { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 }[name]);
    return m;
  };
  for (const f of o.floors) {
    const reaches = sign * (along ? f[sign > 0 ? 'z1' : 'z0'] : f[sign > 0 ? 'x1' : 'x0']) > edge - 0.3;
    if (!reaches) continue;
    const span = along ? [f.x0, f.x1] : [f.z0, f.z1];
    const [a, b] = span.map((v) => (Math.abs(v) > half - 0.3 ? v + Math.sign(v) * APRON : v)); // (et jusque dans les coins)
    const isTurned = !along; // (les lames gardent leur sens)
    const m = surfaceMaterial(f.name, (b - a) / f.tile, APRON / f.tile, { tint: f.tint, turn: isTurned });
    slab(m, a, b, o.floorY - 0.004);
  }
  if (gfx.quality === 'high') for (const s of [-1, 1]) sideRun(g, M, o, { name, s, edge, half });
  const veil = slab(M.dusk, -half - APRON, half + APRON, o.floorY + 0.02, [24, 8]);
  dusk(veil.geometry, half);
  return g;
}

/** Le plafond et ses solives, d'un mur à l'autre : pour la vue à la première personne seulement. */
function ceiling(o, M) {
  const g = new THREE.Group();
  add(g, new THREE.PlaneGeometry(o.w, o.d), o.planks ? M.wall : M.ceiling, [0, o.h, 0], [Math.PI / 2, 0, 0], false);
  const n = Math.round(o.w / JOIST_STEP);
  for (let k = 0; k <= n; k++) add(g, new THREE.BoxGeometry(0.13, 0.17, o.d - o.inset * 2), M.wood, [-o.w / 2 + o.inset + 0.08 + (k * (o.w - o.inset * 2 - 0.16)) / n, o.h - 0.03, 0]);
  bakeMeshes(g);
  g.visible = false;
  return g;
}

/** Poussière qui flotte dans le jour des fenêtres (insideView.js la fait dériver). */
function dust(o, M) {
  const spots = Object.entries(o.windows).flatMap(([name, list]) => list.map(([x, z]) => ({ def: SIDES[name], u: SIDES[name].along(x, z) })));
  const at = [];
  const p = new THREE.Vector3();
  spots.forEach(({ def, u }, i) => {
    for (let k = 0; k < DUST; k++) {
      const far = ((k * 0.37 + i * 0.21) % 1) * 2.2 + 0.2;
      p.set(u + far * 0.5 + (((k * 0.71) % 1) - 0.5) * 0.9, o.floorY + 0.3 + ((k * 0.53 + i * 0.4) % 1) * (2.1 - far * 0.5), far);
      p.applyAxisAngle(UP, def.rot).add(new THREE.Vector3(...def.at(o)));
      at.push(p.x, p.y, p.z);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return new THREE.Points(geo, M.dust);
}

/** Le noir autour de la pièce : une grande bulle, un peu plus claire vers le haut. */
function backdrop(o) {
  const geo = new THREE.SphereGeometry(Math.hypot(o.w, o.d) / 2 + 22, 24, 12);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: BACKDROP, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -20;
  return m;
}

/**
 * Construit l'intérieur. o : { w, d, h (haut des murs), inset (du bord du bâtiment à la face intérieure du mur), floorY,
 * paint, panel (teinte du lambris ; null : pas de lambris), planks (murs en planches), wood, trim, doorW, doorH,
 * windows: { back|front|left|right: [[x, z]] }, windowY, curtains (couleur), sconces: { côté: [[x, z, y]] },
 * pictures: { côté: [{ x|z, y, size, kind }] }, furniture: [{ lx, lz, hx, hz }],
 * caps: [{ axis, fixed, a, b, y }] (chaperon des cloisons), dress(g, M, côté, along) }.
 * floors: les sols de la pièce (roomShell.js), mounts: { côté: () => objet accroché au mur, dans son repère }.
 * Renvoie { group, sides et aprons: { back, front, left, right }, M, motes (la poussière), ceiling }.
 */
export function insideShell(options) {
  const o = { inset: 0.1, floorY: 0.14, windows: {}, ...options };
  const M = shellMaterials(o);
  if (o.curtains) M.curtain = mat(o.curtains, 0.95, { side: THREE.DoubleSide });
  const group = new THREE.Group();
  const sides = {};
  for (const name of Object.keys(SIDES)) {
    sides[name] = wallSide(o, M, name);
    group.add(sides[name]);
  }
  const aprons = {};
  for (const name of o.floors ? Object.keys(SIDES) : []) {
    aprons[name] = apron(o, M, name);
    group.add(aprons[name]);
  }
  const motes = dust(o, M);
  const top = ceiling(o, M);
  group.add(groundWork(o, M), backdrop(o), motes, top);
  // (un décor : il ne porte pas d'ombre, et le doigt passe au travers, vers le sol et les meubles)
  group.traverse((m) => {
    m.castShadow = false;
    m.raycast = () => {};
  });
  return { group, sides, aprons, M, motes, ceiling: top };
}
