// 👆 Ce qui est devant gagne : une bête, quelqu'un ou un mur entre la caméra et ce que le doigt vise (sa voiture, un passant).

import * as THREE from 'three';

const PAST = 0.3; // (m) : juste derrière le point touché, est-on dans un bâtiment ?

/** Les bêtes et les gens que l'on peut toucher. */
function living({ entities, helpers, trailGuide, clients, ridingSchool, dogTrainer }) {
  const visits = [clients, ridingSchool, dogTrainer].map((o) => o?.visitor).filter(Boolean);
  const animals = [...entities.values()].filter((e) => !e.bagged && !e.inside && !e.ridden);
  const people = [...(helpers?.values() ?? []), ...(trailGuide?.visitors ?? []), ...visits.flatMap((v) => [v.npc, v.e])];
  return [...animals, ...people].filter((o) => o?.root).map((o) => o.root);
}

/** Le doigt touche-t-il autre chose avant cette distance ? Un feuillage ne compte pas : on voit au travers. */
export function isCovered(game, raycaster, distance) {
  const isBefore = (h) => !h.object.isSprite && h.distance < distance;
  if (raycaster.intersectObjects(living(game), true).some(isBefore)) return true;
  const p = new THREE.Vector3();
  const isWall = (h) => {
    raycaster.ray.at(h.distance + PAST, p);
    return game.world.insideBuilding(p.x, p.y, p.z);
  };
  return raycaster.intersectObject(game.world.group, true).some((h) => isBefore(h) && isWall(h));
}
