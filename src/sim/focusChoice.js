// 👆 Qui vise le bouton vert « S'occuper de … » (tests/focusChoice.test.js) : le plus proche, et il le reste. Un autre ne prend sa
// place que s'il est nettement plus près, et pas juste en passant, ou quand le premier s'en va.

/**
 * Sans bouger, on lit le bouton : il change moins volontiers que quand on marche vers quelqu'un.
 * clearly (m) : « nettement » plus près ; patience (s) : l'autre ne fait pas que passer ; stay (m) : le premier reste visé
 * jusque-là au-delà de sa portée.
 */
const STILL = { clearly: 0.8, patience: 1, stay: 2 };
const WALKING = { clearly: 0.5, patience: 0.2, stay: 1 };
/** (m) Dans son dos, c'est comme plus loin. */
const BEHIND = 0.8;

/** aside : ce qui passe après les autres (une porte, le chien qui marche au pied) compte plus loin, en mètres. */
const score = ({ d, facing = 1, aside = 0 }) => d + aside + (BEHIND * (1 - facing)) / 2;

export class FocusChoice {
  constructor() {
    this.who = null; // celui qui est écrit
    this.rival = null; // celui qui est nettement plus près que lui…
    this.rivalFor = 0; // … et depuis combien de secondes
  }

  /**
   * things : ce qui est autour, { who, d, reach, facing, aside }.
   *   d : la distance (m) ; reach : d'où on commence à le viser ; facing : 1 droit devant, -1 dans le dos.
   * Renvoie celle qui est visée, ou null.
   */
  pick(things, dt, isWalking = false) {
    const { clearly, patience, stay } = isWalking ? WALKING : STILL;
    let best = null;
    let kept = null;
    for (const thing of things) {
      if (thing.who === this.who && thing.d < thing.reach + stay) kept = thing;
      if (thing.d < thing.reach && !(best && score(best) <= score(thing))) best = thing;
    }
    const rival = kept && best && score(best) < score(kept) - clearly ? best.who : null;
    this.rivalFor = rival && rival === this.rival ? this.rivalFor + dt : 0;
    this.rival = rival;
    const next = rival && this.rivalFor >= patience ? best : kept ?? best;
    this.who = next?.who ?? null;
    return next;
  }
}
