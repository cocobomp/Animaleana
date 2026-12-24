// La fenêtre de fin d'une épreuve western : le résultat en grand (temps, note ou veaux ramenés), les étoiles, deux ou
// trois lignes utiles, ce que le cheval a gagné ; « Encore » d'abord, puis le niveau suivant.
import './western.css';

import { t } from '../i18n.js';
import { h } from './dom.js';

const STARS = 3;

/**
 * r : { type, animal, stars, title, main (grand texte), lines [], medal, coins, trophy, gains { compétence: points },
 * onAgain, onClose, onNext }.
 */
export function showWesternResults(ui, r) {
  const close = (fn) => () => {
    ui.hideModal();
    fn?.();
  };
  const gains = Object.entries(r.gains ?? {}).map(([k, v]) => `${t(`skill_${k}`)} +${v}`);
  const won = [r.coins ? `+${r.coins} 🪙` : null, ...gains].filter(Boolean);
  ui.showModal(h('div', { class: `actv-result we-result ${r.medal ?? ''}`.trim() },
    h('h2', {}, r.title),
    h('div', { class: 'we-main' }, r.main),
    h('div', { class: 'actv-stars', 'aria-label': `${r.stars}/${STARS}` }, Array.from({ length: STARS }, (_, i) => h('span', { class: i < r.stars ? 'on' : '' }, '★'))),
    h('ul', { class: 'actv-lines' }, r.lines.filter(Boolean).map((x) => h('li', { class: x.good ? 'good' : '' }, x.text ?? x))),
    r.trophy ? h('p', { class: 'we-trophy' }, `🏆 ${t('we_trophy', { medal: t(`cx_name_${r.trophy}`) })}`) : null,
    won.length ? h('p', { class: 'we-won' }, h('b', {}, r.animal.name), won.map((x) => h('span', {}, x))) : null,
    h('div', { class: 'row end' },
      h('button', { onClick: close(r.onClose) }, t('actv_done')),
      h('button', { class: r.onNext ? '' : 'primary', onClick: close(r.onAgain) }, t('we_again')),
      r.onNext ? h('button', { class: 'primary', onClick: close(r.onNext) }, t('we_next')) : null)));
}
