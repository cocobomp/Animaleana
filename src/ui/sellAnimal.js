// 🤝 Vendre un animal (src/sim/sale.js) : le bouton de sa fiche, puis une fenêtre claire avec sa photo, son prix et
// ce qui le fait, « Non, je le garde » (le choix par défaut) et « Oui, vendre » (prêt après un court instant, pour
// qu'un double tap ne vende pas par erreur). La vente elle-même : src/game/sale.js.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { isSandbox } from '../sim/profile.js';
import { salePrice, saleFactors, saleBlock, notOurs, adoptedFree } from '../sim/sale.js';
import { animalPic } from './animalPic.js';
import { breedLabel } from './crossName.js';
import { pickBuyer, sellWithGame } from '../game/sale.js';

const ARM_MS = 900; // « Oui, vendre » s'allume après ce délai
const STARS = 3;
const FACTOR_STEPS = { health: [0.6, 0.85], training: [1.15, 1.35], age: [0.5, 0.9] };

const named = (a) => ({ name: a.name, g: a.sex });

/** Pourquoi pas maintenant (null : c'est possible) : les raisons de la vente, ou une activité en cours avec lui. */
function blockReason(g, a) {
  const why = saleBlock(g.profile, a);
  if (why) return why;
  return g.activities?.active ? 'busy' : null;
}

/** ⭐⭐⭐ : un facteur du prix lu par un enfant (1 à 3 étoiles). */
function stars(kind, v) {
  const [mid, high] = FACTOR_STEPS[kind];
  let n = 1;
  if (v >= high) n = STARS;
  else if (v >= mid) n = STARS - 1;
  return '⭐'.repeat(n) + '☆'.repeat(STARS - n);
}

function factorList(a) {
  const f = saleFactors(a);
  return h('ul', { class: 'sell-factors' }, ['health', 'training', 'age'].map((k) => h('li', {},
    h('span', {}, t(`sell_factor_${k}`)), h('b', { 'aria-label': `${Math.round(f[k] * 100)} %` }, stars(k, f[k])))));
}

/** Son prix, en une phrase (bac à sable : pas d'argent ; recueilli gratuitement : il part sans argent). */
function priceLine(g, a, price) {
  if (isSandbox(g.profile)) return t('sell_priceSandbox');
  if (adoptedFree(a)) return t('sell_priceFree', named(a));
  return t('sell_price', { price });
}

function sellModal(ui, a) {
  const g = ui.game;
  const buyer = pickBuyer();
  const price = salePrice(a);
  const yes = h('button', {
    class: 'danger big sell-yes',
    disabled: true,
    onClick: () => { ui.hideModal(); sellWithGame(g, a, buyer); },
  }, t('sell_yes'));
  setTimeout(() => { yes.disabled = false; }, ARM_MS);
  ui.showModal([
    h('h2', { class: 'sell-title' }, t('sell_title', named(a))),
    h('div', { class: 'sell-pic' }, animalPic(g, a, 160, 120, 'sell-thumb')),
    h('small', { class: 'sell-breed' }, breedLabel(a)),
    h('p', { class: 'sell-price' }, priceLine(g, a, price)),
    factorList(a),
    h('p', { class: 'note' }, t('sell_why')),
    h('p', { class: 'sell-leave' }, t('sell_leave', { ...named(a), buyer: buyer.name })),
    h('div', { class: 'row end sell-buttons' },
      h('button', { class: 'primary big', 'data-escape': true, 'data-default': true, onClick: () => ui.hideModal() }, t('sell_keep', named(a))),
      yes),
  ]);
}

/** Le bouton « 🤝 Vendre » de la fiche (null pour un animal de client, de passage ou un chien du refuge). */
export function sellButton(ui, a) {
  if (notOurs(a)) return null;
  return h('button', {
    class: 'act sell-btn',
    onClick: () => {
      const why = blockReason(ui.game, a);
      if (why) ui.toast(t(`sell_why_${why}`, named(a)), 4000);
      else sellModal(ui, a);
    },
  }, t('sell_btn'));
}
