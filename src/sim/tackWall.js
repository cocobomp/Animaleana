// 🏇 Le mur de la sellerie de la ferme montre ce qu'on possède : un objet à toi prend la place d'un objet pas encore
// acheté, sur le même genre de support (porte-selle, crochet, barre, étagère). Règle seule, sans 3D.

import { GEAR, ownedVariant } from './gear.js';

/** Ce qu'on possède, dans l'ordre des achats. */
export function ownedGear(profile) {
  const ids = Object.keys(profile.items ?? {}).map((key) => key.split('@')[0]);
  return [...new Set(ids)].filter((id) => GEAR[id] && ownedVariant(profile, id) > 0);
}

/**
 * Quel objet sur quel emplacement : Map emplacement → objet. slots : [{ id, mount }] (id : l'objet exposé d'habitude) ;
 * mountOf(id) : le support qu'il faut à un objet. Un objet à toi ne cède jamais sa place.
 */
export function wallItems(slots, owned, mountOf) {
  const shown = new Map(slots.map((s) => [s.id, s.id]));
  const free = slots.filter((s) => !owned.includes(s.id)).reverse();
  for (const id of owned) {
    if (shown.has(id)) continue;
    const i = free.findIndex((s) => s.mount === mountOf(id));
    if (i < 0) continue;
    shown.set(free[i].id, id);
    free.splice(i, 1);
  }
  return shown;
}
