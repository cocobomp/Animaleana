// 💬 La bulle d'un passant de la petite ville : ce qu'il dit, un bouton pour répondre, son au revoir (town_say_*, _re_*,
// _bye_*). Elle suit sa tête et reste à l'écran, loin du joystick et du bouton vert.

import { t } from '../i18n.js';
import { breedLabel } from './crossName.js';
import { h } from './dom.js';

const EDGE = { side: 10, top: 96, bottom: 250 }; // (px)
const CLOSE_MS = 220;

/** pet : l'animal dont il parle (ou null) ; onAnswer : elle a répondu. */
export function sayBubble({ id, pet, onAnswer }) {
  const words = (kind) => t(`town_${kind}_${id}`, { name: pet?.name ?? '', g: pet?.sex, breed: pet ? breedLabel(pet) : '' });
  const text = h('p', {}, words('say'));
  const reply = h('button', { type: 'button', onClick: onAnswer }, words('re'));
  const el = h('div', { class: 'tw-say', role: 'status' }, text, reply);
  document.body.append(el);
  return {
    place(x, y, isShown) {
      const w = el.offsetWidth;
      const left = Math.min(window.innerWidth - EDGE.side - w, Math.max(EDGE.side, x - w / 2));
      const top = Math.min(window.innerHeight - EDGE.bottom, Math.max(EDGE.top + el.offsetHeight, y));
      el.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
      el.style.setProperty('--tip', `${Math.round(Math.min(w - 22, Math.max(22, x - left)))}px`);
      el.classList.toggle('is-on', isShown);
    },
    bye() {
      text.textContent = words('bye');
      reply.remove();
    },
    close() {
      el.classList.remove('is-on');
      setTimeout(() => el.remove(), CLOSE_MS);
    },
  };
}
