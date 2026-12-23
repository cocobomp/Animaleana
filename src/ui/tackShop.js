// La boutique de la sellerie : l'accueil (sept grandes cartes : Western, Classique…), puis un rayon — en haut, un objet
// en vedette porté par TON cheval, à acheter d'un seul geste ; dessous, les vignettes. Rangement : src/sim/tackShelves.js ;
// la fiche d'un objet : tackItem.js ; les outils et « mes affaires » : tackExtras.js.

import { t } from '../i18n.js';
import { GEAR, isAway, ownedVariant } from '../sim/gear.js';
import { TACK_SHELVES, featured, openTab, shelfById, shelfOf, shelfSections } from '../sim/tackShelves.js';
import { shelfThumb } from '../game/tackShelfThumbs.js';
import { canTryOn, tryOnThumb } from '../game/tryOnThumb.js';
import { h } from './dom.js';
import { mainButton, buyNews } from './tackBuy.js';
import { colorOf, gearName, gearThumb, modelFor, openTackPanel, priceLabel, shop, sizeChoice } from './tackCommon.js';
import { mineList, toolsList } from './tackExtras.js';
import { petBedShelf } from './petBed.js'; // 🧺 des paniers pour tes chiens et tes chats
import { openItem } from './tackItem.js';

/** La boutique : depuis la ferme, le comptoir, le coffre (« mes affaires ») ou un raccourci (opts.tab). */
export function openTackShop(ui, opts = {}) {
  Object.assign(shop, openTab(opts.tab ?? 'home'));
  shop.star = null;
  showPage(ui);
}

/**
 * La fiche d'un objet. La flèche ramène à la page d'où l'on vient ; ouverte de plus loin (un objet touché dans la
 * sellerie, un objectif), elle ramène au rayon de l'objet.
 */
export function openTackItem(ui, id) {
  if (!GEAR[id]) return;
  const from = ui.panel?.kind === 'tack' && ['shelf', 'mine'].includes(shop.page);
  if (!from) Object.assign(shop, { page: 'shelf', shelf: shelfOf(id), section: null, star: null });
  openItem(ui, id, () => showPage(ui));
}

/** Affiche la page où l'on est (accueil, rayon, outils, mes affaires). */
function showPage(ui) {
  const g = ui.game;
  const shelf = shelfById(shop.shelf);
  if (shop.page === 'shelf' && shelf) {
    openTackPanel(ui, { title: shelfName(g, shelf.id), render: () => renderShelf(ui, shelf), back: () => openTackShop(ui) });
    scrollToSection(ui);
  } else if (shop.page === 'tools') {
    openTackPanel(ui, { title: `🧰 ${t('tk_cat_tools')}`, render: () => [toolsList(ui)], back: () => openTackShop(ui) });
  } else if (shop.page === 'mine') {
    openTackPanel(ui, { title: `🎒 ${t('tk_cat_mine')}`, render: () => mineList(ui, (id) => openTackItem(ui, id)), back: () => openTackShop(ui) });
  } else {
    openTackPanel(ui, { title: `🏇 ${t('tk_title')}`, render: () => renderHome(ui) });
  }
}

/** Le nom d'un rayon ; « Cavalière » ou « Cavalier » selon ton personnage (un personnage dessiné : les deux). */
function shelfName(g, id) {
  const who = g.profile.avatar?.character ?? '';
  if (id === 'rider' && who.includes('garcon')) return t('tk_shelf_riderBoy');
  return t(`tk_shelf_${id}`, { g: id === 'rider' && who.includes('fille') ? 'f' : '' });
}

/** Un raccourci vers un groupe (« les tapis ») : la page s'ouvre déjà descendue jusqu'à lui. */
function scrollToSection(ui) {
  if (!shop.section) return;
  const el = ui.panelBody?.querySelector?.(`[data-section="${shop.section}"]`);
  shop.section = null;
  if (el) ui.panelBody.scrollTop = Math.max(0, el.offsetTop - ui.panelBody.offsetTop - 8);
}

// ---------------------------------------------------------------- accueil

function renderHome(ui) {
  const g = ui.game;
  const horse = modelFor(g, 'saddleWestern');
  return [h('div', { class: 'ts-home' },
    isAway(g.profile) ? h('p', { class: 'note tk-away' }, t('tk_awayShop')) : null,
    h('div', { class: 'ts-shelves' }, TACK_SHELVES.map((s) => h('button', {
      class: `ts-shelf ts-shelf-${s.id}`,
      onClick: () => { Object.assign(shop, { page: 'shelf', shelf: s.id, section: null, star: null }); showPage(ui); },
    }, shelfThumb(g, s.id, { a: horse, emoji: s.emoji, cls: 'ts-shelf-pic' }), h('b', {}, shelfName(g, s.id))))),
    h('div', { class: 'ts-foot' }, homeLinks(ui)))];
}

/** En bas de l'accueil, en petit : mes affaires, les outils, et (devant la sellerie) entrer ou nettoyer le cuir. */
function homeLinks(ui) {
  const g = ui.game;
  const page = (id) => { Object.assign(shop, { page: id }); showPage(ui); };
  const link = (icon, label, onClick) => h('button', { class: 'small', onClick }, `${icon} ${label}`);
  const canEnter = g.interiors?.inside !== 'tackroom' && !!g.world.interiors?.tackroom;
  const dirty = (g.buildingActions?.('tackroom') ?? []).some((x) => x.id === 'cleanTack' && x.enabled);
  const clean = () => ui.choreWithGame('tack').then((q) => {
    if (q !== null) g.cleanTack();
    ui.renderPanel();
  });
  return [
    link('🎒', t('tk_cat_mine'), () => page('mine')),
    link('🧰', t('tk_cat_tools'), () => page('tools')),
    canEnter ? link('🚪', t('tk_enter'), () => { ui.closePanel(); g.interiors.enter('tackroom'); }) : null,
    dirty ? link('🧽', t('do_cleanTack'), clean) : null,
  ];
}

// ---------------------------------------------------------------- un rayon

function renderShelf(ui, shelf) {
  const g = ui.game;
  const sections = shelfSections(shelf.id);
  // (la vedette reste la même pendant la visite : juste après l'achat, son bouton devient « Mettre à … »)
  shop.star ??= featured(shelf.id, (id) => ownedVariant(g.profile, id) > 0);
  const star = shop.star;
  const titles = sections.length > 1;
  return [h('div', { class: 'ts-shelf-page' },
    star ? starCard(ui, star) : null,
    sections.map((s) => {
      const items = s.items.filter((id) => id !== star);
      return items.length ? h('section', { 'data-section': s.id },
        titles ? h('h3', { class: 'ts-group' }, t(`tk_group_${s.id}`)) : null,
        h('div', { class: 'ts-grid' }, items.map((id) => tile(ui, id)))) : null;
    }),
    shelf.id === 'pets' ? petBedShelf(ui, () => showPage(ui)) : null)];
}

/** L'objet en vedette, porté par ton cheval : toucher l'image ouvre sa fiche, le bouton l'achète (ou le met). */
function starCard(ui, id) {
  const g = ui.game;
  const a = modelFor(g, id);
  const color = colorOf(g.profile, id);
  const size = { w: 360, h: 230, cls: 'ts-star-pic', urgent: true, hold: `ts-star:${id}`, alt: '' };
  return h('div', { class: 'ts-star' },
    h('button', { class: 'ts-star-open', onClick: () => openTackItem(ui, id), 'aria-label': gearName(id) },
      canTryOn(g, a) ? tryOnThumb(g, a, { id, color, ...size }) : gearThumb(g, id, { color, size: sizeChoice(g, id), ...size }),
      h('b', { class: 'ts-star-name' }, gearName(id))),
    mainButton(ui, id, { onBought: () => buyNews(ui) }));
}

function tile(ui, id) {
  const g = ui.game;
  const p = g.profile;
  const own = ownedVariant(p, id) > 0;
  return h('button', { class: `ts-tile ${own ? 'own' : ''}`, onClick: () => openTackItem(ui, id) },
    gearThumb(g, id, { color: colorOf(p, id), size: sizeChoice(g, id), w: 160, h: 118, cls: 'ts-tile-pic', alt: '' }),
    h('b', {}, gearName(id)),
    h('small', { class: own ? 'tk-mine' : '' }, own ? `✓ ${t('tk_mineShort')}` : priceLabel(p, id, GEAR[id].sizes ? sizeChoice(g, id) : null)));
}
