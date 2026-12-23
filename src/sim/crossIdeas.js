// Croisés proposés d'avance à l'animalerie et à l'élevage : des mélanges connus et jolis. Le premier de chaque espèce est
// aussi celui par lequel commence l'écran « Un croisé ». seed : le tirage montré (choisi en regardant les images) ;
// colors : la robe de chacune des deux races.
import { newCrossLook } from './crossLook.js';
import { mulberry32 } from './rng.js';

export const CROSS_IDEAS = {
  dog: [
    { mix: ['border_collie', 'berger_australien'], colors: [0, 0], seed: 1 },
    { mix: ['labrador', 'caniche'], colors: [0, 0], seed: 2 },
    { mix: ['golden', 'caniche'], colors: [0, 0], seed: 3 },
    { mix: ['carlin', 'beagle'], colors: [0, 0], seed: 4 },
    { mix: ['husky', 'golden'], colors: [0, 0], seed: 5 },
  ],
  cat: [
    { mix: ['persan', 'siamois'], colors: [3, 0], seed: 1 },
    { mix: ['maine_coon', 'bengal'], colors: [0, 0], seed: 2 },
    { mix: ['ragdoll', 'british'], colors: [0, 0], seed: 3 },
  ],
  rabbit: [
    { mix: ['nain', 'belier'], colors: [0, 0], seed: 1 },
    { mix: ['papillon_anglais', 'belier'], colors: [0, 0], seed: 1 },
    { mix: ['tete_de_lion', 'hollandais'], colors: [0, 0], seed: 3 },
  ],
  horse: [
    { mix: ['shetland', 'frison'], colors: [0, 0], seed: 1 },
    { mix: ['quarter', 'appaloosa'], colors: [0, 0], seed: 2 },
    { mix: ['pur_sang', 'irish_cob'], colors: [0, 0], seed: 3 },
    { mix: ['arabe', 'haflinger'], colors: [0, 0], seed: 4 },
  ],
  sheep: [
    { mix: ['nez_noir', 'cheviot'], colors: [0, 0], seed: 2 },
    { mix: ['merinos', 'suffolk'], colors: [0, 0], seed: 1 },
  ],
  goat: [
    { mix: ['alpine', 'saanen'], colors: [0, 0], seed: 1 },
    { mix: ['poitevine', 'alpine'], colors: [0, 0], seed: 2 },
  ],
  cow: [
    { mix: ['highland', 'hereford'], colors: [0, 0], seed: 1 },
    { mix: ['bretonne_pie_noire', 'highland'], colors: [0, 0], seed: 3 },
  ],
};

/** L'apparence d'un croisé proposé (toujours la même). */
export const ideaLook = (species, { mix, colors, seed }) => newCrossLook(species, mix, { rng: mulberry32(seed), colors });
