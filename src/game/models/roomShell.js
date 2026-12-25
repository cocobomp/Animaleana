// Coquille d'un petit bâtiment où l'on entre (animalerie, refuge, vétérinaire, maison des animaux) : façade comme les
// anciens bâtiments fermés (enduit, soubassement en pierre, fenêtres, porte, enseigne, toit à deux pans), murs coupés
// à hauteur d'appui (le haut et le toit disparaissent quand on est dedans), doublage intérieur (lambris en bas,
// peinture au-dessus), sols photographiés et cloisons. Repère local : la porte d'entrée regarde vers +Z.

import * as THREE from 'three';

import { signTexture } from '../textures.js';
import { deepWindow, windowOpening } from './deepWindow.js';
import { doorCanopy, facadeKit } from './exteriorKit.js';
import { finishBuilding } from './finishBuilding.js';
import { surfaceMaterial } from './furnitureKit.js';
import { add, gables, mat, WallKit } from './interiorKit.js';
import { panelTexture } from './insideTextures.js';
import { oldRoof } from './oldRoof.js';
import { bakeMeshes } from './tackModels.js';

const CUT = 1.3;
const LAMBRIS_H = 0.95;
const LINING = 0.03;
const DOOR_H = 2.2;
const CANOPY_Y = DOOR_H + 0.3;
const OVERHANG = 0.5;
const WINDOW = { y: 1.95, w: 0.9, h: 0.95 };
const FLOOR_Y = 0.14;
const PORCH_LAMP = { side: 0.45, y: 2.0, out: 0.2 }; // la lanterne : à côté de la porte, devant le mur (m)

/**
 * Doublage d'un mur, vu de dedans : lambris en bas, peinture jusqu'à la coupe (au-dessus, on ne le voit jamais : de
 * dehors, le mur le cache ; dedans, le haut des murs est caché). Dans s.inner, dessiné seulement près du bâtiment.
 * s : { inner, thick (épaisseur du mur), lambris, paint, rail } ; inward : +1 / -1, côté du mur où l'on pose.
 */
export function wallLining(s, axis, fixed, a, b, inward, gaps = []) {
  const runs = [];
  let cur = a;
  for (const [c, w] of [...gaps].sort((g1, g2) => g1[0] - g2[0])) {
    runs.push([cur, c - w / 2]);
    cur = c + w / 2;
  }
  runs.push([cur, b]);
  const at = fixed + inward * (s.thick / 2 + LINING / 2 + 0.002);
  for (const [r0, r1] of runs) {
    const len = r1 - r0;
    if (len < 0.05) continue;
    const mid = (r0 + r1) / 2;
    const box = (hh, y, m, parent) => {
      const geo = axis === 'x' ? new THREE.BoxGeometry(len, hh, LINING) : new THREE.BoxGeometry(LINING, hh, len);
      add(parent, geo, m, axis === 'x' ? [mid, y, at] : [at, y, mid], null, false);
    };
    box(LAMBRIS_H, LAMBRIS_H / 2 + 0.12, s.lambris, s.inner);
    box(CUT - LAMBRIS_H - 0.12, (CUT + LAMBRIS_H + 0.12) / 2, s.paint, s.inner);
    // (cimaise : la baguette en bois qui coiffe le lambris)
    const rail = axis === 'x' ? new THREE.BoxGeometry(len, 0.05, 0.04) : new THREE.BoxGeometry(0.04, 0.05, len);
    add(s.inner, rail, s.rail, axis === 'x' ? [mid, LAMBRIS_H + 0.12, at + inward * 0.015] : [at + inward * 0.015, LAMBRIS_H + 0.12, mid], null, false);
  }
}

/** Lambris peint, lames verticales : largeur d'une répétition 1,1 m (sur la longueur len d'un mur). */
export const panelMaterial = (tint = 0xffffff, len = 8) => {
  const map = panelTexture().clone();
  map.userData = {};
  map.repeat.set(len / 1.1, 1);
  return new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.62 });
};

/** Les fenêtres de la façade, rangées par côté (insideShell.js). */
export function windowsBySide(windows, d) {
  const out = { back: [], front: [], left: [], right: [] };
  const sideOf = (x, z, alongX) => {
    if (alongX) return z < -d / 4 ? 'back' : 'front';
    return x < 0 ? 'left' : 'right';
  };
  for (const [x, z, alongX] of windows) out[sideOf(x, z, alongX)].push([x, z]);
  return out;
}

/** Le chaperon de bois de chaque pan de cloison (les portes restent libres). */
export function partitionCaps(partitions = []) {
  return partitions.flatMap(({ axis, fixed, a, b, gaps }) => {
    const caps = [];
    let cur = a;
    for (const [c, w] of [...gaps].sort((g1, g2) => g1[0] - g2[0])) {
      caps.push({ axis, fixed, a: cur, b: c - w / 2, y: CUT });
      cur = c + w / 2;
    }
    caps.push({ axis, fixed, a: cur, b, y: CUT });
    return caps;
  });
}

// L'enseigne : sa hauteur par rapport au haut des murs et son avancée devant la façade (m), juste devant la gouttière.
// (glow : ses lettres se lisent encore la nuit)
const SIGN = { rise: -0.06, out: 0.68, glow: 0.22 };

/** Façade : soubassement, chaînages d'angle, porte qui pivote, avant-toit, lanterne, enseigne et fenêtres. */
function facade(s, o) {
  const { w, d, h, K } = s;
  for (const [sw, sd, x, z] of [[w + 0.24, 0.24, 0, -d / 2], [0.24, d, -w / 2, 0], [0.24, d, w / 2, 0],
    [w / 2 - o.doorW / 2 - 0.1, 0.24, -(w / 4 + o.doorW / 4 + 0.05), d / 2], [w / 2 - o.doorW / 2 - 0.1, 0.24, w / 4 + o.doorW / 4 + 0.05, d / 2]]) {
    add(s.lower, new THREE.BoxGeometry(sw, 0.5, sd), K.stone, [x, 0.25, z]);
  }
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
    add(s.lower, new THREE.BoxGeometry(0.3, CUT - 0.5, 0.3), K.trim, [x, 0.5 + (CUT - 0.5) / 2, z]);
    add(s.upper, new THREE.BoxGeometry(0.3, h - CUT, 0.3), K.trim, [x, CUT + (h - CUT) / 2, z]);
  }
  // Porte (pivote vers l'intérieur), seuil, encadrement.
  const hinge = new THREE.Group();
  hinge.position.set(-o.doorW / 2, 0, d / 2);
  s.group.add(hinge);
  add(hinge, new THREE.BoxGeometry(o.doorW - 0.04, DOOR_H - 0.06, 0.07), K.door, [o.doorW / 2, DOOR_H / 2 + 0.06, 0]);
  for (const y of [0.55, 1.7]) add(hinge, new THREE.BoxGeometry(o.doorW - 0.2, 0.07, 0.03), K.iron, [o.doorW / 2, y, 0.05], null, false);
  add(hinge, new THREE.SphereGeometry(0.045, 8, 6), K.iron, [o.doorW - 0.18, 1.1, 0.07], null, false);
  add(s.lower, new THREE.BoxGeometry(o.doorW + 0.8, 0.14, 0.9), K.sill, [0, 0.07, d / 2 + 0.45]);
  for (const sx of [-1, 1]) {
    add(s.lower, new THREE.BoxGeometry(0.12, CUT, 0.26), K.trim, [sx * (o.doorW / 2 + 0.06), CUT / 2, d / 2]);
    add(s.upper, new THREE.BoxGeometry(0.12, DOOR_H - CUT, 0.26), K.trim, [sx * (o.doorW / 2 + 0.06), (DOOR_H + CUT) / 2, d / 2]);
  }
  add(s.upper, new THREE.BoxGeometry(o.doorW + 0.36, 0.12, 0.26), K.trim, [0, DOOR_H + 0.06, d / 2]);
  doorCanopy(s.upper, K, { at: [0, CANOPY_Y, d / 2 + 0.05], w: o.doorW + 0.9 });
  s.lampMat = mat(0xfff0c8, 0.3, { emissive: 0xffc66b, emissiveIntensity: 0 });
  add(s.upper, new THREE.BoxGeometry(0.16, 0.22, 0.16), s.lampMat, [o.doorW / 2 + PORCH_LAMP.side, PORCH_LAMP.y, d / 2 + PORCH_LAMP.out], null, false);
  add(s.upper, new THREE.BoxGeometry(0.2, 0.04, 0.2), K.iron, [o.doorW / 2 + PORCH_LAMP.side, PORCH_LAMP.y + 0.13, d / 2 + PORCH_LAMP.out], null, false);
  // (l'enseigne devant l'avant-toit, comme celle de la sellerie : posée au mur dessous, le toit et l'auvent de la porte
  // coupaient ses lettres dès qu'on la regardait d'un peu haut)
  const [text, bg] = o.sign;
  const signMap = signTexture(text, bg);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({ map: signMap, emissiveMap: signMap, emissive: 0xffffff, emissiveIntensity: SIGN.glow, roughness: 0.7 }));
  sign.position.set(0, h + SIGN.rise, d / 2 + SIGN.out);
  s.upper.add(sign);
  add(s.upper, new THREE.BoxGeometry(2.7, 0.73, 0.05), K.door, [0, h + SIGN.rise, d / 2 + SIGN.out - 0.03]);
  for (const unit of windowUnits(o)) deepWindow(s.upper, K, unit);
  return hinge;
}

/** Les fenêtres de la façade (réglages de deepWindow.js). */
const windowUnits = (o) => o.windows.map(([x, z, alongX]) => {
  const dir = alongX ? Math.sign(z) : Math.sign(x);
  const at = alongX ? [x, WINDOW.y, z + dir * 0.11] : [x + dir * 0.11, WINDOW.y, z];
  return { at, dir, alongX, w: WINDOW.w, h: WINDOW.h, shutters: !!o.shutters, flowers: alongX && z > 0 };
});

/** Toit à deux pans, pignons, rives et cheminée éventuelle (dans le haut, caché dedans). */
function roof(s, o) {
  const r = new THREE.Group();
  r.add(gables(s.w, s.d, o.roofH, s.K.wall));
  oldRoof(r, s.K, { w: s.w, d: s.d, h: o.roofH, wallH: s.h, overhang: OVERHANG });
  if (o.chimney) {
    const [cx, cz] = o.chimney;
    add(r, new THREE.BoxGeometry(0.75, o.roofH + 0.4, 0.75), s.K.stone, [cx, (o.roofH + 0.4) / 2 + 0.4, cz]);
    add(r, new THREE.BoxGeometry(0.9, 0.1, 0.9), s.K.sill, [cx, o.roofH + 0.85, cz]);
  }
  r.position.y = s.h;
  s.upper.add(r);
}

/**
 * Construit la coquille. o : { w, d, h, wall, roof, roofKind, roofH, shutters, door, chimney, doorW,
 * sign: [texte, fond, emoji], windows: [[x, z, alongX]], floors: [{ name, x0, x1, z0, z1, tile, tint }],
 * paint, partitions: [{ axis, fixed, a, b, gaps: [[centre, largeur]] }],
 * inside (réglages de l'intérieur vu en coupe : insideShell.js) }.
 * Renvoie { group, lower, half, upper, detail, rects, walls (nombre de murs dans rects), doorHinge, lampMat, outer,
 * inside, finish } ; detail reçoit le mobilier (caché de loin) ; outer : ce que l'intérieur vu en coupe remplace ; finish :
 * réglages de bakeShell ; porch : la lanterne de la porte (porchLamps.js).
 */
export function roomShell(o) {
  const g = new THREE.Group();
  const lower = new THREE.Group();
  const upper = new THREE.Group();
  const detail = new THREE.Group();
  const inner = new THREE.Group(); // doublage et sols : seulement près du bâtiment (de loin, les murs les cachent)
  const lining = new THREE.Group(); // doublage des murs du tour : caché en coupe (insideShell.js a les siens)
  const half = new THREE.Group(); // cloisons basses : elles restent en coupe
  detail.add(inner, lining);
  g.add(lower, half, upper, detail);
  const K = facadeKit({ wall: o.wall, shutter: o.shutters ?? 0x4f8796, door: o.door, roof: o.roof, roofKind: o.roofKind });
  const s = {
    group: g, lower, upper, inner: lining, w: o.w, d: o.d, h: o.h, K, thick: 0.2,
    lambris: panelMaterial(o.lambrisTint, o.w),
    paint: mat(o.paint ?? 0xf3ede2, 0.92),
    rail: mat(0x8a6a48, 0.7),
  };
  const kit = new WallKit(lower, upper, { h: o.h, cut: CUT });
  const W = o.w / 2;
  const D = o.d / 2;
  const doorW = o.doorW ?? 1.6;
  kit.segment('x', -D, -W, W, K.wall);
  kit.segment('z', -W, -D, D, K.wall);
  kit.segment('z', W, -D, D, K.wall);
  kit.withGaps('x', D, -W, W, [[0, doorW, DOOR_H]], K.wall);
  wallLining(s, 'x', -D, -W + 0.12, W - 0.12, 1);
  wallLining(s, 'z', -W, -D + 0.12, D - 0.12, 1);
  wallLining(s, 'z', W, -D + 0.12, D - 0.12, -1);
  wallLining(s, 'x', D, -W + 0.12, W - 0.12, -1, [[0, doorW + 0.1]]);
  const low = new WallKit(half, upper, { h: o.h, cut: CUT });
  for (const p of o.partitions ?? []) {
    low.withGaps(p.axis, p.fixed, p.a, p.b, p.gaps.map(([c, w]) => [c, w, DOOR_H]), s.paint, { thick: 0.12 });
    for (const side of [-1, 1]) {
      wallLining({ ...s, inner, thick: 0.12 }, p.axis, p.fixed, p.a + 0.03, p.b - 0.03, side, p.gaps);
    }
  }
  // Sols : dalle de fondation, puis les sols photographiés de chaque pièce.
  add(lower, new THREE.BoxGeometry(o.w + 0.3, 0.12, o.d + 0.3), K.slab, [0, 0.06, 0], null, false);
  for (const f of o.floors) {
    const fw = f.x1 - f.x0;
    const fd = f.z1 - f.z0;
    const floor = add(inner, new THREE.BoxGeometry(fw, 0.02, fd), surfaceMaterial(f.name, fw / f.tile, fd / f.tile, { tint: f.tint }), [(f.x0 + f.x1) / 2, 0.13, (f.z0 + f.z1) / 2], null, false);
    floor.receiveShadow = true;
  }
  bakeMeshes(inner);
  bakeMeshes(lining);
  const doorHinge = facade(s, { ...o, doorW });
  roof(s, o);
  const walls = [...kit.rects, ...low.rects];
  return {
    group: g, lower, half, upper, detail, rects: [...walls], walls: walls.length, doorHinge, lampMat: s.lampMat, floorY: FLOOR_Y,
    porch: { x: doorW / 2 + PORCH_LAMP.side, y: PORCH_LAMP.y, z: D + PORCH_LAMP.out, wall: D + 0.1 },
    outer: [lower, lining],
    finish: {
      glass: K.glass, walls: [K.wall],
      plan: {
        w: o.w, d: o.d, h: o.h, roofH: o.roofH, overhang: OVERHANG, openings: windowUnits(o).map(windowOpening),
        canopies: [{ axis: 2, sign: 1, u: 0, w: doorW + 0.9, y: CANOPY_Y, out: 0.9 }],
      },
    },
    inside: {
      w: o.w, d: o.d, h: o.h, floorY: FLOOR_Y, doorW, paint: o.paint, panel: o.lambrisTint,
      floors: o.floors, windows: windowsBySide(o.windows, o.d), caps: partitionCaps(o.partitions), ...o.inside,
    },
  };
}

/** Murs, toit, fenêtres et porte fusionnés et ombrés (finishBuilding.js). À appeler une fois tout ajouté à lower et upper. */
export function bakeShell({ lower, upper, half, doorHinge, finish }) {
  finishBuilding({ lower, upper, half, hinges: [doorHinge] }, finish);
}
