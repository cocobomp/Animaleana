// 🌱/🔥 Le mode de jeu dans la partie (src/sim/difficulty.js) : alertes « faible », « va très mal », « dernière
// chance », doyen à la retraite, mort en Hardcore, sauts de temps bloqués et vétérinaire d'urgence gratuit.
// Branché dans src/game/Game.js (handleEvents, animalDied, sleep, skipTo, skipAhead, doJob, vetCost, vetDone).

import { h } from '../ui/dom.js';
import { t } from '../i18n.js';
import { isHardcore, isCritical, criticalAnimals, emergencyCare, notePerished } from '../sim/difficulty.js';

const WEAK_TOAST_MS = 7000;
const RETIRED_TOAST_MS = 8000;
const EMIT_SECONDS = 4;
const ALARMS = ['lastChance', 'critical'];

const named = (a) => ({ name: a.name, g: a.sex });

/** La grande alerte : ce qui se passe, et un gros bouton « Le soigner » (le vétérinaire d'urgence, gratuit). */
function showVitalAlert(game, a, kind) {
  const ui = game.ui;
  game.entities.get(a.id)?.emit('🆘', EMIT_SECONDS);
  ui.showModal([
    h('p', { class: 'vital-alert' }, t(`diff_${kind}`, named(a))),
    h('div', { class: 'row end' },
      h('button', { 'data-escape': true, onClick: () => ui.hideModal() }, t('diff_later')),
      h('button', {
        class: 'primary big vital-heal',
        'data-default': true,
        onClick: () => { ui.hideModal(); ui.openVet(a, false); },
      }, t('diff_heal', named(a)))),
  ]);
}

/** Les événements du mode de jeu renvoyés par tickAnimal. Renvoie vrai si l'animal est parti. */
export function vitalEvents(game, a, events) {
  if (events.includes('retired')) {
    game.ui.toast(t('diff_retired', named(a)), RETIRED_TOAST_MS);
    game.entities.get(a.id)?.emit('👑', EMIT_SECONDS);
  }
  if (events.includes('weak')) game.ui.toast(t('diff_weak', named(a)), WEAK_TOAST_MS);
  const alarm = ALARMS.find((k) => events.includes(k));
  if (alarm) showVitalAlert(game, a, alarm);
  if (!events.includes('perished')) return false;
  game.animalDied(a, 'neglect');
  return true;
}

/** En Hardcore, au plus une mort par jour de jeu : une mort de vieillesse attend le lendemain. */
export function deathAllowed(game) {
  const p = game.profile;
  return !isHardcore(p) || p.lastDeathDay !== game.day;
}

/** Une mort vient d'arriver : on la note (une par jour au plus) et on choisit le message. */
export function deathNoted(game, a, cause) {
  if (isHardcore(game.profile)) notePerished(game.profile, game.day);
  return cause === 'neglect' ? t('diff_perished', named(a)) : null;
}

/** Sommeil, saut de temps, petit boulot : pas tant qu'un animal d'ici va très mal (Hardcore). */
export function skipBlocked(game) {
  const p = game.profile;
  if (!isHardcore(p)) return false;
  const a = criticalAnimals(p).find((x) => x.location === p.place);
  if (!a) return false;
  game.ui.toast(t('diff_skipBlocked', named(a)), WEAK_TOAST_MS);
  return true;
}

/** Le vétérinaire est gratuit pour un animal qui va très mal (Hardcore). */
export const emergencyVetFree = (profile, a) => !!a && isHardcore(profile) && isCritical(a);

/** Après la visite d'urgence : il est remis sur pied (et nourri). Renvoie vrai si c'était une urgence. */
export function emergencyVetDone(game, a) {
  if (!emergencyVetFree(game.profile, a)) return false;
  emergencyCare(a);
  game.ui.toast(t('diff_saved', named(a)), WEAK_TOAST_MS);
  return true;
}
