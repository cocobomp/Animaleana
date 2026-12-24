// Le ruisseau de la balade guidée (avant : un rectangle bleu à plat sur l'herbe) : une eau claire sur des galets, des
// pierres et de l'herbe haute sur ses berges, des saules à ses deux bouts. On le passe au gué.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { boulders } from '../models/boulders.js';
import { brookCourse } from './brookCourse.js';
import { brookMaterial } from './brookMaterial.js';
import { brookRibbon } from './brookRibbon.js';

const ORDER = 0.5; // (après le sol, avant les ombres de contact)
const FORD = 2.8; // (m de part et d'autre du chemin : rien de plus gros qu'un galet)
const STONE = { grain: 3.4, flat: 0.62 };
/** Les pierres : combien par mètre d'eau, leur rayon (m) et leur place hors de l'eau (m, négatif : dedans). */
const SIZES = {
  pebble: { perMeter: { high: 2.4, low: 1.2 }, size: [0.05, 0.14], out: [-0.35, 0.3] },
  stone: { perMeter: { high: 1.5, low: 0.9 }, size: [0.14, 0.32], out: [-0.3, 0.35] },
  rock: { perMeter: { high: 0.24, low: 0.16 }, size: [0.36, 0.66], out: [0.05, 0.7] },
};
const STEPS = { side: 2.15, every: 0.62, size: [0.22, 0.29], flat: 0.6 }; // (les pierres plates où l'on passe à pied sec, à côté du gué)
const SEDGE = { perMeter: { high: 1, low: 0.6 }, size: [0.6, 1.15], out: [-0.12, 0.5], clump: 3, spread: 0.55 }; // (l'herbe haute du bord, par touffes)
const WILLOWS = [[0.8, -1.6, 1.25], [2.6, 1.9, 1.05], [-0.8, 0.7, 0.9]]; // (à chaque bout : au fil de l'eau, en travers, taille)
const ANKLE = 0.95; // (part de la demi-largeur où l'on a les pieds dans l'eau)

const between = ([a, b], k) => a + (b - a) * k;
const perQuality = (each) => each[gfx.quality === 'high' ? 'high' : 'low'];

/** Une place au bord de l'eau : row (brookLevel.js), side (-1 ou 1), out (m hors de l'eau). */
function beside(row, side, out, ground) {
  const across = side * (row.half + out);
  const x = row.x + row.nx * across;
  const z = row.z + row.nz * across;
  return { x, y: Math.max(ground(x, z), out < 0 ? row.level + row.lean * across - 0.1 : -Infinity), z };
}

/** Des places au hasard le long de l'eau, hors du gué si isAway. */
function alongside(rows, { perMeter, out, size }, isAway, { ground, rng }) {
  const count = Math.round(rows[rows.length - 1].s * perQuality(perMeter));
  const places = [];
  for (let i = 0; i < count; i++) {
    const row = rows[Math.floor(rng() * rows.length)];
    if (isAway && Math.abs(row.away) < FORD) continue;
    places.push({ ...beside(row, rng() < 0.5 ? -1 : 1, between(out, rng()), ground), s: between(size, rng() ** 1.6), r: rng() * 6.28 });
  }
  return places;
}

/** L'herbe haute et les joncs : des touffes de deux ou trois, les pieds dans l'eau ou juste au bord. */
function sedgeOf(rows, tools) {
  const { ground, rng } = tools;
  return alongside(rows, SEDGE, true, tools).flatMap((spot) => Array.from({ length: SEDGE.clump }, (_, i) => {
    const x = spot.x + (rng() - 0.5) * SEDGE.spread;
    const z = spot.z + (rng() - 0.5) * SEDGE.spread;
    return { x, y: ground(x, z), z, s: spot.s * (1 - i * 0.2), r: rng() * 6.28 };
  }));
}

/** Les pierres plates d'un piéton : une rangée d'une berge à l'autre, à côté du chemin. */
function steppingStones(rows, rng) {
  const row = rows.reduce((best, r) => (Math.abs(r.away - STEPS.side) < Math.abs(best.away - STEPS.side) ? r : best));
  const count = Math.max(2, Math.round((row.half * 2) / STEPS.every));
  return Array.from({ length: count }, (_, i) => {
    const across = ((i + 0.5) / count - 0.5) * row.half * 2;
    const slip = (rng() - 0.5) * 0.24;
    const s = between(STEPS.size, rng());
    return { x: row.x + row.nx * across - row.nz * slip, y: row.level - s * STEPS.flat * 0.12, z: row.z + row.nz * across + row.nx * slip, s, flat: STEPS.flat, r: rng() * 6.28 };
  });
}

/** Les saules qui cachent les deux bouts. */
function willowsOf(rows, { ground, rng }) {
  return [[rows[0], rows[1]], [rows[rows.length - 1], rows[rows.length - 2]]].flatMap(([end, next]) => {
    const out = { x: end.x - next.x, z: end.z - next.z };
    return WILLOWS.map(([along, across, s]) => {
      const x = end.x + out.x * along + end.nx * across;
      const z = end.z + out.z * along + end.nz * across;
      return { x, y: ground(x, z), z, s, r: rng() * 6.28, species: 'willow' };
    });
  });
}

function stonesOf(rows, { color, moss }, tools) {
  const sunk = (p) => ({ flat: STONE.flat, ...p, y: p.y + p.s * 0.1 });
  const small = [...alongside(rows, SIZES.pebble, false, tools), ...alongside(rows, SIZES.stone, true, tools)].map(sunk);
  const look = { color: new THREE.Color(color), moss: new THREE.Color(moss), grain: STONE.grain };
  return [
    boulders([...small, ...steppingStones(rows, tools.rng)], { ...look, detail: 1, shapes: 1, shadow: false }),
    boulders(alongside(rows, SIZES.rock, true, tools).map(sunk), { ...look, detail: 3, shapes: 1 }),
  ];
}

/** La hauteur (m) de l'eau en (x, z), ou null au sec. */
function waterUnder(rows, x, z) {
  const near = (p) => (p.x - x) ** 2 + (p.z - z) ** 2;
  const row = rows.reduce((best, p) => (near(p) < near(best) ? p : best));
  const across = (x - row.x) * row.nx + (z - row.z) * row.nz;
  if (Math.abs(across) > row.half * ANKLE || near(row) > (row.half + 1) ** 2) return null;
  return row.level + row.lean * across;
}

/**
 * Le ruisseau qui coupe l'étape a → b : { group, ford { x, z, dir }, rows, sedge, willows, waterAt(x, z), ripple(x, z) }.
 * land : { heightAt, isFree, ground (le sol dessiné) } (brookCourse.js, drawnGround.js) ; stone : { color, moss }, la pierre
 * du pays ; isCold : il gèle ici, l'hiver ; avoid : le gué n'est pas à côté. waterAt : la hauteur de l'eau, ou null au sec.
 */
export function brook(land, a, b, { stone, seed = 1, isCold = false, avoid = [] }) {
  const { ford, rows } = brookCourse(land, a, b, avoid);
  const tools = { ground: land.ground, rng: mulberry32(seed) };
  const material = brookMaterial(isCold);
  const water = new THREE.Mesh(brookRibbon(rows, land.ground), material);
  water.renderOrder = ORDER;
  water.receiveShadow = true;
  const group = new THREE.Group();
  group.add(water, ...stonesOf(rows, stone, tools));
  return {
    group, ford, rows, sedge: sedgeOf(rows, tools), willows: willowsOf(rows, tools), ripple: material.userData.ripple,
    waterAt: (x, z) => waterUnder(rows, x, z),
  };
}
