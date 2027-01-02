// 🌱 Facile / 🔥 Hardcore à l'écran (src/sim/difficulty.js) : les cartes du choix au début d'une nouvelle partie
// (Hardcore derrière la question pour les parents, et seulement sur le site), « Passer en Facile » dans les réglages,
// les pastilles « va très mal » / « doyen » et les souvenirs (⭐ négligence, 🌈 vieillesse, 🤝 vendu).

import { h } from './dom.js';
import { t } from '../i18n.js';
import { APP } from '../native/platform.js';
import { askParent } from './parentGate.js';
import { hardcoreOffered, isHardcore, switchToEasy, vitalStage, isCritical } from '../sim/difficulty.js';
import { SPECIES } from '../sim/species.js';
import { isSandbox, toManage, START_MONEY } from '../sim/profile.js';

const MODE_ICON = { easy: '🌱', hardcore: '🔥' };
const MEMORY_ICON = { neglect: '⭐', oldAge: '🌈', sold: '🤝' };

/** Les modes proposés ici : Hardcore seulement sur le site (pas dans l'appli des stores, pour l'instant). */
export const offeredDifficulties = (app = APP) => (hardcoreOffered(app) ? ['easy', 'hardcore'] : ['easy']);

/**
 * Les cartes du choix du mode (écran « Nouveau profil »). state.difficulty change ; redraw() redessine.
 * Hardcore : un adulte répond d'abord à la question (src/ui/parentGate.js). Rien à choisir dans l'appli : null.
 */
export function difficultyCards(ui, state, redraw) {
  const modes = offeredDifficulties();
  if (modes.length < 2) return null;
  const pick = async (m) => {
    if (m === 'hardcore' && state.difficulty !== 'hardcore' && !(await askParent(ui))) return;
    state.difficulty = m;
    redraw();
  };
  return h('div', { class: 'difficulty' },
    h('h3', {}, t('diff_title')),
    h('div', { class: 'modes' }, modes.map((m) => h('button', {
      class: `mode-card diff-card diff-${m} ${state.difficulty === m ? 'selected' : ''}`,
      'aria-pressed': String(state.difficulty === m),
      onClick: () => pick(m),
    }, h('b', {}, `${MODE_ICON[m]} ${t(`diff_${m}`)}`),
    h('small', {}, t(`diff_${m}Desc`)),
    m === 'hardcore' ? h('small', { class: 'diff-parent' }, t('diff_parent')) : null))));
}

/**
 * Réglages : le mode de la partie et, en Hardcore, « Passer en Facile » (toujours permis) ; en bac à sable, « Jouer avec
 * un budget » (passer en gestion, dans un seul sens : budgetSettings).
 */
export function difficultySettings(ui) {
  const p = ui.game.profile;
  const hard = isHardcore(p);
  const toEasy = async () => {
    if (!(await ui.confirm(t('diff_toEasyConfirm')))) return;
    switchToEasy(p);
    ui.game.save();
    ui.toast(t('diff_nowEasy'));
    ui.renderPanel();
  };
  return [
    h('h3', {}, t('diff_settings')),
    h('p', { class: 'note' }, t(hard ? 'diff_isHardcore' : 'diff_isEasy')),
    hard ? h('button', { class: 'big diff-to-easy', onClick: toEasy }, t('diff_toEasy')) : null,
    budgetSettings(ui),
  ];
}

/**
 * 🪙 En bac à sable seulement : « Jouer avec un budget » (src/sim/profile.js toManage). Dans un seul sens : une fois en
 * gestion, le bouton disparaît. Les animaux et la ferme restent ; l'argent repart de START_MONEY.
 */
export function budgetSettings(ui) {
  const p = ui.game.profile;
  if (!isSandbox(p)) return null;
  const go = async () => {
    if (!(await ui.confirm(t('diff_toBudgetConfirm', { n: START_MONEY })))) return;
    if (!toManage(p)) return;
    ui.game.save();
    ui.toast(t('diff_nowBudget', { n: START_MONEY }));
    ui.renderPanel();
  };
  return [
    h('p', { class: 'note' }, t('diff_isSandbox')),
    h('button', { class: 'big diff-to-budget', onClick: go }, t('diff_toBudget')),
  ];
}

/** Pastille de la fiche et de la liste : ⚠️ faible, 🆘 va très mal, 👑 doyen à la retraite (sinon null). */
export function vitalChip(a) {
  const stage = vitalStage(a);
  if (stage !== 'ok') return h('span', { class: `chip vital vital-${stage}` }, t(`diff_vital_${stage}`));
  return a.retired ? h('span', { class: 'chip retired' }, t('diff_retiredChip', { g: a.sex })) : null;
}

/** La liste des animaux : ceux qui vont très mal d'abord (🆘 en tête). */
export const criticalFirst = (animals) => [...animals].sort((x, y) => Number(isCritical(y)) - Number(isCritical(x)));

/** Le badge de la liste : ❤️‍🩹 quand il va très mal (null sinon). */
export const vitalBadge = (a) => (isCritical(a) ? '❤️‍🩹' : null);

/** Une ligne de « Souvenirs » : ⭐ pas assez soigné, 🌈 vieillesse, 🤝 vendu à… */
export function memorialLine(x) {
  const cause = MEMORY_ICON[x.cause] ? x.cause : 'oldAge';
  const p = { g: x.g, buyer: x.buyer };
  const why = cause === 'sold' && !x.buyer ? t('mem_soldNoBuyer', p) : t(`mem_cause_${cause}`, p);
  return `${MEMORY_ICON[cause]} ${SPECIES[x.species]?.emoji ?? '🐾'} ${x.name} — ${t('years', { n: x.years })} · ${why}`;
}
