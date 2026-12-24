// 🎄 L'hiver, le grand sapin de la place, à droite de l'animalerie (src/game/models/christmasFir.js).

import * as fir from '../models/christmasFir.js';
import { FIR_AT } from './townPlaces.js';

const PLACE = { ...FIR_AT, s: 0.74 };
const ROOM = 1.15; // (m : on passe à côté)

/** Où il pousse (voir kitForest). */
export const FIR_SPOT = fir.firSpot(PLACE);

/** La lueur de son étoile, le soir. */
export function firStar() {
  const { x, y, z } = fir.starSpot(PLACE.s);
  return { x: FIR_AT.x + x, y, z: FIR_AT.z + z };
}

export const firBranches = () => fir.firBranches(PLACE.s);

/** Ses décorations et son bac, dans le lot de la rue. */
export function dressFir(b, world) {
  fir.dressFir(b, PLACE);
  world.colliders.push({ x: FIR_AT.x, z: FIR_AT.z, hw: ROOM, hd: ROOM, equip: true });
}
