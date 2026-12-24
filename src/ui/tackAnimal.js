// L'équipement dans la fiche d'un animal : ce qu'il porte, par emplacement, ce qu'on a de rangé qui lui va, et 🎨 son
// ensemble assorti (src/sim/matchy.js).

import { t } from '../i18n.js';
import { ageYears } from '../sim/animal.js';
import { GEAR, atHomeCount, fitReason, freeStock, riderHelmet, sizeFor, tooYoungForTack } from '../sim/gear.js';
import { matchyOf, missingFor } from '../sim/matchy.js';
import { SPECIES } from '../sim/species.js';
import { shelfOf } from '../sim/tackShelves.js';
import { h } from './dom.js';
import { colorOf, gearName, shop, swatch } from './tackCommon.js';
import { openTackItem, openTackShop } from './tackShop.js';

export const SLOT_ORDER = [
  'saddle', 'surcingle', 'pad', 'girth', 'stirrups', 'chest', 'bridle', 'halter', 'neckRope', 'blanket', 'legs', 'bells', 'head', 'neck', 'harness', 'leash',
];
const SPARE_MAX = 3;
const HOME_MAX = 2;

/** Équipement d'un animal : ce qu'il porte, par emplacement, et ce qu'on a de rangé qui lui va. */
export function animalGearSection(ui, a) {
  const forMe = Object.keys(GEAR).filter((id) => GEAR[id].species.includes(a.species));
  if (!forMe.length) return null;
  const rows = SLOT_ORDER.map((slot) => slotRow(ui.game, a, forMe.filter((id) => GEAR[id].slot === slot), slot))
    .filter((r) => r.worn || r.spare.length || r.home.length);
  // (🎨 un ensemble pour monter : pas pour un poulain trop jeune)
  const rides = a.species === 'horse' && !a.client && !a.guest && ageYears(a) >= SPECIES.horse.rideYears;
  return h('div', { class: 'gear-list' },
    rows.length ? rows.map((r) => gearRow(ui, a, r)) : h('p', { class: 'note' }, t('tk_gearNone')),
    rides ? matchyLine(ui, a) : null,
    h('button', { class: 'small tk-goshop', onClick: () => { shop.who = a.id; openTackShop(ui, a.species === 'horse' ? {} : { tab: shelfOf(forMe[0]) }); } }, `🏇 ${t('tk_goShop')}`));
}

/** Un emplacement : ce qu'il porte, ce qui est rangé et lui va, ce qui est resté à la maison (en voyage). */
function slotRow(g, a, ids, slot) {
  const p = g.profile;
  const worn = a.gear?.[slot];
  // Rangé à la sellerie et à sa taille (à la maison, une autre taille s'échange toute seule) ; pour un poulain trop
  // jeune, ni selle, ni tapis, ni filet (ce qu'il porte garde « Enlever »).
  const suits = (id) => worn?.item !== id && !fitReason(id, a) && !tooYoungForTack(id, a);
  const here = (id) => freeStock(p, id, sizeFor(id, a)) > 0 || (g.isHome && (GEAR[id].sizes ?? []).some((sz) => freeStock(p, id, sz) > 0));
  const mine = ids.filter(suits);
  return { slot, worn, spare: mine.filter(here), home: mine.filter((id) => !here(id) && atHomeCount(p, id, sizeFor(id, a)) > 0) };
}

function gearRow(ui, a, { slot, worn, spare, home }) {
  const g = ui.game;
  const put = (id) => () => { g.equip(a, id, colorOf(g.profile, id), { exact: true }); ui.renderPanel(); };
  return h('div', { class: 'gear-row' },
    h('span', { class: 'gear-name' }, h('small', { class: 'tk-slot' }, t(`tk_slot_${slot}`)), ' ',
      worn ? h('b', {}, `${GEAR[worn.item].emoji} ${gearName(worn.item)}`) : h('span', { class: 'note' }, t('tk_none')),
      worn?.color ? h('span', { class: 'swatch-dot tk-dot', style: { background: swatch(worn.color) } }) : null),
    worn ? h('button', { class: 'small', onClick: () => { g.unequip(a, slot); ui.renderPanel(); } }, t('gearRemove')) : null,
    spare.slice(0, SPARE_MAX).map((id) => h('button', { class: 'small primary', onClick: put(id) }, `${GEAR[id].emoji} ${gearName(id)}`)),
    // (toucher : le message explique qu'il est resté à la maison, pas dans le coffre)
    (spare.length ? [] : home.slice(0, HOME_MAX)).map((id) => h('button', { class: 'small tk-athome', title: t('gearAtHome'), onClick: put(id) },
      `🏠 ${gearName(id)} · ${t('tk_atHomeRow')}`)));
}

/**
 * 🎨 Son ensemble (src/sim/matchy.js) : trois pastilles (le tapis, les jambes, ta bombe ; vides tant qu'elles ne sont
 * pas de la couleur du tapis), un petit mot, et la pièce qui manque : « Mettre » si elle est à toi, sinon sa fiche à
 * la sellerie, dans la bonne couleur.
 */
function matchyLine(ui, a) {
  const p = ui.game.profile;
  const helmet = riderHelmet(p);
  const m = matchyOf(a, helmet);
  const miss = missingFor(p, a, helmet);
  // (assorti : bravo, puis ce qui manque encore ; sinon ce qui manque, ou rien dans cette couleur)
  const yay = m.level ? t(m.level === 2 ? 'mx_lvl2' : 'mx_lvl1', { color: t(`col_${m.color}`) }) : null;
  const need = miss ? t('mx_need', { item: gearName(miss.item), color: t(`col_${miss.color}`) }) : m.level ? null : t('mx_noColor');
  return h('div', { class: 'mx-line' },
    h('span', { class: 'mx-dots' }, h('b', {}, t('mx_title')), m.pieces.map(matchyDot)),
    h('small', { class: 'mx-tip' }, yay ? h('span', { class: 'mx-yay' }, yay) : null, need ? h('span', {}, need) : null),
    miss ? matchyButton(ui, a, miss) : null);
}

function matchyDot(x) {
  const title = x.slot === 'helmet' ? t('tk_tagHead') : t(`tk_slot_${x.slot}`);
  return h('span', { class: `mx-dot ${x.ok ? 'ok' : ''}`, style: x.ok ? { background: swatch(x.color) } : null, title, role: 'img', 'aria-label': title });
}

function matchyButton(ui, a, miss) {
  const g = ui.game;
  const put = () => {
    if (GEAR[miss.item].type === 'helmet') g.equipHelmet(miss.item, miss.color, a);
    else g.equip(a, miss.item, miss.color, { exact: true });
    ui.renderPanel();
  };
  const shopIt = () => {
    shop.color[miss.item] = miss.color;
    shop.who = a.id;
    if (GEAR[miss.item].sizes) shop.size[miss.item] = sizeFor(miss.item, a); // (à sa taille)
    openTackItem(ui, miss.item);
  };
  return h('button', { class: `small ${miss.owned ? 'primary' : ''}`, onClick: miss.owned ? put : shopIt },
    miss.owned ? `${GEAR[miss.item].emoji} ${t('mx_put')}` : `🛒 ${t('tk_buy')}`);
}
