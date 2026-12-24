// L'affichage du cross (src/game/FreeJumps.js) : le chrono, l'obstacle, l'écart avec son record, le temps à battre ; la
// qualité de chaque appel, en une ligne ; le résultat à l'arrivée. Une petite barre en haut, jamais devant le cheval.

import './crossHud.css';

import { getLang, t } from '../i18n.js';
import { fmtGap } from '../sim/crossCourse.js';
import { h } from './dom.js';

const NOTE_MS = 1800;
const RESULT_MS = 7000;

/** 0:42,3 : le dixième compte quand on court contre soi-même. */
export function fmtChrono(s, lang = getLang()) {
  const tenths = Math.floor(s * 10);
  const text = `${Math.floor(tenths / 600)}:${String(Math.floor((tenths % 600) / 10)).padStart(2, '0')}.${tenths % 10}`;
  return lang === 'fr' ? text.replace('.', ',') : text;
}

export class CrossHud {
  constructor(root) {
    this.time = h('b', { class: 'cx-time' });
    this.step = h('span', {});
    this.gap = h('span', { class: 'cx-gap' });
    this.target = h('span', { class: 'cx-target' });
    this.bar = h('div', { class: 'cx-bar', hidden: true }, this.time, this.step, this.gap, this.target);
    this.note = h('div', { class: 'cx-note', role: 'status', 'aria-live': 'polite', hidden: true });
    this.el = h('div', { class: 'cross-hud' }, this.bar, this.note);
    root.append(this.el);
  }

  start(targets) {
    this.target.textContent = t('cx_targets', { gold: fmtChrono(targets.gold), silver: fmtChrono(targets.silver) });
    this.gap.textContent = '';
    this.bar.hidden = false;
    document.body.classList.add('cx-on'); // (les petits messages attendent la fin : src/ui/UI.js toastsHeld)
  }

  tick(time, next, total, stepKey = 'cx_step') {
    this.time.textContent = fmtChrono(time);
    const step = t(stepKey, { n: next + 1, total });
    if (this.step.textContent !== step) this.step.textContent = step;
  }

  /** L'écart avec le record à l'obstacle passé (null : pas de record). */
  split(gap) {
    if (gap === null) return;
    this.gap.textContent = fmtGap(gap, getLang());
    this.gap.classList.toggle('ahead', gap <= 0);
  }

  stop() {
    this.bar.hidden = true;
    document.body.classList.remove('cx-on');
  }

  say(text, { ms = NOTE_MS, tone = '' } = {}) {
    this.note.textContent = text;
    this.note.className = `cx-note ${tone}`.trim();
    this.note.hidden = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.note.hidden = true; }, ms);
  }

  /** L'arrivée : le temps, la médaille, l'écart avec le record, et ce qu'il reste à gagner. */
  finish({ time, medal, gap, record, clean, missing, finishedKey = 'cx_finished' }) {
    this.stop();
    const lines = [
      t(medal ? `cx_medal_${medal}` : finishedKey, { time: fmtChrono(time) }),
      record && gap !== null ? t('cx_record', { gap: fmtGap(gap, getLang()) }) : null,
      !record ? t('cx_behind', { gap: fmtGap(gap, getLang()) }) : null,
      clean ? t('cx_clean') : null,
      missing ? t('cx_missing', { medal: t(`cx_name_${missing.medal}`), gap: fmtChrono(missing.seconds) }) : null,
    ].filter(Boolean);
    this.say(lines.join('\n'), { ms: RESULT_MS, tone: medal ?? '' });
  }
}
