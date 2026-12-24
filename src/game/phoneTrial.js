// Un téléphone inconnu montre ce qu'il sait faire avant que sa ferme s'ouvre : derrière « La ferme se prépare… », il la dessine palier
// après palier (sceneryDetail.js), du décor complet au plus riche, tant qu'il lui reste de la marge. Elle s'ouvre ainsi avec
// toute son herbe et une image nette, au lieu de s'embellir sous les yeux de la joueuse pendant 25 secondes. L'essai mesure
// le travail d'une image, pas l'écart entre deux : un écran bridé pour la batterie ne le trompe pas.
// Logique pure (tests/phoneTrial.test.js).

// Le travail du dessin (ms) qui laisse de la marge : à 60 images par seconde, il en a 16,7, à partager avec le jeu, et d'autres
// vues sont plus lourdes.
const EASY_WORK_MS = 12;
const EASY_IN_A_ROW = 3;
const PATIENCE_MS = 250; // (une carte graphique met quelques images à se réveiller)
const HOPELESS_WORK_MS = 45; // (un téléphone modeste n'attend pas plus d'une image)

/** Quelques images faciles de suite, avant la fin de la patience. draw() en dessine une et attend qu'elle soit finie. */
function holds(draw, now) {
  draw(); // (la première d'un palier réserve sa mémoire)
  const start = now();
  let easy = 0;
  for (let last = start; last - start < PATIENCE_MS;) {
    draw();
    const end = now();
    if (end - last > HOPELESS_WORK_MS) return false;
    easy = end - last <= EASY_WORK_MS ? easy + 1 : 0;
    if (easy === EASY_IN_A_ROW) return true;
    last = end;
  }
  return false;
}

/** Le palier le plus riche tenu avec de la marge, de from à to ; null : pas même from. draw(palier), now() : l'heure (ms). */
export function richestLevel({ from, to, draw, now = () => performance.now() }) {
  let best = null;
  for (let level = from; level <= to && holds(() => draw(level), now); level++) best = level;
  return best;
}
