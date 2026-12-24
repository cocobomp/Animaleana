// Le seul bouton de la fiche d'un objet de sellerie : que fait-il maintenant ? Acheter, le mettre à l'animal qui
// essaie, dire qu'il le porte déjà, ou combien de pièces il manque. Règles pures ; l'écran : src/ui/tackBuy.js.

import { GEAR, defaultSize, freeStock, gearPrice, isAway, ownedVariant, riderHelmet, sizeFor } from './gear.js';
import { isHandTool } from './groundworkGear.js';
import { canAfford } from './profile.js';

/** Un exemplaire libre pour cet animal : à sa taille, ou (à la maison) d'une taille que la sellière échange. */
export function freeFor(p, id, a) {
  if (!a) return false;
  if (freeStock(p, id, sizeFor(id, a) ?? undefined) > 0) return true;
  return !isAway(p) && (GEAR[id].sizes ?? []).some((s) => freeStock(p, id, s) > 0);
}

/** Déjà sur lui (ou sur ta tête), dans cette couleur ? same : l'objet seul, dans une autre couleur. */
function wornState(p, id, a, color) {
  const worn = GEAR[id].type === 'helmet' ? riderHelmet(p) : a?.gear?.[GEAR[id].slot];
  if (worn?.item !== id) return null;
  return !color || worn.color === color ? 'worn' : 'same';
}

/**
 * L'action du bouton : { kind, price, missing } — kind : 'worn' (il le porte), 'wear' (à toi : le mettre), 'mine' (à toi,
 * dans ta main : un stick, des plots…), 'reward' (ne se vend pas), 'short' (il manque des pièces), 'buy'. a : l'animal qui
 * essaie (null : aucun à qui ça va).
 */
export function tackAction(p, id, { a = null, color = null, size = null } = {}) {
  const def = GEAR[id];
  const price = gearPrice(id, size ?? defaultSize(id));
  const out = (kind, missing = 0) => ({ kind, price, missing });
  if (isHandTool(def) && ownedVariant(p, id) > 0) return out('mine');
  const state = wornState(p, id, a, color);
  if (state === 'worn') return out('worn');
  if (state === 'same') return out('wear');
  if (def.type === 'helmet' ? ownedVariant(p, id) > 0 : freeFor(p, id, a)) return out('wear');
  if (def.reward) return out('reward');
  return canAfford(p, price) ? out('buy') : out('short', price - (p.money ?? 0));
}
