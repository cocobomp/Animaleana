// Les matières communes du décor d'une balade : tout ce qui est du même bois ou de la même pierre part dans un même appel
// de dessin.

import * as THREE from 'three';

import { iron, plain, rawStone, wood, WOOD } from '../models/propKit.js';
import { rootBark } from './rootBark.js';

/** capped : la neige peut se poser ici (comme sur les arbres du lieu). */
export function palette(capped) {
  return {
    timber: wood(WOOD.grey, { rotate: true }), // (les poteaux : le fil monte)
    board: wood(WOOD.grey), // (les planches et les lisses : le fil suit leur longueur)
    stone: rawStone(0xa39a8a),
    iron: iron(),
    dark: plain(0x24221f, 0.9),
    bark: rootBark(capped),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), // (couleurs des sommets : tinted.js)
  };
}
