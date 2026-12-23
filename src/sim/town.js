// 🏘️ La petite ville : les règles. On y va dans sa voiture, avec ses chiens et ses chats, quand on veut ; on en revient
// une heure plus tard. Module pur (ni 3D ni écran) : qui peut venir, combien de temps passe, ce qui arrive sur la route,
// ce qu'on écrit dans la partie enregistrée (jamais la ville : les applis plus anciennes ne la connaissent pas).

export const TOWN_ID = 'ville';
/** Les animaux qui montent en voiture pour aller en ville. */
export const TOWN_SPECIES = ['dog', 'cat'];
/** Combien d'animaux au plus. */
export const TOWN_PETS_MAX = 4;
/** Le trajet (minutes du jeu), dans un sens. */
export const ROAD_MINUTES = 25;
/** La route à l'écran (s) : sa durée quand on laisse rouler, et le moment où l'événement du trajet se montre. */
export const ROAD_SECONDS = 38;
export const ROAD_EVENT_AT = 0.42;
/** Ce qu'on rencontre en route, un seul par trajet. */
export const ROAD_EVENTS = ['cows', 'tractor', 'train', 'ducks'];

/** En ville en ce moment ? */
export const inTown = (p) => p?.place === TOWN_ID;

/** Les souvenirs de la ville dans la partie (facultatifs : absents d'une ancienne partie). */
export function townState(p) {
  const s = p.town;
  if (!s || typeof s !== 'object' || Array.isArray(s)) p.town = { pets: null, trips: 0, event: null };
  return p.town;
}

/** Peut-il venir ? Les chiens et les chats de la ferme, présents et à elle (pas un pensionnaire ni un visiteur). */
export const canComeToTown = (p, a) => TOWN_SPECIES.includes(a.species) && a.location === p.home && !a.client && !a.guest;

/** Ses chiens puis ses chats qui peuvent venir. */
export function townPets(p) {
  const list = (p.animals ?? []).filter((a) => canComeToTown(p, a));
  return TOWN_SPECIES.flatMap((s) => list.filter((a) => a.species === s));
}

/**
 * Qui est coché en ouvrant « Qui vient avec toi ? » : les mêmes que la dernière fois ; la première fois, celui dont
 * elle est le plus proche. Une liste vide choisie exprès (partir seule) est gardée aussi.
 */
export function chosenPets(p) {
  const can = townPets(p);
  const last = townState(p).pets;
  if (Array.isArray(last)) {
    const kept = can.filter((a) => last.includes(a.id)).slice(0, TOWN_PETS_MAX);
    if (kept.length || !last.length) return kept.map((a) => a.id);
  }
  const best = [...can].sort((x, y) => (y.bond ?? 0) - (x.bond ?? 0))[0];
  return best ? [best.id] : [];
}

/** Touche un portrait : il vient, ou il reste. Renvoie la nouvelle liste (la même si la voiture est pleine). */
export function togglePet(ids, id) {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= TOWN_PETS_MAX ? ids : [...ids, id];
}

/** Le départ : retient qui vient, et tire ce qu'on rencontrera (jamais deux fois de suite la même chose). */
export function planRoad(p, ids, rng = Math.random) {
  const s = townState(p);
  s.pets = [...ids];
  s.event = pickRoadEvent(s.event, rng);
  return { pets: s.pets, event: s.event };
}

export function pickRoadEvent(last, rng = Math.random) {
  const list = ROAD_EVENTS.filter((e) => e !== last);
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** L'arrivée en ville : la joueuse et ses animaux y sont. Ne compte pas comme un voyage (ni visited, ni trophées). */
export function arriveInTown(p, ids) {
  const s = townState(p);
  s.trips = (s.trips ?? 0) + 1;
  for (const a of p.animals) {
    if (!ids.includes(a.id)) continue;
    a.location = TOWN_ID;
    a.following = true;
    delete a.pos;
  }
  p.place = TOWN_ID;
}

/** Le retour : tout le monde est à la ferme (aussi quand on quitte le jeu en ville : townHomeCopy). */
export function comeHome(p) {
  for (const a of p.animals) {
    if (a.location !== TOWN_ID) continue;
    a.location = p.home;
    a.following = false;
    delete a.pos;
  }
  if (inTown(p)) p.place = p.home;
}

// Les champs qui disent où est quelque chose (animal, photo, souvenir…).
const PLACE_KEYS = new Set(['place', 'location', 'home', 'from', 'to', 'placeId']);

/**
 * La partie telle qu'on l'écrit (appareil, compte, fichier) : si on est en ville, une copie où tout le monde est à la
 * ferme, avec ses achats ; sinon la partie elle-même. Les applis des magasins, plus anciennes, refuseraient une partie
 * qui dit « ville ».
 */
export function townHomeCopy(p) {
  const isAway = inTown(p) || (p.animals ?? []).some((a) => a.location === TOWN_ID);
  if (!isAway) return p;
  const copy = JSON.parse(JSON.stringify(p));
  comeHome(copy);
  return JSON.parse(JSON.stringify(copy, (k, v) => (v === TOWN_ID && PLACE_KEYS.has(k) ? copy.home : v)));
}
