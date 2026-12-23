// 🏷️ Le prénom d'un nouveau-né (la naissance) : un prénom proposé, un dé pour en changer, ou le tien.

import { t } from '../i18n.js';
import { freeName } from '../sim/animal.js';
import { h } from './dom.js';

const NAME_MAX = 16;

/** Ce qu'elle a écrit, propre ; rien d'écrit : le prénom proposé. */
export const cleanName = (text, fallback) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || fallback;

/** baby : le petit ; taken() : les prénoms déjà pris ; onDone(name) : choisi. Renvoie l'élément à poser sous la scène. */
export function namePanel({ baby, taken, onDone }) {
  const input = h('input', {
    type: 'text', value: baby.name, maxlength: NAME_MAX, 'aria-label': t('bbb_nameLabel'),
    enterkeyhint: 'done', autocapitalize: 'words', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const dice = h('button', { type: 'button', class: 'bb-dice', 'aria-label': t('bbb_dice'), title: t('bbb_dice') }, '🎲');
  let isDone = false;
  const done = () => {
    if (isDone) return;
    isDone = true;
    input.blur();
    onDone(cleanName(input.value, baby.name));
  };
  dice.addEventListener('click', () => {
    input.value = freeName([...taken(), input.value]);
    dice.classList.remove('roll');
    void dice.offsetWidth;
    dice.classList.add('roll');
  });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
  return h('div', { class: 'bb-name' },
    h('div', { class: 'bb-name-row' }, input, dice),
    h('button', { type: 'button', class: 'mg-btn primary bb-name-ok', onClick: done }, `✅ ${t('bbb_nameOk')}`));
}
