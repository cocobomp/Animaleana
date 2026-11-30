// Un écran clair quand la 3D ne peut pas démarrer (pas de WebGL 2, rendu refusé : src/game/webgl.js) ou s'arrête
// pendant le jeu (contexte perdu deux fois de suite), et le petit « Un instant… » pendant que la 3D redémarre.
// Jamais une page vide. Il ne dépend que du DOM et des textes (t, gl_* dans src/ui/glTexts.js) : il marche même si
// le reste de l'interface a échoué. Sa mise en page est écrite ici (dans le style de #screen et .menu,
// src/style.css) : elle tient même sans la feuille de style, et sur les vieux navigateurs (pas d'inset ni de gap).

import { h } from './dom.js';
import { t } from '../i18n.js';
import { isApp, appPlatform, plugin } from '../native/platform.js';

/** Les erreurs de 3D (err.code, src/game/webgl.js : NO_WEBGL2, WEBGL_FAILED) ; les autres : « le jeu n'a pas pu démarrer ». */
const GL_CODES = ['NO_WEBGL2', 'WEBGL_FAILED'];

const FULL = { position: 'fixed', top: '0', right: '0', bottom: '0', left: '0', zIndex: '1000' };
const SCREEN = {
  ...FULL,
  overflow: 'auto',
  background: 'linear-gradient(180deg, #8fc6ea 0%, #cfe8d2 55%, #7aae52 55.2%, #5c9440 100%)',
  padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px))',
  fontFamily: 'system-ui, -apple-system, \'Segoe UI\', Roboto, sans-serif',
  color: '#23302a',
  boxSizing: 'border-box',
};
const CARD = {
  maxWidth: '520px', margin: '24px auto', padding: '22px', borderRadius: '22px', background: '#f7f3ea',
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.18)', textAlign: 'center', boxSizing: 'border-box',
};
const PARENTS = { textAlign: 'left', marginTop: '20px', paddingTop: '6px', borderTop: '1px solid #e2dccd', fontSize: '0.95em' };
const RETRY = {
  width: '100%', minHeight: '54px', marginTop: '14px', fontSize: '1.1em', fontWeight: '600', border: '0',
  borderRadius: '12px', background: '#2f8a5f', color: '#fff', cursor: 'pointer',
};

/** 🔄 Réessayer : recharger la page (le jeu du site, ou celui rangé dans l'appli). */
const reloadPage = () => {
  try {
    location.reload();
  } catch {
    /* rien */
  }
};

/** Ce que les parents peuvent essayer, selon l'appareil (lost : la 3D s'est arrêtée pendant le jeu). */
export function tryLines(lost = false) {
  const lines = [t('gl_tryRestart')];
  if (lost) lines.push(t('gl_tryClose'));
  const p = appPlatform();
  if (isApp() && p === 'android') lines.push(t('gl_tryUpdateAndroid'));
  else if (isApp() && p === 'ios') lines.push(t('gl_tryUpdateIos'));
  else lines.push(t('gl_tryUpdate'));
  if (!isApp()) lines.push(t('gl_tryBrowser')); // (le site : un autre navigateur a peut-être la 3D)
  return lines;
}

/** Le code montré en petit aux parents (pour le décrire si besoin) : NO_WEBGL2, WEBGL_FAILED, ou l'erreur. */
function codeOf(err) {
  if (!err) return '';
  if (err.code) return String(err.code);
  return String(err.name && err.message ? `${err.name}: ${err.message}` : err.message ?? err).slice(0, 120);
}

/** L'écran plein écran : emoji, titre et phrases pour l'enfant, « Réessayer », puis les lignes pour les parents. */
function screen({ lost = false, why, code = '' }) {
  return h('div', { class: `gl-screen${lost ? ' gl-lost' : ''}`, role: 'alert', style: SCREEN },
    h('div', { class: 'menu gl-card', style: CARD },
      h('div', { 'aria-hidden': 'true', style: { fontSize: '4rem', lineHeight: '1.2' } }, lost ? '🐴💤' : '🐴🙈'),
      h('h1', { style: { fontSize: '1.6rem', margin: '8px 0 12px' } }, t(lost ? 'gl_lostTitle' : 'gl_title')),
      h('p', { style: { fontSize: '1.1em', margin: '6px 0' } }, t(lost ? 'gl_lostKid' : 'gl_kid')),
      lost ? null : h('p', { style: { fontSize: '1.1em', margin: '6px 0' } }, t('gl_kidHelp')),
      h('button', { class: 'primary big gl-retry', type: 'button', style: RETRY, onClick: reloadPage }, t('gl_retry')),
      h('div', { class: 'gl-parents', style: PARENTS },
        h('h3', { style: { margin: '10px 0 6px' } }, t('gl_parents')),
        h('p', { style: { margin: '6px 0' } }, t(why)),
        h('p', { style: { margin: '6px 0 2px' } }, t('gl_try')),
        h('ul', { style: { margin: '0', paddingLeft: '1.3em' } }, tryLines(lost).map((s) => h('li', {}, s))),
        code ? h('p', { class: 'gl-code', style: { color: '#66746c', fontSize: '0.8em', margin: '10px 0 0', wordBreak: 'break-word' } }, t('gl_code', { code })) : null)));
}

/** 📱 Dans l'appli, l'écran de lancement reste tant que le jeu ne l'a pas retiré : on le retire pour montrer l'écran. */
function hideSplash() {
  if (!isApp()) return;
  plugin('SplashScreen').then((s) => s?.hide?.()).catch(() => {});
}

// L'écran ou le « Un instant… » affiché (un seul à la fois : le suivant remplace le précédent).
let shown = null;

function put(el, app) {
  shown?.remove();
  shown = el;
  (document.body ?? app).append(el);
  return el;
}

/**
 * Remplace l'écran vide quand new Game() échoue (src/main.js) : pas de WebGL 2, rendu refusé, ou une autre erreur
 * au démarrage. Renvoie l'écran (null si même lui n'a pas pu être fait : un texte simple le remplace).
 */
export function showNoWebGL(app, err) {
  hideSplash();
  try {
    const gl = GL_CODES.includes(err?.code);
    return put(screen({ why: gl ? 'gl_why' : 'gl_whyOther', code: codeOf(err) }), app);
  } catch {
    try {
      (app ?? document.body).textContent = `🐴 ${t('gl_title')} ${t('gl_why')}`;
    } catch {
      /* plus rien à faire */
    }
    return null;
  }
}

/** « Un instant… » par-dessus le jeu pendant que la 3D redémarre (src/game/webgl.js watchContext). Renvoie l'élément. */
export function showGlWait() {
  const el = h('div', { class: 'gl-wait', role: 'status', style: {
    ...FULL, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
    background: 'rgba(20, 28, 24, 0.72)', color: '#fff', fontFamily: SCREEN.fontFamily, padding: '16px',
  } },
  h('div', { 'aria-hidden': 'true', style: { fontSize: '3rem', marginBottom: '8px' } }, '⏳'),
  h('div', { style: { fontSize: '1.5rem', fontWeight: '600' } }, t('gl_wait')),
  h('div', { style: { marginTop: '6px', opacity: '0.85' } }, t('gl_waitSub')));
  return put(el, null);
}

/** La 3D s'est arrêtée juste après avoir été relancée : plus de rechargement tout seul, un bouton « Réessayer ». */
export function showGlStuck() {
  return put(screen({ lost: true, why: 'gl_lostWhy' }), null);
}
