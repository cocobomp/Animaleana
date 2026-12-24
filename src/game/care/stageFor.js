// La scène de soin d'un animal réaliste, selon son espèce : chien, chat et lapin ont leurs repères et leur vie (PetStage) ;
// mouton, chèvre et vache prennent ceux du cheval, adaptés (RUMINANT_FIT).

import { PetStage } from './petStage.js';
import { RUMINANT_FIT, RUMINANTS } from './ruminant.js';
import { CareStage } from './stage.js';

const PETS = new Set(['dog', 'cat', 'rabbit']);

/** Le modèle que l'adaptation construit elle-même (null : la scène s'en charge). */
export const stageModel = (a) => (RUMINANTS.includes(a.species) ? RUMINANT_FIT.model(a) : null);

/** o : les options de CareStage (a : l'animal, set : le décor…). */
export function stageFor(o) {
  if (PETS.has(o.a.species)) return new PetStage(o);
  if (RUMINANTS.includes(o.a.species)) return new CareStage({ ...o, fit: RUMINANT_FIT, model: o.model ?? stageModel(o.a) });
  return new CareStage(o);
}
