// Dernière étape d'un bâtiment où l'on entre : ses pièces fusionnées par matière (une dizaine d'appels de dessin), ses
// fenêtres percées dans les murs, son ombre douce cuite (wallShade.js) et ses normales serrées (packNormals.js). À
// appeler une fois tout ajouté.

import * as THREE from 'three';

import { oneFoot } from './facade.js';
import { packNormals } from './packNormals.js';
import { bakeMeshes } from './tackModels.js';
import { shadeWalls } from './wallShade.js';

/** La place et le côté de chaque vitre (repère du bâtiment), notés avant la fusion : lueurs du soir (World.makeWindowGlow). */
function panesOf(root, glass) {
  const panes = [];
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh || o.material !== glass) return;
    const m = toRoot.clone().multiply(o.matrixWorld);
    panes.push({ at: new THREE.Vector3().setFromMatrixPosition(m), out: new THREE.Vector3(0, 0, 1).transformDirection(m) });
  });
  return panes;
}

/**
 * parts : { lower, upper, half, hinges } (groupes du bâtiment ; hinges : ses portes) ; glass : la matière des vitres ;
 * plan et walls : voir shadeWalls. Murs et toit s'effacent quand ils cachent le joueur (occluder).
 */
export function finishBuilding({ lower, upper, half = null, hinges = [] }, { glass, plan, walls }) {
  const panes = [lower, upper].map((root) => panesOf(root, glass));
  if (half) bakeMeshes(half);
  for (const hinge of hinges) bakeMeshes(hinge);
  [lower, upper].forEach((root, i) => {
    for (const mesh of bakeMeshes(root, null, { occluder: true })) if (mesh.material === glass) mesh.userData.panes = panes[i];
  });
  const roots = [lower, upper, ...hinges];
  const materials = new Set(walls); // (les murs d'abord : ce sont eux qui touchent le sol)
  for (const root of roots) root.traverse((o) => o.isMesh && materials.add(o.material));
  oneFoot([...materials]);
  shadeWalls(roots, plan, walls);
  for (const root of half ? [...roots, half] : roots) packNormals(root);
}
