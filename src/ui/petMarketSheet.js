// 🛍️ La fiche de l'article choisi à la grande animalerie : son nom, son prix, ses couleurs en pastilles, « L'essayer »
// et un seul bouton pour l'avoir. Pour un panier ou un collier : « Pour Rosie », avec sa photo ronde, qu'on peut changer.

import './petMarketSheet.css';

import { t, ta } from '../i18n.js';
import { BED_COLORS } from '../sim/petBeds.js';
import { TREATS, isShared, itemColors, marketAction, marketPrice } from '../sim/petMarket.js';
import { animalPic } from './animalPic.js';
import { h, hexColor, reducedMotion } from './dom.js';

const PIC = 44; // (px)

const NAME_KEYS = { bed: 'pb_', toy: 'pm_toy_', bowl: 'pm_bowl_', gear: 'gear_', treat: 'pm_treat_' };
const OWN_COLORS = ['mint', 'natural', 'cream'];

const itemName = ({ kind, id }) => t(`${NAME_KEYS[kind]}${id}`);

function colorName(key) {
  if (key in BED_COLORS) return t(`pb_color_${key}`);
  return t(OWN_COLORS.includes(key) ? `pm_color_${key}` : `col_${key}`);
}

export class MarketSheet {
  constructor(market) {
    this.market = market;
    this.el = null;
    this.isPicking = false;
    this.thanks = ''; // (la ligne qui dit que c'est à elle)
  }

  open() {
    this.close();
    const { market } = this;
    this.isPicking = false;
    this.thanks = '';
    this.name = h('strong', { class: 'mkt-name' });
    this.price = h('span', { class: 'mkt-price' });
    this.head = h('div', { class: 'mkt-title', 'aria-live': 'polite' }, this.name, this.price);
    this.row = h('div', { class: 'mkt-row' });
    this.noteEl = h('p', { class: 'mkt-note', 'aria-live': 'polite' });
    this.actions = h('div', { class: 'mkt-actions' });
    this.money = h('span', { class: 'mkt-money' });
    const arrow = (by, mark, key) => h('button', { class: 'mkt-arrow', type: 'button', 'aria-label': t(key), onClick: () => market.step(by) }, mark);
    this.arrows = [arrow(-1, '‹', 'pm_prev'), arrow(1, '›', 'pm_next')];
    this.sheet = h('section', { class: 'mkt-sheet', role: 'dialog', 'aria-label': t(`pm_shelf_${market.shelf}`) },
      h('div', { class: 'mkt-head' }, this.arrows[0], this.head, this.arrows[1]),
      this.row, this.noteEl, this.actions);
    this.el = h('div', { class: 'mkt-ui' },
      this.money,
      h('button', { class: 'mkt-close', type: 'button', 'aria-label': t('pm_close'), onClick: () => market.close() }, '✕'),
      this.sheet);
    market.game.ui.root.append(this.el);
    document.body.classList.add('mkt-open');
  }

  close() {
    document.body.classList.remove('mkt-open');
    this.el?.remove();
    this.el = null;
  }

  /** Remet la fiche à jour ; bump : le petit rebond d'un achat ou d'un coup de cœur. */
  render({ bump = false } = {}) {
    if (!this.el) return;
    const { market } = this;
    const { item, pet, color, note } = market;
    const { profile } = market.game;
    const shared = isShared(item);
    const action = pet || shared ? marketAction(profile, item, { a: pet, color }) : null;
    this.el.classList.toggle('is-trying', market.isBusy);
    this.money.replaceChildren(h('span', {}, `🪙 ${Math.floor(profile.money)}`));
    this.name.textContent = itemName(item);
    this.price.replaceChildren(h('span', {}, this.priceText(action)));
    for (const b of this.arrows) b.hidden = market.items.length < 2;
    if (shared || market.pets.length < 2) this.isPicking = false;
    this.row.replaceChildren(...(this.isPicking ? this.faces() : this.swatches()));
    this.row.hidden = !this.row.children.length;
    const line = note || this.hint(action);
    this.noteEl.textContent = line;
    this.noteEl.hidden = !line;
    this.actions.replaceChildren(...this.buttons(action, shared));
    this.showSelected();
    if (bump) this.play(this.noteEl.hidden ? this.head : this.noteEl, 'mkt-bump');
  }

  /** C'est à elle : une ligne le dit, et le bouton vert la ramène dans le magasin. */
  thank(note) {
    this.market.note = note;
    this.thanks = note;
  }

  get isThanking() {
    return !!this.thanks && this.thanks === this.market.note;
  }

  /** Une ligne, seulement quand elle sert : personne à qui l'offrir ici ; ou la médaille à son nom. */
  hint(action) {
    if (!action) return t(`pm_noneFor_${this.species()}`);
    return this.market.item.id === 'collar' && action.kind === 'buy' ? t('pm_engraved') : '';
  }

  /** Son prix ; déjà à elle, rien à payer. */
  priceText(action) {
    if (action?.kind === 'use') return t('pm_owned');
    const price = marketPrice(this.market.item);
    return price ? `${price} 🪙` : t('pm_free');
  }

  /** La pastille choisie reste au milieu de la rangée. */
  showSelected() {
    const el = this.row.querySelector('.selected');
    if (el) this.row.scrollLeft = el.offsetLeft - this.row.offsetLeft - (this.row.clientWidth - el.offsetWidth) / 2;
  }

  /** Pour quelle espèce est-ce ? (quand elle n'a personne à qui l'offrir) */
  species() {
    const { kind, id } = this.market.item;
    return kind === 'treat' ? TREATS[id].species[0] : 'dog';
  }

  swatches() {
    const { market } = this;
    const colors = Object.entries(itemColors(market.item));
    if (colors.length < 2) return [];
    return colors.map(([key, hex]) => h('button', {
      class: `swatch-btn mkt-swatch${key === market.color ? ' selected' : ''}`, type: 'button', style: { background: hexColor(hex) },
      'aria-label': colorName(key), 'aria-pressed': String(key === market.color), onClick: () => market.setColor(key),
    }));
  }

  /** « Pour qui ? » : les photos rondes de ses animaux. */
  faces() {
    const { market } = this;
    return market.pets.map((a) => h('button', {
      class: `mkt-face${a === market.pet ? ' selected' : ''}`, type: 'button', 'aria-label': a.name,
      onClick: () => {
        this.isPicking = false;
        market.setPet(a);
      },
    }, animalPic(market.game, a, PIC, PIC, 'mkt-pic'), h('small', {}, a.name)));
  }

  buttons(action, shared) {
    const { market } = this;
    const { pet } = market;
    if (this.isThanking && action?.kind === 'using') return [h('button', { class: 'mkt-buy primary', type: 'button', onClick: () => market.close() }, t('pm_great'))];
    const list = [];
    if (pet && !shared && market.pets.length > 1) {
      list.push(h('button', {
        class: 'mkt-who', type: 'button', 'aria-label': t('pm_forWhom'), 'aria-expanded': String(this.isPicking),
        onClick: () => {
          this.isPicking = !this.isPicking;
          this.render();
        },
      }, animalPic(market.game, pet, PIC, PIC, 'mkt-pic'), h('span', { class: 'mkt-more', 'aria-hidden': 'true' }, '▾')));
    }
    if (market.canTry && !market.moment) list.push(h('button', { class: 'mkt-try', type: 'button', onClick: () => market.tryIt() }, t('pm_try')));
    if (action) list.push(this.buyButton(action, shared));
    return list;
  }

  /** Le bouton principal : il dit pour qui, ou ce qu'il manque. */
  buyButton(action, shared) {
    const { market } = this;
    const { pet } = market;
    if (action.kind === 'short') return h('span', { class: 'mkt-short' }, t('pm_short', { n: action.missing }));
    if (action.kind === 'using') return h('span', { class: 'mkt-mine' }, '✓ ', shared ? t('pm_usingToy') : ta('pm_using', pet));
    if (action.kind === 'full') return h('span', { class: 'mkt-short' }, ta('pm_full', pet));
    const isPicShown = !shared && market.pets.length === 1;
    const useKey = { bed: 'pm_useBed', toy: 'pm_useToy' }[market.item.kind] ?? 'pm_use';
    let label = shared ? t('pm_buy') : ta('pm_buyFor', pet);
    if (action.kind === 'use') label = shared ? t(useKey) : ta(useKey, pet);
    return h('button', { class: 'mkt-buy primary', type: 'button', onClick: () => market.buy() },
      isPicShown ? animalPic(market.game, pet, 32, 32, 'mkt-pic mkt-pic-small') : null, h('span', {}, label));
  }

  // ------------------------------------------------------------------ petits mouvements

  play(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // (relance l'animation)
    el.classList.add(cls);
  }

  slide(by) {
    if (!reducedMotion()) this.play(this.head, by > 0 ? 'mkt-from-right' : 'mkt-from-left');
  }

  shake() {
    this.play(this.actions, 'mkt-shake');
  }
}
