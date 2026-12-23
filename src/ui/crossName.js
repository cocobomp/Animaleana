// Le nom d'une race à l'écran, et celui d'un croisé : « Croisé border collie × berger australien ».
import { L, getLang, t } from '../i18n.js';
import { crossBreeds } from '../sim/crossBreed.js';
import { getBreed } from '../sim/species.js';

/** Noms qui gardent leurs majuscules dans une phrase : Jack Russell, Akhal-Teké (pas « mouton d'Ouessant »). */
const PROPER = /(?<!d'|du |des |de )(?<=.)\p{Lu}/u;
/** Noms qui commencent par un mot de tous les jours : « poney Shetland », « selle Français ». */
const COMMON_START = /^(Poney|Retriever|Selle) /;

/** Une race au milieu d'une phrase : « border collie », « Jack Russell » (en anglais : comme au catalogue). */
export function breedInText(breed) {
  const name = L(breed.name);
  if (getLang() !== 'fr' || (PROPER.test(name) && !COMMON_START.test(name))) return name;
  return name.charAt(0).toLocaleLowerCase('fr') + name.slice(1);
}

/** Nom d'un croisé de ces deux races (fiches du catalogue), accordé au sexe. */
export const crossNameOf = ([a, b], sex) => t('cross_name', { a: breedInText(a), b: breedInText(b), g: sex });

/**
 * La race d'un animal (ou de sa fiche de famille). Croisé : ses deux races, ou « Croisé » seul si on ne les connaît pas
 * (parties d'avant) ou si la place manque (short).
 */
export function breedLabel(a, { short = false } = {}) {
  if (a.breed !== 'mix') return L(getBreed(a.species, a.breed)?.name);
  const pair = short ? [] : crossBreeds(a.species, a.look);
  return pair.length ? crossNameOf(pair, a.sex) : t('mixBreed', { g: a.sex });
}
