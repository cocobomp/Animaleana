// ⏳ « La ferme se prépare… » : un voile avec une barre de progression pendant que la ferme prépare sa première image
// (src/game/farmWarmup.js, Game.warmUp). Il n'apparaît qu'au-delà d'un court instant : une préparation rapide (les shaders
// déjà en cache, deuxième partie de la session) ne fait pas clignoter l'écran. Il bloque les touches pendant ce temps.

import { t } from '../i18n.js';
import { h } from './dom.js';

const SHOW_AFTER_MS = 150; // plus court : pas de voile du tout (seuil de Doherty)
const FADE_MS = 250;

/** Ouvre le voile (après SHOW_AFTER_MS). Renvoie { set(part 0–1), close() }. */
export function openWarmCover(parent = typeof document !== 'undefined' ? document.body : null) {
  let part = 0;
  let el = null;
  let bar = null;
  const show = () => {
    bar = h('div', { class: 'warm-cover-bar' });
    el = h('div', { class: 'warm-cover', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'warm-cover-emoji', 'aria-hidden': 'true' }, '🐴'),
      h('div', { class: 'warm-cover-title' }, t('gl_warm')),
      h('div', { class: 'warm-cover-track', 'aria-hidden': 'true' }, bar));
    bar.style.transform = `scaleX(${part})`;
    parent.append(el);
    requestAnimationFrame(() => el?.classList.add('in'));
  };
  const timer = parent ? setTimeout(show, SHOW_AFTER_MS) : null;
  return {
    set(p) {
      part = Math.max(part, Math.min(1, p));
      if (bar) bar.style.transform = `scaleX(${part})`;
    },
    close() {
      clearTimeout(timer);
      if (!el) return;
      const gone = el;
      el = null;
      bar = null;
      gone.classList.remove('in');
      setTimeout(() => gone.remove(), FADE_MS);
    },
  };
}
