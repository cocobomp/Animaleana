// 🤠 Le panneau « Western » : trois grandes cartes, on touche, on y est. Et ses deux cartes en tête du menu des activités :
// le western, et le cross avec son meilleur temps. Une ferme sans chevaux ne voit rien de tout cela.
import './western.css';

import { t, ta } from '../i18n.js';
import { hasHorses } from '../sim/species.js';
import { logSpots } from '../sim/freeJumps.js';
import { LEVEL_KEYS, levelOpen, suggestedLevel } from '../sim/lasso.js';
import { ALL_STARS, MAX_STARS, WESTERN_TYPES, westernBlock, westernRecord, westernStars } from '../sim/western.js';
import { startCross } from '../game/western/crossStart.js';
import { listPic } from './animalPic.js';
import { fmtChrono } from './crossHud.js';
import { h } from './dom.js';
import { WESTERN_ART } from './westernArt.js';
import { fmtHundredths } from './westernHud.js';

const mine = (g) => g.animalsHere().filter((a) => a.species === 'horse' && !a.client && !a.guest);

/** Les chevaux prêts à partir, celui qu'on monte (ou le dernier monté) d'abord. */
function readyHorses(g) {
  const main = g.mainHorse?.();
  return mine(g).filter((a) => !westernBlock(g.profile, a)).sort((a, b) => (b === main) - (a === main));
}

/** Pourquoi aucun cheval ne peut y aller : la raison du sien, sinon la règle. */
function blockText(g) {
  const main = g.mainHorse?.();
  const why = main && mine(g).includes(main) ? westernBlock(g.profile, main) : null;
  return why ? ta(`actv_why_${why}`, main) : t('we_noHorse');
}

/** Les étoiles à montrer : au lasso, celles du niveau proposé. */
const starsOf = (type, r) => (type === 'lasso' ? r.levels?.[suggestedLevel(r.levels)] ?? 0 : r.stars);

/** Ce qu'on a de mieux dans cette épreuve, en deux ou trois mots. */
function bestOf(type, r) {
  if (!r.runs) return t('we_new');
  if (type === 'barrels') return `${fmtHundredths(r.time)} s`;
  if (type === 'country') return t('we_percent', { n: r.percent ?? 0 });
  return t('we_level', { n: suggestedLevel(r.levels) });
}

const stars = (n) => h('span', { class: 'we-stars', 'aria-label': `${n}/${MAX_STARS}` },
  Array.from({ length: MAX_STARS }, (_, i) => h('i', { class: i < n ? 'on' : '' }, '★')));

function bigCard(ui, type, horse) {
  const g = ui.game;
  const r = westernRecord(g.profile, type);
  const art = h('span', { class: 'we-art' });
  art.innerHTML = WESTERN_ART[type];
  return h('button', {
    class: `we-card ${type}`, disabled: !horse, onClick: () => g.activities.start(type, { animal: horse }),
  }, art,
  h('span', { class: 'we-card-main' }, h('b', {}, t(`we_${type}`)), h('small', {}, t(`we_${type}Text`)),
    h('span', { class: 'we-best' }, stars(starsOf(type, r)), h('em', { class: r.runs ? '' : 'new' }, bestOf(type, r)))));
}

/** Les niveaux du lasso, dès que le deuxième est ouvert : on touche, on y est. */
function levelRow(ui, horse) {
  const { profile, activities } = ui.game;
  const { levels } = westernRecord(profile, 'lasso');
  if (!levelOpen(levels, LEVEL_KEYS[1])) return null;
  return h('div', { class: 'we-levels' }, LEVEL_KEYS.map((level) => h('button', {
    disabled: !horse || !levelOpen(levels, level), 'aria-label': t('we_level', { n: level }),
    onClick: () => activities.start('lasso', { animal: horse, level }),
  }, h('b', {}, level), stars(levels?.[level] ?? 0))));
}

/** Les chevaux prêts, en vignettes : celui qui part est entouré. */
function horseStrip(ui, state, horses) {
  return h('div', { class: 'we-horses', role: 'radiogroup' }, horses.map((a) => h('button', {
    class: a.id === state.id ? 'on' : '', role: 'radio', 'aria-checked': String(a.id === state.id),
    onClick: () => { state.id = a.id; ui.renderPanel(); },
  }, listPic(ui.game, a), h('small', {}, a.name))));
}

export function openWestern(ui, opts = {}) {
  const g = ui.game;
  const state = { id: opts.animal?.id ?? null };
  ui.openPanel({
    title: () => `🤠 ${t('we_title')}`,
    kind: 'western',
    render: () => {
      if (g.activities?.active) return [h('p', { class: 'note' }, t('actv_busy'))];
      const horses = readyHorses(g);
      const horse = horses.find((a) => a.id === state.id) ?? horses[0] ?? null;
      state.id = horse?.id ?? null;
      return [
        horse ? null : h('p', { class: 'note' }, blockText(g)),
        horses.length > 1 ? horseStrip(ui, state, horses) : null,
        h('div', { class: 'we-cards' }, WESTERN_TYPES.flatMap((type) => [bigCard(ui, type, horse), type === 'lasso' ? levelRow(ui, horse) : null])),
      ];
    },
  });
}

function crossCard(ui) {
  const g = ui.game;
  const best = g.profile.cross?.time;
  const go = () => {
    const [horse] = readyHorses(g);
    if (!g.isHome) ui.toast(t('we_crossHome'), 5000);
    else if (!horse) ui.toast(blockText(g), 5000);
    else startCross(g, horse);
  };
  return h('button', { class: 'card actv-card we-menu', onClick: go },
    h('span', { class: 'card-emoji' }, '🌲'),
    h('span', { class: 'card-main' }, h('b', {}, t('we_crossTitle')), h('small', {}, t('we_crossText', { n: logSpots().length }))),
    h('span', { class: 'card-side' }, h('small', {}, best ? t('we_crossBest', { time: fmtChrono(best) }) : t('we_new'))));
}

/** Les deux cartes du menu des activités (rien sans chevaux). */
export function westernCards(ui) {
  const { profile } = ui.game;
  if (!hasHorses(profile)) return [];
  const total = westernStars(profile);
  return [
    h('button', { class: 'card actv-card we-menu', onClick: () => openWestern(ui) },
      h('span', { class: 'card-emoji' }, '🤠'),
      h('span', { class: 'card-main' }, h('b', {}, t('we_title')), h('small', {}, t('we_card'))),
      h('span', { class: 'card-side' }, h('small', {}, total ? `★ ${total}/${ALL_STARS}` : t('we_new')))),
    crossCard(ui),
  ];
}
