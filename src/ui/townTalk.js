// 💬 La bulle d'un passant de la petite ville : ce qu'il dit, un bouton pour répondre, son au revoir (town_say_*, _re_*,
// _bye_*). Elle suit sa tête et reste à l'écran, loin du joystick et du bouton vert.

import { t } from '../i18n.js';
import { breedLabel } from './crossName.js';
import { h } from './dom.js';

const SIDE = 10; // (px)
const LOW = 480; // (px) : un téléphone couché
// La place laissée en haut (les compteurs) et en bas (le joystick, les boutons), debout et couché (px).
const EDGES = { tall: { top: 96, bottom: 250 }, low: { top: 10, bottom: 160 } };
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
      const edge = window.innerHeight < LOW ? EDGES.low : EDGES.tall;
      const left = Math.min(window.innerWidth - SIDE - w, Math.max(SIDE, x - w / 2));
      const top = Math.max(edge.top + el.offsetHeight, Math.min(window.innerHeight - edge.bottom, y));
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
