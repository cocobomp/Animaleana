// Les arbres et buissons immobiles d'un décor sans promenade : fond d'une scène de soin, bord de route.

import * as THREE from 'three';

import { barkMaterial } from './barkMaterial.js';
import { leavesOf, pickByWeight, SPECIES, woodsOf } from './essences.js';
import { fill } from './treeFill.js';
import { treeMaterial } from './treeMaterial.js';
import { meshesOf, plantOne } from './treeMeshes.js';

// Combien de formes différentes au plus.
const STILL_KINDS = 3;
// Les deux détails (level de fill).
const DETAILS = ['near', 'mid'];

const frac = (x) => x - Math.floor(x);

/**
 * Des arbres posés une fois pour toutes : entiers en deçà de lodFrom m de l'origine, simples
 * au-delà ; variants : combien de formes différentes (0 : STILL_KINDS) ; mix, color : voir Grove.plant.
 */
export function stillWoods(type, spots, season, { capped, lodFrom, variants = 0, mix = woodsOf(type).mix, color = null }) {
  const g = new THREE.Group();
  const kinds = Object.entries(mix).flatMap(([species, w]) => SPECIES[species].shapes.map((shape, i) => ({ species, shape, w: w / (i + 1) })))
    .sort((a, b) => b.w - a.w).slice(0, variants || STILL_KINDS);
  const mats = { cards: treeMaterial({ capped }), bark: null };
  const weights = Object.fromEntries(kinds.map((k, i) => [i, k.w]));
  const lists = kinds.map(() => []);
  for (const p of spots) lists[+pickByWeight(weights, frac(p.r * 23.7 + p.s * 3.3))].push(p);
  kinds.forEach((kind, i) => {
    const tint = leavesOf(kind.species, season) ? color : null;
    const trees = lists[i].map((p) => ({ ...plantOne(p, { ...kind, season, tint }), level: Math.hypot(p.x, p.z) < lodFrom ? 0 : 1, part: 1 }));
    DETAILS.forEach((detail, level) => {
      const count = trees.filter((t) => t.level === level).length;
      if (!count) return;
      if (detail === 'near') mats.bark ??= barkMaterial(capped);
      const meshes = meshesOf({ ...kind, count, season }, detail, mats);
      fill(meshes, trees, level);
      g.add(...meshes);
    });
  });
  return g;
}
