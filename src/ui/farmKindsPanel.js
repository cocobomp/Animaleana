// « Ajouter un élevage » : en cours de partie, les élevages qu'on n'a pas encore (src/sim/farmKinds.js). On en touche
// un : ses animaux sont proposés au refuge et à l'animalerie, ses bâtiments arrivent. Ouvert depuis le Menu Ferme,
// le refuge et l'animalerie. Les cartes sont celles de l'écran « Ta ferme » (farmPicker.css).

import { h } from './dom.js';
import { iconEl } from './icons.js';
import { t } from '../i18n.js';
import { FARM_KINDS, missingFarmKinds, canAddFarmKind, farmKindPrice } from '../sim/farmKinds.js';

/** Le bouton « Ajouter un élevage » (null quand la ferme les a tous). */
export function addFarmKindButton(ui) {
  if (!missingFarmKinds(ui.game.profile).length) return null;
  return h('button', { class: 'big fk-add', onClick: () => openAddFarmKind(ui) }, `➕ ${t('fk_add')}`);
}

async function addKind(ui, id) {
  const g = ui.game;
  const check = canAddFarmKind(g.profile, id);
  if (!check.ok) return ui.toast(t(check.reason === 'money' ? 'r_money' : 'alreadyOwned'));
  const name = t(`fk_${id}`);
  const ask = check.price ? t('fk_addConfirmPrice', { name, price: check.price }) : t('fk_addConfirm', { name });
  if (!(await ui.confirm(ask))) return null;
  ui.closePanel();
  return g.addFarmKind(id);
}

export function openAddFarmKind(ui) {
  ui.openPanel({
    title: `➕ ${t('fk_add')}`,
    render: () => {
      const p = ui.game.profile;
      return [
        h('p', { class: 'note' }, t('fk_addHelp')),
        h('div', { class: 'fk-grid' }, missingFarmKinds(p).map((id) => {
          const price = farmKindPrice(p, id);
          return h('button', { class: 'fk-card', 'data-kind': id, onClick: () => addKind(ui, id) },
            h('span', { class: 'fk-icon' }, iconEl(FARM_KINDS[id].icon)),
            h('b', {}, t(`fk_${id}`)),
            h('small', { class: 'fk-price' }, price ? `${price} 🪙` : t('fk_free')));
        })),
      ];
    },
  });
}
