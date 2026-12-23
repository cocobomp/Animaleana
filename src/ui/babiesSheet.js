// 🍼 Les petits à l'écran : sur la fiche (présenter un partenaire, l'attente avec sa barre et ses vraies minutes, « J'y
// vais » quand c'est l'heure) et dans la liste des animaux. Règles : src/sim/babies.js ; actions : src/game/Babies.js.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { isHurt } from '../sim/animal.js';
import { litterRange } from '../sim/babies.js';
import { listPic } from './animalPic.js';
import './babies.css';

const pct = (k) => `${Math.round(Math.max(0.04, k) * 100)}%`;

/** « Plus de place » : ce qui en ajoute, en une phrase. */
function roomText(room) {
  if (room.crowded) return t('bb_room_full', { n: room.used });
  if (room.basket) return t('bb_room_basket');
  return room.build ? t(`bb_room_${room.build}`) : t('bb_room_full', { n: room.used });
}

/** Ce qu'il manque pour les présenter, en une seule phrase courte (block : meetBlock). */
export function blockText(block, minutes) {
  const { id, who, n } = block;
  if (id === 'room') return roomText(block.room);
  if (id === 'sick') return t(isHurt(who) ? 'bb_why_hurt' : 'bb_why_sick', { name: who.name, g: who.sex });
  return t(`bb_why_${id}`, { name: who.name, g: who.sex, n: id === 'rest' ? minutes(block.minutes) : n });
}

/** « Rosie va avoir ses chiots ! » */
export function readyText(a) {
  const key = `bb_ready_${a.species}`;
  const s = t(key, { name: a.name });
  return s === key ? t('bb_ready', { name: a.name }) : s;
}

/** En haut de la fiche d'une maman : l'attente (barre, vraies minutes), ou « J'y vais » quand c'est l'heure. */
export function babiesWaitCard(ui, a) {
  const g = ui.game;
  const w = a.pregnant ? g.babies?.wait(a) : null;
  if (!w) return null;
  if (w.ready) {
    const here = a.location === g.profile.place;
    return h('div', { class: 'bb-wait ready' },
      h('b', {}, `🍼 ${readyText(a)}`),
      here ? h('button', { type: 'button', class: 'primary bb-go', onClick: () => g.babies.go(a) }, `💛 ${t('bb_go')}`) : null);
  }
  return h('div', { class: 'bb-wait' },
    h('span', { class: 'bb-wait-top' }, h('b', {}, `🍼 ${t('bb_waiting')}`), h('small', {}, t('bb_left', { n: w.minutes }))),
    h('span', { class: 'mini-track bb-track' }, h('span', { class: 'mini-fill bb-fill', style: { width: pct(w.k) } })));
}

/** Quand on touche la maman dans son nid : « J'y vais », avant tous les soins (null si ce n'est pas l'heure). */
export function birthItem(ui, a) {
  const g = ui.game;
  if (!a.pregnant || !g.babies?.wait(a)?.ready || a.location !== g.profile.place) return null;
  return { icon: '🍼', label: t('bb_go'), effect: readyText(a), primary: true, run: () => g.babies.go(a) };
}

/** Dans la liste des animaux : « 🍼 Attend des petits · encore 12 min » et sa petite barre. */
export function babiesBadge(a, g) {
  const w = a.pregnant ? g.babies?.wait(a) : null;
  if (!w) return null;
  const text = w.ready ? t('bb_readySide') : `${t('bb_waiting')} · ${t('bb_left', { n: w.minutes })}`;
  return h('span', { class: `bb-badge ${w.ready ? 'ready' : ''}` }, `🍼 ${text}`,
    h('span', { class: 'mini-track bb-track' }, h('span', { class: 'mini-fill bb-fill', style: { width: pct(w.k) } })));
}

/** Un partenaire possible : sa photo, son nom, et « Présenter » ; ou la phrase qui dit ce qui manque. */
function partnerRow(ui, a, { b, block }) {
  const g = ui.game;
  const why = block ? blockText(block, (m) => g.babies.minutes(m)) : null;
  return h('div', { class: `card bb-partner ${why ? 'blocked' : ''}` },
    listPic(g, b),
    h('span', { class: 'card-main' }, h('b', {}, b.name), why ? h('small', { class: 'bb-why' }, why) : null),
    why ? null : h('button', { type: 'button', class: 'primary bb-meet', onClick: () => g.babies.meet(a, b) }, `💕 ${t('bb_meet')}`));
}

/**
 * La partie « Avoir des petits » de la fiche. Elle attend déjà : rien ici, la carte est en haut. Ce qui la concerne, elle
 * (trop jeune, malade, au repos…), n'est dit qu'une fois, pas pour chaque partenaire.
 */
export function babiesSection(ui, a) {
  const g = ui.game;
  if (a.pregnant) return [];
  const out = [h('h3', {}, t('breedTitle'))];
  const list = g.babies.partners(a);
  if (!list.length) return [...out, h('p', { class: 'note' }, t('bb_noPartner', { name: a.name, g: a.sex }))];
  const mine = list.map((x) => x.block).find((x) => x && (x.id === 'room' || (list.every((y) => y.block?.who === a) && x.who === a)));
  if (mine) return [...out, h('p', { class: 'note bb-why' }, blockText(mine, (m) => g.babies.minutes(m)))];
  const { max } = litterRange(g.profile, a.species, a.location);
  out.push(h('div', { class: 'cards bb-partners' }, list.map((x) => partnerRow(ui, a, x))));
  if (list.some((x) => !x.block) && max < g.babies.usualMost(a.species)) out.push(h('p', { class: 'note' }, t('bb_roomLeft', { n: max })));
  return out;
}
