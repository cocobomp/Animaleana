// La lanterne à la porte des bâtiments où l'on entre : son halo, la lumière sur le mur derrière elle et devant le seuil.

import * as THREE from 'three';

const HALO = 3.2; // (m)
const WALL = { r: 1.5, gain: 0.34 };
const POOL = { r: 3, gain: 0.42, ahead: 0.9 }; // (ahead : devant la marche)

/** world.interiors : les bâtiments, model.porch : { x, y, z, wall (face du mur) } dans leur repère, la porte vers +z. */
export function porchLamps(world) {
  return Object.values(world.interiors ?? {}).filter((b) => b.model.porch).map(({ model: { group, porch } }) => {
    const at = group.localToWorld(new THREE.Vector3(porch.x, porch.y, porch.z));
    const wall = group.localToWorld(new THREE.Vector3(porch.x, porch.y, porch.wall));
    const out = at.clone().sub(wall).normalize();
    const seat = at.clone().addScaledVector(out, POOL.ahead);
    return {
      x: at.x, y: at.y, z: at.z, size: HALO,
      pool: { r: POOL.r, gain: POOL.gain, x: seat.x, z: seat.z, y: world.heightAt(seat.x, seat.z) },
      wall: { ...WALL, x: wall.x, z: wall.z, nx: out.x, nz: out.z },
    };
  });
}
