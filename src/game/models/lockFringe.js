// Où une bête à poil long est frangée : tronc et pattes, communs aux chiens et aux chats (dogLocks.js, catLocks.js). Chaque
// fonction donne, en un point de la peau au repos, la densité des mèches du contour, leur relevé, leur longueur (×), leur
// retombée et leur roulis. land : repères du corps (hipZ, shZ, bellyY, topY, elbowY ; m, z vers le nez, y vers le haut).
import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Mèches tournées autour de leur fil (rad) dans une frange vue par la tranche (queue, ventre, arrière des pattes) : à plat, de profil, on ne voyait que des épines. */
export const ROLL = { flat: 0.15, fringe: 1 };

/** Membre : une frange derrière, longue en haut (culottes, coude), rien devant ni au pied. */
export function legFringe(land, { y, ny, nz }) {
  const behind = (1 - smooth(nz, -0.75, 0.05)) * (1 - smooth(ny, 0.25, 0.7)); // (pas sur la croupe : elle se hérissait)
  const high = smooth(y, land.elbowY * 0.3, land.elbowY * 0.8);
  return { dense: behind * mix(0.7, 2.6, high) + 0.35 * high, lift: mix(0.3, 0.42, behind), long: mix(0.75, 1, high), droop: 0.3 * behind, roll: mix(ROLL.flat, ROLL.fringe, behind) };
}

/** Tronc : tablier au poitrail, rideau au ventre, culottes derrière ; quelques pointes sur le dos et les flancs. */
export function trunkFringe(land, { y, z, nx, ny, nz }) {
  const u = (z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (y - land.bellyY) / (land.topY - land.bellyY);
  const under = (1 - smooth(h, 0.02, 0.3)) * (1 - smooth(ny, -0.6, 0.1));
  const chest = smooth(u, 0.8, 1.05) * (1 - smooth(ny, 0.3, 0.8));
  const middle = 1 - Math.abs(nx);
  const rump = (1 - smooth(u, -0.25, 0.05)) * (1 - smooth(nz, -0.6, 0));
  const top = smooth(ny, 0.6, 0.95);
  return {
    dense: 0.25 + 0.35 * top + 3.2 * under + (0.5 + 1.9 * middle) * chest + 1.6 * rump, lift: mix(0.16, 0.34, Math.max(under, rump, middle)) + 0.14 * under,
    long: 0.75 + 0.2 * Math.max(under, chest, rump), droop: 0.3 * Math.max(under, chest),
    roll: mix(ROLL.flat, ROLL.fringe, Math.max(under, rump, 0.6 * chest)),
  };
}
