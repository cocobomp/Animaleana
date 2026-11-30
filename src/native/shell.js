// 📱 L'appli autour du jeu (Capacitor, voir src/native/platform.js). Hors de l'appli (le site) : rien du tout.
//
// - Le bouton retour d'Android, c'est Échap (UI.back) : il ferme ce qui est ouvert, le dessus d'abord ; rien d'ouvert
//   pendant une partie : le menu ⋯. Sur l'écran des profils sans rien d'ouvert, l'appli se range, comme avec le bouton
//   d'accueil (App.minimizeApp) : elle n'est jamais fermée d'un coup, et la partie est sauvegardée avant.
// - L'appli passe en arrière-plan : la partie est sauvegardée, les sons se taisent (le navigateur intégré d'Android
//   continue de tourner derrière). Elle revient : les sons reprennent, au premier toucher si le système les a laissés
//   coupés (iPhone après un appel).
// - Jeu plein écran : les barres d'état et de navigation sont cachées dès le lancement (SystemBars dans
//   capacitor.config.json ; MainActivity sur Android) ; encore une fois au démarrage et au retour, au cas où.
// - L'écran de lancement s'efface dès que l'écran des profils est dessiné, et toujours au plus tard SPLASH_MAX_MS après
//   le chargement du code, même si le démarrage a raté (3D impossible, erreur, parties qui ne reviennent pas) : rien ne
//   doit laisser l'enfant devant lui. (Si le code ne tourne pas du tout, Capacitor l'efface tout seul :
//   launchShowDuration dans capacitor.config.json.)

import { APP, plugin } from './platform.js';
import { audio as defaultAudio } from '../game/audio.js';

/** L'écran de lancement s'efface au plus tard ce temps (ms) après le chargement du code de l'appli. */
export const SPLASH_MAX_MS = 6000;

let splashTimer = null;
let shell = null; // ce que startShell a mis en place : { handles } (stopShell, pour les tests)

/** Efface l'écran de lancement. Ne lève jamais d'erreur ; deux fois, la deuxième ne change rien. */
export async function hideSplash() {
  try {
    const splash = await plugin('SplashScreen');
    if (!splash?.hide) return false;
    await splash.hide();
    return true;
  } catch {
    return false;
  }
}

/**
 * Le filet de sécurité : dans ms, l'écran de lancement s'efface, quoi qu'il arrive au démarrage. (Il est redemandé même
 * s'il est déjà effacé : un hide() arrivé pendant son apparition peut être ignoré.) Renvoie true s'il vient d'être posé.
 */
export function guardSplash(ms = SPLASH_MAX_MS) {
  if (!APP.native || splashTimer) return false;
  splashTimer = setTimeout(() => hideSplash(), ms);
  return true;
}

// Dès le chargement du code de l'appli : si le jeu ne démarre pas (src/main.js : 3D impossible, erreur), startShell
// n'est jamais appelé, et l'enfant doit quand même voir l'écran qui le dit.
guardSplash();

/** Cache les barres d'état et de navigation (jeu plein écran). Ne lève jamais d'erreur. */
export async function hideBars() {
  try {
    const bars = await plugin('SystemBars');
    if (!bars?.hide) return false;
    await bars.hide();
    return true;
  } catch {
    return false;
  }
}

/** Sauvegarde la partie ouverte, s'il y en a une (sans jamais lever d'erreur : stockage plein, voyage en cours…). */
function saveGame(game) {
  try {
    if (game?.running) game.save();
  } catch {
    /* la partie continue */
  }
}

/** Après la prochaine image dessinée (deux requestAnimationFrame), ou au bout de 400 ms s'il n'y en a pas. */
function afterPaint() {
  return new Promise((resolve) => {
    setTimeout(resolve, 400);
    const raf = globalThis.requestAnimationFrame;
    if (typeof raf === 'function') raf(() => raf(() => resolve()));
  });
}

/**
 * Le bouton retour d'Android : Échap (UI.back) ; rien à fermer (l'écran des profils) : l'appli se range, sauvegardée.
 * Renvoie ce qui a été fait : 'back' ou 'minimize'.
 */
export function onBackButton(app, ui, game) {
  let used;
  try {
    used = ui.back() !== false;
  } catch {
    used = true; // (une erreur : on reste dans le jeu plutôt que de le quitter)
  }
  if (used) return 'back';
  saveGame(game);
  try {
    app?.minimizeApp?.()?.catch?.(() => {});
  } catch {
    /* rien */
  }
  return 'minimize';
}

/** L'appli passe en arrière-plan : la partie est sauvegardée, les sons se taisent. */
export function onPause(game, audio = game?.audio ?? defaultAudio) {
  saveGame(game);
  try {
    audio?.setAway?.(true);
  } catch {
    /* rien */
  }
}

/** L'appli revient : les sons reprennent (au premier toucher s'il le faut), les barres restent cachées. */
export function onResume(game, audio = game?.audio ?? defaultAudio) {
  try {
    audio?.setAway?.(false);
  } catch {
    /* rien */
  }
  return hideBars();
}

/**
 * Appelé une fois, quand l'écran des profils est affiché (src/main.js). Hors de l'appli : rien (renvoie null). Sinon,
 * une promesse résolue quand tout est en place ; un plugin qui manque ou qui échoue n'empêche jamais le reste.
 */
export function startShell({ ui, game } = {}) {
  if (!APP.native || shell) return null;
  const mine = { handles: [] };
  shell = mine;
  guardSplash();
  const listen = async () => {
    const app = await plugin('App');
    if (!app?.addListener) return;
    const on = async (event, fn) => {
      try {
        const handle = await app.addListener(event, fn);
        if (handle) mine.handles.push(handle);
      } catch {
        /* cet événement-là manque : le reste marche */
      }
    };
    await Promise.all([
      on('backButton', () => onBackButton(app, ui, game)),
      on('pause', () => onPause(game)),
      on('resume', () => onResume(game)),
    ]);
  };
  return Promise.allSettled([afterPaint().then(hideSplash), hideBars(), listen()]).then(() => true);
}

/** Pour les tests : retire les écouteurs et oublie le filet de l'écran de lancement. */
export async function stopShell() {
  const s = shell;
  shell = null;
  clearTimeout(splashTimer);
  splashTimer = null;
  for (const h of s?.handles ?? []) {
    try {
      await h.remove?.();
    } catch {
      /* rien */
    }
  }
}
