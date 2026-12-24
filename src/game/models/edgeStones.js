// Les cailloux du bord des chemins : des pierres grosses comme le poing ou la tête, poussées de côté par les roues et les
// sabots, là où l'herbe commence. Un seul appel de dessin pour tout le lieu, aucune ombre portée.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { groundSample } from '../groundMask.js';
import { gfx } from '../gfx.js';
import { boulders } from './boulders.js';

const COUNT = { high: 150, low: 80 };
const TRIES = 30; // (essais par caillou)
const ACROSS = 5; // (m : largeur explorée autour du milieu du chemin)
const EDGE = [0.18, 0.6]; // (part de terre tassée au bord : ni en plein chemin, ni en plein pré)
const SIZE = [0.035, 0.1]; // (m : rayon, la plupart petits)
const EARTHY = 0.6; // (salis de terre : plus sombres que les rochers du pays)
const GRAIN = 7; // (dessin de la pierre : fin comme sa taille)
const CLEAR = 1.4; // (m : place libre autour de ce qu'on touche)

/** Où sont les cailloux : { x, y, z, s, r, flat }. */
export function edgeStoneSpots(world, count) {
  const rng = mulberry32(5171);
  const out = [];
  const { paths = [] } = world;
  for (let guard = 0; paths.length && out.length < count && guard < count * TRIES; guard++) {
    const { x0, z0, x1, z1 } = paths[Math.floor(rng() * paths.length)];
    const t = rng();
    const x = x0 + (x1 - x0) * t + (rng() - 0.5) * ACROSS;
    const z = z0 + (z1 - z0) * t + (rng() - 0.5) * ACROSS;
    const { packed } = groundSample(world, x, z);
    if (packed < EDGE[0] || packed > EDGE[1]) continue;
    if (world.interactables.some((i) => Math.hypot(x - i.x, z - i.z) < CLEAR)) continue;
    const s = SIZE[0] + rng() ** 3 * SIZE[1];
    out.push({ x, y: world.heightAt(x, z) + s * 0.05, z, s, r: rng() * 6.283, flat: 0.72 });
  }
  return out;
}

/** Les cailloux du lieu, de la pierre du pays (stone, sRGB). */
export function edgeStones(world, stone) {
  const spots = edgeStoneSpots(world, COUNT[gfx.quality === 'high' ? 'high' : 'low']);
  const color = new THREE.Color(stone).multiplyScalar(EARTHY);
  return boulders(spots, { color, moss: color, detail: 1, shapes: 1, shadow: false, grain: GRAIN });
}
