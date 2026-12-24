// L'écran des épreuves western, ajouté à la barre des activités (ActivityHud) : le grand chrono au centième, les étapes en
// pastilles, un mot bref sur ce qui vient d'arriver, et le bouton du lasso qu'on tient puis relâche.
import './western.css';

import { getLang, t } from '../i18n.js';
import { h } from './dom.js';
import { nbsp } from './minigames/frame.js'; // (typographie française, comme à l'affichage : sinon le texte est récrit à chaque image)

const NOTE_MS = 1700;

/** « 14,27 » en français, « 14.27 » en anglais ; au-delà d'une minute, « 1:04,27 ». */
export function fmtHundredths(s) {
  const m = Math.floor(s / 60);
  const text = `${m ? `${m}:` : ''}${(s - m * 60).toFixed(2).padStart(m ? 5 : 4, '0')}`;
  return getLang() === 'fr' ? text.replace('.', ',') : text;
}

/** « −0,42 s », « +1,10 s ». */
export const fmtGap = (gap) => `${gap < 0 ? '−' : '+'}${fmtHundredths(Math.abs(gap))} s`;

/** « ! ? : % » ne passent jamais seuls à la ligne, et « mets-toi » ne se coupe pas (espace et trait d'union insécables). */
export const keepTogether = (text) => text.replace(/ ([!?:%])/g, '\u00a0$1').replace(/(\S)-(?=\S)/g, '$1\u2011');

export class WesternHud {
  constructor(hud) {
    this.hud = hud;
    this.clock = h('b', { class: 'we-clock' }, fmtHundredths(0));
    this.goal = h('span', { class: 'we-goal' });
    this.steps = h('div', { class: 'we-steps', 'aria-hidden': 'true' });
    this.note = h('div', { class: 'we-note', role: 'status', hidden: true });
    this.row = h('div', { class: 'we-row' }, this.clock, this.goal, this.steps);
    hud.root.querySelector('.actv-top').insertBefore(this.row, hud.hintEl);
    hud.root.append(this.note);
  }

  time(s) {
    this.clock.textContent = fmtHundredths(s);
  }

  hideClock() {
    this.clock.hidden = true;
  }

  setGoal(text) {
    if (this.goalText === text) return;
    this.goalText = text;
    this.goal.textContent = text;
  }

  /** states : un par étape, 'done' | 'now' | 'bad' | ''. */
  setSteps(states, labels = []) {
    const key = states.join('|') + labels.join('|');
    if (key === this.stepsKey) return;
    this.stepsKey = key;
    this.steps.replaceChildren(...states.map((s, i) => h('i', { class: s }, labels[i] ?? '')));
  }

  /** Un mot bref au-dessus du cheval ('good' | 'bad' | ''). */
  say(text, tone = '', ms = NOTE_MS) {
    this.note.textContent = keepTogether(text);
    this.note.className = `we-note ${tone}`;
    this.note.hidden = false;
    void this.note.offsetWidth;
    this.note.classList.add('show');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.note.hidden = true; }, ms);
  }

  /**
   * Le bouton qu'on tient et qu'on relâche (lasso) : onDown, onUp. Le doigt peut glisser hors du bouton. Renvoie
   * { set({ label, ready, disabled, hidden, power }), press(), release(), remove() }.
   */
  holdButton({ art, label, key, onDown, onUp }) {
    let isDown = false;
    const press = () => {
      if (isDown || button.disabled) return;
      isDown = true;
      button.classList.add('held');
      onDown();
    };
    const release = () => {
      if (!isDown) return;
      isDown = false;
      button.classList.remove('held');
      onUp();
    };
    const text = h('span', {}, label);
    const button = h('button', { class: 'actv-btn primary we-hold' }, h('span', { class: 'ico', html: art }), text, key ? h('kbd', {}, key) : null);
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture?.(e.pointerId);
      press();
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, release);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    this.hud.mainEl.replaceChildren(button);
    const set = ({ label: next, ready = false, disabled = false, hidden = false, power = 0 }) => {
      if (next !== undefined && text.textContent !== nbsp(next)) text.textContent = nbsp(next);
      button.classList.toggle('ready', ready);
      if (button.disabled !== disabled) button.disabled = disabled;
      if (button.hidden !== hidden) button.hidden = hidden;
      button.style.setProperty('--power', power.toFixed(2));
    };
    return { set, press, release, remove: () => button.remove() };
  }

  /** Les touches du lasso, au clavier : relâcher Espace lance. */
  static keyUp(code, fn) {
    const on = (e) => { if (e.code === code) fn(); };
    window.addEventListener('keyup', on);
    return () => window.removeEventListener('keyup', on);
  }

  remove() {
    clearTimeout(this.timer);
  }
}

/** « Bronze », « Argent », « Or ». */
export function medalWord(medal) {
  const word = medal ? t(`cx_name_${medal}`) : '';
  return word.charAt(0).toUpperCase() + word.slice(1);
}
