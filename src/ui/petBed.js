// 🧺 « Son panier » (fiche d'un chien ou d'un chat, menu de la maison des animaux, rayon « Chiens et chats » de la
// sellerie) : son panier en grand avec lui dedans, six modèles, sept couleurs, un bouton. Règles : src/sim/petBeds.js.

import { t, ta } from '../i18n.js';
import { BED_COLORS, BED_MODELS, BED_SPECIES, bedAction, bedOf, buyPetBed, ownsBed } from '../sim/petBeds.js';
import { bedGroups } from '../sim/petBedRoom.js';
import { isSandbox } from '../sim/profile.js';
import { SPECIES } from '../sim/species.js';
import { petBedThumb } from '../game/petBedThumb.js';
import { h } from './dom.js';
import { buyNews } from './tackBuy.js';
import './tackShop.css';
import './petBed.css';

/** Ce qu'on regarde : l'animal, le modèle et la couleur choisis (pas encore achetés). */
const look = { id: null, model: null, color: null };

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const isHome = (a) => BED_SPECIES.includes(a.species) && !a.client && !a.guest;

/** Ceux qui dorment dans son panier : lui seul, ou la mère et ses petits (la mère d'abord). */
function nestOf(g, a) {
  return bedGroups(g.animalsHere().filter(isHome)).find((group) => group.includes(a)) ?? [a];
}

/** Ouvre le choix du panier. back : où ramène la flèche (rien : pas de flèche). */
export function openPetBed(ui, a, { back = null } = {}) {
  const [owner] = nestOf(ui.game, a); // (un petit dort avec sa mère : c'est leur panier à tous)
  Object.assign(look, { id: owner.id, ...bedOf(owner) });
  ui.openPanel({ title: `🧺 ${t('pb_of', { name: owner.name })}`, kind: 'petBed', render: () => renderBed(ui, owner) });
  if (!back) return;
  ui.panelEl?.querySelector?.('.panel-head')?.prepend(h('button', { class: 'ts-back', 'aria-label': t('tk_back'), onClick: back }, '←'));
}

function choose(ui, change) {
  Object.assign(look, change);
  ui.renderPanel();
}

function renderBed(ui, a) {
  const { model, color } = look;
  const group = nestOf(ui.game, a);
  return [h('div', { class: 'ts-sheet pb-sheet' },
    h('figure', { class: 'ts-photo' },
      petBedThumb(ui.game, { model, color, group }, { w: 360, h: 250, cls: 'ts-pic', urgent: true, hold: 'pb-photo', alt: t(`pb_${model}`) })),
    h('div', { class: 'pb-models' }, Object.keys(BED_MODELS).map((id) => modelTile(ui, a, id))),
    h('div', { class: 'ts-colors pb-colors' }, Object.entries(BED_COLORS).map(([id, hex]) => h('button', {
      class: `swatch-btn ${id === color ? 'selected' : ''}`,
      style: { background: css(hex) },
      'aria-label': t(`pb_color_${id}`),
      'aria-pressed': id === color ? 'true' : 'false',
      onClick: () => choose(ui, { color: id }),
    }))),
    buyButton(ui, a))];
}

function modelTile(ui, a, id) {
  const free = isSandbox(ui.game.profile) || BED_MODELS[id].price === 0;
  const mine = ownsBed(a, id) && BED_MODELS[id].price > 0;
  const price = free ? t('pb_free') : `${BED_MODELS[id].price} 🪙`;
  return h('button', {
    class: `pb-model ${id === look.model ? 'selected' : ''}`, 'aria-pressed': id === look.model ? 'true' : 'false', onClick: () => choose(ui, { model: id }),
  },
  petBedThumb(ui.game, { model: id, color: look.color }, { w: 104, h: 78, cls: 'pb-pic', hold: `pb-${id}`, alt: '' }),
  h('b', {}, t(`pb_${id}`)),
  h('small', {}, mine ? `✓ ${ta('pb_mine', a)}` : price));
}

const LABELS = { using: '✓', use: '✨', buy: '🛒', short: '🪙' };

function buyButton(ui, a) {
  const g = ui.game;
  const act = bedAction(g.profile, a, look);
  const text = act.kind === 'short' ? t('pb_missing', { n: act.missing }) : t(`pb_${act.kind}`);
  const isPriced = act.kind === 'buy' || act.kind === 'short';
  const price = act.price ? `${act.price} 🪙` : t('pb_free');
  return h('button', {
    class: `ts-buy ts-${act.kind === 'using' ? 'worn' : act.kind} ${['buy', 'use'].includes(act.kind) ? 'primary' : ''}`,
    disabled: act.kind === 'using' || act.kind === 'short',
    onClick: () => take(ui, a, act),
  }, h('span', { class: 'ts-buy-label' }, `${LABELS[act.kind]} ${text}`), isPriced ? h('span', { class: 'ts-price' }, price) : null);
}

/** Acheté ou repris : le panier est en place tout de suite dans la maison des animaux et au salon. */
function take(ui, a, act) {
  const g = ui.game;
  if (!buyPetBed(g.profile, a, look).ok) return;
  if (act.kind === 'buy') {
    g.audio?.ui?.('coin');
    ui.toast(t('pb_bought', { name: a.name }));
  }
  g.interiors?.petRoom?.refresh();
  g.interiors?.refreshVisuals?.();
  ui.refresh?.();
  ui.renderPanel();
  if (act.kind === 'buy') buyNews(ui);
}

/** La ligne « Son panier » de la fiche d'un chien ou d'un chat (rien pour les autres, ni pour un animal confié). */
export function petBedSection(ui, a) {
  if (!isHome(a)) return [];
  const [owner] = nestOf(ui.game, a);
  const { model, color } = bedOf(owner);
  return [h('h3', {}, t('pb_title')),
    h('button', { class: 'pb-row', onClick: () => openPetBed(ui, a) },
      petBedThumb(ui.game, { model, color }, { w: 104, h: 78, cls: 'pb-pic', hold: `pb-row:${a.id}`, alt: '' }),
      h('span', { class: 'pb-row-text' }, h('b', {}, t(`pb_${model}`)), owner === a ? null : h('small', {}, t('pb_shared', { name: owner.name }))),
      h('span', { class: 'pb-go' }, t('pb_change')))];
}

/** Le petit bouton d'une ligne de la maison des animaux (rien pour un lapin ou un animal confié). */
export const petBedButton = (ui, a) => (isHome(a)
  ? h('button', { class: 'pb-mini', 'aria-label': t('pb_of', { name: a.name }), onClick: () => openPetBed(ui, a) }, '🧺') : null);

/** Au rayon « Chiens et chats » de la sellerie : un panier pour chacun des tiens. */
export function petBedShelf(ui, back) {
  const groups = bedGroups(ui.game.animalsHere().filter(isHome));
  if (!groups.length) return null;
  return h('section', { class: 'pb-shelf' },
    h('h3', { class: 'ts-group' }, t('pb_shop')),
    h('div', { class: 'ts-grid' }, groups.map(([a]) => {
      const { model, color } = bedOf(a);
      return h('button', { class: 'ts-tile', onClick: () => openPetBed(ui, a, { back }) },
        petBedThumb(ui.game, { model, color }, { w: 160, h: 118, cls: 'ts-tile-pic', alt: '' }),
        h('b', {}, `${SPECIES[a.species].emoji} ${a.name}`),
        h('small', {}, t('pb_choose')));
    })));
}
