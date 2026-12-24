// 🚗 « En ville » : une seule petite fenêtre avant de partir. Qui vient ? On touche des portraits, puis « On y va ! ».

import { canComeToTown, chosenPets, TOWN_PETS_MAX, togglePet, townPets } from '../sim/town.js';
import { t } from '../i18n.js';
import { h } from './dom.js';
import { petFace } from './petFace.js';
import './town.css';

/** Les portraits à toucher : { el, ids() }. */
function facePicker(ui, pets) {
  const p = ui.game.profile;
  let ids = chosenPets(p);
  const full = h('p', { class: 'tw-full', role: 'status', hidden: true }, t('town_full', { n: TOWN_PETS_MAX }));
  const faces = new Map(pets.map((a) => [a.id, petFace(ui, a, { onToggle: toggle })]));
  function paint() {
    for (const [id, el] of faces) {
      const isOn = ids.includes(id);
      el.classList.toggle('is-on', isOn);
      el.setAttribute('aria-pressed', String(isOn));
    }
  }
  function toggle(id) {
    const next = togglePet(ids, id);
    full.hidden = next !== ids;
    ids = next;
    paint();
  }
  paint();
  return { el: [h('div', { class: 'tw-faces' }, [...faces.values()]), full], ids: () => ids.filter((id) => pets.some((a) => a.id === id && canComeToTown(p, a))) };
}

/** La fenêtre « Qui vient avec toi ? ». */
export function openTownInvite(ui) {
  const g = ui.game;
  const pets = townPets(g.profile);
  const picker = pets.length ? facePicker(ui, pets) : { el: [], ids: () => [] };
  const go = () => {
    ui.hideModal();
    g.townTrip.start(picker.ids());
  };
  ui.showModal(h('div', { class: 'tw-ask' },
    h('button', { class: 'tw-close', type: 'button', 'data-escape': true, 'aria-label': t('close'), onClick: () => ui.hideModal() }, '✕'),
    h('h2', {}, t(pets.length ? 'town_who' : 'town_alone')),
    ...picker.el,
    h('button', { class: 'primary big tw-go', type: 'button', onClick: go }, `🚗 ${t('town_letsGo')}`)));
}

function carCard(ui, title, note, run) {
  return h('button', { class: 'card place tw-card', type: 'button', onClick: () => { ui.closePanel(); run(); } },
    h('span', { class: 'card-emoji' }, '🚗'),
    h('span', { class: 'card-main' }, h('b', {}, title), note ? h('small', {}, note) : null));
}

/** En tête du panneau « Voyager » : la ville, tout près. */
export const townTravelCard = (ui) => carCard(ui, t('town_go'), t('town_near'), () => openTownInvite(ui));

/** En ville, le même panneau ramène à la ferme. */
export const townHomeCard = (ui) => carCard(ui, t('town_home'), null, () => ui.game.townTrip.goHome());
