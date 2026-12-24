// 🌿 La haie du parking sur son muret : de petits houx serrés, verts toute l'année, et de l'ombre au milieu (on ne voit pas
// au travers). Au fond, près de la voiture et du parc à chiens, ils ont toutes leurs feuilles ; sur les côtés, de plus simples.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { hasNatureKit } from '../models/natureKit.js';
import { stillWoods } from '../models/stillWoods.js';
import { PARKING_LOT, ROAD_IN } from './townPlaces.js';

const WALL = { color: 0xb3ab9b, h: 0.62, d: 0.42 };
const COPING = { h: 0.08, d: 0.52 };
const TOP = WALL.h + COPING.h;
const SHADE = { color: 0x24381f, gap: 0.6, size: [1.1, 0.44, 0.34], y: 0.2 }; // (m) : ses boules, écrasées
const HOLLY = { s: 0.46, swing: 0.1, low: 0.1 }; // (taille, taille, m)
const GAP = { full: 0.31, simple: 0.2 }; // (m) : d'un houx au suivant
const SEED = 61;

const { x0, x1, z0, z1 } = PARKING_LOT;
const [LEFT, RIGHT, BACK] = [x0 - 0.4, x1 + 0.4, z1 + 0.4];
/** Les murets, d'un bout à l'autre : [[xa, za], [xc, zc]]. */
const BACKS = [[[LEFT, BACK], [ROAD_IN.x0 - 0.2, BACK]], [[ROAD_IN.x1 + 0.2, BACK], [RIGHT, BACK]]];
const SIDES = [[[LEFT, z0], [LEFT, BACK]], [[RIGHT, z0], [RIGHT, BACK]], [[LEFT, z0], [-7.8, z0]]];

const lengthOf = ([[xa, za], [xc, zc]]) => Math.hypot(xc - xa, zc - za);

/** Des points au milieu de parts égales d'une longueur, d'environ gap m : de -0,5 à 0,5. */
function evenly(len, gap) {
  const n = Math.max(1, Math.round(len / gap));
  return Array.from({ length: n }, (_, i) => (i + 0.5) / n - 0.5);
}

/** Les murets et l'ombre au cœur de la haie, dans le lot de la rue. */
export function hedgeWalls(b) {
  for (const wall of [...BACKS, ...SIDES]) {
    const [[xa, za], [xc, zc]] = wall;
    const len = lengthOf(wall);
    b.local([(xa + xc) / 2, 0, (za + zc) / 2], Math.atan2(-(zc - za), xc - xa), () => {
      b.box('stone', [len, WALL.h, WALL.d], WALL.color, [0, WALL.h / 2, 0]);
      b.box('stone', [len + 0.06, COPING.h, COPING.d], WALL.color, [0, TOP - COPING.h / 2, 0]);
      evenly(len, SHADE.gap).forEach((t, i) => b.put('cloth', new THREE.IcosahedronGeometry(0.5, 0).rotateX(i).rotateY(i * 0.7), SHADE.color, [t * (len - 0.4), TOP + SHADE.y, 0], null, SHADE.size));
    });
  }
}

/** Les houx le long des murets : [{ x, y, z, s, r }]. */
export function hollySpots(walls, gap, rng = mulberry32(SEED)) {
  return walls.flatMap((wall) => {
    const [[xa, za], [xc, zc]] = wall;
    return evenly(lengthOf(wall), gap).map((t) => ({
      x: (xa + xc) / 2 + (xc - xa) * t, y: TOP - HOLLY.low, z: (za + zc) / 2 + (zc - za) * t, s: HOLLY.s + rng() * HOLLY.swing, r: rng() * Math.PI * 2,
    }));
  });
}

/** Les feuilles de la haie (rien sans les arbres du jeu). */
export function hedgeLeaves(g, season) {
  if (!hasNatureKit()) return;
  const look = { capped: true, mix: { holly: 1 } };
  g.add(stillWoods('deciduous', hollySpots(BACKS, GAP.full), season, { ...look, lodFrom: Infinity }));
  g.add(stillWoods('deciduous', hollySpots(SIDES, GAP.simple), season, { ...look, lodFrom: 0 }));
}
