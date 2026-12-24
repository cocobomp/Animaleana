// Un portrait rond à toucher : l'animal vient (anneau vert et coche), ou il reste. (la sortie en ville, les voyages)

import { animalPic } from './animalPic.js';
import { h } from './dom.js';
import './petFace.css';

const SIZE = 88; // (px)

export const petFace = (ui, a, { size = SIZE, isOn = false, cls = '', onToggle }) => h('button', {
  class: `pet-face${isOn ? ' is-on' : ''}${cls ? ` ${cls}` : ''}`,
  type: 'button',
  'aria-pressed': String(isOn),
  onClick: () => onToggle(a.id),
}, h('span', { class: 'pet-pic' }, animalPic(ui.game, a, size, size)), h('b', {}, a.name));
