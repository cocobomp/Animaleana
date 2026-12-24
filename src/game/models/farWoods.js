// Les arbres des lointains (farHills.js, mountains.js) : des centaines de silhouettes (treeFar.js), aux essences du pays
// (essences.js), semées là où le lieu porte un bois ou une haie. Elles donnent leur relief aux bois et aux crêtes, en un
// appel de dessin par secteur.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { SEA_LEVEL } from '../../sim/shore.js';
import { pickByWeight, SPECIES, tintOf, woodsOf } from './essences.js';
import { farCellOf, farTreeMaterial, farTreeMesh } from './treeFar.js';

// Arbres des bois lointains : nombre, distance (m) au-delà de laquelle la brume les efface, taille (m).
// (beaucoup d'arbres de taille ordinaire : moins nombreux et plus gros, le bois devenait un tas de boules)
const TREES = { high: 7600, low: 4400 };
const TREES_REACH = { high: 180, low: 110 };
const TREE_SIZE = [6, 11];
const TREE_TRIES = 14;
// Bois découpés en secteurs autour de la ferme : ceux qui sont derrière la caméra ne sont pas dessinés.
const SECTORS = 6;
/** Lisière : des arbres débordent du bois de quelques mètres (m), et son sol ondule d'autant (pas de bord au cordeau). */
export const EDGE_SPILL = 11;
/** En montagne, plus d'arbres au-dessus de cette hauteur (m). */
export const TREE_LINE = 62;
// Au bord de la mer, pas d'arbre à moins de cette hauteur (m) au-dessus de l'eau.
const ABOVE_SEA = 4;
// Un arbre d'une haie, parmi ceux des bois ; hauteur (m) d'une silhouette à l'échelle 1.
const HEDGE_TREE = 0.6;
const MODEL_HEIGHT = 9;
// Dans un bois, on ne voit pas les fûts : les feuillus s'enfoncent de cette part de leur taille.
const TRUNK_SUNK = 0.2;
// Part de brume gardée par beau temps (celle des pentes qui les portent).
const HAZE_SHARE = '0.64';

/** Une essence du pays et sa silhouette, de size m de haut ; x, z, y : sa place ; rng : le hasard du lieu. */
function farTree({ x, y, z, size }, { mix, season, rng }) {
  const species = pickByWeight(mix, rng());
  const { form, shapes, size: [w, h] } = SPECIES[species];
  const shape = shapes[Math.floor(rng() * shapes.length)];
  const t = rng();
  const k = size / MODEL_HEIGHT;
  return {
    x, y: y - 0.7 - (form === 'broad' ? TRUNK_SUNK * size * h : 0), z, wide: k * w * (0.95 + t * 0.35), high: k * h,
    cell: farCellOf(species, shape, season),
    color: new THREE.Color(tintOf(species, season, rng())).multiplyScalar(0.6 + t * 0.45),
  };
}

/** Tire les arbres, un secteur par liste. */
function treeSpots(landAt, { r0, seed, heightAt, fields, quality, sea, season, woods }) {
  const rng = mulberry32(Math.floor(seed * 1000) + 5);
  const mix = woodsOf(woods).far;
  const lists = Array.from({ length: SECTORS }, () => []);
  const spill = () => (rng() - 0.5) * 2 * EDGE_SPILL * rng();
  for (let k = 0; k < TREES[quality]; k++) {
    for (let guard = 0; guard < TREE_TRIES; guard++) {
      const a = rng() * Math.PI * 2;
      // (plus serrés au pied, où la pente monte le plus vite)
      const r = r0 + 1 + rng() ** 1.8 * TREES_REACH[quality];
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const { wood, hedge } = landAt(x + spill(), z + spill());
      if (!wood) continue;
      const y = heightAt(x, z);
      if ((!fields && y > TREE_LINE) || (sea && y < SEA_LEVEL + ABOVE_SEA)) continue;
      const size = (TREE_SIZE[0] + rng() * (TREE_SIZE[1] - TREE_SIZE[0])) * (hedge ? HEDGE_TREE : 1);
      lists[Math.floor((a / (Math.PI * 2)) * SECTORS)].push(farTree({ x, y, z, size }, { mix, season, rng }));
      break;
    }
  }
  return lists;
}

/**
 * Sème les arbres des bois et des haies sur les pentes tournées vers la ferme. landAt(x, z) → { wood, hedge } ;
 * opts : { r0 (pied des pentes, m), seed, heightAt, fields (campagne), season, snowy, quality, sea, woods (essences.js) }.
 */
export function farWoods(landAt, opts) {
  const g = new THREE.Group();
  const mat = farTreeMaterial({ capped: opts.snowy, haze: HAZE_SHARE });
  for (const list of treeSpots(landAt, opts)) {
    if (!list.length) continue;
    const im = farTreeMesh(list.length, mat);
    list.forEach((t, i) => im.userData.put(i, t));
    im.userData.noOccluder = true;
    g.add(im);
  }
  return g;
}
