// Le vieux moulin d'une balade : une tour ronde (ou à pans) sur son socle, sa porte et ses marches, ses petites fenêtres,
// un toit pointu ou en dôme, la longue queue qui l'oriente au vent, des ailes qui tournent. Il est beau de près : une meule
// usée contre le mur, des sacs de farine, un tonneau.

import * as THREE from 'three';

import { onGround } from '../models/country/kit.js';
import { sails } from '../models/country/movers.js';
import { facadeMaterial } from '../models/facade.js';
import { beam, painted, plain, rod } from '../models/propKit.js';
import { yardKit } from '../models/yardKit.js';
import { tinted } from './tinted.js';

const LOW = 2.35; // (m : rayon au pied, puis en haut)
const HIGH = 1.75;
const TALL = 7;
const SAIL = { long: 5.5, wide: 1.3, turns: 0.045 };
const CAP = { over: 1.2, tall: 2.3 };
const DOOR = { w: 1.05, h: 2 };
const TERRACE = { radius: 3.25, deep: 1.7 }; // (la terrasse ronde qui rattrape la pente, m)
/** Les fenêtres : angle autour de la tour (rad, 0 : la porte) et hauteur (m). */
const WINDOWS = [[0, 4.1], [1.35, 3], [-1.2, 4.6], [2.5, 4.2]];
const SACKS = [[1.72, 2.2, 0.3], [2.18, 2.05, -0.5], [1.95, 2.13, 1.2, 0.36]]; // (x, z, lacet, hauteur)

const radiusAt = (y) => LOW + (HIGH - LOW) * (y / TALL);

/** Exécute draw face au mur, à l'angle a et à la hauteur y de la tour. */
function onWall(b, a, y, draw) {
  const r = radiusAt(y);
  b.local([Math.sin(a) * r, y, Math.cos(a) * r], a, draw);
}

function tower(b, M, { sides, cap }) {
  b.add(new THREE.CylinderGeometry(TERRACE.radius, TERRACE.radius + 0.14, TERRACE.deep, 26), M.base, [0, 0.03 - TERRACE.deep / 2, 0]);
  b.add(new THREE.CylinderGeometry(LOW + 0.16, LOW + 0.3, 0.5, sides), M.base, [0, 0.12, 0]);
  b.add(new THREE.CylinderGeometry(HIGH, LOW, TALL, sides), M.wall, [0, TALL / 2, 0]);
  b.add(new THREE.CylinderGeometry(radiusAt(3.55) + 0.05, radiusAt(3.4) + 0.05, 0.13, sides), M.base, [0, 3.48, 0]);
  b.add(new THREE.CylinderGeometry(HIGH + 0.12, HIGH + 0.02, 0.22, sides), M.timber, [0, TALL - 0.02, 0]);
  if (cap === 'dome') {
    b.add(new THREE.SphereGeometry(HIGH * 1.1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.02, 1.14), M.roof, [0, TALL + 0.05, 0]);
    b.add(new THREE.CylinderGeometry(HIGH * 1.13, HIGH * 1.13, 0.1, 18).scale(1, 1, 1.14), M.timber, [0, TALL + 0.05, 0]); // (le dessous du dôme)
    b.add(new THREE.SphereGeometry(0.14, 8, 6), M.timber, [0, TALL + HIGH * 1.18, 0]);
    return;
  }
  b.add(new THREE.CylinderGeometry(0.05, HIGH * CAP.over, CAP.tall, sides), M.roof, [0, TALL + CAP.tall / 2 + 0.04, 0]);
  b.add(new THREE.CylinderGeometry(HIGH * CAP.over, HIGH * CAP.over * 0.97, 0.09, sides), M.timber, [0, TALL + 0.02, 0]);
  b.add(new THREE.ConeGeometry(0.09, 0.4, 7), M.iron, [0, TALL + CAP.tall + 0.15, 0]);
}

/** La porte de planches et ses pentures, son arc de pierre, deux marches usées. */
function door(b, M) {
  const front = radiusAt(1) + 0.02;
  b.local([0, 0, front], 0, () => {
    b.add(beam(DOOR.w, DOOR.h, 0.16), M.door, [0, DOOR.h / 2 + 0.2, -0.04]);
    for (const x of [-0.26, 0, 0.26]) b.add(new THREE.BoxGeometry(0.018, DOOR.h - 0.05, 0.02), M.dark, [x, DOOR.h / 2 + 0.2, 0.045]);
    for (const y of [0.62, 1.72]) b.add(new THREE.BoxGeometry(DOOR.w * 0.84, 0.07, 0.03), M.iron, [-0.06, y, 0.055]);
    b.add(new THREE.TorusGeometry(0.06, 0.014, 5, 10), M.iron, [0.36, 1.2, 0.08]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.add(beam(0.24 + (i % 2) * 0.08, 0.5, 0.26), M.base, [s * (DOOR.w / 2 + 0.11), 0.45 + i * 0.5, -0.03]);
    for (let i = -2; i <= 2; i++) b.add(beam(0.27, 0.36, 0.26), M.base, [Math.sin(i * 0.3) * 0.98, 1.47 + Math.cos(i * 0.3) * 0.98, -0.03], [0, 0, -i * 0.3]);
    b.add(beam(1.5, 0.2, 0.62), M.base, [0, 0.1, 0.42]);
  });
}

function windows(b, M) {
  for (const [a, y] of WINDOWS) {
    onWall(b, a, y, () => {
      b.add(new THREE.BoxGeometry(0.62, 0.86, 0.14), M.dark, [0, 0, -0.01]);
      for (const x of [-0.2, 0, 0.2]) b.add(new THREE.BoxGeometry(0.03, 0.84, 0.03), M.timber, [x, 0, 0.07]);
      b.add(new THREE.BoxGeometry(0.6, 0.035, 0.03), M.timber, [0, 0.06, 0.075]);
      b.add(beam(0.94, 0.17, 0.24), M.base, [0, 0.52, 0]);
      b.add(beam(0.86, 0.1, 0.3), M.base, [0, -0.48, 0.03]);
      b.add(beam(0.36, 0.84, 0.045), M.door, [-0.56, 0, 0.13], [0, 0.42, 0]);
    });
  }
}

/** La queue : une longue poutre qui descend du toit jusqu'au sol, derrière, et ses deux jambes. */
function tailPole(b, M) {
  rod(b, M.timber, [0, TALL + 0.4, -HIGH], [0, 0.55, -LOW - 3.4], 0.09, 7);
  for (const s of [-1, 1]) rod(b, M.timber, [s * HIGH * 0.75, TALL + 0.1, -HIGH * 0.7], [0, 1.7, -LOW - 2.75], 0.06, 6);
  b.add(new THREE.CylinderGeometry(0.11, 0.13, 1.1, 8), M.timber, [0.25, 0.4, -LOW - 3.45]);
}

/** Un sac de farine : une boule tassée, son col noué. */
function sack(b, M, [x, z, turn, y = 0]) {
  const belly = new THREE.SphereGeometry(0.27, 10, 8).scale(1.15, 0.86, 0.8);
  const { position } = belly.attributes;
  for (let i = 0; i < position.count; i++) position.setY(i, Math.max(position.getY(i), -0.16));
  belly.computeVertexNormals();
  b.local([x, y + 0.16, z], turn, () => {
    b.add(tinted(belly, 0xb3a27e), M.paint);
    b.add(tinted(new THREE.CylinderGeometry(0.1, 0.055, 0.12, 8), 0xa8976f), M.paint, [0.02, 0.27, 0], [0.12, 0, 0.1]);
    b.add(tinted(new THREE.TorusGeometry(0.058, 0.014, 5, 10).rotateX(Math.PI / 2), 0x8a6a44), M.paint, [0.02, 0.22, 0]);
  });
}

/** Au pied du mur : une meule usée, trois sacs, un tonneau et des herbes. */
function leftovers(b, M) {
  const lean = 0.2;
  b.local([-1.75, 0, 1.75], -0.78, () => {
    b.add(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 22).rotateX(Math.PI / 2 - lean), M.base, [0, 0.66, 0.42]);
    b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 10).rotateX(Math.PI / 2 - lean), M.dark, [0, 0.66, 0.42]);
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.17, 20), M.base, [1.15, 0.06, 0.95], [0.06, 0, 0.05]);
  });
  SACKS.forEach((at) => sack(b, M, at));
  const put = yardKit(b);
  if (!put) return;
  put('barrel', [2.62, 0.03, 1.15], 0.6);
  put('fern', [-2.55, 0, 0.7], 1.1, 0.9);
  put('sorrel', [-0.95, 0, 2.75], 2.1, 1.1);
  put('fern', [2.5, 0, -1.2], 0.4, 1);
}

const wallOf = ([kind, color]) => facadeMaterial(kind, color, { roughness: 0.94, ...(kind === 'planks' ? { rotate: true } : {}) }) ?? plain(color, 0.94);

/**
 * Le moulin look (MILLS, landmarkLooks.js) en { x, z, turn }, dans le lot batch ; site : { heightAt, colliders } ; common : les
 * matières du décor (palette.js). Rend ses ailes.
 */
export function oldMill(site, batch, { x, z, turn }, { look, common }) {
  const roof = facadeMaterial(look.roof[0], look.roof[1], { roughness: 0.82, scale: 0.45 }) ?? plain(look.roof[1]);
  const M = { ...common, base: common.stone, wall: wallOf(look.wall), roof, door: painted(look.door) };
  const top = onGround(site, batch, { x, z, turn, w: LOW * 2, d: LOW * 2 }, () => {
    tower(batch, M, look);
    door(batch, M);
    windows(batch, M);
    tailPole(batch, M);
    leftovers(batch, M);
    rod(batch, M.timber, [0, TALL + 0.25, HIGH - 0.4], [0, TALL + 0.32, HIGH + 1.05], 0.14, 9);
  });
  const hub = new THREE.Group();
  hub.position.set(x, top, z);
  hub.rotation.y = turn;
  const wings = sails({ len: SAIL.long, wide: SAIL.wide, turns: SAIL.turns, cloth: look.cloth, frame: 0x5a4636 });
  wings.position.set(0, TALL + 0.3, HIGH + 0.95);
  hub.add(wings);
  return hub;
}
