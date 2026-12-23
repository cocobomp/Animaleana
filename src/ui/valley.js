// 🏮 La vallée à l'écran (src/sim/valley.js) : ce que disent Odile et Maël, une réplique à la fois, en bas de l'écran ;
// le panneau avec le chapitre en cours et les courses ; sa carte dans les activités.

import './valley.css';

import { getLang, t } from '../i18n.js';
import { hasHorses } from '../sim/species.js'; // (ferme sans chevaux : pas de courses)
import {
  bestMedal, CHAPTERS, currentStep, LANTERN_ORDER, PAGES, RACES, raceOpen, raceTargets, stepTarget, STEPS, valleyState,
} from '../sim/valley.js';
import { fmtChrono } from './crossHud.js';
import { h } from './dom.js';
import { lineIcon } from './lineIcons.js';
import { VALLEY_TALK } from './valleyTexts.js';

const POEM_STEP = 3; // (le carnet se lit une fois rapporté à Odile)

/**
 * Une conversation. step : l'étape dont on joue les répliques (VALLEY_TALK), ou null pour une phrase en passant (idle).
 * onDone : appelé après la dernière réplique.
 */
export function showTalk(ui, { name, step = null, idle = '', onDone = null }) {
  const lines = (step === null ? null : (VALLEY_TALK[getLang()] ?? VALLEY_TALK.fr)[step]) ?? [idle];
  let i = 0;
  const text = h('p', { class: 'va-line', 'aria-live': 'polite' }, lines[0]);
  const label = () => t(i < lines.length - 1 ? 'va_next' : 'va_close');
  const button = h('button', { class: 'primary', 'data-escape': true, onClick: () => {
    i += 1;
    if (i >= lines.length) {
      ui.hideModal();
      onDone?.();
      return;
    }
    text.textContent = lines[i];
    button.textContent = label();
  } }, label());
  ui.showModal(h('div', { class: 'va-talk' }, h('b', { class: 'va-name' }, name), text, h('div', { class: 'row end' }, button)));
}

export function openValley(ui) {
  ui.openPanel({ title: () => t('va_title'), kind: 'valley', live: true, render: () => renderValley(ui) });
}

function stepText(profile) {
  const { step, pages, lit } = valleyState(profile);
  const now = STEPS[step];
  if (!now) return t('va_over');
  const counts = now.kind === 'pages' ? { n: pages.length, total: Object.keys(PAGES).length } : { n: lit.length, total: LANTERN_ORDER.length };
  return t(`va_s${step}`, counts);
}

function renderValley(ui) {
  const g = ui.game;
  const p = g.profile;
  const now = currentStep(p);
  const { step } = valleyState(p);
  const isGuiding = !!g.valley.isGuiding;
  const canGuide = g.isHome && stepTarget(p, g.player.position) !== null;
  const guide = canGuide
    ? h('button', { class: isGuiding ? '' : 'primary', onClick: () => { g.valley.setGuiding(!isGuiding); if (isGuiding) ui.renderPanel(); else ui.closePanel(); } }, t(isGuiding ? 'va_hide' : 'va_show'))
    : null;
  return [
    h('section', { class: 'va-story' },
      h('small', {}, t('va_intro')),
      h('b', {}, now ? t(`va_c${now.chapter}`) : t('va_title')),
      h('span', {}, t('va_chapter', { n: now?.chapter ?? CHAPTERS, total: CHAPTERS })),
      h('span', { class: 'va-steps', 'aria-hidden': 'true' }, Array.from({ length: CHAPTERS }, (_, i) => h('i', { class: i < (now ? now.chapter - 1 : CHAPTERS) ? 'on' : '' })))),
    h('p', { class: 'va-now' }, stepText(p)),
    guide,
    now?.kind === 'lanterns' ? h('p', { class: 'note' }, t('va_noGuide')) : null,
    step >= POEM_STEP ? h('blockquote', { class: 'va-poem' }, h('small', {}, t('va_notebook')), t('va_poem')) : null,
    ...(hasHorses(p) ? [h('h3', {}, t('va_races')), ...RACES.map((race) => raceRow(p, race))] : []), // (les courses se montent)
  ];
}

function raceRow(p, race) {
  const isOpen = raceOpen(p, race.id);
  const best = valleyState(p).races[race.id]?.time;
  const medal = bestMedal(p, race.id);
  let text = t('va_raceLocked');
  if (isOpen) text = best ? t('va_raceBest', { time: fmtChrono(best) }) : t('va_raceTry', { time: fmtChrono(raceTargets(race).bronze) });
  return h('div', { class: `va-race ${isOpen ? '' : 'locked'}`.trim() },
    h('div', {}, h('b', {}, t(`va_race_${race.id}`)), h('small', {}, text)),
    medal ? h('span', { class: `va-medal ${medal}` }, t(`cx_name_${medal}`)) : null);
}

/** La carte en haut des activités. */
export function valleyCard(ui) {
  const now = currentStep(ui.game.profile);
  const { step } = valleyState(ui.game.profile);
  return h('button', { class: 'card actv-card pj-card', onClick: () => openValley(ui) },
    h('span', { class: 'card-emoji' }, h('span', { class: 'pj-icon', html: lineIcon('lantern') })),
    h('span', { class: 'card-main' }, h('b', {}, t('va_title')),
      h('small', {}, step && now ? `${t('va_chapter', { n: now.chapter, total: CHAPTERS })} · ${t(`va_c${now.chapter}`)}` : t(hasHorses(ui.game.profile) ? 'va_card' : 'va_cardFoot'))));
}
