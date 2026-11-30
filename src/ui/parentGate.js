// 👪 Le contrôle parental : avant tout ce qui sort du jeu (un lien vers Internet, un e-mail), une question pour les
// adultes. Dans l'appli des stores (catégorie Enfants d'Apple, programme Familles de Google Play), c'est obligatoire :
// un enfant ne doit jamais quitter le jeu d'un seul tap.
//
// La question : une multiplication d'un nombre à deux chiffres par un nombre de 6 à 9 (« 27 × 8 = ? », au hasard),
// la réponse tapée chiffre par chiffre sur un grand pavé (ou au clavier), 3 essais, une nouvelle question après chaque
// erreur. Pas les tables de 6 à 9 (« 7 × 8 ») : les enfants du jeu (8-12 ans) les apprennent justement à l'école, la
// question doit demander un effort d'adulte. Après 3 erreurs, une pause d'une minute (GATE_PAUSE_MS) pour toutes les
// questions : retoucher le lien ne redonne pas tout de suite 3 essais. askParent(ui) → promesse : true (bonne
// réponse), false (Annuler, Échap, 3 erreurs, ou pendant la pause).
//
// Ouvrir ensuite l'adresse (openExternal) : dans l'appli, Capacitor confie au système toute navigation de la page vers
// une adresse qui n'est pas celle de l'appli, sans jamais quitter le jeu (iOS : WebViewDelegationHandler.swift,
// decidePolicyFor → UIApplication.shared.open, puis annulée ; Android : Bridge.launchIntent → Intent.ACTION_VIEW, puis
// annulée). Le navigateur du système (Safari, Chrome) ou l'appli Mail s'ouvre. Pas window.open ni target="_blank" :
// sur iPhone, WKWebView ne les accepte que pendant le tap lui-même (les fenêtres automatiques sont refusées), et ici
// on attend d'abord la réponse de l'adulte ; sur Android, ils reviennent au même (multi-fenêtres désactivé).

import { h } from './dom.js';
import { t } from '../i18n.js';
import { APP, appPlatform } from '../native/platform.js';
import './parents.css';

/** Le premier nombre : deux chiffres, sans les plus faciles à calculer de tête (15, 20, 22, 25). */
export const GATE_BIG = [13, 14, 16, 17, 18, 19, 21, 23, 24, 26, 27, 28, 29];
/** Le second : de 6 à 9. Réponses de 78 (13 × 6) à 261 (29 × 9) : trois chiffres au plus. */
export const GATE_SMALL = [6, 7, 8, 9];
export const GATE_TRIES = 3;
/** Après GATE_TRIES erreurs : une minute sans question. */
export const GATE_PAUSE_MS = 60_000;
const MAX_DIGITS = 3;

/** La pause en cours (heure de fin, Date.now) : pour toutes les questions, tant que le jeu reste ouvert. (Tests : 0.) */
export const gatePause = { until: 0 };

/** Une question : un nombre de GATE_BIG, un de GATE_SMALL, au hasard, et la réponse. rand : comme Math.random (tests). */
export function gateQuestion(rand = Math.random) {
  const pick = (list) => list[Math.min(list.length - 1, Math.max(0, Math.floor(rand() * list.length)))];
  const a = pick(GATE_BIG);
  const b = pick(GATE_SMALL);
  return { a, b, answer: a * b };
}

/** La réponse tapée (des chiffres seulement) est-elle la bonne ? */
export const rightAnswer = (q, typed) => /^\d{1,3}$/.test(String(typed ?? '')) && Number(typed) === q.answer;

/** Combien de secondes de pause il reste (0 : pas de pause). now : comme Date.now (tests). */
export const pauseLeft = (now = Date.now) => Math.max(0, Math.ceil((gatePause.until - now()) / 1000));

/**
 * Demande à un adulte de répondre à la question. Renvoie une promesse : true si la réponse est bonne, false sinon
 * (Annuler, Échap, GATE_TRIES erreurs, ou pendant la pause qui les suit). Une fenêtre (ui.showModal) : si une autre
 * est ouverte, la fermer d'abord (ui.hideModal), sinon celle-ci attendrait derrière elle. opts : rand, now (tests).
 */
export function askParent(ui, { rand = Math.random, now = Date.now } = {}) {
  return new Promise((resolve) => {
    let q = gateQuestion(rand);
    let typed = '';
    let left = GATE_TRIES;
    let over = false; // (3 erreurs, ou la pause : plus de question, seulement OK)
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      ui.hideModal();
      resolve(ok);
    };
    // La fin sans question (3 erreurs, ou la pause) : le message, et OK (Échap) qui ferme (réponse : false).
    const stop = (...lines) => {
      over = true;
      root.replaceChildren(
        h('h2', { class: 'pg-title' }, `👪 ${t('par_gateTitle')}`),
        ...lines.map((s) => h('p', { class: 'pg-fail', role: 'status' }, s)),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'primary', 'data-escape': true, onClick: () => finish(false) }, 'OK')));
    };

    const question = h('p', { class: 'pg-question' });
    const shown = h('p', { class: 'pg-typed', 'aria-live': 'polite' });
    const status = h('p', { class: 'pg-status', role: 'status', 'aria-live': 'polite' });
    status.hidden = true;
    const check = h('button', { type: 'button', class: 'primary pg-key pg-ok', 'aria-label': t('par_gateCheck'), onClick: () => submit() }, 'OK');
    const draw = () => {
      question.textContent = `${q.a} × ${q.b} = ?`;
      shown.textContent = typed; // (vide : une case soulignée, voir parents.css)
      check.disabled = !typed;
    };
    const press = (d) => {
      if (done || over || typed.length >= MAX_DIGITS) return;
      typed += d;
      draw();
    };
    const erase = () => {
      if (done || over) return;
      typed = typed.slice(0, -1);
      draw();
    };
    // Une erreur : une autre question (on ne devine pas en essayant tous les nombres), et ce qu'il reste d'essais.
    // La dernière : la fenêtre le dit, la pause commence, et OK la ferme (réponse : false).
    const submit = () => {
      if (done || over || !typed) return;
      if (rightAnswer(q, typed)) return finish(true);
      left -= 1;
      if (left <= 0) {
        gatePause.until = now() + GATE_PAUSE_MS;
        stop(t('par_gateFail'), t('par_gatePause', { n: pauseLeft(now) }));
        return;
      }
      q = gateQuestion(rand);
      typed = '';
      status.textContent = t('par_gateWrong', { n: left });
      status.hidden = false;
      draw();
    };

    // (« 1 » prend le focus à l'ouverture, et après une erreur : au clavier, Entrée valide toujours, jamais Annuler)
    const digit = (d) => h('button', { type: 'button', class: 'pg-key', 'data-digit': d, 'data-default': d === '1', onClick: () => press(d) }, d);
    const keys = h('div', { class: 'pg-keys', role: 'group', 'aria-label': t('par_gateKeys') },
      ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
      h('button', { type: 'button', class: 'pg-key pg-erase', 'aria-label': t('par_gateErase'), onClick: erase }, '⌫'),
      digit('0'),
      check);
    const root = h('div', { class: 'pg-sheet' },
      h('h2', { class: 'pg-title' }, `👪 ${t('par_gateTitle')}`),
      h('p', { class: 'pg-intro' }, t('par_gateIntro')),
      question,
      shown,
      status,
      keys,
      h('div', { class: 'row end' }, h('button', { type: 'button', 'data-escape': true, onClick: () => finish(false) }, t('cancel'))));
    // Au clavier (ordinateur) : les chiffres, ⌫ et Entrée (Échap : Annuler, géré par la fenêtre).
    root.addEventListener('keydown', (e) => {
      if (done || over || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') erase();
      else if (e.key === 'Enter' && !e.target?.hasAttribute?.('data-escape')) submit();
      else return;
      e.preventDefault();
    });
    // Pendant la pause : pas de question, seulement le temps qu'il reste.
    const wait = pauseLeft(now);
    if (wait > 0) stop(t('par_gatePaused', { n: wait }));
    else draw();
    ui.showModal(root);
  });
}

/** Dans l'appli sur un iPhone, un iPad ou un Android (pas dans un navigateur : le site, ou l'appli en test). */
const inNativeShell = () => APP.native && ['ios', 'android'].includes(appPlatform());

/**
 * Ouvre une adresse hors du jeu, sans le quitter : dans l'appli, le navigateur du système (ou l'appli Mail pour
 * mailto:) ; sur le site, un nouvel onglet (mailto : l'appli Mail, la page reste). Ne demande rien : voir openOutside.
 */
export function openExternal(url, { win = globalThis } = {}) {
  if (inNativeShell() || /^mailto:/i.test(url)) win.location.assign(url);
  else win.open?.(url, '_blank', 'noopener');
}

let asking = false;

/**
 * Le contrôle parental, puis l'adresse : renvoie true si elle a été ouverte. Pendant qu'une question est posée, un
 * deuxième tap (sur un autre lien) ne fait rien. opts : ask, open (tests).
 */
export async function openOutside(ui, url, { ask = askParent, open = openExternal } = {}) {
  if (asking || !url) return false;
  asking = true;
  try {
    if (!(await ask(ui))) return false;
    open(url);
    return true;
  } finally {
    asking = false;
  }
}
