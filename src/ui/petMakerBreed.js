// L'onglet « Race » de « Mon vrai animal » (src/ui/petMaker.js) : sa race, et « croisé ? » ; on touche ce qu'on veut changer.

import { h } from './dom.js';
import { L, t } from '../i18n.js';
import { thumb } from '../game/thumbScenes.js';
import { withBreed } from '../sim/petDraft.js';
import { SPECIES, getBreed } from '../sim/species.js';
import { crossNameOf } from './crossName.js';

const NO_CROSS = null;

const breedOf = ({ species, mix }, i = 0) => getBreed(species, mix[i]);

/** Le nom de sa race ; rien tant qu'on ne la connaît pas, ou s'il est déjà à la ferme (il a le sien). */
export function breedName(draft) {
  if (!draft.isBreedKnown) return '';
  return draft.mix.length === 2 ? crossNameOf([breedOf(draft), breedOf(draft, 1)], draft.sex) : L(breedOf(draft).name);
}

function breedPic(maker, breed, [w, hh], cls) {
  const { species } = maker.draft;
  const spec = { kind: 'animal', species, breed: breed.id, colorIndex: 0, sex: 'f', stage: 'adult' };
  return thumb(maker.ui.game, spec, { w, h: hh, emoji: SPECIES[species].emoji, cls, alt: '' });
}

function slots(maker) {
  const { draft, openSlot } = maker;
  const slot = (i, breed, label) => h('button', {
    class: `cross-slot ${openSlot === i ? 'is-open' : ''}`, 'data-key': `slot-${i}`, 'aria-expanded': String(openSlot === i), 'aria-label': label,
    onClick: () => maker.tell(null, { openSlot: openSlot === i ? null : i }),
  }, breed ? breedPic(maker, breed, [72, 54], 'cross-slot-pic') : h('span', { class: 'pp-plus', 'aria-hidden': 'true' }, '＋'),
  h('b', {}, breed ? L(breed.name) : t('pp_cross')));
  const second = draft.mix.length === 2 ? breedOf(draft, 1) : null;
  return h('div', { class: 'cross-slots' },
    slot(0, breedOf(draft), `${t('pp_breed')} : ${L(breedOf(draft).name)}`),
    h('span', { class: 'cross-times', 'aria-hidden': 'true' }, '×'),
    slot(1, second, second ? `${t('pp_crossSay')} : ${L(second.name)}` : t('pp_crossSay')));
}

function choose(maker, id) {
  const mix = [...maker.draft.mix];
  if (id === NO_CROSS) mix.length = 1;
  else mix[maker.openSlot] = id;
  // (sa race enfin trouvée : on passe à sa couleur)
  maker.change(withBreed(maker.draft, mix), { openSlot: null, tab: maker.draft.isBreedKnown ? 'breed' : 'coat' });
}

function grid(maker) {
  const { draft, openSlot } = maker;
  const other = draft.mix[1 - openSlot];
  const card = (id, pic, label) => h('button', { class: `cross-pick ${draft.mix[openSlot] === id ? 'selected' : ''}`, onClick: () => choose(maker, id) }, pic, h('span', {}, label));
  return h('div', { class: 'cross-grid' },
    openSlot === 1 && card(NO_CROSS, h('span', { class: 'cross-pick-pic pp-plus', 'aria-hidden': 'true' }, '✕'), t('pp_notCross')),
    SPECIES[draft.species].breeds.filter((b) => b.id !== other).map((b) => card(b.id, breedPic(maker, b, [112, 84], 'cross-pick-pic'), L(b.name))));
}

export function petBreedTab(maker) {
  const isOpen = Number.isInteger(maker.openSlot);
  return [
    !maker.draft.isBreedKnown && h('p', { class: 'mk-say' }, t(maker.photo ? 'pp_unsure' : 'mk_pickBreed')),
    slots(maker),
    isOpen && grid(maker),
    !isOpen && maker.again && h('button', { class: 'small mk-again', onClick: maker.again }, `📷 ${t('pp_other')}`),
  ];
}
