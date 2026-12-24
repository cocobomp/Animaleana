// Le passage plein de racines : une vieille souche au bord du chemin, ses grosses racines qui le traversent, et un tronc
// couché de l'autre côté.

import * as THREE from 'three';

import { fallenLog } from '../models/fallenLog.js';
import { branch } from './oldOak.js';
import { tinted } from './tinted.js';

const STUMP = { aside: 2, radius: 0.36, tall: 0.42 }; // (m ; à droite du chemin)
/** Les racines, depuis la souche : jusqu'où en travers, décalage le long du chemin (m), grosseur. */
const ROOTS = [[-1.1, 0.15, 0.13], [-1.5, -0.75, 0.11], [-0.7, 1.05, 0.12], [1.1, 0.9, 0.1], [0.7, -1.15, 0.12], [3, 0.35, 0.11]];
const LOG = { aside: -2.7, along: 0.5, height: 0.46, width: 2.7, turn: 0.3 };

/** Une racine qui ondule au ras du sol, de la souche jusqu'à (across, along). */
function root([across, along, thick], floor) {
  const from = STUMP.aside;
  const steps = [0.12, 0.34, 0.58, 0.8, 1];
  const points = steps.map((t, i) => {
    const x = from + (across - from) * t;
    const z = along * t + Math.sin(t * 7 + across) * 0.12;
    const hump = [0.24, 0.07, 0.03, 0.045, -0.09][i];
    return [x, floor(x, z) + hump, z];
  });
  return branch(points, thick, thick * 0.35, 7);
}

function stump(floor) {
  const at = floor(STUMP.aside, 0);
  const wood = new THREE.CylinderGeometry(STUMP.radius * 0.86, STUMP.radius * 1.25, STUMP.tall + 0.2, 14, 3).toNonIndexed().deleteAttribute('uv');
  const { position } = wood.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = Math.atan2(position.getX(i), position.getZ(i));
    const bump = 1 + 0.09 * Math.sin(a * 5) + 0.05 * Math.sin(a * 11 + 1);
    position.setX(i, position.getX(i) * bump);
    position.setZ(i, position.getZ(i) * bump);
  }
  wood.computeVertexNormals();
  const isTop = (y) => y > STUMP.tall / 2 + 0.09;
  return tinted(wood, (x, y, z) => (isTop(y) ? [0xc2a47c, 0xa98a62][Math.floor(Math.hypot(x, z) * 22) & 1] : 0x958a7f)).translate(STUMP.aside, at + STUMP.tall / 2 - 0.1, 0);
}

/** Le passage en { x, z, dir (sens du chemin) } : { bark (formes d'écorce à réunir), log (le tronc couché) }. */
export function rootyPassage({ x, z, dir }, ground) {
  const [cos, sin, top] = [Math.cos(dir), Math.sin(dir), ground(x, z)];
  // (repère : x à gauche du cavalier, z devant lui)
  const floor = (lx, lz) => ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - top;
  const bark = [stump(floor), ...ROOTS.map((r) => root(r, floor))].map((g) => g.rotateY(dir).translate(x, top, z));
  const log = fallenLog({ height: LOG.height, width: LOG.width });
  log.position.set(x + LOG.aside * cos + LOG.along * sin, top + floor(LOG.aside, LOG.along), z - LOG.aside * sin + LOG.along * cos);
  log.rotation.y = dir + Math.PI / 2 + LOG.turn;
  return { bark, log };
}
