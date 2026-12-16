// 🧑‍🏫 La fiche des cours d'équitation : l'élève qui attend (son niveau, sa taille), le choix d'un cheval calme à sa
// taille, sa préparation (pansage et sellage en mini-jeux), puis « Commencer le cours » ; et la fenêtre de fin du
// cours. Logique : src/sim/ridingSchool.js ; 3D : src/game/RidingSchool.js, src/game/TeachSession.js.

import { h } from './dom.js';
import { t, ta } from '../i18n.js';
import { rsState, waitingStudent, lessonHorseFit, lessonPrep, SCHOOL } from '../sim/ridingSchool.js';
import { SPECIES } from '../sim/species.js';
import './ridingSchool.css';

// (le cheval choisi reste choisi quand la fiche revient après le pansage ou le sellage)
const picked = { studentId: null, horseId: null };
const KNOWN_REASONS = ['needPony', 'tooSmall', 'notCalm', 'stubborn', 'tired'];

export const levelStars = (n) => '★'.repeat(n) + '☆'.repeat(SCHOOL.maxLevel - n);

/** Ouvre la fiche (depuis l'élève touché, ou la carte des activités). */
export function openRidingSchool(ui) {
  ui.openPanel({ title: `🧑‍🏫 ${t('rs_title')}`, kind: 'ridingSchool', render: () => renderSchool(ui) });
}

function renderSchool(ui) {
  const g = ui.game;
  const school = g.ridingSchool;
  const why = school.blocked();
  const s = waitingStudent(g.profile);
  const out = [h('p', { class: 'note' }, t('rs_cardDesc'))];
  if (why) out.push(h('p', { class: 'rs-why' }, t(why, { n: SCHOOL.minPlayerLevel })));
  else if (!s) out.push(...noStudent(ui));
  else out.push(...lessonPrepBlock(ui, s));
  out.push(...studentList(g));
  return out;
}

function noStudent(ui) {
  const school = ui.game.ridingSchool;
  return [
    h('p', { class: 'rs-why' }, t('rs_noStudent')),
    h('button', { class: 'primary rs-big', onClick: () => { school.arrive(); ui.renderPanel(); } }, t('rs_call')),
  ];
}

function studentCard(s) {
  const size = t(`rs_${s.height}`, { g: s.sex });
  return h('div', { class: 'card rs-student' },
    h('span', { class: 'card-emoji' }, s.height === 'small' ? '🧒' : '🧑'),
    h('span', { class: 'card-main' }, h('b', {}, s.name), h('small', {}, size)),
    h('span', { class: 'card-side' }, h('span', { class: 'rs-stars', 'aria-label': t('rs_level', { n: s.level }) }, levelStars(s.level)),
      h('small', {}, t('rs_lessons', { n: s.lessons }))));
}

/** La raison, dite simplement, pour laquelle ce cheval ne convient pas. */
function horseWhy(fit, a) {
  const key = KNOWN_REASONS.includes(fit.reason) ? `rs_reason_${fit.reason}` : 'rs_reason_other';
  return ta(key, a);
}

function horsesOf(g) {
  return g.animalsHere().filter((a) => a.species === 'horse' && !a.client && !a.guest);
}

/** Le cheval choisi : celui de tout à l'heure s'il convient encore, sinon le mieux adapté. */
function chosenHorse(g, s, horses) {
  if (picked.studentId !== s.id) Object.assign(picked, { studentId: s.id, horseId: null });
  const fits = horses.map((a) => ({ a, fit: lessonHorseFit(a, s) })).filter((x) => x.fit.ok);
  const keep = fits.find((x) => x.a.id === picked.horseId);
  const best = keep ?? fits.sort((x, y) => y.fit.score - x.fit.score)[0];
  picked.horseId = best?.a.id ?? null;
  return best?.a ?? null;
}

function lessonPrepBlock(ui, s) {
  const g = ui.game;
  const horses = horsesOf(g);
  const horse = chosenHorse(g, s, horses);
  const out = [studentCard(s), h('h3', {}, t('rs_step1'))];
  if (!horses.length) out.push(h('p', { class: 'rs-why' }, t('rs_noHorse')));
  out.push(h('div', { class: 'cards rs-horses' }, horses.map((a) => horseCard(ui, s, a, a === horse))));
  if (horse) out.push(...prepSteps(ui, s, horse));
  out.push(h('button', { class: 'rs-away', onClick: () => sendAway(ui, s) }, t('rs_sendAway')));
  return out;
}

function horseCard(ui, s, a, chosen) {
  const fit = lessonHorseFit(a, s);
  const label = fit.ok ? t('rs_fit', { name: s.name }) : horseWhy(fit, a);
  return h('button', {
    class: `card rs-horse ${chosen ? 'chosen' : ''} ${fit.ok ? '' : 'locked'}`,
    'aria-pressed': chosen ? 'true' : 'false',
    onClick: () => {
      if (!fit.ok) return ui.toast(label, 4000);
      picked.horseId = a.id;
      ui.renderPanel();
    },
  },
  h('span', { class: 'card-emoji' }, SPECIES.horse.emoji),
  h('span', { class: 'card-main' }, h('b', {}, a.name), h('small', {}, label)),
  h('span', { class: 'card-side' }, fit.ok ? '✅' : '🚫'));
}

function prepSteps(ui, s, horse) {
  const prep = lessonPrep(horse);
  const again = () => openRidingSchool(ui);
  const groom = prep.groomed
    ? h('span', { class: 'rs-done' }, t('rs_groomed'))
    : h('button', { class: 'rs-big', onClick: async () => { ui.closePanel(); await ui.careWithGame(horse, 'brush'); again(); } }, t('rs_groom'));
  const saddle = prep.saddled
    ? h('span', { class: 'rs-done' }, ta('rs_saddled', horse))
    : h('button', { class: 'rs-big', onClick: async () => { ui.closePanel(); await ui.saddleWithGame(horse); again(); } }, t('rs_saddle'));
  const start = h('button', {
    class: `primary rs-big rs-start ${prep.ready ? 'ready' : ''}`,
    'aria-disabled': prep.ready ? 'false' : 'true',
    onClick: () => {
      if (!prep.ready) return ui.toast(t('rs_notReady'), 3500);
      ui.closePanel();
      ui.game.ridingSchool.startLesson(horse);
    },
  }, t('rs_start'));
  return [h('h3', {}, t('rs_step2')), h('div', { class: 'rs-prep' }, groom, saddle), h('h3', {}, t('rs_step3')), start];
}

function sendAway(ui, s) {
  ui.game.ridingSchool.goHome();
  ui.toast(t('rs_sentAway', { name: s.name }), 3500);
  ui.game.save();
  ui.renderPanel();
}

function studentList(g) {
  const list = rsState(g.profile).students.filter((s) => s.lessons > 0);
  if (!list.length) return [];
  return [h('h3', {}, '📒'), h('ul', { class: 'rs-list' }, list.map((s) => h('li', {},
    `${s.height === 'small' ? '🧒' : '🧑'} ${s.name} · ${levelStars(s.level)} · ${t('rs_lessons', { n: s.lessons })}`)))];
}

// ---------------------------------------------------------------- la fin du cours

/** La fenêtre de fin : les étoiles, ce que l'élève a pensé, ce qu'il paie, s'il passe un niveau. */
export function showLessonResult(ui, { student, stars, result, onClose }) {
  const close = () => { ui.hideModal(); onClose?.(); };
  const s = student;
  const lines = [
    h('li', {}, `🪙 ${t('rs_paid', { name: s.name, n: result?.pay ?? 0 })}`),
    result?.tip ? h('li', { class: 'good' }, `🎁 ${t('rs_tip', { n: result.tip })}`) : null,
    result?.levelUp ? h('li', { class: 'good' }, t('rs_levelUp', { name: s.name, n: result.level })) : null,
    h('li', {}, t('rs_comeBack', { name: s.name })),
  ];
  const box = h('div', { class: 'actv-result rs-result' },
    h('h2', {}, `🧑‍🏫 ${t('rs_endTitle')}`),
    h('div', { class: 'actv-stars', 'aria-label': `${stars}/3` }, Array.from({ length: 3 }, (_, i) => h('span', { class: i < stars ? 'on' : '' }, '★'))),
    h('p', { class: 'rs-say' }, t(`rs_end${stars}`, { name: s.name })),
    h('ul', { class: 'actv-lines' }, lines),
    h('div', { class: 'row end' }, h('button', { class: 'primary rs-big', onClick: close }, t('rs_ok'))));
  ui.showModal([box]);
}
