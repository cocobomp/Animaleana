// Combien de parties de suite cet appareil a été trouvé trop lent (stockage local). Une seule ne dit rien (téléphone chaud,
// premier lancement) : il en faut SLOW_GAMES de suite, et une partie fluide remet le compte à zéro.

export const SLOW_GAMES = 2;

/** Le compte gardé sous key (0 si absent, illisible ou sans stockage). */
export function slowGames(key) {
  try {
    const n = Number.parseInt(localStorage.getItem(key), 10);
    return n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Une partie de plus vient d'être mesurée. */
export function noteGame(key, isSlow) {
  try {
    if (isSlow) localStorage.setItem(key, String(slowGames(key) + 1));
    else localStorage.removeItem(key);
  } catch {
    /* (pas de stockage : rien à retenir) */
  }
}
