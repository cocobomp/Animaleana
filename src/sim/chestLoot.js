// 🎁 Ce qu'il y a dans le coffre surprise des défis du jour (src/sim/dailyChallenges.js) : un trésor, un tapis ou une
// couverture qui ne s'achète pas (reward: 'chest' dans src/sim/gear.js), en plus des pièces (en gestion seulement).
// - Tiré au hasard, mais toujours le même pour cette partie et ce jour (rejouer la journée ne change rien).
// - Jamais deux fois le même tant qu'il en reste un à trouver : d'abord ceux que tu n'as pas.
// - Les trésors dorés (goldenOnly) ne sont que dans le coffre doré (un jour sur 7) ; le coffre doré les donne d'abord.
// - Tout trouvé (pour ce coffre) : un câlin pour ton cheval (bond) ou de l'expérience (xp), au hasard du jour.
// Logique pure (tests/coffre-tresors.test.js) ; le jeu : Game.dailyTick ; l'écran : la carte des défis (src/ui/panels.js).
//
// Dans le profil (sauvegardé ; absent d'une ancienne partie, lu de façon tolérante) :
//   chestLoot : ['padCherry', …] (les trésors déjà trouvés, dans l'ordre)

import { seeded } from './rng.js';
import { GEAR, giveGear, parseKey } from './gear.js';

/** Les trésors du coffre : weight (plus c'est gros, plus il sort souvent) ; goldenOnly : seulement le coffre doré. */
export const CHEST_ITEMS = [
  { id: 'padCherry', weight: 3 },
  { id: 'padMint', weight: 3 },
  { id: 'padLemon', weight: 3 },
  { id: 'blanketCandy', weight: 3 },
  { id: 'padLilac', weight: 2 },
  { id: 'blanketForest', weight: 2 },
  { id: 'padStars', weight: 1, goldenOnly: true },
  { id: 'blanketRoyal', weight: 1, goldenOnly: true },
];

/** Tout trouvé : ce que vaut le coffre à la place (bond : +lien de ton cheval ; xp : le genre d'XP, src/sim/progress.js). */
export const CHEST_DUP = { bond: 5, xp: 'quest' };

/** Un trésor du coffre doré seulement ? */
export const goldenTreasure = (id) => !!CHEST_ITEMS.find((x) => x.id === id)?.goldenOnly;

const found = (profile) => (Array.isArray(profile?.chestLoot) ? profile.chestLoot : []);

/** Ce trésor est-il déjà à toi ? (trouvé dans un coffre, ou dans ta sellerie, à la maison ou en voyage) */
export function hasTreasure(profile, id) {
  if (found(profile).includes(id)) return true;
  return Object.entries(profile?.items ?? {}).some(([k, n]) => n > 0 && parseKey(k).id === id);
}

/** Combien de trésors du coffre tu as : { n, total }. */
export const treasureCount = (profile) => ({ n: CHEST_ITEMS.filter((x) => hasTreasure(profile, x.id)).length, total: CHEST_ITEMS.length });

/** Tirage pondéré (rng : entre 0 et 1). */
function pickWeighted(list, r) {
  const sum = list.reduce((s, x) => s + x.weight, 0);
  let at = r * sum;
  for (const x of list) {
    at -= x.weight;
    if (at < 0) return x;
  }
  return list[list.length - 1];
}

/**
 * Ce qu'il y a dans le coffre du jour day (golden : le coffre doré) : { item } (un trésor pas encore à toi) ou
 * { dup: 'bond' | 'xp' } (tout ce que ce coffre peut donner est déjà à toi). Ne change rien.
 */
export function rollChest(profile, day, golden = false) {
  const rng = seeded(`${profile?.id ?? profile?.name ?? ''}:chest:${day}`);
  const can = CHEST_ITEMS.filter((x) => GEAR[x.id] && (golden || !x.goldenOnly) && !hasTreasure(profile, x.id));
  const rare = golden ? can.filter((x) => x.goldenOnly) : [];
  const list = rare.length ? rare : can;
  if (list.length) return { item: pickWeighted(list, rng()).id };
  return { dup: rng() < 0.5 ? 'bond' : 'xp' };
}

/**
 * Ouvre le coffre (une fois par jour : Game.dailyTick) : le trésor va à la sellerie et il est noté. sizeOf(id) : sa
 * taille (celle de ton cheval ; undefined : la taille par défaut). Aussi en bac à sable (les objets y sont gratuits,
 * mais ceux-là ne s'achètent pas). Renvoie ce que rollChest a tiré.
 */
export function openChest(profile, day, golden = false, sizeOf = () => undefined) {
  const r = rollChest(profile, day, golden);
  if (r.item) {
    giveGear(profile, r.item, sizeOf(r.item) ?? undefined);
    profile.chestLoot = [...found(profile), r.item];
  }
  return r;
}
