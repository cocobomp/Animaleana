// ⬅️ Version web : le bouton « retour » du navigateur, et le geste de retour d'un téléphone. Ils quittaient le jeu d'un
// coup, même avec une fiche ouverte. Maintenant, c'est comme dans l'appli Android (onBackButton, src/native/shell.js) : le
// retour ferme ce qui est ouvert. Rien d'ouvert : la partie est sauvée, « Encore une fois pour quitter » pendant deux
// secondes, et le retour suivant quitte vraiment.
//
// Comment : une entrée de plus dans l'historique du navigateur (la garde). Un retour l'enlève sans quitter la page ; on y
// revient aussitôt (history.forward), ou au bout des deux secondes. L'adresse ne change jamais.

import { t } from '../i18n.js';
import { onBackButton } from '../native/shell.js';

/** Combien de temps (ms) un deuxième retour quitte le jeu. */
export const LEAVE_MS = 2000;
/** Un retour juste après un autre annule history.forward : on regarde après ce délai (ms) si la garde est bien là. */
const CHECK_MS = 300;

const isGuard = (state) => !!state?.isBackGuard;

/** À appeler une fois au démarrage du site (src/main.js). win : la fenêtre du navigateur (une fausse dans les tests). */
export function watchWebBack({ ui, game, win = globalThis.window }) {
  if (win.navigator?.standalone) return; // (iPhone, jeu posé sur l'écran d'accueil : il n'a pas de retour)
  const { history } = win;
  let isArmed = isGuard(history.state); // (page rechargée : la garde est encore là)
  let timer = null;

  // Au premier toucher, pas avant : le navigateur saute les entrées posées sans un geste. (Le jeu imite Échap et des
  // touchers pour fermer, isTrusted faux : ce ne sont pas des gestes.)
  const arm = (e) => {
    if (e.isTrusted === false || isGuard(history.state)) return;
    clearTimeout(timer);
    history.pushState({ ...history.state, isBackGuard: true }, '');
    isArmed = true;
  };
  const goForward = () => {
    history.forward();
    timer = setTimeout(() => { if (!isGuard(history.state)) history.forward(); }, CHECK_MS);
  };
  const askToLeave = () => {
    ui.toast(t('hud2_backAgain'), LEAVE_MS, { now: true, rank: 'alert' });
    timer = setTimeout(goForward, LEAVE_MS);
  };
  win.addEventListener('click', arm, true);
  win.addEventListener('keyup', arm, true);
  win.addEventListener('popstate', (e) => {
    if (isGuard(e.state)) isArmed = true;
    else if (isArmed) {
      clearTimeout(timer);
      isArmed = onBackButton({ minimizeApp: askToLeave }, { back: () => ui.back({ canOpenMenu: false }) }, game) === 'back';
      if (isArmed) goForward();
    }
  });
}
