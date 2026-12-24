// 🌳 Les couronnes des arbres de la place, pour la caméra (rig.occluders) : elle passe devant, jamais dans les feuilles.
// De simples boules, jamais dessinées.

import * as THREE from 'three';

import { BENCH_TREES, FIR_AT } from './townPlaces.js';

// Une couronne à l'échelle 1 (m) : la hauteur de son milieu et ses rayons. Un arbre en feuilles (broadTrees.js), le sapin.
const LEAFY = { y: 5.3, across: 3.8, up: 3.4 };
const FIR = { y: 3.9, across: 1.75, up: 3.2 };

const CLOSEST = 0.7; // (m) : la caméra s'approche d'elle jusque-là, si l'arbre est juste derrière

const ball = new THREE.IcosahedronGeometry(1, 2);

function crown({ x, z, s = 1 }, { y, across, up }) {
  const o = new THREE.Mesh(ball);
  o.position.set(x, y * s, z);
  o.scale.set(across * s, up * s, across * s);
  o.updateMatrixWorld();
  o.userData.closest = CLOSEST;
  return o;
}

/** Celles de la saison : l'hiver, les arbres sont nus, il reste le grand sapin. */
export const treeCrowns = (season) => (season === 'winter' ? [crown(FIR_AT, FIR)] : BENCH_TREES.map((tree) => crown(tree, LEAFY)));
