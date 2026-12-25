// Le passage plein de racines : une vieille souche au bord du chemin, ses grosses racines qui le traversent, et un tronc
// couché de l'autre côté.

import * as THREE from 'three';

import { fallenLog } from '../models/fallenLog.js';
import { barkPaint, barkTube } from './barkTube.js';
import { tinted } from './tinted.js';

const STUMP = { aside: 2, radius: 0.36, tall: 0.42 }; // (m ; à droite du chemin)
/** Les racines, depuis la souche : jusqu'où en travers, décalage le long du chemin (m), grosseur (m). */
const ROOTS = [
  [-1.25, 0.2, 0.125], [-1.7, -1.05, 0.1], [-0.6, 1.35, 0.11], [0.95, 1.1, 0.09], [0.35, -1.5, 0.105], [3, 0.45, 0.1], [2.7, -0.9, 0.08],
];
const RUNNERS = [[0.55, 0.12, -0.75, 0.75, 0.05], [0.1, -0.5, -1.35, -0.35, 0.045], [0.7, 0.55, -0.35, 0.95, 0.04]]; // (les fines : x, z au départ, puis à l'arrivée, grosseur)
const RINGS = [0xb99a72, 0x97795a];
const LOG = { aside: -2.7, along: 0.5, height: 0.46, width: 2.7, turn: 0.3 };

/** Une racine qui ondule au ras du sol, de la souche jusqu'à (across, along). */
function root([across, along, thick], floor) {
  const from = STUMP.aside;
  const steps = [0.12, 0.34, 0.58, 0.8, 1];
  const points = steps.map((t, i) => {
    const x = from + (across - from) * t;
    const z = along * t ** 1.4 + Math.sin(t * 6.5 + across * 2) * 0.17;
    // (elle plonge et ressort)
    const hump = [0.26, 0.05, -0.02 - 0.03 * Math.cos(across * 4), 0.025, -0.1][i];
    return [x, floor(x, z) + hump, z];
  });
  return barkTube(points, { thick, thin: thick * 0.3, sides: 7 });
}

/** Une radicelle, à fleur de terre. */
function runner([fromX, fromZ, toX, toZ, thick], floor) {
  const points = [0, 0.5, 1].map((t) => {
    const [x, z] = [fromX + (toX - fromX) * t, fromZ + (toZ - fromZ) * t + Math.sin(t * Math.PI) * 0.12];
    return [x, floor(x, z) + (t === 0.5 ? 0.012 : -0.05), z];
  });
  return barkTube(points, { thick, thin: thick * 0.5, sides: 5 });
}

/** La souche : son écorce côtelée. */
function stump(floor) {
  const { aside, radius, tall } = STUMP;
  const geo = new THREE.CylinderGeometry(radius * 0.86, radius * 1.25, tall + 0.2, 14, 3, true);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = Math.atan2(position.getX(i), position.getZ(i));
    const bump = 1 + 0.09 * Math.sin(a * 5) + 0.05 * Math.sin(a * 11 + 1);
    position.setX(i, position.getX(i) * bump);
    position.setZ(i, position.getZ(i) * bump);
    uv.setXY(i, uv.getX(i) * Math.PI * 2 * radius, uv.getY(i) * tall);
  }
  geo.computeVertexNormals();
  return barkPaint(geo).toNonIndexed().translate(aside, floor(aside, 0) + tall / 2 - 0.1, 0);
}

/** Le dessus de la souche, scié : ses cernes. */
function rings(floor) {
  const { aside, radius, tall } = STUMP;
  const geo = new THREE.RingGeometry(0.01, radius * 0.9, 20, 9).rotateX(-Math.PI / 2);
  const cut = tinted(geo, (x, y, z) => RINGS[Math.floor(Math.hypot(x, z) * 26) & 1]);
  return cut.translate(aside, floor(aside, 0) + tall - 0.005, 0);
}

/** Le passage en { x, z, dir (sens du chemin) } : { bark (formes d'écorce à réunir), cut (le bois scié), log (le tronc couché) }. */
export function rootyPassage({ x, z, dir }, ground) {
  const [cos, sin, top] = [Math.cos(dir), Math.sin(dir), ground(x, z)];
  // (repère : x à gauche du cavalier, z devant lui)
  const floor = (lx, lz) => ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - top;
  const placed = (g) => g.rotateY(dir).translate(x, top, z);
  const bark = [stump(floor), ...ROOTS.map((r) => root(r, floor)), ...RUNNERS.map((r) => runner(r, floor))].map(placed);
  const log = fallenLog({ height: LOG.height, width: LOG.width });
  log.position.set(x + LOG.aside * cos + LOG.along * sin, top + floor(LOG.aside, LOG.along), z - LOG.aside * sin + LOG.along * cos);
  log.rotation.y = dir + Math.PI / 2 + LOG.turn;
  return { bark, cut: placed(rings(floor)), log };
}
