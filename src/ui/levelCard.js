// ⭐ Un niveau de plus : une grande étoile d'or avec son numéro, la photo de ce qu'il débloque et un seul bouton (la petite
// boîte grise « Niveau 14 atteint. OK » ne fêtait rien). Les éclats ne se dessinent pas si le téléphone demande le calme.

import { thumb } from '../game/thumbScenes.js';
import { t } from '../i18n.js';
import { STRUCTURES } from '../sim/construction.js';
import { EQUIPMENT, HELPERS } from '../sim/farm.js';
import { h } from './dom.js';
import './levelCard.css';

const SPARKS = 18; // éclats autour de l'étoile
const SPARK_COLORS = ['#f2b838', '#2f6b4f', '#d9653b', '#4d8fc4', '#f7dc8a'];
const SPARK_REACH = { min: 90, spread: 70 }; // (px) jusqu'où un éclat s'envole
const PIC = { w: 132, h: 92 };

// Une étoile à cinq branches aux pointes rondes (le trait de la même couleur arrondit les angles).
const STAR_POINTS = '60,14 74,43 106,47 82,69 89,101 60,85 31,101 38,69 14,47 46,43';
const STAR = `<svg viewBox="0 0 120 120" aria-hidden="true">
<defs><linearGradient id="lv-gold" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ffe59a"/><stop offset=".5" stop-color="#f6bf45"/><stop offset="1" stop-color="#e0922a"/></linearGradient></defs>
<g stroke-linejoin="round"><polygon points="${STAR_POINTS}" transform="translate(0 4)" fill="#b56a16" stroke="#b56a16" stroke-width="13"/>
<polygon points="${STAR_POINTS}" fill="url(#lv-gold)" stroke="url(#lv-gold)" stroke-width="13"/>
<polygon points="${STAR_POINTS}" transform="translate(9 7) scale(.85)" fill="none" stroke="#fff6d6" stroke-opacity=".7" stroke-width="3"/></g></svg>`;

const isCalm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Les éclats : chacun part dans sa direction, puis retombe (levelCard.css lit ses variables). */
function sparks() {
  if (isCalm()) return null;
  return Array.from({ length: SPARKS }, (_, i) => {
    const angle = (i / SPARKS) * Math.PI * 2;
    const reach = SPARK_REACH.min + Math.random() * SPARK_REACH.spread;
    const el = h('i', { class: 'lv-spark', 'aria-hidden': 'true' });
    el.style.setProperty('--x', `${Math.cos(angle) * reach}px`);
    el.style.setProperty('--y', `${Math.sin(angle) * reach}px`);
    el.style.setProperty('--turn', `${Math.round(Math.random() * 540 - 270)}deg`);
    el.style.background = SPARK_COLORS[i % SPARK_COLORS.length];
    return el;
  });
}

/** La photo 3D de ce qui est débloqué ; une aide n'a que son dessin. */
function picture(game, key) {
  const kind = EQUIPMENT[key] ? 'equipment' : 'structure';
  const def = EQUIPMENT[key] ?? STRUCTURES[key];
  if (!def) return h('span', { class: 'lv-pic lv-emoji', 'aria-hidden': 'true' }, HELPERS[key]?.emoji ?? '🎁');
  return thumb(game, { kind, type: key }, { ...PIC, emoji: def.emoji, cls: 'lv-pic', alt: '', urgent: true });
}

/** Ouvre la carte. unlocked : [{ key, name }], ce que ce niveau débloque (vide : seulement l'étoile). */
export function showLevelCard(ui, level, unlocked = []) {
  ui.showModal([
    h('div', { class: 'lv-card' },
      h('div', { class: 'lv-star' }, sparks(), h('span', { html: STAR }), h('b', { 'aria-hidden': 'true' }, String(level))),
      h('div', { class: 'lv-text' },
        h('h3', {}, t('levelCard_title', { n: level })),
        unlocked.length ? h('p', { class: 'lv-lead' }, t('levelCard_new')) : null,
        unlocked.length ? h('ul', { class: 'lv-news' }, unlocked.map(({ key, name }) => h('li', {}, picture(ui.game, key), h('span', {}, name)))) : null,
        // (le bouton dans un pied collé en bas : sur un petit téléphone, la liste défile dessous et « Super ! » reste là)
        h('div', { class: 'lv-foot' },
          h('button', { class: 'primary lv-ok', 'data-escape': true, onClick: () => ui.hideModal() }, t('levelCard_ok'))))),
  ]);
}
