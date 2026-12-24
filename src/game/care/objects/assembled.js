// Un petit objet fait de plusieurs pièces : une seule géométrie, donc un seul appel de dessin, par matière.

import * as THREE from 'three';

import { MeshBatch } from '../../models/shapes.js';

/** build(b, g) : pose les pièces dans le lot b (MeshBatch) ; g : le groupe rendu, pour ce qui bouge. */
export function assembled(keep, build, { shadow = true } = {}) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  build(b, g);
  for (const mesh of b.build(g, { shadow })) keep(mesh.geometry);
  return g;
}
