// 🧭 Les lieux en photos (voyager, choisir où habiter) : la vue, avec des animaux du pays, et le nom posé dessus. (La liste
// de drapeaux et de kilomètres ne donnait pas envie de partir.) Photos prises dans le jeu : assets/places/<lieu>.webp.

import { L } from '../i18n.js';
import { PLACES } from '../sim/places.js';
import { h } from './dom.js';
import './placeCards.css';

// (dans le paquet du jeu, pas dans public/ : elles sont ainsi gardées hors ligne avec lui)
const PHOTOS = import.meta.glob('./assets/places/*.webp', { eager: true, query: '?url', import: 'default' });
const SIZE = { width: 480, height: 320 };

/** La carte d'un lieu. note : un petit mot en haut à droite (les kilomètres, « Tu es ici »). */
export function placeCard(id, { note = null, isSelected = false, isHere = false, isHome = false, onClick }) {
  const place = PLACES[id];
  return h('button', {
    class: `place-card${isSelected ? ' selected' : ''}`,
    type: 'button',
    disabled: isHere,
    'aria-pressed': String(isSelected),
    onClick,
  },
  h('img', { src: PHOTOS[`./assets/places/${id}.webp`], ...SIZE, alt: '', decoding: 'sync' }),
  note ? h('span', { class: 'pc-note' }, note) : null,
  h('span', { class: 'pc-name' }, h('b', {}, `${isHome ? '🏠 ' : ''}${L(place.name)}`), h('small', {}, `${place.flag} ${L(place.region)}`)));
}

/** Les cartes, deux par ligne sur un téléphone. */
export const placeGrid = (cards) => h('div', { class: 'place-grid' }, cards);
