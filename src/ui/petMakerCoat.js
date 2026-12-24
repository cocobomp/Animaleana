// L'onglet « Couleur » de « Mon vrai animal » (src/ui/petMaker.js) : la robe de sa photo ou une de sa race, plus claire ou
// plus foncée, et ses yeux.

import { h, hexColor } from './dom.js';
import { t } from '../i18n.js';
import { eyeColours } from '../sim/eyeColours.js';
import { withCoat, withNewDice } from '../sim/petDraft.js';
import { getBreed } from '../sim/species.js';
import { coatLabel } from './names.js';

/** Un croisé : le dé, pour une autre allure ; sinon la robe de la photo et celles de sa race. */
function robes(maker) {
  const { draft } = maker;
  if (draft.isFix) return null;
  if (draft.mix.length === 2) {
    return h('button', { class: 'cross-dice', 'data-key': 'dice', onClick: () => maker.change(withNewDice(draft)) }, h('span', { class: 'cross-die', 'aria-hidden': 'true' }, '🎲'), t('cross_dice'));
  }
  const swatch = (isOn, [a, b], label, change) => h('button', {
    class: `swatch-btn ${isOn ? 'selected' : ''}`, 'data-key': `robe-${change.colorIndex ?? 'photo'}`, 'aria-label': label, title: label, 'aria-pressed': String(isOn),
    style: { background: `linear-gradient(135deg, ${hexColor(a)} 50%, ${hexColor(b)} 50%)` }, onClick: () => maker.change(withCoat(draft, change)),
  }, change.isPhotoCoat && h('span', { class: 'pp-cam', 'aria-hidden': 'true' }, '📷'));
  const { colors } = getBreed(draft.species, draft.mix[0]);
  if (!draft.fur && colors.length < 2) return null;
  return h('div', { class: 'pp-coats', role: 'group', 'aria-label': t('pp_coat') },
    draft.fur && swatch(draft.isPhotoCoat, draft.fur, t('pp_coatPhoto'), { isPhotoCoat: true }),
    colors.map((c, i) => swatch(!draft.isPhotoCoat && draft.colorIndex === i, [c.coat, c.secondary], coatLabel(c, draft.sex), { colorIndex: i })));
}

const shades = (maker) => h('div', { class: 'mk-row' },
  [['lighter', 1, '☀️'], ['darker', -1, '🌙']].map(([key, by, icon]) => h('button', { 'data-key': key, onClick: () => maker.obey([{ do: 'shade', by }]) }, `${icon} ${t(`mk_${key}`)}`)));

/** Ses yeux, les deux ou un seul. (Vache, chèvre, mouton : rien à choisir.) */
function eyes(maker) {
  const colours = eyeColours(maker.draft.species);
  if (!colours) return null;
  const { look } = maker.draft;
  const isOn = (c) => look.eye === c || look.eye2 === c;
  return [
    h('div', { class: 'mk-eyes-head' }, h('b', {}, t('mk_eyes')),
      h('button', { class: `small ${maker.isOneEye ? 'primary' : ''}`, 'data-key': 'one-eye', 'aria-pressed': String(!!maker.isOneEye), onClick: () => maker.tell(null, { isOneEye: !maker.isOneEye }) }, t('mk_oneEye'))),
    h('div', { class: 'mk-dots is-eyes', role: 'group', 'aria-label': t('mk_eyes') }, Object.entries(colours).map(([key, c]) => h('button', {
      class: `swatch-btn mk-eye ${isOn(c) ? 'selected' : ''}`, style: { background: hexColor(c) }, 'data-key': `eye-${key}`, 'aria-label': t(`mk_eye_${key}`), 'aria-pressed': String(isOn(c)),
      onClick: () => maker.obey([{ do: 'eyes', side: maker.isOneEye ? 'one' : 'both', color: key }]),
    }))),
  ];
}

export function petCoatTab(maker) {
  return [
    maker.message && h('p', { class: 'mk-say is-new', 'aria-live': 'polite' }, maker.message),
    robes(maker), shades(maker), eyes(maker),
  ];
}
