// Les arbres des lointains (farHills.js, mountains.js) : des silhouettes (treeFar.js) aux essences du pays (essences.js).
// Dans les bois, des pans de forêt serrés d'où pointent les conifères ; le long des champs, des bouts de haie qui se
// touchent. Un appel de dessin par secteur.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { SEA_LEVEL } from '../../sim/shore.js';
import { farTintOf, pickByWeight, SPECIES, tintOf, woodsOf } from './essences.js';
import { noise3 } from './shapes.js';
import { farCellOf, farTreeMaterial, farTreeMesh, groupCellOf } from './treeFar.js';

// Silhouettes des bois lointains : nombre, distance (m) au-delà de laquelle la brume les efface, taille d'un arbre (m).
const TREES = { high: 5200, low: 3000 };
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
// Essences qui font un couvert continu : un pan de bois entier par silhouette, plus ou moins grand, et sa demi-largeur (m).
const CANOPY = new Set(['oak', 'beech', 'maple', 'birch', 'aspen', 'cherry', 'redMaple']);
const COPSE = { size: [0.8, 1.2], half: 9 };
// Haies : un bout tous les tant de mètres, sa taille, sa demi-largeur (m), et la part de ceux qui manquent.
const HEDGE = { step: 7, size: [0.75, 1.3], half: 5, gaps: 0.06 };
// La haie du bout du pré : à at m du centre, juste avant la fin du terrain et hors d'atteinte de la joueuse (elle s'arrête
// à 180 m : World.resolveCollisions) ; elle serpente (stray, m), et devient bosquet où le bruit dépasse copse (low : plus
// bas que ceux des collines, il est tout près).
const BORDER = { at: 200, step: 7.5, stray: 6, gaps: 0.1, copse: 0.6, low: 0.8 };
// Hauteur (m) d'une silhouette d'arbre à l'échelle 1.
const MODEL_HEIGHT = 9;
// Dans un bois, on ne voit pas les fûts : les feuillus s'enfoncent de cette part de leur taille.
const TRUNK_SUNK = 0.2;
const SUNK = 0.7;
// Lisière : une rangée serrée au pied même des collines, où le sol monte d'un coup (un pan tous les tant de mètres, posé
// à y, au creux du talus, si la pente est boisée look m plus haut).
const FOOT_ROW = { step: 9, look: 8, y: -3.4 };
// Part de brume gardée par beau temps (celle des pentes qui les portent).
const HAZE_SHARE = '0.64';

const between = ([a, b], t) => a + (b - a) * t;

/** La teinte d'une silhouette : son essence, plus ou moins sombre. */
const shadeOf = (species, { season, rng }) => new THREE.Color(farTintOf(species, tintOf(species, season, rng()))).multiplyScalar(0.36 + rng() * 0.3);

/** Les feuillus d'un mélange d'essences : ceux des haies. */
const canopyOf = (mix) => Object.fromEntries(Object.entries(mix).filter(([key]) => CANOPY.has(key)));

/** Le sol sous une silhouette large (demi-largeur half, m), vue depuis la ferme : le plus bas de ses deux bouts. */
function lowGround({ x, z }, half, heightAt) {
  const r = Math.hypot(x, z) || 1;
  const [ax, az] = [x / r, z / r];
  return Math.min(heightAt(x, z), heightAt(x - az * half, z + ax * half), heightAt(x + az * half, z - ax * half));
}

/** Un groupe d'arbres serrés (kind : 'copse' ou 'hedge'), à l'échelle size. */
function groupAt(spot, kind, { species, size, half }, land) {
  return {
    ...spot, y: lowGround(spot, half * size, land.heightAt) - SUNK, wide: size, high: size,
    cell: groupCellOf(kind, species, land.season, land.rng()), color: shadeOf(species, land),
  };
}

/** Un arbre seul, de size m de haut. */
function treeAt(spot, { species, size }, land) {
  const { form, shapes, size: [w, h] } = SPECIES[species];
  const k = size / MODEL_HEIGHT;
  return {
    ...spot, y: land.heightAt(spot.x, spot.z) - SUNK - (form === 'broad' ? TRUNK_SUNK * size * h : 0), wide: k * w * (0.95 + land.rng() * 0.35), high: k * h,
    cell: farCellOf(species, shapes[Math.floor(land.rng() * shapes.length)], land.season), color: shadeOf(species, land),
  };
}

/** Les bois : au hasard des pentes boisées, plus serrés au pied, où la pente monte le plus vite. */
function woodSpots(landAt, land, { r0, fields, sea, quality }) {
  const { rng, mix, heightAt } = land;
  const list = [];
  const spill = () => (rng() - 0.5) * 2 * EDGE_SPILL * rng();
  for (let k = 0; k < TREES[quality]; k++) {
    for (let guard = 0; guard < TREE_TRIES; guard++) {
      const a = rng() * Math.PI * 2;
      const r = r0 + 1 + rng() ** 1.8 * TREES_REACH[quality];
      const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      if (!landAt(spot.x + spill(), spot.z + spill()).wood) continue;
      const y = heightAt(spot.x, spot.z);
      if ((!fields && y > TREE_LINE) || (sea && y < SEA_LEVEL + ABOVE_SEA)) continue;
      const species = pickByWeight(mix, rng());
      list.push(CANOPY.has(species)
        ? groupAt(spot, 'copse', { species, size: between(COPSE.size, rng()), half: COPSE.half }, land)
        : treeAt(spot, { species, size: between(TREE_SIZE, rng()) }, land));
      break;
    }
  }
  return list;
}

/** La lisière du bas : elle cache le talus qui borde le pré. */
function footRow(landAt, land, { r0, sea }) {
  const { rng, mix } = land;
  const count = sea ? 0 : Math.floor((Math.PI * 2 * r0) / FOOT_ROW.step);
  const row = Array.from({ length: count }, (_, i) => {
    const a = ((i + rng() * 0.6) / count) * Math.PI * 2;
    const at = (r) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    const [spot, uphill, species] = [at(r0 + 0.3), at(r0 + FOOT_ROW.look), pickByWeight(mix, rng())];
    if (!landAt(uphill.x, uphill.z).wood || !CANOPY.has(species)) return null;
    return { ...groupAt(spot, 'copse', { species, size: between(COPSE.size, rng()), half: 0 }, land), y: FOOT_ROW.y };
  });
  return row.filter(Boolean);
}

/** Les haies : un bout par case d'un quadrillage qu'une haie traverse, posé sur elle. */
function hedgeSpots(landAt, land, { r0, sea, quality }) {
  const { rng, mix, heightAt } = land;
  const leafy = canopyOf(mix);
  const list = [];
  const { step } = HEDGE;
  const reach = r0 + TREES_REACH[quality];
  for (let gx = -reach; gx < reach; gx += step) {
    for (let gz = -reach; gz < reach; gz += step) {
      if (Math.hypot(gx, gz) < r0 - 2 * step || Math.hypot(gx, gz) > reach) continue;
      const inCell = Array.from({ length: 9 }, (_, i) => ({ x: gx + ((i % 3) / 3) * step, z: gz + (Math.floor(i / 3) / 3) * step }));
      const on = inCell.filter(({ x, z }) => Math.hypot(x, z) > r0 && landAt(x, z).hedge);
      if (!on.length || rng() < HEDGE.gaps) continue;
      const spot = on[Math.floor(on.length / 2)];
      if (sea && heightAt(spot.x, spot.z) < SEA_LEVEL + ABOVE_SEA) continue;
      list.push(groupAt(spot, 'hedge', { species: pickByWeight(leafy, rng()), size: between(HEDGE.size, rng()), half: HEDGE.half }, land));
    }
  }
  return list;
}

/** La haie du bout du pré, sur les quatre côtés du terrain (rim(x, z) : sa hauteur). */
function borderHedge(land, { rim, seed }) {
  const { rng, mix } = land;
  const leafy = canopyOf(mix);
  const { at, step, stray } = BORDER;
  const list = [];
  for (let k = 0; k < 4 * Math.floor((2 * at) / step); k++) {
    const side = k % 4;
    const along = (Math.floor(k / 4) + rng() * 0.4) * step - at;
    const across = at + (noise3(along * 0.02, side * 7.3, seed) - 0.5) * 2 * stray;
    const [x, z] = [[along, across], [along, -across], [across, along], [-across, along]][side];
    if (rng() < BORDER.gaps) continue;
    const isCopse = noise3(along * 0.021, side * 5.1 + 40, seed) > BORDER.copse;
    const [kind, { size, half }] = isCopse ? ['copse', COPSE] : ['hedge', HEDGE];
    list.push(groupAt({ x, z }, kind, { species: pickByWeight(leafy, rng()), size: between(size, rng()) * (isCopse ? BORDER.low : 1), half }, { ...land, heightAt: rim }));
  }
  return list;
}

/** Les silhouettes par secteur, les plus proches de la ferme d'abord (celles qu'elles cachent ne coûtent rien). */
function bySector(trees) {
  const lists = Array.from({ length: SECTORS }, () => []);
  const turn = ({ x, z }) => (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1;
  for (const t of trees) lists[Math.floor(turn(t) * SECTORS)].push(t);
  return lists.map((list) => list.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)));
}

/**
 * Sème les arbres des bois et des haies sur les pentes tournées vers la ferme. landAt(x, z) → { wood, hedge } ; opts :
 * { r0 (pied des pentes, m), seed, heightAt, fields (campagne), hedges (pays de haies), rim (hauteur du terrain du lieu),
 * season, snowy, quality, sea, woods (essences.js) }.
 */
export function farWoods(landAt, opts) {
  const g = new THREE.Group();
  const mat = farTreeMaterial({ capped: opts.snowy, haze: HAZE_SHARE });
  const land = { rng: mulberry32(Math.floor(opts.seed * 1000) + 5), mix: woodsOf(opts.woods).far, season: opts.season, heightAt: opts.heightAt };
  const trees = woodSpots(landAt, land, opts);
  if (opts.fields) trees.push(...footRow(landAt, land, opts));
  if (opts.hedges && Object.keys(canopyOf(land.mix)).length) trees.push(...hedgeSpots(landAt, land, opts), ...(opts.rim && !opts.sea ? borderHedge(land, opts) : []));
  for (const list of bySector(trees)) {
    if (!list.length) continue;
    const im = farTreeMesh(list.length, mat);
    list.forEach((t, i) => im.userData.put(i, t));
    im.userData.noOccluder = true;
    g.add(im);
  }
  return g;
}
