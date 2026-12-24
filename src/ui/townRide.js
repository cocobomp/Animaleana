// 🚗 Pendant le trajet vers la ville : presque rien à l'écran. L'embarquement se passe d'un toucher ; sur la route, le
// pouce conduit (poser le doigt n'importe où), un klaxon, la vue de dedans ou de dehors, et « Arriver ».

import { t } from '../i18n.js';
import { h, isDesk } from './dom.js';

const REACH = 70; // (px) : du doigt posé au plein effet
const HINT_KEY = 'ferme.town.hint';
const HINT_MS = 5200;

/** L'embarquement : tout l'écran passe la scène. */
export function showBoarding(onSkip) {
  const el = h('button', { class: 'tw-pass', type: 'button', onClick: onSkip }, h('span', { class: 'tw-pill' }, t('town_skip')));
  document.body.append(el);
  return el;
}

/** Il se couche dans son panier neuf : tout l'écran passe la scène ; quand il dort, un seul bouton lui dit bonne nuit. */
export function showBedtime(onDone) {
  const el = showBoarding(onDone);
  return {
    asleep(words) {
      el.firstChild.textContent = words;
      el.classList.add('is-asleep');
      el.focus({ preventScroll: true });
    },
    remove: () => el.remove(),
  };
}

/** Le pouce : là où il se pose est le milieu ; il pousse vers le haut pour aller plus vite. */
function thumbPad(el, ring) {
  const pad = { x: 0, y: 0 };
  let id = null;
  let from = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    id = e.pointerId;
    from = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(id);
    ring.style.translate = `${from.x}px ${from.y}px`;
    ring.classList.add('is-on');
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    pad.x = Math.max(-1, Math.min(1, (e.clientX - from.x) / REACH));
    pad.y = Math.max(-1, Math.min(1, (from.y - e.clientY) / REACH));
    ring.firstChild.style.translate = `${pad.x * 26}px ${-pad.y * 26}px`;
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    pad.x = 0;
    pad.y = 0;
    ring.classList.remove('is-on');
    ring.firstChild.style.translate = '0 0';
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return pad;
}

function isFirstRide() {
  try {
    if (localStorage.getItem(HINT_KEY)) return false;
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    /* stockage fermé : on montre le conseil */
  }
  return true;
}

/** La route : { pad, remove() }. */
export function showRoad(road, onArrive) {
  const ring = h('span', { class: 'tw-ring', 'aria-hidden': 'true' }, h('i', {}));
  const cam = h('button', { class: 'tw-round', type: 'button', 'aria-label': t('town_view'), onClick: () => road.setCameraMode(road.cameraMode === 'cab' ? 'outside' : 'cab') }, '🎥');
  const honk = h('button', { class: 'tw-round is-big', type: 'button', 'aria-label': t('town_horn'), onClick: () => road.honk() }, '📣');
  const el = h('div', { class: 'tw-road' }, ring,
    h('button', { class: 'tw-pill tw-arrive', type: 'button', onClick: onArrive }, t('town_arrive')),
    h('div', { class: 'tw-tools' }, cam, honk));
  if (isFirstRide()) {
    const hint = h('p', { class: 'tw-hint' }, t(isDesk() ? 'town_drive_keys' : 'town_drive'));
    el.append(hint);
    setTimeout(() => hint.remove(), HINT_MS);
  }
  document.body.append(el);
  return { pad: thumbPad(el, ring), remove: () => el.remove() };
}
