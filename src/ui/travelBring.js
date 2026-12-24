// « Qui vient avec toi ? » en voyage : les portraits des animaux, sur une bande à faire glisser. Touché, il vient ou il reste.
// (Une case à cocher par animal, avec l'image de son espèce : on ne reconnaissait pas ses chevaux.)

import { t } from '../i18n.js';
import { h } from './dom.js';
import { petFace } from './petFace.js';
import './travelBring.css';

const FACE = 64; // (px)
const TWO_ROWS_FROM = 6; // (animaux)

/** here : les animaux du lieu ; state : { bring : ceux qui partent, left : où en est la bande, last : le dernier touché }. */
export function bringPicker(ui, here, state) {
  const choose = (ids, last = null) => {
    state.bring = new Set(ids);
    state.last = last;
    ui.renderPanel();
  };
  const toggle = (id) => choose(here.map((a) => a.id).filter((x) => state.bring.has(x) !== (x === id)), id);
  const strip = h('div', {
    class: `tb-strip${here.length >= TWO_ROWS_FROM ? ' is-double' : ''}`,
    onScroll: () => { state.left = strip.scrollLeft; },
  }, here.map((a) => petFace(ui, a, { size: FACE, isOn: state.bring.has(a.id), cls: state.last === a.id ? 'is-new' : '', onToggle: toggle })));
  queueMicrotask(() => { strip.scrollLeft = state.left ?? 0; }); // (le panneau se refait à chaque choix : la bande reste où elle était)
  return [
    h('h3', {}, t('bring')),
    h('div', { class: 'row wrap' },
      h('button', { class: 'small', type: 'button', onClick: () => choose(here.map((a) => a.id)) }, t('bringAll')),
      h('button', { class: 'small', type: 'button', onClick: () => choose([]) }, t('bringNone'))),
    strip,
    h('p', { class: 'note' }, t('leftBehind')),
  ];
}
