// Le ruisseau de la balade guidée (avant : un rectangle bleu à plat sur l'herbe) : un lit de galets, une eau claire qui
// court, des pierres et de l'herbe haute sur ses berges, des saules à ses deux bouts. Il se traverse au gué.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { boulders } from '../models/boulders.js';
import { brookPath } from './brookPath.js';
import { bedGeometry, crossings, waterGeometry } from './brookRibbon.js';
import { brookWaterMaterial, pebbleMaterial } from './brookMaterials.js';

const FORD = 2.8; // (m de part et d'autre du chemin : rien de plus gros qu'un galet)
const STONE = { color: 0x8c857a, grain: 3.4, perMeter: { high: 2.6, low: 1.5 }, small: [0.05, 0.13], mid: [0.12, 0.3], flat: 0.62 };
const ROCK = { size: [0.34, 0.72], share: 0.16, away: 4.5, detail: 3 };
const SEDGE = { perMeter: { high: 1.5, low: 0.8 }, size: [0.5, 0.95] }; // (l'herbe haute du bord)
const WILLOWS = [[0.8, -1.6, 1.25], [2.6, 1.9, 1.05], [-0.8, 0.7, 0.9]]; // (à chaque bout : au fil de l'eau, en travers, taille)
const EDGE = 0.3; // (m : on a les pieds dans l'eau un peu avant son milieu)

const between = ([a, b], k) => a + (b - a) * k;

/** Une place au bord de l'eau : row (crossings), side (-1 ou 1), out (m hors de l'eau). */
function beside(row, side, out, heightAt) {
  const across = side * (row.half + out);
  const x = row.x + row.nx * across;
  const z = row.z + row.nz * across;
  return { x, y: heightAt(x, z), z };
}

/** Les pierres des berges (petites au gué) et quelques gros blocs plus loin. */
function stonesOf(rows, heightAt, rng) {
  const small = [];
  const rocks = [];
  const count = Math.round(rows[rows.length - 1].s * STONE.perMeter[gfx.quality === 'high' ? 'high' : 'low']);
  for (let i = 0; i < count; i++) {
    const row = rows[Math.floor(rng() * rows.length)];
    const isFord = Math.abs(row.away) < FORD;
    const isRock = Math.abs(row.away) > ROCK.away && rng() < ROCK.share;
    const s = between(isRock ? ROCK.size : isFord ? STONE.small : STONE.mid, rng() ** 1.6);
    const at = beside(row, rng() < 0.5 ? -1 : 1, isRock ? 0.1 + rng() * 0.8 : (rng() - 0.42) * 0.8, heightAt);
    (isRock ? rocks : small).push({ ...at, y: at.y + s * 0.12, s, flat: STONE.flat, r: rng() * 6.28 });
  }
  return { small, rocks };
}

/** L'herbe haute des berges et les saules des deux bouts, pour les bois de la balade (models/grove.js). */
function plantsOf(rows, heightAt, rng) {
  const sedge = [];
  const count = Math.round(rows[rows.length - 1].s * SEDGE.perMeter[gfx.quality === 'high' ? 'high' : 'low']);
  for (let i = 0; i < count; i++) {
    const row = rows[Math.floor(rng() * rows.length)];
    if (Math.abs(row.away) < FORD) continue;
    sedge.push({ ...beside(row, rng() < 0.5 ? -1 : 1, 0.25 + rng() * 0.7, heightAt), s: between(SEDGE.size, rng()), r: rng() * 6.28 });
  }
  const willows = [[rows[0], rows[1]], [rows[rows.length - 1], rows[rows.length - 2]]].flatMap(([end, next]) => {
    const out = { x: end.x - next.x, z: end.z - next.z };
    return WILLOWS.map(([along, across, s]) => {
      const x = end.x + out.x * along + end.nx * across;
      const z = end.z + out.z * along + end.nz * across;
      return { x, y: heightAt(x, z), z, s, r: rng() * 6.28, species: 'willow' };
    });
  });
  return { sedge, willows };
}

/**
 * Le ruisseau qui coupe l'étape a → b : { group, ford { x, z, dir }, sedge, willows, contains(x, z), waterAt(x, z) }.
 * land : { heightAt, isFree } (brookPath.js). waterAt : la hauteur de l'eau, ou null au sec.
 */
export function brook(land, a, b, seed = 1) {
  const { heightAt } = land;
  const path = brookPath(land, a, b);
  const rows = crossings(path.points, heightAt);
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const bed = new THREE.Mesh(bedGeometry(rows, heightAt), pebbleMaterial());
  const water = new THREE.Mesh(waterGeometry(rows), brookWaterMaterial());
  bed.renderOrder = 1;
  water.renderOrder = 2;
  for (const mesh of [bed, water]) mesh.receiveShadow = true;
  const { small, rocks } = stonesOf(rows, heightAt, rng);
  group.add(bed, water, boulders(small, { color: new THREE.Color(STONE.color), grain: STONE.grain, detail: 1, shapes: 2, shadow: false }),
    boulders(rocks, { color: new THREE.Color(STONE.color), grain: STONE.grain, detail: ROCK.detail, shapes: 2 }));
  const waterAt = (x, z) => rows.find((p) => Math.hypot(x - p.x, z - p.z) < p.half + EDGE)?.y ?? null;
  return { group, ford: path.ford, ...plantsOf(rows, heightAt, rng), waterAt, contains: (x, z) => waterAt(x, z) !== null };
}
