// La friandise de chaque animal de la ferme : du chou pour la chèvre, un épi de maïs pour la vache, une pomme verte pour
// le mouton. Couchée le long de x, l'origine au creux de la main.

import { apple } from './apple.js';
import { cabbageLeaves } from './cabbageLeaves.js';
import { cornCob } from './cornCob.js';

export function farmTreat(species, keep) {
  if (species === 'goat') return cabbageLeaves(keep);
  if (species === 'cow') return cornCob(keep);
  return apple(keep, 'green');
}
