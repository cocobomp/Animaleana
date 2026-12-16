// 🎪 L'écran des portes ouvertes (src/sim/openDay.js) : les prévoir, la liste des travaux, le gros bouton « Ouvrir
// les portes ! » le jour J, la carte des résultats, et les chiens du refuge (soins, adoption par une famille).
// Le monde 3D (planches, décorations, visiteurs) : src/game/OpenDay.js. S'ouvre depuis le 📖 Journal.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { canPlan, daysUntil, openDayState, fosterDogs, fosterReady, OPEN_DAY } from '../sim/openDay.js';
import { isSandbox } from '../sim/profile.js';
import { animalPic, listPic } from './animalPic.js';
import './openDay.css';

const STAR = '⭐';
const RESULT_PIC = { w: 200, h: 150 };
const ANIMALS_TIP_RATIO = 0.75; // (le conseil « occupe-toi de tes animaux » : seulement s'ils allaient vraiment moins bien)
const stars = (n) => STAR.repeat(n);

/** La ligne d'état sous le titre : « dans 2 jours », « c'est aujourd'hui », ou rien de prévu. */
function stateLine(g) {
  const n = daysUntil(g.profile, g.day);
  if (g.openDay?.running) return t('od_running');
  if (n === null) return t('od_intro');
  return n === 0 ? t('od_today') : t('od_inDays', { n });
}

/** Le bouton du Journal (onglet Quêtes) : il dit où on en est. */
export function openDayButton(ui) {
  const g = ui.game;
  const today = daysUntil(g.profile, g.day) === 0;
  return h('button', { type: 'button', class: `card od-journal ${today ? 'today' : ''}`, onClick: () => openOpenDay(ui) },
    h('span', { class: 'od-journal-icon', 'aria-hidden': 'true' }, '🎪'),
    h('span', { class: 'card-main' }, h('b', {}, t('od_title')), h('small', {}, stateLine(g))));
}

/** 🏡 Sur la fiche d'un chien du refuge : d'où il vient et ce qu'on attend de nous. */
export function fosterNote(a) {
  return h('p', { class: 'note od-foster-note' }, t('od_fosterSheet', { name: a.name, g: a.sex }));
}

/** Une ligne de la liste des travaux : icône, texte, n/total (ou ✅), petite barre, « Montre-moi ». */
function taskRow(ui, task) {
  const g = ui.game;
  const guide = !task.done && (task.id === 'fence' || task.id === 'decor') && g.isHome;
  return h('div', { class: `od-task ${task.done ? 'done' : ''}` },
    h('span', { class: 'od-task-icon', 'aria-hidden': 'true' }, task.done ? '✅' : task.icon),
    h('span', { class: 'od-task-main' },
      h('b', {}, t(`od_task_${task.id}`)),
      h('span', { class: 'mini-track' }, h('span', { class: 'mini-fill', style: { width: `${Math.round(task.ratio * 100)}%` } }))),
    task.total ? h('small', { class: 'od-task-count' }, t('od_count', { n: task.n, total: task.total })) : null,
    guide ? h('button', { type: 'button', class: 'small od-show', onClick: () => { ui.closePanel(); g.openDay.guide(task.id); } }, t('od_showMe')) : null);
}

/** Prévu (ou pas encore) : la liste et le gros bouton du jour J, ou « Prévoir ». */
function planSection(ui) {
  const g = ui.game;
  const p = g.profile;
  const n = daysUntil(p, g.day);
  if (g.openDay?.running) return [h('p', { class: 'od-big-note' }, t('od_running'))];
  if (n === null) {
    const can = canPlan(p, g.day);
    if (!can.ok) return [h('p', { class: 'note' }, t('od_tooSoon', { n: can.from - g.day }))];
    return [
      h('button', { type: 'button', class: 'primary big od-main', onClick: () => { g.openDay.plan(); ui.renderPanel(); } }, t('od_plan')),
      h('p', { class: 'note' }, t('od_planNote', { n: OPEN_DAY.noticeDays }))];
  }
  const out = [h('h3', {}, n === 0 ? t('od_today') : t('od_inDays', { n })), h('h4', { class: 'od-sub' }, t('od_prepTitle')),
    h('div', { class: 'od-tasks' }, g.openDay.tasks().map((task) => taskRow(ui, task)))];
  if (n === 0) {
    out.push(h('button', {
      type: 'button',
      class: 'primary big od-main od-go',
      disabled: !g.isHome,
      onClick: () => { ui.closePanel(); g.openDay.start(); },
    }, t('od_open')));
  }
  return out;
}

/** Les chiens du refuge : leurs cartes (touchées : leur fiche), et ceux qui ont trouvé une famille. */
function fosterSection(ui) {
  const p = ui.game.profile;
  const dogs = fosterDogs(p);
  const adopted = openDayState(p).adopted;
  if (!dogs.length && !adopted.length) return [];
  const out = [h('h3', {}, t('od_fosterTitle')), h('p', { class: 'note' }, t('od_fosterIntro'))];
  out.push(h('div', { class: 'list' }, dogs.map((a) => {
    const ready = fosterReady(a);
    return h('button', { type: 'button', class: `card od-foster ${ready ? 'ready' : ''}`, onClick: () => ui.openAnimal(a) },
      listPic(ui.game, a),
      h('span', { class: 'card-main' }, h('b', {}, a.name), h('small', {}, ready ? t('od_fosterReady', { g: a.sex }) : t('od_fosterCare'))));
  })));
  if (adopted.length) {
    out.push(h('p', { class: 'note' }, `💛 ${t('od_adoptedTitle')} ${adopted.map((x) => x.name).join(', ')}`));
  }
  return out;
}

/** La fenêtre des portes ouvertes. */
export function openOpenDay(ui) {
  ui.openPanel({
    title: t('od_title'),
    kind: 'openDay',
    live: true,
    render: () => {
      const last = openDayState(ui.game.profile).history[0];
      return [
        ...planSection(ui),
        last ? h('p', { class: 'note' }, t('od_last', { stars: stars(last.stars) })) : null,
        ...fosterSection(ui),
      ];
    },
  });
}

/** Les conseils pour la prochaine fois : les travaux pas finis. */
function tips(result) {
  const missed = result.parts.filter((x) => x.points < x.max * (x.id === 'animals' ? ANIMALS_TIP_RATIO : 1));
  if (!missed.length) return null;
  return h('div', { class: 'od-tips' }, h('b', {}, t('od_tipsTitle')),
    h('ul', {}, missed.map((x) => h('li', {}, t(`od_tip_${x.id}`)))));
}

/** La carte des résultats : les étoiles (qui arrivent une à une), les visiteurs, l'argent, ce qu'ils ont dit. */
export function showOpenDayResult(ui, result) {
  return new Promise((resolve) => {
    const sandbox = isSandbox(ui.game.profile);
    const row = h('div', { class: 'od-stars', 'aria-label': stars(result.stars) },
      Array.from({ length: 5 }, (_, i) => h('span', { class: `od-star ${i < result.stars ? 'on' : ''}`, style: { '--i': i } }, STAR)));
    ui.showModal([
      h('h2', { class: 'od-result-title' }, t('od_resultTitle')),
      row,
      h('p', { class: 'od-quote' }, t(`od_resultSay${result.stars}`)),
      h('p', {}, `👥 ${t('od_resultVisitors', { n: result.visitors })}`),
      sandbox || !result.money ? null : h('p', { class: 'od-money' }, t('od_resultMoney', { n: result.money })),
      tips(result),
      h('div', { class: 'row end' }, h('button', { class: 'primary big', 'data-escape': true, onClick: () => { ui.hideModal(); resolve(); } }, 'OK')),
    ]);
  });
}

/** Une famille veut adopter ce chien : sa photo, le petit mot, un seul gros bouton « Au revoir ». */
export function askFamilyAdoption(ui, a, family) {
  return new Promise((resolve) => {
    ui.showModal([
      h('h2', {}, t('od_familyTitle', { name: a.name })),
      h('div', { class: 'od-adopt-pic' }, animalPic(ui.game, a, RESULT_PIC.w, RESULT_PIC.h, 'portrait-thumb')),
      h('p', {}, t('od_familyAsk', { name: a.name, family, g: a.sex })),
      h('div', { class: 'row end' }, h('button', {
        class: 'primary big od-bye',
        'data-default': true,
        onClick: () => { ui.hideModal(); resolve(true); },
      }, t('od_bye', { name: a.name }))),
    ]);
  });
}

