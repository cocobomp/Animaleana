// 🏘️ La petite ville : les règles. On y va dans sa voiture, avec ses chiens et ses chats, quand on veut ; on en revient
// une heure plus tard. Module pur (ni 3D ni écran) : qui peut venir, combien de temps passe, ce qui arrive sur la route,
// ce qu'on écrit dans la partie enregistrée (jamais la ville : les applis plus anciennes ne la connaissent pas).

import { isCuddling, waitView } from './babies.js';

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

/** Au nid : une maman tout près de la naissance, ou blottie avec ses nouveau-nés ; et ces petits-là. */
function isAtNest(p, a) {
  const { clock = 0 } = p;
  if (waitView(a, clock)?.nesting || isCuddling(a, clock)) return true;
  return (a.parents ?? []).some((id) => p.animals.some((m) => m.id === id && isCuddling(m, clock)));
}

/** Peut-il venir ? Les chiens et les chats de la ferme, présents et à elle (pas un pensionnaire ni un visiteur). */
export function canComeToTown(p, a) {
  return TOWN_SPECIES.includes(a.species) && a.location === p.home && !a.client && !a.guest && !isAtNest(p, a);
}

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

// Ce qu'il faut à un chien pour marcher en laisse : [emplacement, objet, couleur].
const LEAD = [['neck', 'collar', 'red'], ['leash', 'leash', 'red']];

/** Un chien sans collier ou sans laisse : prêtés pour la ville (rendus au retour, jamais enregistrés). */
export function lendLead(a) {
  if (a.species !== 'dog') return;
  a.gear ??= {};
  for (const [slot, item, color] of LEAD) {
    a.gear[slot] ??= { item, color, own: true, lent: true };
  }
}

/** Rend ce qui était prêté. */
function giveBackLead(a) {
  for (const [slot] of LEAD) if (a.gear?.[slot]?.lent) delete a.gear[slot];
}

/** Ce que disent les passants : jamais deux à la fois, ni souvent. (m, s) */
export const TALK = { near: 5, beside: 1.7, first: 14, every: 50, shown: 12, leave: 7 };

/**
 * Un passant l'aborde : de quel animal parle-t-il, et que dit-il ? pets : ses animaux présents ; last : le dernier mot ;
 * isLost : première visite, elle n'est pas encore entrée dans l'animalerie. Renvoie { id, pet } ; les textes town_say_*.
 */
export function pickTalk({ pets, last = null, isLost = false }, rng = Math.random) {
  if (isLost) return { id: 'market', pet: null };
  if (!pets.length) return { id: 'hello', pet: null };
  const hasDog = pets.some((a) => a.species === 'dog');
  // (« il est mignon », avec un chien à côté : on croirait qu'on parle de lui ; du chat dans le sac, on dit que c'est un chat)
  const linesOf = (a) => (a.species === 'cat' && hasDog ? ['cat'] : LINES[a.species]).filter((id) => id !== last);
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  const pet = pick(pets.filter((a) => linesOf(a).length));
  return { id: pick(linesOf(pet)), pet };
}
const LINES = { cat: ['cat', 'breed', 'name'], dog: ['breed', 'name', 'soft'] };

/** On lui a dit qu'il était beau : il est content. */
export function pleasePet(a) {
  a.needs.affection = Math.min(100, (a.needs.affection ?? 50) + PLEASED);
}
const PLEASED = 6;

/** L'arrivée en ville : la joueuse et ses animaux y sont. Ne compte pas comme un voyage (ni visited, ni trophées). */
export function arriveInTown(p, ids) {
  const s = townState(p);
  s.trips = (s.trips ?? 0) + 1;
  for (const a of p.animals) {
    if (!ids.includes(a.id)) continue;
    a.location = TOWN_ID;
    a.following = a.species === 'dog'; // (les chats : dans le sac à dos)
    a.leashed = a.species === 'dog';
    delete a.pos;
    lendLead(a);
  }
  p.place = TOWN_ID;
}

/** Le retour : tout le monde est à la ferme (aussi quand on quitte le jeu en ville : townHomeCopy). */
export function comeHome(p) {
  for (const a of p.animals) {
    if (a.location !== TOWN_ID) continue;
    a.location = p.home;
    a.following = false;
    a.leashed = false;
    delete a.pos;
    giveBackLead(a);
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
