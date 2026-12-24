// Ce que le sol (terrainMaterial.js) et les brins qui le couvrent (models/nearGrass.js) ont en commun : la lisière des
// chemins, où l'herbe s'avance en langues et en touffes sur la terre, et l'ombre que les brins font au sol.

import * as THREE from 'three';

/** Où le tapis de brins s'amincit puis finit (m de la caméra) ; NO_CARPET : aucun brin dessiné. */
export const NO_CARPET = [-2, -1];
export const carpetReach = { value: new THREE.Vector2(...NO_CARPET) };

/**
 * GLSL : groundEdge(tassé, détail à 5 m, détail à 14 m) — de 0 (le pré) à 1 (le chemin) ; l'herbe s'arrête à 0,5. tassé : la
 * carte du sol (groundMask.js), trop grosse pour une lisière ; les détails : terrainDetail (textures.js).
 */
export const GROUND_EDGE = `
float groundEdge(float packedBase, vec4 fine, vec4 mid) {
  float fray = (fine.g - 0.47) * 1.0 + (fine.r - 0.5) * 0.7 + (mid.g - 0.47) * 0.9;
  return packedBase + fray * (1.0 - abs(packedBase * 2.0 - 1.0));
}`;
