// Ouvre l'écran de « Mon vrai animal » (src/ui/petMaker.js) : pour un animal tout neuf, ou pour corriger le sien.

import { t } from '../i18n.js';
import { lifeStage } from '../sim/animal.js';
import { draftOf, finalLook, newDraft } from '../sim/petDraft.js';
import { PetMaker } from './petMaker.js';

/** On lui donne son nom, et il vient à la ferme, gratuitement. */
async function bringHome(ui, { draft, stage }) {
  const name = await ui.prompt(t('pp_name', { g: draft.sex }), '', stage.portrait());
  if (name === null) return;
  const pet = { species: draft.species, look: finalLook(draft), sex: draft.sex, stage: draft.stage };
  if (ui.game.welcomePet(pet, name)) ui.closePanel();
}

/** pet : voir newDraft (src/sim/petDraft.js) ; photo : la photo cadrée (un canvas) ; again : recommencer avec une autre. */
export function makePet(ui, pet, { photo = null, again = null } = {}) {
  const { isBreedKnown } = pet;
  return new PetMaker(ui, newDraft(pet), {
    photo, again, tab: isBreedKnown ? 'spots' : 'breed', message: isBreedKnown ? `${t('pp_found')} ${t('mk_ask')}` : null,
    done: { label: ({ sex }) => `🏡 ${t('pp_adopt', { g: sex })}`, run: (maker) => bringHome(ui, maker) },
  }).open(`📷 ${t('pp_title')}`);
}

/** Corriger les taches et la couleur d'un animal de la ferme ; back : ce qu'on rouvre après (sa fiche). */
export function fixPet(ui, animal, { back = null } = {}) {
  const { species, look, sex } = animal;
  const save = ({ draft }) => {
    ui.closePanel();
    ui.game.repaintPet(animal, finalLook(draft));
    back?.();
  };
  return new PetMaker(ui, draftOf({ species, look, sex, stage: lifeStage(animal) }), {
    done: { label: () => `✅ ${t('mk_fixDone', { g: sex })}`, run: save },
  }).open(animal.name);
}
