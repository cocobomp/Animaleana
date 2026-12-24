// ⏳ « La ferme se prépare… » : le portrait de l'accueil et une barre de progression pendant que la ferme se construit
// (src/ui/playProfile.js), puis pendant qu'elle prépare sa première image (src/game/farmWarmup.js, Game.warmUp). Un seul
// voile pour les deux : il reste tant que l'un des deux en a besoin, et sa barre ne recule jamais. Il bloque les touches.
// Il n'apparaît qu'au-delà d'un court instant (une préparation rapide ne fait pas clignoter l'écran), sauf « now » : la
// construction occupe la page, le voile doit être là avant.

import { t } from '../i18n.js';
import { h, reducedMotion } from './dom.js';
import './warmCover.css';

const SHOW_AFTER_MS = 150; // plus court : pas de voile du tout (seuil de Doherty)
const FADE_MS = 250;
const HOLD = 'warm-on'; // (body) les petits messages attendent que le voile parte : UI.toast

let current = null; // le voile ouvert : { users, part, glideMs, timer, el, bar }

function drawBar(cover) {
  if (!cover.bar) return;
  cover.bar.style.transition = cover.glideMs && !reducedMotion() ? `transform ${cover.glideMs}ms var(--ease-out)` : '';
  cover.bar.style.transform = `scaleX(${cover.part})`;
}

function show(cover) {
  cover.bar = h('div', { class: 'warm-cover-bar' });
  cover.el = h('div', { class: 'warm-cover', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'warm-cover-title' }, t('gl_warm')),
    h('div', { class: 'warm-cover-track', 'aria-hidden': 'true' }, cover.bar));
  document.body.append(cover.el);
  document.body.classList.add(HOLD);
  void cover.el.offsetWidth; // (l'état de départ est posé : le fondu et la barre partent dès la première image)
  cover.el.classList.add('in');
  drawBar(cover);
}

function moveTo(cover, part, glideMs = 0) {
  const next = Math.min(1, part);
  if (next <= cover.part) return;
  cover.part = next;
  cover.glideMs = glideMs;
  drawBar(cover);
}

function release(cover) {
  cover.users -= 1;
  if (cover.users > 0) return;
  clearTimeout(cover.timer);
  if (current === cover) current = null;
  if (!cover.el) return;
  document.body.classList.remove(HOLD);
  cover.el.classList.remove('in');
  setTimeout(() => cover.el.remove(), FADE_MS);
}

/**
 * Ouvre le voile, ou rejoint celui qui est déjà là. Renvoie { set(part 0–1), glide(part, ms), close() } ; glide : la barre
 * avance toute seule jusque-là, même quand la page est occupée. Le voile part quand tous ceux qui l'ont ouvert l'ont fermé.
 */
export function openWarmCover({ now = false } = {}) {
  current ??= { users: 0, part: 0, glideMs: 0, timer: null, el: null, bar: null };
  const cover = current;
  cover.users += 1;
  if (now && !cover.el) {
    clearTimeout(cover.timer);
    show(cover);
  } else if (!cover.el && cover.timer === null) {
    cover.timer = setTimeout(() => { if (!cover.el) show(cover); }, SHOW_AFTER_MS);
  }
  let open = true;
  return {
    set: (part) => moveTo(cover, part),
    glide: (part, ms) => moveTo(cover, part, ms),
    close() {
      if (open) release(cover);
      open = false;
    },
  };
}
