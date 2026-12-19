// « Ta ferme » : à la création d'une partie, on coche ce qu'on veut élever (src/sim/farmKinds.js). La ferme arrive
// avec les bons bâtiments ; on ajoute d'autres élevages plus tard (Menu Ferme). Mise en page : farmPicker.css.

import { h } from './dom.js';
import { iconEl } from './icons.js';
import { t } from '../i18n.js';
import { FARM_KINDS, FARM_KIND_IDS, DEFAULT_FARM_KINDS } from '../sim/farmKinds.js';

/** Une grande carte à cocher : l'icône de l'élevage, son nom, et la coche. */
function kindCard(id, isOn, onToggle) {
  return h('button', { class: `fk-card${isOn ? ' selected' : ''}`, 'data-kind': id, 'aria-pressed': String(isOn), onClick: onToggle },
    h('span', { class: 'fk-icon' }, iconEl(FARM_KINDS[id].icon)),
    h('b', {}, t(`fk_${id}`)),
    h('span', { class: 'fk-check', 'aria-hidden': 'true' }, isOn ? iconEl('check') : null));
}

/**
 * L'écran du choix. onChoose(liste des élevages cochés) ; back : le bouton « Annuler ».
 * Il reste toujours au moins un élevage coché (le dernier ne se décoche pas).
 */
export function chooseFarm(ui, onChoose, back) {
  const chosen = new Set(DEFAULT_FARM_KINDS);
  const isAll = () => chosen.size === FARM_KIND_IDS.length;
  const toggle = (id) => {
    if (!chosen.has(id)) chosen.add(id);
    else if (chosen.size > 1) chosen.delete(id);
    render();
  };
  const toggleAll = () => {
    const all = isAll();
    chosen.clear();
    for (const id of all ? DEFAULT_FARM_KINDS : FARM_KIND_IDS) chosen.add(id);
    render();
  };
  const render = () => {
    const enter = ui.screen.querySelector('.farm-picker') ? '' : 'enter'; // (pas rejouée à chaque choix)
    const y = ui.screen.scrollTop;
    ui.screen.replaceChildren(h('div', { class: `menu farm-picker ${enter}`.trim() },
      h('h1', {}, t('fk_title')),
      h('p', { class: 'tagline' }, t('fk_help')),
      h('div', { class: 'fk-grid' }, FARM_KIND_IDS.map((id) => kindCard(id, chosen.has(id), () => toggle(id)))),
      h('button', { class: `fk-all${isAll() ? ' selected' : ''}`, 'aria-pressed': String(isAll()), onClick: toggleAll },
        h('span', { class: 'fk-check', 'aria-hidden': 'true' }, isAll() ? iconEl('check') : null), t('fk_all')),
      h('div', { class: 'row end' },
        h('button', { 'data-escape': true, onClick: back }, t('cancel')),
        h('button', { class: 'primary fk-go', onClick: () => onChoose(FARM_KIND_IDS.filter((id) => chosen.has(id))) }, t('fk_go')))));
    ui.screen.hidden = false;
    ui.screen.scrollTop = enter ? 0 : y;
  };
  render();
}
