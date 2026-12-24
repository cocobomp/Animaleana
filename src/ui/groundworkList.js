// Les exercices de travail à pied de CE cheval : la grille qui s'ouvre en touchant le but (on choisit ce qu'on refait),
// et la partie « Travail à pied » de sa fiche, avec sa cocarde. Règles : src/sim/groundwork.js.
import './groundworkList.css';

import { t, ta } from '../i18n.js';
import { EXERCISES, badgeOf, doneCount, isOpen, starsFor } from '../sim/groundwork.js';
import { h } from './dom.js';
import { iconEl } from './icons.js';

/** La cocarde de chaque badge : sa couleur (style.css, .ribbon) et son dessin. */
const COCARDE = { listens: ['green', 'ear'], partner: ['blue', 'heart'], joined: ['purple', 'link'] };

/** La cocarde de son badge, ou null (pas encore de badge). */
export function cocarde(badge) {
  if (!badge) return null;
  const [color, icon] = COCARDE[badge];
  return h('span', { class: `gw-cocarde ribbon ${color}`, 'aria-hidden': 'true' }, h('span', { class: 'rosette' }, h('span', {}, iconEl(icon))));
}

const stars = (n) => h('span', { class: 'gw-tile-stars', 'aria-hidden': 'true' }, [1, 2, 3].map((k) => h('i', { class: k <= n ? 'on' : '' })));

/** Un exercice : son nom et ses étoiles ; fermé : un cadenas. onPick : on le touche pour le faire. */
function tile(a, id, { current, onPick }) {
  const n = starsFor(a, id);
  const canPick = isOpen(a, id);
  const kids = [h('span', { class: 'gw-tile-name' }, t(`gw_ex_${id}`)), canPick ? stars(n) : iconEl('lock')];
  const cls = `gw-tile ${canPick ? '' : 'closed'} ${id === current ? 'now' : ''}`;
  if (!onPick) return h('li', { class: cls }, kids);
  return h('button', {
    class: cls, type: 'button', disabled: !canPick, 'aria-pressed': id === current ? 'true' : 'false',
    'aria-label': `${t(`gw_ex_${id}`)}, ${canPick ? t('gw_starsOf', { n }) : t('gw_closed')}`, onClick: () => onPick(id),
  }, kids);
}

/** Tous les exercices, dans l'ordre où ils s'ouvrent. */
export function exerciseGrid(a, { current = null, onPick = null } = {}) {
  return h(onPick ? 'div' : 'ul', { class: 'gw-grid' }, EXERCISES.map((e) => tile(a, e.id, { current, onPick })));
}

/** Dans sa fiche : sa cocarde, combien il en sait, et chaque exercice. Rien encore : comment commencer. */
export function groundworkSection(a) {
  const n = doneCount(a);
  const title = h('h3', {}, t('gw_card'));
  if (!n) return [title, h('p', { class: 'note' }, ta('gw_cardNone', a))];
  const badge = badgeOf(a);
  return [title, h('div', { class: 'gw-card' },
    h('div', { class: 'gw-card-head' }, cocarde(badge),
      h('span', {}, badge ? h('b', {}, t(`gw_badge_${badge}`)) : null, h('small', {}, t('gw_cardCount', { n, total: EXERCISES.length })))),
    exerciseGrid(a))];
}
