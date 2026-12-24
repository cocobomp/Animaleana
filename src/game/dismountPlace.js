// Du jeu à la règle (src/sim/dismountSpot.js) : le côté libre, d'après les murs, l'eau et les bêtes qui sont autour.
import { dismountSpot } from '../sim/dismountSpot.js';

/** (part de son rayon) la place au sol d'une bête qui n'est pas un cheval : un rond, celui de ses collisions. */
const FOOTPRINT = 0.6;

const bodyOf = (o) => (o.data.species === 'horse' ? o.bodyShape() : {
  x: o.position.x, z: o.position.z, heading: 0, half: 0, r: o.radius * FOOTPRINT,
});

/** Où player met pied à terre en descendant de mount : { x, z, side }. */
export function dismountPlace(player, mount) {
  const { world, heading, position } = player;
  const others = (player.others?.() ?? []).filter((o) => o !== mount && !o.inside && o.root.visible);
  return dismountSpot({ x: position.x, z: position.z, heading, scale: mount.scale ?? 1 }, {
    colliders: world.colliders ?? [],
    isWater: (x, z) => !!world.isWater?.(x, z),
    beasts: others.map(bodyOf),
  });
}
