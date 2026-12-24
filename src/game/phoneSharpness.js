// La netteté de l'image sur téléphone, réglée sur l'appareil. Elle part de 1,25 pixel par point, s'affine par paliers quand le jeu est
// à l'aise et revient en arrière s'il peine (sceneryDetail.js) : un téléphone récent finit à 2 pixels par point. Les premières
// secondes d'un téléphone inconnu sont surveillées (pixelBudget.js) ; trop lent deux parties de suite, il est noté et repart
// allégé, sans anticrénelage, jusqu'à ce qu'il montre qu'il tient tout le décor.
import { FrameCadence } from './frameCadence.js';
import { gfx } from './gfx.js';
import { isProven } from './phoneDetail.js';
import { PixelBudget, SLOW_KEY } from './pixelBudget.js';
import { noteGame } from './slowGames.js';

export class PhoneSharpness {
  /** setup : pixelBudget.renderSetup ; isNotedSlow : trouvé trop lent les parties d'avant. */
  constructor({ renderer, world, setup, isNotedSlow = false }) {
    this.renderer = renderer;
    this.world = world;
    this.ratio = setup.ratio;
    this.isNotedSlow = isNotedSlow;
    this.budget = setup.budget && !isProven(world.detail) ? new PixelBudget() : null;
    this.cadence = new FrameCadence();
    if (!setup.msaa) world.detail.stayPlain();
    this.apply();
  }

  /** Derrière « La ferme se prépare… » : l'écran donne son rythme (now : l'instant de l'image, ms). */
  rest(now) {
    this.cadence.tick(now);
  }

  /** La ferme s'ouvre : les limites suivent le rythme de l'écran. */
  begin() {
    const { stretch } = this.cadence;
    gfx.screenStretch = stretch; // (les scènes de soin : care/pixelEase.js)
    this.world.detail.follow(stretch);
    if (this.budget) this.budget.limitMs *= stretch;
  }

  /** Une image de dt secondes. Renvoie vrai quand ce téléphone vient d'être trouvé trop lent. */
  frame(dt) {
    const isTooSlow = this.measure(dt);
    if (this.isNotedSlow && isProven(this.world.detail)) {
      this.isNotedSlow = false;
      noteGame(SLOW_KEY, false); // (il tient tout le décor : la prochaine partie reprend l'image lisse)
    }
    this.apply();
    return isTooSlow;
  }

  /** La définition du palier en cours. */
  apply() {
    const ratio = this.world.detail.ratio ?? this.ratio;
    if (ratio === this.renderer.getPixelRatio()) return;
    this.renderer.setPixelRatio(ratio);
    this.world.matchPixelRatio();
  }

  /** Les premières secondes d'un téléphone inconnu. */
  measure(dt) {
    if (!this.budget) return false;
    const fallback = this.budget.frame(dt, this.ratio);
    if (!this.budget.done) return false;
    noteGame(SLOW_KEY, this.budget.slow);
    this.budget = null;
    if (!fallback) return false;
    this.ratio = fallback;
    this.world.detail.stayPlain();
    return true;
  }
}
