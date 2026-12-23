// 🚗 « En ville » : une seule petite fenêtre avant de partir. Qui vient ? On touche des portraits, puis « On y va ! ».

import { canComeToTown, chosenPets, TOWN_PETS_MAX, togglePet, townPets } from '../sim/town.js';
import { t } from '../i18n.js';
import { animalPic } from './animalPic.js';
import { h } from './dom.js';
import './town.css';

const FACE = 88; // (px)

/** Un portrait rond : touché, il vient (ou il reste). */
function face(ui, a, isOn, onToggle) {
  return h('button', { class: `tw-face ${isOn ? 'is-on' : ''}`, type: 'button', 'aria-pressed': String(isOn), onClick: () => onToggle(a.id) },
    h('span', { class: 'tw-pic' }, animalPic(ui.game, a, FACE, FACE)),
    h('b', {}, a.name));
}

/** La fenêtre « Qui vient avec toi ? ». */
export function openTownInvite(ui) {
  const g = ui.game;
  const pets = townPets(g.profile);
  let ids = chosenPets(g.profile);
  const box = h('div', { class: 'tw-ask' });
  const toggle = (id) => {
    const next = togglePet(ids, id);
    const isFull = next === ids;
    ids = next;
    render(isFull);
  };
  const go = () => {
    ui.hideModal();
    g.townTrip.start(ids.filter((id) => pets.some((a) => a.id === id && canComeToTown(g.profile, a))));
  };
  function render(isFull = false) {
    box.replaceChildren(...[
      h('button', { class: 'tw-close', type: 'button', 'data-escape': true, 'aria-label': t('close'), onClick: () => ui.hideModal() }, '✕'),
      h('h2', {}, t(pets.length ? 'town_who' : 'town_alone')),
      pets.length ? h('div', { class: 'tw-faces' }, pets.map((a) => face(ui, a, ids.includes(a.id), toggle))) : null,
      isFull ? h('p', { class: 'tw-full', role: 'status' }, t('town_full', { n: TOWN_PETS_MAX })) : null,
      h('button', { class: 'primary big tw-go', type: 'button', onClick: go }, `🚗 ${t('town_letsGo')}`),
    ].filter(Boolean));
  }
  render();
  ui.showModal(box);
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
