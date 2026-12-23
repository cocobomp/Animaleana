// Petits objets qui font vivre la cour, collés aux murs des bâtiments où l'on entre (maison, écurie, sellerie) :
// pots de fleurs et banc devant la maison, tonneaux et bottes de foin devant l'écurie, lanternes sur poteau à côté des
// portes (elles s'allument la nuit). Tout est à moins de 0,7 m d'un mur, là où le joueur et les animaux ne
// passent jamais (le collider du bâtiment les repousse avant). Au milieu de la cour : un arbre dans sa bordure de pierres,
// un abreuvoir en pierre et une barre d'attache, hors des passages, avec leurs petits obstacles (yardColliders).

import { MeshBatch } from './models/shapes.js';
import { addWestDecor } from './westDecor.js'; // verger et potager d'une ferme sans écurie
import { bale, barrel, bench, CURB_RADIUS, flowerPot, hitchRail, lampPost, planter, stoneTrough, treeRing, yardMaterials } from './yardProps.js';

/** Point du monde à partir d'un point du repère d'un bâtiment (lx le long de la façade, lz vers la porte). */
const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });

/** L'arbre de la cour (World.build le plante), l'abreuvoir en pierre et la barre d'attache : au large des passages. */
export const YARD_TREE = { x: -4.6, z: 1.2, scale: 1.3, rot: 1.1 };
const YARD_TROUGH = { x: -11.2, z: 3.6, rot: 0.25 };
const HITCH = { lx: 5.4, out: 1.25, len: 2.6 }; // (repère de l'écurie : le long de sa façade, loin de la porte)

/** Les obstacles de la cour (petits : on les contourne), à ajouter aux colliders du monde. */
export function yardColliders(world) {
  const out = [
    { x: YARD_TREE.x, z: YARD_TREE.z, hw: CURB_RADIUS + 0.15, hd: CURB_RADIUS + 0.15, small: true },
    { x: YARD_TROUGH.x - 0.2, z: YARD_TROUGH.z, hw: 1.25, hd: 0.6, small: true },
  ];
  const stable = world.interiors?.stable;
  if (stable) {
    const p = toWorld(stable, HITCH.lx + 0.4, stable.d / 2 + HITCH.out + 0.15);
    const isTurned = Math.abs(stable.s) > 0.5;
    out.push({ x: p.x, z: p.z, hw: isTurned ? 0.55 : HITCH.len / 2 + 0.9, hd: isTurned ? HITCH.len / 2 + 0.9 : 0.55, small: true });
  }
  return out;
}

/**
 * Ajoute les petits objets de la cour à group (à la maison seulement : les bâtiments où l'on entre en ont besoin).
 * world : pour la hauteur du sol (heightAt), les bâtiments (interiors) et les chemins (paths).
 * west : le plan du verger et du potager de l'ouest (src/sim/farmDecor.js), ou null.
 */
export function addFarmProps(world, group, west = null) {
  const { house, stable, tackroom } = world.interiors ?? {};
  if (!house) return;
  const b = new MeshBatch();
  const M = yardMaterials(b);
  const at = (bld, lx, lz) => {
    const p = toWorld(bld, lx, lz);
    return [p.x, p.z, world.heightAt(p.x, p.z)];
  };
  // Maison : un pot de chaque côté du perron, un banc sous la fenêtre de gauche.
  const hd = house.d / 2;
  for (const [lx, k] of [[-1.55, 0], [1.55, 2]]) {
    const [x, z, y] = at(house, lx, hd + 0.4);
    flowerPot(b, M, x, z, y, k);
  }
  {
    const [x, z, y] = at(house, -3.3, hd + 0.42);
    bench(b, M, x, z, y, house.rot);
  }
  if (M.put && world.quality === 'high') {
    // (les bottes à côté de la porte, l'arrosoir près du pot, une jardinière sous la fenêtre de droite)
    const [x, z, y] = at(house, 2.02, hd + 0.3);
    M.put('boots', [x, y, z], house.rot + 0.3, 0.95);
    const [cx, cz, cy] = at(house, -1.98, hd + 0.42);
    M.put('can', [cx, cy, cz], house.rot + 1.9, 1.2);
    planter(b, M, ...at(house, 3.3, hd + 0.34), house.rot);
  }
  // Écurie : tonneaux et bottes de foin de part et d'autre de la grande porte.
  if (stable) {
    const sd = stable.d / 2;
    for (const lx of [-2.9, -3.5]) barrel(b, M, ...at(stable, lx, sd + 0.38));
    for (const [lx, rot] of [[3.4, 0], [4.5, 0.2]]) {
      const [x, z, y] = at(stable, lx, sd + 0.4);
      bale(b, M, x, z, y, stable.rot + rot);
    }
    const [x, z, y] = at(stable, 4.0, sd + 0.4);
    bale(b, M, x, z, y + 0.42, stable.rot + 0.1);
  }
  // Sellerie : un tonneau et un pot.
  if (tackroom) {
    const td = tackroom.d / 2;
    barrel(b, M, ...at(tackroom, -1.5, td + 0.36));
    const [x, z, y] = at(tackroom, 2.0, td + 0.38);
    flowerPot(b, M, x, z, y, 1);
  }
  // Lanternes à côté des portes de l'écurie et de la sellerie (la maison a la sienne, au mur).
  for (const bld of [stable, tackroom].filter(Boolean)) {
    lampPost(b, M, group, at(bld, bld.door / 2 + 0.55, bld.d / 2 + 0.35));
  }
  // Le cœur de la cour : l'arbre et sa bordure, l'abreuvoir en pierre, la barre d'attache devant l'écurie.
  treeRing(b, M, YARD_TREE.x, YARD_TREE.z, world.heightAt(YARD_TREE.x, YARD_TREE.z));
  stoneTrough(b, M, YARD_TROUGH.x, YARD_TROUGH.z, world.heightAt(YARD_TROUGH.x, YARD_TROUGH.z), YARD_TROUGH.rot);
  if (stable) {
    const [x, z, y] = at(stable, HITCH.lx, stable.d / 2 + HITCH.out);
    b.local([x, y, z], stable.rot, () => hitchRail(b, M, HITCH.len));
  }
  if (west) addWestDecor(b, M, world, west);
  for (const mesh of b.build(group)) {
    // (téléphone : les petites plantes ne portent pas d'ombre)
    if (mesh.material.userData.plant && world.quality !== 'high') mesh.castShadow = false;
  }
}
