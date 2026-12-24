// Les boutons du travail à pied (src/game/Groundwork.js) : « Travail à pied » quand tu mènes un cheval ; puis, sous le
// pouce libre, quatre gros boutons pour lui parler, et en haut le but du moment, en une ligne (le toucher : choisir un
// autre exercice). Le bouton qui sert à l'exercice respire doucement. Rien d'autre à l'écran.
import './groundwork.css';

import { t, ta } from '../i18n.js';
import { isOpen } from '../sim/groundwork.js';
import { GAITS } from '../sim/groundworkGait.js';
import { keycaps } from './controls.js';
import { h, reducedMotion } from './dom.js';
import { cocarde, exerciseGrid } from './groundworkList.js';
import { iconEl } from './icons.js';
import { nbsp } from './minigames/frame.js';

const SAY_MS = 3200;
const WIN_MS = 2500;
const GAIT_ICON = { halt: 'hand', walk: 'gait1', trot: 'gait2', canter: 'gait3' };
const ICON = { change: 'swap', come: 'heart', back: 'down', hips: 'refresh', free: 'leaf', rope: 'link', join: 'walk' };
const ON_CIRCLE = ['faster', 'slower', 'change', 'come'];
const NEAR_YOU = ['faster', 'back', 'hips', 'free', 'join'];
const NEAR_MODES = new Set(['near', 'back', 'hips']);
/** Au clavier, une lettre par ordre (les allures : comme en selle, 0 à 3). */
export const ORDER_KEYS = { change: 'KeyX', come: 'KeyV', back: 'KeyB', hips: 'KeyG', free: 'KeyR', join: 'KeyT' };
/** Pour chaque exercice travaillé devant toi : son bouton. */
const NEAR_CMD = { back: 'back', hips: 'hips', joinup: 'join' };

/** Il est en train de le faire : on le laisse finir. */
const BUSY = new Set(['come', 'change', 'back', 'hips']);

/** Le bouton qui sert à l'exercice, là où il en est (il respire). isHeld : arrêté, il est resté assez longtemps. */
export function usefulButton({ goal, mode, gait, isFree, isHeld = true }) {
  if (!goal || BUSY.has(mode) || (goal.id === 'halt' && gait === 'halt' && !isHeld)) return null;
  const isNear = mode === 'near';
  if (goal.free && !isFree) return isNear ? 'free' : 'come';
  if (goal.near && mode !== 'join') return isNear ? NEAR_CMD[goal.id] : 'come';
  if (goal.id === 'joinup') return null;
  if (isNear || gait === 'halt') return 'faster';
  if (goal.id === 'trot') return { walk: 'faster', canter: 'slower' }[gait] ?? null;
  return { change: 'change', halt: 'slower', come: 'come' }[goal.id] ?? null;
}

/** Les boutons montrés : ceux qu'il comprend là où il en est, et déjà appris (ou à apprendre maintenant). */
export function padButtons({ a, mode, gait, hasRope }) {
  if (mode === 'join') return ['come'];
  if (mode === 'come') return ['faster'];
  if (NEAR_MODES.has(mode)) {
    return NEAR_YOU.filter((c) => c === 'faster' || (c === 'free' ? hasRope && isOpen(a, 'free') : isOpen(a, c === 'join' ? 'joinup' : c)));
  }
  return ON_CIRCLE.filter((c) => !(c === 'faster' && gait === 'canter') && !(c === 'slower' && gait === 'halt'));
}

export class GroundworkPad {
  constructor({ onOrder, onExit, onStart, onPick }) {
    Object.assign(this, { onOrder, onExit, onStart, onPick });
    this.startBtn = null;
    this.root = null;
    this.key = '';
    this.onAway = (e) => { if (!e.target.closest?.('.gw-top')) this.toggleList(false); };
  }

  // ---------------------------------------------------------------- « Travail à pied »

  showStart() {
    if (this.startBtn || this.root || typeof document === 'undefined') return;
    this.startBtn = h('button', { class: 'gw-start', type: 'button', onClick: () => this.onStart() },
      h('span', { class: 'gw-start-ico', 'aria-hidden': 'true' }, iconEl('lunge')), h('span', { class: 'gw-start-name' }, t('gw_start')));
    document.body.append(this.startBtn);
  }

  hideStart() {
    this.startBtn?.remove();
    this.startBtn = null;
  }

  // ---------------------------------------------------------------- pendant la séance

  open() {
    this.hideStart();
    if (typeof document === 'undefined' || this.root) return;
    this.list = null;
    this.goalText = h('span', { class: 'gw-goal-text', role: 'status', 'aria-live': 'polite' });
    this.dots = h('span', { class: 'gw-dots', 'aria-hidden': 'true' });
    this.goalBtn = h('button', { class: 'gw-goal-btn', type: 'button', 'aria-expanded': 'false', title: t('gw_choose'), onClick: () => this.toggleList() },
      this.goalText, this.dots, h('span', { class: 'gw-more', 'aria-hidden': 'true' }, iconEl('gait1')));
    this.goal = h('div', { class: 'gw-goal' }, this.goalBtn,
      h('button', { class: 'gw-exit', type: 'button', 'aria-label': t('gw_exit'), title: t('gw_exit'), onClick: () => this.onExit() }, iconEl('close')));
    this.note = h('div', { class: 'gw-note', role: 'status', 'aria-live': 'polite', hidden: true });
    this.pad = h('div', { class: 'gw-pad', role: 'group', 'aria-label': t('gw_pad') });
    this.root = h('div', { class: 'gw' }, h('div', { class: 'gw-top' }, this.goal, this.note), this.pad);
    document.body.append(this.root);
    document.body.classList.add('gw-on');
    this.key = '';
  }

  close() {
    clearTimeout(this.timer);
    if (this.list) this.toggleList(false);
    this.root?.remove();
    this.root = null;
    if (typeof document !== 'undefined') document.body.classList.remove('gw-on');
  }

  /** Tous ses exercices, sous le but : on en choisit un, ou on touche ailleurs et ça se referme. */
  toggleList(isOpened = !this.list) {
    this.list?.remove();
    this.list = null;
    this.goalBtn.setAttribute('aria-expanded', String(isOpened));
    document.body.classList.toggle('gw-list', isOpened);
    document.removeEventListener('pointerdown', this.onAway, true);
    if (!isOpened) return;
    this.note.hidden = true;
    const pick = (id) => {
      this.toggleList(false);
      this.onPick(id);
    };
    this.list = h('div', { class: 'gw-pick' }, exerciseGrid(this.state.a, { current: this.goalId, onPick: pick }));
    this.goal.after(this.list);
    document.addEventListener('pointerdown', this.onAway, true);
  }

  /** state : { a, mode, gait (l'allure demandée), isFree, hasRope, goal (l'exercice), value }. */
  render(state) {
    if (!this.root) return;
    this.state = state;
    const { a, goal } = state;
    const { dots } = this;
    this.buttons(state);
    if (!goal && state.isBetween) return; // (le bravo d'abord : le but suivant arrive juste après)
    const text = nbsp(goal ? ta(`gw_goal_${goal.id}`, a) : ta('gw_goal_done', a));
    if (this.goalText.textContent !== text) this.goalText.textContent = text;
    if (this.goalId !== goal?.id) {
      this.goalId = goal?.id;
      dots.replaceChildren(...Array.from({ length: goal?.need ?? 0 }, () => h('i', {})));
      this.progress(state.value, goal?.need ?? 0);
      this.goal.animate?.([{ transform: 'scale(.94)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: reducedMotion() ? 0 : 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    }
  }

  buttons(state) {
    const list = padButtons(state);
    const hot = usefulButton(state);
    const key = `${list.join()}|${state.gait}|${state.isFree}|${hot}`;
    if (key === this.key) return;
    this.key = key;
    // (mêmes boutons : on change leur texte et leur icône, jamais l'élément sous le doigt)
    const old = new Map([...this.pad.children].map((b) => [b.dataset.cmd, b]));
    this.pad.replaceChildren(...list.map((cmd) => {
      const b = old.get(cmd) ?? this.button(cmd);
      this.dress(b, cmd, state);
      b.classList.toggle('hot', cmd === hot);
      return b;
    }));
  }

  button(cmd) {
    const b = h('button', { class: `gw-btn gw-${cmd}`, type: 'button', 'data-cmd': cmd }, h('span', { class: 'gw-ico', 'aria-hidden': 'true' }), h('span', { class: 'gw-name' }));
    // (au doigt qui se pose : il t'entend tout de suite)
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onOrder(cmd);
    });
    b.addEventListener('click', (e) => { if (e.detail === 0) this.onOrder(cmd); }); // (au clavier)
    return b;
  }

  dress(b, cmd, { gait, isFree }) {
    let icon = ICON[cmd];
    let name = t(`gw_${cmd}`);
    let key = ORDER_KEYS[cmd];
    if (cmd === 'faster' || cmd === 'slower') {
      const to = GAITS[Math.max(0, Math.min(GAITS.length - 1, GAITS.indexOf(gait) + (cmd === 'faster' ? 1 : -1)))];
      icon = GAIT_ICON[to];
      name = t(`gw_go_${to}`);
      key = `Digit${GAITS.indexOf(to)}`;
    } else if (cmd === 'free' && isFree) {
      icon = ICON.rope;
      name = t('gw_rope');
    }
    if (b.dataset.name === name) return;
    b.dataset.name = name;
    b.setAttribute('aria-label', name);
    b.children[0].replaceChildren(iconEl(icon));
    b.children[1].textContent = name;
    b.querySelector('kbd')?.remove();
    b.append(...keycaps([key], 'kb-badge')); // (sur un ordinateur seulement : src/style.css)
  }

  /** L'exercice avance : les points se remplissent. */
  progress(value, need) {
    if (!this.root) return;
    const dots = this.dots.children;
    for (let i = 0; i < need && i < dots.length; i++) dots[i].style.setProperty('--p', Math.max(0, Math.min(1, value - i)).toFixed(2));
  }

  /** Une petite phrase sous le but. */
  say(text) {
    this.show(nbsp(text), 'gw-note', SAY_MS);
  }

  /** Exercice réussi : les étoiles sautent une à une ; un nouveau badge : sa cocarde. */
  win({ title, stars, isFirst, badge }) {
    if (!this.root) return;
    this.toggleList(false);
    const row = h('span', { class: 'gw-stars' }, [1, 2, 3].map((n) => h('i', { class: n <= stars ? 'on' : '', style: { animationDelay: `${n * 130}ms` } })));
    const words = badge ? t('gw_badgeWon', { badge: t(`gw_badge_${badge}`) }) : title;
    this.show([h('b', {}, t(isFirst ? 'gw_bravo' : 'gw_better')), row, cocarde(badge), h('span', {}, words)].filter(Boolean), 'gw-note win', WIN_MS);
  }

  show(content, cls, ms) {
    if (!this.root) return;
    this.note.className = cls;
    this.note.replaceChildren(...[content].flat());
    this.note.hidden = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.note.hidden = true; }, ms);
  }
}
