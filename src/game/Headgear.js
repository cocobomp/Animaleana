// Change ce que la cavalière a sur la tête quand il le faut : le chapeau de cow-boy reste à pied, le casque le remplace
// pendant une activité, puis le chapeau revient. Les règles : src/sim/safeHelmet.js ; la pose : Player.setHelmet. Pendant
// une épreuve western, c'est la séance qui décide (son chapeau, ou celui qu'on lui prête : src/game/western/outfit.js).

import { headgearNow } from '../sim/safeHelmet.js';

/** On regarde quatre fois par seconde : assez pour ne jamais voir un saut en chapeau. */
const EVERY = 0.25;

const keyOf = (h) => (h ? `${h.item}:${h.color}` : '');

export class Headgear {
  constructor(game) {
    this.game = game;
    this.wait = 0;
  }

  /** Elle vient d'en changer à la sellerie : on regarde à la prochaine image. */
  now() {
    this.wait = 0;
  }

  /** À chaque image du jeu. */
  update(dt) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY;
    const { profile, player, activities } = this.game;
    if (!profile || !player?.look || activities.active?.outfit) return;
    const now = headgearNow(profile, { mounted: !!player.mount, working: !!activities.active });
    player.footHat = headgearNow(profile, { mounted: false });
    if (keyOf(now) !== keyOf(player.headgear)) player.setHelmet(now);
  }
}
