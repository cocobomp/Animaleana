// Le rebond du sol sous les animaux, dans les scènes de soin dehors. La lumière qui remonte sous un ventre ou un menton
// a la couleur du sol qu'il y a vraiment là (dalles du jardin, herbe du pré, sable du rond, paille, neige), et elle est
// faible : ce sol est dans l'ombre de l'animal. (Un vert de pré, partout et à pleine force, faisait luire tous les
// ventres clairs en jaune-vert, même sur la neige ou sur les dalles.)
import * as THREE from 'three';

/** Nom du sol dans World.envScene, le ciel « photographié » pour les reflets (sa clarté du moment : userData.daylight). */
export const ENV_GROUND = 'env-ground';

/** Couleur renvoyée par chaque sol. */
export const FLOOR_BOUNCE = { grass: 0x68694f, slabs: 0x8a8478, sand: 0x94845f, straw: 0x8d7a56, snow: 0xb4bcc6 };

/** Part de lumière que renvoie encore un sol à l'ombre de l'animal. */
const OWN_SHADOW = 0.72;

/** Couleur du rebond : floor, le sol du décor (clé de FLOOR_BOUNCE) ; hasSnow : il est sous la neige. */
export function floorBounce(floor = 'grass', hasSnow = false) {
  return new THREE.Color(hasSnow ? FLOOR_BOUNCE.snow : FLOOR_BOUNCE[floor] ?? FLOOR_BOUNCE.grass).multiplyScalar(OWN_SHADOW);
}
