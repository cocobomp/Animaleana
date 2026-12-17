// Une tache (boue, poussière) posée sur le poil d'un animal des soins : une carte plate posée sur un corps bombé
// s'enfonçait dans le poil sur ses bords — coupée net par la robe, d'un trait droit — ou flottait au-dessus de lui.
// Ici la carte est une grille dont chaque sommet est reporté sur la robe (rayon lancé le long de la normale du point
// d'appui, sur le maillage figé de la scène : PickProxy de src/game/care/stage.js), juste au-dessus d'elle.

import * as THREE from 'three';

/** Mailles de la grille de la tache (de chaque côté : 25 rayons par tache, assez pour une tache de 20 cm). */
export const DECAL_GRID = 4;
/** Portée du rayon de chaque côté du sommet (m, × l'échelle de l'animal) et hauteur au-dessus du poil (m). */
const DECAL_FIT = { reach: 0.12, lift: 0.004 };

const _w = new THREE.Vector3();
const _ray = new THREE.Ray();

/**
 * Reporte chaque sommet de la carte mesh (déjà placée dans la scène, matrice du monde à jour) sur la robe de l'animal
 * (proxy : hitAll(ray)), le long de la normale n du point d'appui. Un sommet sans robe sous lui (bord du corps) garde
 * sa place. scale : échelle de l'animal. Renvoie le nombre de sommets reportés.
 */
export function conformDecal(mesh, n, proxy, scale = 1) {
  const reach = DECAL_FIT.reach * scale;
  const pos = mesh.geometry.attributes.position;
  mesh.updateMatrixWorld(true);
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    _w.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    _ray.origin.copy(_w).addScaledVector(n, reach);
    _ray.direction.copy(n).negate();
    const hit = proxy.hitAll(_ray).find((h) => h.distance < reach * 2);
    if (!hit) continue;
    _w.copy(hit.point).addScaledVector(n, DECAL_FIT.lift);
    mesh.worldToLocal(_w);
    pos.setXYZ(i, _w.x, _w.y, _w.z);
    moved++;
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  return moved;
}
