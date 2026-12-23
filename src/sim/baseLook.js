// Apparence d'un animal de race pure, lue dans le catalogue (species.js) : proportions, oreilles, queue, robe.
// (À part de animal.js : les croisés, crossLook.js, partent des apparences de leurs deux races.)
import { SPECIES, getBreed } from './species.js';

/** Champs de la robe (couleurs, motif, yeux) : le reste de l'apparence est la forme de la race. */
export const ROBE_KEYS = [
  'pattern', 'coat', 'secondary', 'third', 'mane', 'eye', 'eye2', 'white', 'colorName',
  'dun', 'points', 'roan', 'grey', 'dapple', 'mealy', 'maneCore', 'flea', 'stockings',
];

/** Détails de robe facultatifs recopiés de la race vers l'animal (voir src/sim/horseLook.js). */
const COAT_FLAGS = ['dun', 'points', 'roan', 'grey', 'dapple', 'mealy', 'maneCore', 'flea', 'stockings']; // flea : gris truité ; stockings : quatre hautes balzanes (Shire)

/** Apparence complète d'une race et d'une de ses robes. */
export function resolveLook(speciesId, breedId, colorIndex = 0) {
  const sp = SPECIES[speciesId];
  const breed = getBreed(speciesId, breedId);
  const color = breed.colors[colorIndex % breed.colors.length];
  return {
    ...sp.model,
    earType: breed.earType ?? sp.model.earType,
    horns: breed.horns ?? sp.model.horns,
    wool: breed.wool ?? sp.model.wool,
    beard: breed.beard ?? sp.model.beard,
    udder: breed.udder ?? sp.model.udder,
    tailType: breed.tailType ?? sp.model.tailType,
    scale: breed.scale ?? 1,
    fluff: breed.fluff ?? 1,
    legs: breed.legs ?? 1,
    snout: breed.snout ?? sp.model.snout,
    pattern: color.pattern ?? breed.pattern,
    coat: color.coat,
    secondary: color.secondary,
    third: color.third ?? color.secondary,
    mane: color.mane ?? color.secondary,
    eye: color.eye ?? 0x2a1a10,
    colorName: color.name,
    // Chats : poil, tête, silhouette, yeux (breed.look), taches blanches et yeux vairons (catBreeds.js).
    ...(breed.look ?? {}),
    ...(color.white ? { white: color.white } : {}),
    ...(color.eye2 ? { eye2: color.eye2 } : {}),
    seed: Math.floor(Math.random() * 1e6),
    // Chevaux (vague 3) : la race est gardée dans la robe (gabarit du modèle 3D, même pour un poulain
    // croisé) avec les détails de robe : raie de mulet, crins noirs, crinière bicolore du Fjord…
    breed: breed.id,
    ...Object.fromEntries(COAT_FLAGS.filter((k) => color[k] !== undefined).map((k) => [k, color[k]])),
  };
}
