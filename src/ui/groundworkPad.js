// Les boutons du travail à pied (src/game/Groundwork.js) : « Travail à pied » quand tu mènes un cheval ; puis, sous le
// pouce libre, quatre gros boutons pour lui parler, et en haut le but du moment, en une ligne. Le bouton qui sert à
// l'exercice respire doucement. Rien d'autre à l'écran.
import './groundwork.css';

import { t, ta } from '../i18n.js';
import { EXERCISES, isOpen } from '../sim/groundwork.js';
import { GAITS } from '../sim/groundworkMove.js';
import { h, reducedMotion } from './dom.js';
import { iconEl } from './icons.js';

const SAY_MS = 3200;
const WIN_MS = 2500;
const GAIT_ICON = { halt: 'hand', walk: 'gait1', trot: 'gait2', canter: 'gait3' };
const ICON = { change: 'swap', come: 'heart', back: 'down', hips: 'refresh', free: 'leaf', rope: 'link', join: 'walk' };
const ON_CIRCLE = ['faster', 'slower', 'change', 'come'];
const NEAR_YOU = ['faster', 'back', 'hips', 'free', 'join'];
/** Pour chaque exercice travaillé devant toi : son bouton. */
const NEAR_CMD = { back: 'back', hips: 'hips', joinup: 'join' };

/** Le bouton qui sert à l'exercice, là où il en est (il respire). */
export function usefulButton({ goal, mode, gait, isFree }) {
  if (!goal) return null;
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
  if (mode === 'near') {
    return NEAR_YOU.filter((c) => c === 'faster' || (c === 'free' ? hasRope && isOpen(a, 'free') : isOpen(a, c === 'join' ? 'joinup' : c)));
  }
  return ON_CIRCLE.filter((c) => !(c === 'faster' && gait === 'canter') && !(c === 'slower' && gait === 'halt'));
}

export class GroundworkPad {
  constructor({ onOrder, onExit, onStart }) {
    this.onOrder = onOrder;
    this.onExit = onExit;
    this.onStart = onStart;
    this.startBtn = null;
    this.root = null;
    this.key = '';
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
    this.goal = h('div', { class: 'gw-goal' },
      h('span', { class: 'gw-goal-text', role: 'status', 'aria-live': 'polite' }), h('span', { class: 'gw-dots', 'aria-hidden': 'true' }),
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
    this.root?.remove();
    this.root = null;
    if (typeof document !== 'undefined') document.body.classList.remove('gw-on');
  }

  /** state : { a, mode, gait (l'allure demandée), isFree, hasRope, goal (l'exercice), value }. */
  render(state) {
    if (!this.root) return;
    const { a, goal } = state;
    const text = goal ? ta(`gw_goal_${goal.id}`, a) : ta('gw_goal_done', a);
    const [textEl, dots] = this.goal.children;
    if (textEl.textContent !== text) textEl.textContent = text;
    if (this.goalId !== goal?.id) {
      this.goalId = goal?.id;
      dots.replaceChildren(...Array.from({ length: goal?.need ?? 0 }, () => h('i', {})));
      this.progress(state.value, goal?.need ?? 0);
      this.goal.animate?.([{ transform: 'scale(.94)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: reducedMotion() ? 0 : 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    }
    this.buttons(state);
  }

  buttons(state) {
    const list = padButtons(state);
    const hot = usefulButton(state);
    const key = `${list.join()}|${state.gait}|${state.isFree}|${hot}|${state.mode === 'circle'}`;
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

  dress(b, cmd, { gait, isFree, mode }) {
    let icon = ICON[cmd];
    let name = t(`gw_${cmd}`);
    if (cmd === 'faster' || cmd === 'slower') {
      const at = mode === 'circle' ? GAITS.indexOf(gait) : 0;
      const to = GAITS[Math.max(0, Math.min(3, at + (cmd === 'faster' ? 1 : -1)))];
      icon = GAIT_ICON[to];
      name = t(`gw_go_${to}`);
    } else if (cmd === 'free' && isFree) {
      icon = ICON.rope;
      name = t('gw_rope');
    }
    if (b.dataset.name === name) return;
    b.dataset.name = name;
    b.setAttribute('aria-label', name);
    b.children[0].replaceChildren(iconEl(icon));
    b.children[1].textContent = name;
  }

  /** L'exercice avance : les points se remplissent. */
  progress(value, need) {
    if (!this.root) return;
    const dots = this.goal.children[1].children;
    for (let i = 0; i < need && i < dots.length; i++) dots[i].style.setProperty('--p', Math.max(0, Math.min(1, value - i)).toFixed(2));
  }

  /** Une petite phrase sous le but. */
  say(text) {
    this.show(text, 'gw-note', SAY_MS);
  }

  /** Exercice réussi : les étoiles sautent une à une. */
  win({ title, stars, isFirst, badge }) {
    if (!this.root) return;
    const row = h('span', { class: 'gw-stars' }, [1, 2, 3].map((n) => h('i', { class: n <= stars ? 'on' : '', style: { animationDelay: `${n * 130}ms` } }, iconEl('star'))));
    this.show([h('b', {}, t(isFirst ? 'gw_bravo' : 'gw_better')), row, h('span', {}, badge ? t('gw_badgeWon', { badge }) : title)], 'gw-note win', WIN_MS);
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

/** Pour sa fiche : tous les exercices, dans l'ordre. */
export const exerciseList = EXERCISES;
