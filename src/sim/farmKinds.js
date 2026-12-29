// Les élevages de la ferme, choisis à la création de la partie (« Ta ferme ») : chevaux, vaches, moutons et chèvres,
// chiens et chats, lapins, poules. Seuls les animaux et les bâtiments des élevages choisis sont là au départ ; on en
// ajoute d'autres plus tard (Menu Ferme). profile.farmKinds : la liste choisie ; absente (anciennes parties) = tout.
// Les espèces proposées suivent ce choix (setFarmSpecies, src/sim/species.js) ; les bâtiments aussi (coreShown).
// Ce fichier ne dépend pas de la 3D, il est testé dans tests/farmKinds.test.js.

import { canAfford, spend } from './profile.js';
import { uid } from './rng.js';
import { speciesAvailable } from './species.js';

/**
 * species : les espèces de l'élevage ; icon : icône au trait (src/ui/iconShapes.js) ; price : prix pour l'ajouter
 * plus tard, en mode gestion (les installations arrivent avec) ; coop : l'élevage vient avec un poulailler.
 */
export const FARM_KINDS = {
  horses: { species: ['horse'], icon: 'horse', price: 400 },
  cows: { species: ['cow'], icon: 'cow', price: 300 },
  sheep: { species: ['sheep', 'goat'], icon: 'sheep', price: 250 },
  pets: { species: ['dog', 'cat'], icon: 'dog', price: 150 },
  rabbits: { species: ['rabbit'], icon: 'rabbit', price: 100 },
  hens: { species: [], icon: 'hen', price: 150, coop: true },
};
export const FARM_KIND_IDS = Object.keys(FARM_KINDS);
/** Coché d'avance sur l'écran « Ta ferme » : l'histoire du jeu commence par un cheval. */
export const DEFAULT_FARM_KINDS = ['horses'];
/**
 * Places du poulailler offert avec l'élevage de poules, à la maison (rot : quarts de tour, 3 = face à la cour).
 * La première est libre dans toute ferme neuve ; les suivantes servent quand on l'ajoute plus tard et qu'elle est prise.
 */
export const COOP_SPOTS = [{ x: 30, z: 20, rot: 3 }, { x: 28, z: 20, rot: 3 }, { x: 30, z: 0, rot: 3 }, { x: 28, z: -30, rot: 0 }, { x: -36, z: -6, rot: 1 }];
/** Sans chevaux, pas d'histoire du premier cheval : ces quêtes guident les premiers pas. */
const STARTER_QUESTS = ['adopt1', 'feed5', 'pet3'];

/**
 * La liste rangée : des élevages connus, sans doublon, dans l'ordre de FARM_KINDS.
 * null = tous (champ absent ou abîmé : une ancienne partie garde tout).
 */
export function normalizeFarmKinds(raw) {
  if (!Array.isArray(raw)) return null;
  const kinds = FARM_KIND_IDS.filter((id) => raw.includes(id));
  return kinds.length && kinds.length < FARM_KIND_IDS.length ? kinds : null;
}

/** Les élevages de la partie. */
export const farmKindsOf = (profile) => normalizeFarmKinds(profile?.farmKinds) ?? FARM_KIND_IDS;
export const hasFarmKind = (profile, id) => farmKindsOf(profile).includes(id);
/** Les élevages qu'on peut encore ajouter. */
export const missingFarmKinds = (profile) => FARM_KIND_IDS.filter((id) => !hasFarmKind(profile, id));

/** Les espèces des élevages de la partie ; null = toutes (rien à filtrer). */
export function farmSpeciesOf(profile) {
  const kinds = normalizeFarmKinds(profile?.farmKinds);
  return kinds ? kinds.flatMap((id) => FARM_KINDS[id].species) : null;
}

/**
 * Le mot des textes pour le bâtiment du bétail : 'cowshed' (« Étable ») dans une ferme qui a des vaches sans moutons
 * ni chèvres, sinon null (« Bergerie », comme toujours : les anciennes parties ne changent pas). Une espèce compte
 * quand elle est élevée ou déjà à la ferme (speciesAvailable). À donner à setTextVariant (src/i18n.js).
 */
export function penWord(profile) {
  const has = (sid) => speciesAvailable(profile, sid);
  return has('cow') && !has('sheep') && !has('goat') ? 'cowshed' : null;
}

/** Le poulailler offert, posé en spot (une des COOP_SPOTS), s'il n'y en a pas déjà un. */
function giveCoop(profile, spot) {
  profile.structures = profile.structures ?? [];
  if (profile.structures.some((s) => s.type === 'coop')) return;
  profile.structures.push({ id: uid(), type: 'coop', place: profile.home, ...spot });
}

/**
 * Création de la partie : la ferme arrive avec les élevages cochés (au moins un : sinon les chevaux).
 * Sans chevaux, les premières quêtes sont rejointes d'office.
 */
export function startFarm(profile, kinds) {
  const chosen = FARM_KIND_IDS.filter((id) => (kinds ?? []).includes(id));
  const list = chosen.length ? chosen : [...DEFAULT_FARM_KINDS];
  if (list.length === FARM_KIND_IDS.length) delete profile.farmKinds;
  else profile.farmKinds = list;
  if (list.includes('horses')) profile.starter = true; // 🐴 trois chevaux attendent dans la cour (src/sim/starterHorses.js)
  if (list.includes('hens')) giveCoop(profile, COOP_SPOTS[0]);
  const hasAnimals = list.some((id) => FARM_KINDS[id].species.length); // (que des poules : personne à adopter)
  if (!list.includes('horses') && hasAnimals && profile.quests && !profile.quests.joined.length) profile.quests.joined = [...STARTER_QUESTS];
  return profile;
}

/** Prix d'un élevage ajouté plus tard (gratuit en bac à sable). */
export const farmKindPrice = (profile, id) => (profile.mode === 'sandbox' ? 0 : FARM_KINDS[id].price);

/** Peut-on ajouter cet élevage ? reason : 'unknown' | 'owned' | 'money'. */
export function canAddFarmKind(profile, id) {
  if (!FARM_KINDS[id]) return { ok: false, reason: 'unknown' };
  if (hasFarmKind(profile, id)) return { ok: false, reason: 'owned' };
  const price = farmKindPrice(profile, id);
  if (!canAfford(profile, price)) return { ok: false, reason: 'money', price };
  return { ok: true, price };
}

/**
 * Ajoute un élevage : ses animaux sont proposés et ses bâtiments arrivent. On ne perd jamais rien.
 * coopSpot : où poser le poulailler offert avec les poules (une place libre trouvée par le jeu) ; sans place libre,
 * il attend au catalogue de la vue Construire.
 */
export function addFarmKind(profile, id, { coopSpot = null } = {}) {
  const check = canAddFarmKind(profile, id);
  if (!check.ok) return check;
  spend(profile, check.price);
  const kinds = [...farmKindsOf(profile), id];
  const all = normalizeFarmKinds(kinds) === null;
  if (all) delete profile.farmKinds;
  else profile.farmKinds = FARM_KIND_IDS.filter((k) => kinds.includes(k));
  if (FARM_KINDS[id].coop && coopSpot) giveCoop(profile, coopSpot);
  return { ok: true, price: check.price };
}
