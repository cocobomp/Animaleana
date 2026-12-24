// L'onglet « Lui » / « Elle » de « Mon vrai animal » (src/ui/petMaker.js) : mâle ou femelle, et son âge.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { AGE_STAGES } from '../sim/adoption.js';

export function petSelfTab(maker) {
  const { draft } = maker;
  const choice = (key, value, label) => h('button', {
    class: draft[key] === value ? 'primary' : '', 'data-key': `${key}-${value}`, 'aria-pressed': String(draft[key] === value),
    onClick: () => maker.change({ ...draft, [key]: value }),
  }, label);
  return [
    h('div', { class: 'mk-row' }, choice('sex', 'f', `♀ ${t('female')}`), choice('sex', 'm', `♂ ${t('male')}`)),
    h('div', { class: 'mk-row' }, AGE_STAGES.map((stage) => choice('stage', stage, t(`stage_${stage}`)))),
  ];
}
