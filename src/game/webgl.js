// La 3D sur cet appareil : jamais d'écran vide, et un jeu fluide sur les tablettes modestes.
//
// - WebGL 2 (three r180 n'a plus que lui) : vérifié avant de créer le rendu du jeu ; sans lui, ou si le rendu ne
//   peut pas être créé, une erreur reconnaissable (err.code : NO_WEBGL2, WEBGL_FAILED) que src/main.js montre avec
//   un écran clair (src/ui/noWebGL.js) au lieu d'une page vide.
// - Contexte WebGL perdu (carte graphique réinitialisée, mémoire pleine, appli longtemps en arrière-plan) : la partie
//   est sauvegardée et la ferme s'arrête (le temps du jeu ne passe pas derrière l'écran d'attente), « Un instant… »
//   s'affiche, puis la page est rechargée proprement quand le contexte revient (ou s'il ne revient pas après quelques
//   secondes). Jamais de rechargements en boucle (sessionStorage).
// - Qualité de départ : le choix du joueur (⚙️ Réglages) d'abord ; 📱 dans l'appli Android, basse sauf appareil
//   costaud (les tablettes à bas prix ont un grand écran mais une petite carte graphique).

import { appPlatform } from '../native/platform.js';
import { showGlWait, showGlStuck } from '../ui/noWebGL.js';
import { unrollShaderLoops } from './shaderLoops.js';

/** Codes des erreurs de création du rendu (err.code), lus par l'écran « pas de 3D ». */
export const NO_WEBGL2 = 'NO_WEBGL2';
export const WEBGL_FAILED = 'WEBGL_FAILED';

/** Clé du stockage local : la qualité choisie dans ⚙️ Réglages (Game.setQuality). */
export const QUALITY_KEY = 'animaleana.quality';

/** Une erreur avec son code (et la cause d'origine, pour la console). */
function glError(code, cause) {
  const err = new Error(code === NO_WEBGL2 ? 'WebGL 2 indisponible' : `Rendu WebGL impossible : ${cause?.message ?? cause}`);
  err.code = code;
  if (cause) err.cause = cause;
  return err;
}

/**
 * WebGL 2 est-il possible ici ? probe : essayer vraiment de créer un contexte (sur un canevas jetable, libéré
 * tout de suite) — seulement après un échec, pour distinguer « pas de WebGL 2 » d'une autre panne.
 */
export function hasWebGL2({ probe = false, doc = globalThis.document } = {}) {
  try {
    if (typeof globalThis.WebGL2RenderingContext === 'undefined') return false;
    if (!probe) return true;
    const gl = doc.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension?.('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Crée le rendu WebGL du jeu (Renderer : THREE.WebGLRenderer). Sans WebGL 2 : erreur NO_WEBGL2. Si la création
 * échoue avec l'anticrénelage, un deuxième essai sans lui (certains pilotes le refusent) ; sinon erreur
 * WEBGL_FAILED (ou NO_WEBGL2 si un contexte WebGL 2 tout simple est impossible aussi).
 */
export function createRenderer(Renderer, options, { doc = globalThis.document } = {}) {
  if (!hasWebGL2({ doc })) throw glError(NO_WEBGL2);
  try {
    return unrollShaderLoops(new Renderer(options));
  } catch (first) {
    if (options?.antialias) {
      try {
        return unrollShaderLoops(new Renderer({ ...options, antialias: false }));
      } catch {
        /* même erreur : voir plus bas */
      }
    }
    throw glError(hasWebGL2({ probe: true, doc }) ? WEBGL_FAILED : NO_WEBGL2, first);
  }
}

/**
 * Préférence de carte graphique du rendu du jeu. On garde 'high-performance' partout, comme le site.
 * 📱 iOS : des retours parlent d'un rendu bien plus rapide avec 'default' dans WKWebView pour certaines scènes
 * three.js, mais rien de lisible ici (ni three, ni Capacitor) ne le confirme : à mesurer sur un vrai iPhone / iPad
 * avant de changer.
 */
export const POWER_PREFERENCE = 'high-performance';

/**
 * Qualité de départ, sans choix du joueur (logique pure, testée) : 'low' ou 'high'.
 * - stored : la qualité choisie dans ⚙️ Réglages (gagne toujours) ;
 * - coarse, minScreen : écran tactile, plus petit côté de l'écran (points) — un téléphone (moins de 700) → 'low' ;
 * - platform : appPlatform() ('web' pour le site : rien ne change) ;
 * - 📱 'android' (l'appli) : 'low', sauf appareil costaud (au moins 8 cœurs et 6 Go de mémoire : memory, la valeur
 *   arrondie de navigator.deviceMemory — 1, 2, 4 ou 8 —, donc en pratique 8 ; inconnue : on la croit suffisante).
 */
export function pickQuality({ stored = null, platform = 'web', coarse = false, minScreen = Infinity, cores, memory } = {}) {
  if (stored) return stored;
  if (platform === 'android' && !(cores >= 8 && (memory ?? 8) >= 6)) return 'low';
  return coarse && minScreen < 700 ? 'low' : 'high';
}

/** Choix « Automatique » dans ⚙️ Réglages : comme si rien n'avait été choisi. */
export const QUALITY_AUTO = 'auto';

/** Vrai si la qualité suit l'appareil : rien de choisi, ou « Automatique » (voir sceneryDetail.js). */
export function isQualityAuto() {
  try {
    return (localStorage.getItem(QUALITY_KEY) ?? QUALITY_AUTO) === QUALITY_AUTO;
  } catch {
    return true; // (pas de stockage : rien n'a pu être choisi)
  }
}

/** Qualité de départ de cet appareil (voir pickQuality). */
export function readQuality() {
  let stored = null;
  try {
    stored = localStorage.getItem(QUALITY_KEY);
  } catch {
    /* rien */
  }
  if (stored && stored !== QUALITY_AUTO) return stored;
  const nav = globalThis.navigator ?? {};
  return pickQuality({
    platform: appPlatform(),
    coarse: matchMedia('(pointer: coarse)').matches,
    minScreen: Math.min(screen.width, screen.height),
    cores: nav.hardwareConcurrency,
    memory: nav.deviceMemory,
  });
}

/** Clé de sessionStorage : quand la page a été rechargée après une perte du contexte (ms). */
export const RELOAD_KEY = 'animaleana.glReload';
/** Une nouvelle perte moins d'une minute après ce rechargement : on ne recharge plus tout seul. */
export const RELOAD_GAP_MS = 60_000;
/** Le contexte perdu n'est pas revenu après ce temps (page visible) : on recharge quand même. */
export const RESTORE_WAIT_MS = 4000;

function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Surveille le contexte WebGL du canevas du jeu. Perdu : save() (la partie, si elle tourne), halt() (la ferme
 * s'arrête : sans image, le temps du jeu passerait sans qu'on le voie, les animaux auraient faim derrière l'écran),
 * « Un instant… » (wait()), puis, au retour du contexte ou après restoreMs de page visible, save() encore et
 * reload(). Si la page vient déjà d'être rechargée pour ça (moins de RELOAD_GAP_MS), ou si on ne peut pas le noter :
 * pas de nouveau rechargement, un écran qui le dit avec un bouton « Réessayer » (stuck()). Dans tous les cas, la
 * page finit rechargée (toute seule ou par « Réessayer ») : rien ne relance la ferme avant. Renvoie { state, stop }.
 */
export function watchContext(canvas, {
  save = () => {},
  halt = () => {},
  reload = () => location.reload(),
  storage = sessionStore(),
  now = () => Date.now(),
  wait = showGlWait,
  stuck = showGlStuck,
  doc = globalThis.document,
  timers = globalThis,
  restoreMs = RESTORE_WAIT_MS,
} = {}) {
  const state = { lost: false, done: false, reloaded: false, overlay: null, timer: 0 };
  const keep = () => {
    try {
      save();
    } catch {
      /* on continue quand même */
    }
  };
  const freeze = () => {
    try {
      halt();
    } catch {
      /* on continue quand même */
    }
  };
  // Le rechargement est-il permis ? (noté avant de recharger : la page suivante le lira)
  const mayReload = () => {
    try {
      const last = Number(storage.getItem(RELOAD_KEY));
      if (last && now() - last >= 0 && now() - last < RELOAD_GAP_MS) return false;
      storage.setItem(RELOAD_KEY, String(now()));
      return true;
    } catch {
      return false; // (pas de quoi noter : on ne risque pas une boucle)
    }
  };
  const finish = () => {
    if (state.done) return;
    state.done = true;
    timers.clearTimeout?.(state.timer);
    doc?.removeEventListener?.('visibilitychange', onVisible);
    keep();
    if (mayReload()) {
      state.reloaded = true;
      reload();
    } else {
      state.overlay?.remove?.();
      state.overlay = null;
      stuck();
    }
  };
  const startTimer = () => {
    timers.clearTimeout?.(state.timer);
    state.timer = timers.setTimeout(finish, restoreMs);
  };
  // (en arrière-plan, le système rend souvent le contexte seulement au retour : on attend que la page soit visible)
  function onVisible() {
    if (!doc?.hidden && state.lost && !state.done) startTimer();
  }
  const onLost = (e) => {
    e?.preventDefault?.(); // (sinon le navigateur ne rendra jamais le contexte)
    if (state.lost) return;
    state.lost = true;
    keep();
    freeze();
    try {
      state.overlay = wait();
    } catch {
      state.overlay = null;
    }
    if (doc?.hidden) doc.addEventListener?.('visibilitychange', onVisible);
    else startTimer();
  };
  const onRestored = () => {
    if (state.lost) finish();
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);
  return {
    state,
    stop() {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
      timers.clearTimeout?.(state.timer);
      doc?.removeEventListener?.('visibilitychange', onVisible);
    },
  };
}
