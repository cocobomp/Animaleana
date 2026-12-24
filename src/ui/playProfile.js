// ▶️ Ouvrir une partie depuis un bouton : « La ferme se prépare… » tout de suite, puis la ferme se construit.
// La construction occupe la page plusieurs secondes sans une seule image (3 s sur un Mac avec 22 animaux, davantage sur
// un téléphone) : sans le voile posé avant, toucher sa partie semblait ne rien faire.

import { openWarmCover } from './warmCover.js';

const BUILD_SHARE = 0.3; // la part de la barre pour la construction (la suite : src/game/farmWarmup.js)
const BUILD_GLIDE_MS = 5000;

let isOpening = false; // (deux touchers de suite, ou la touche Entrée gardée : une seule ouverture)

/** Quand le voile est vraiment à l'écran : deux images, puis la main rendue à la page. */
const afterPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(fn, 0)));

/** Ouvre la partie profile. Renvoie une promesse, tenue quand la partie a démarré (ou qu'elle n'a pas pu). */
export function playProfile(ui, profile) {
  if (isOpening) return Promise.resolve();
  isOpening = true;
  const { game } = ui;
  const cover = openWarmCover({ now: true });
  cover.glide(BUILD_SHARE, BUILD_GLIDE_MS);
  return new Promise((resolve) => afterPaint(resolve)).then(() => {
    game.start(profile);
    // (modèles 3D encore en route : Game.start démarrera la partie à leur arrivée)
    return game.opening ? game.modelsReady : undefined;
  }).finally(() => {
    isOpening = false;
    cover.close();
  });
}
