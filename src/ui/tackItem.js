// La fiche d'un objet de sellerie : l'objet porté par TON animal, ses couleurs en pastilles, un bouton. Rien d'autre —
// le reste (à quoi il sert, ses effets, les tailles) attend derrière le petit « i » de la photo.

import { t } from '../i18n.js';
import {
  GEAR, SIZES, atHomeCount, defaultSize, gearPrice, isAway, ownedVariant, sizeOf, stockOf, swapSize, wornBy,
} from '../sim/gear.js';
import { isSandbox } from '../sim/profile.js';
import { goldenTreasure } from '../sim/chestLoot.js'; // 🎁 les trésors du coffre surprise
import { SPECIES } from '../sim/species.js';
import { canTryOn, tryOnThumb } from '../game/tryOnThumb.js';
import { h } from './dom.js';
import { goalButton } from './piggy.js'; // 🐷 « 🎯 Mon objectif » (tirelire)
import { buyNews, choosePet, currentAction, mainButton } from './tackBuy.js';
import {
  chooseColor, colorOf, fitting, gearName, gearThumb, modelFor, openTackPanel, ownedText, shop, sizeChoice, stockText, swatch,
} from './tackCommon.js';

/** Ouvre la fiche ; back : où ramène la flèche. */
export function openItem(ui, id, back) {
  if (shop.id !== id) Object.assign(shop, { details: false, pick: false });
  shop.id = id;
  openTackPanel(ui, { title: () => gearName(id), render: () => renderItem(ui, id), back });
}

function renderItem(ui, id) {
  const act = currentAction(ui, id);
  return [h('div', { class: 'ts-sheet' },
    photo(ui, id, act),
    shop.pick ? whoList(ui, id) : null,
    shop.details ? details(ui, id) : null,
    colors(ui, id),
    mainButton(ui, id, { onBought: () => buyNews(ui) }),
    act.kind === 'short' ? shortHelp(ui, id, act) : null)];
}

/** La photo : l'objet sur ton animal (son nom dessus : toucher pour en choisir un autre) et le petit « i ». */
function photo(ui, id, { a, color, size }) {
  const g = ui.game;
  const def = GEAR[id];
  const opts = { w: 360, h: 270, cls: 'ts-pic', urgent: true, hold: `ts-pic:${id}`, alt: gearName(id) };
  const many = fitting(g, id).length > 1;
  const chip = !a ? null : h('button', {
    class: 'ts-who', disabled: !many, 'aria-label': t('tk_equipWho'), onClick: () => { shop.pick = !shop.pick; ui.renderPanel(); },
  }, `${SPECIES[a.species].emoji} ${a.name}${many ? ' ▾' : ''}`);
  return h('figure', { class: 'ts-photo' },
    canTryOn(g, a) ? tryOnThumb(g, a, { id, color, ...opts }) : gearThumb(g, id, { color, size, ...opts }),
    def.type === 'helmet' ? null : chip,
    h('button', {
      class: `ts-info ${shop.details ? 'on' : ''}`, 'aria-label': t('tk_details'), 'aria-pressed': shop.details ? 'true' : 'false',
      onClick: () => { shop.details = !shop.details; ui.renderPanel(); },
    }, 'i'));
}

/** Sur qui ? Les noms de tes animaux à qui ça va. */
function whoList(ui, id) {
  const now = modelFor(ui.game, id);
  return h('div', { class: 'ts-names' }, fitting(ui.game, id).map((a) => h('button', {
    class: `small ${a === now ? 'primary' : ''}`,
    onClick: () => { shop.pick = false; choosePet(ui, a); },
  }, `${SPECIES[a.species].emoji} ${a.name}`)));
}

function colors(ui, id) {
  const def = GEAR[id];
  if (!(def.colors?.length > 1)) return null;
  const p = ui.game.profile;
  const color = colorOf(p, id);
  return h('div', { class: 'ts-colors' }, def.colors.map((c) => h('button', {
    class: `swatch-btn ${c === color ? 'selected' : ''}`,
    style: { background: swatch(c) },
    'aria-label': t(`col_${c}`),
    'aria-pressed': c === color ? 'true' : 'false',
    title: t(`col_${c}`),
    onClick: () => { chooseColor(p, id, c); ui.renderPanel(); },
  })));
}

/** 🐷 Pas assez de pièces : en faire son objectif, ou aller en gagner. */
function shortHelp(ui, id, { size }) {
  return h('div', { class: 'ts-short-help' },
    goalButton(ui, { kind: 'gear', id, size: GEAR[id].sizes ? size : undefined }, { cls: 'tk-goal-btn' }),
    h('button', { class: 'small', onClick: () => { ui.closePanel(); ui.openJobs(); } }, `📋 ${t('tk_earn')}`));
}

// ---------------------------------------------------------------- derrière le « i »

function details(ui, id) {
  const p = ui.game.profile;
  const def = GEAR[id];
  const own = ownedVariant(p, id);
  const who = (def.sizes ?? [null]).flatMap((s) => wornBy(p, id, s ?? defaultSize(id))).map((a) => a.name);
  const chest = goldenTreasure(id) ? 'tk_rewardChestGolden' : 'tk_rewardChest';
  const reward = { project: 'tk_rewardProject', chest }[def.reward] ?? 'tk_rewardOnly';
  return h('div', { class: 'ts-details' },
    h('p', {}, t(`tk_d_${id}`)),
    h('p', { class: 'note' }, `🎮 ${t(`geard_${id}`)}`),
    def.reward && !own ? h('p', { class: 'note' }, t(reward)) : null,
    def.minObedience ? h('p', { class: 'note' }, `🎓 ${t('tk_reqObedience', { n: def.minObedience })}`) : null,
    def.sizes ? sizes(ui, id) : own ? h('p', { class: 'note' }, ownedText(p, own)) : null,
    who.length ? h('p', { class: 'note tk-mine' }, t('tk_onAnimals', { names: who.join(', ') })) : null,
    atHomeCount(p, id) > 0 ? h('p', { class: 'note tk-athome' }, t('tk_atHome', { n: atHomeCount(p, id) })) : null);
}

/** Les tailles (poney, cheval, trait), ce qu'on a déjà, et l'échange gratuit d'un exemplaire rangé. */
function sizes(ui, id) {
  const g = ui.game;
  const p = g.profile;
  const def = GEAR[id];
  const size = sizeChoice(g, id);
  const stock = stockOf(p, id);
  const swap = (from) => {
    if (swapSize(p, id, from, size).ok) ui.toast(t('tk_swapped', { size: t(`tk_size_${size}`) }));
    ui.renderPanel();
  };
  return [
    h('div', { class: 'row wrap tk-sizes' }, SIZES.filter((s) => def.sizes.includes(s)).map((s) => h('button', {
      class: `small ${s === size ? 'primary' : ''}`,
      onClick: () => pickSize(ui, id, s),
    }, `${t(`tk_size_${s}`)}${isSandbox(p) || def.reward ? '' : ` · ${gearPrice(id, s)} 🪙`}`))),
    stock.map((s) => h('p', { class: 'note' }, stockText(p, s))),
    stock.filter((s) => s.free > 0 && s.size !== size && !isAway(p)).map((s) => h('button', { class: 'small tk-swap', onClick: () => swap(s.size) },
      `🔁 ${t('tk_swap', { from: t(`tk_size_${s.size}`), to: t(`tk_size_${size}`) })}`)),
  ];
}

/** Une autre taille : l'animal de la photo change aussi s'il y en a un à qui elle va. */
function pickSize(ui, id, size) {
  shop.size[id] = size;
  const a = fitting(ui.game, id).find((x) => sizeOf(x) === size);
  if (a) shop.who = a.id;
  ui.renderPanel();
}
