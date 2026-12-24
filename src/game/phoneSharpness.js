// La netteté de l'image sur téléphone, réglée sur l'appareil. Elle part de 1,25 pixel par point, s'affine par paliers quand le jeu est
// à l'aise et revient en arrière s'il peine (sceneryDetail.js) : un téléphone récent va jusqu'à 2 pixels par point. Un téléphone
// inconnu montre d'abord ce qu'il sait faire (phoneTrial.js) ; s'il ne tient pas tout le décor, ses premières secondes sont
// surveillées (pixelBudget.js) ; trop lent deux parties de suite, il est noté et repart allégé, sans anticrénelage, jusqu'à ce
// qu'il montre qu'il tient tout le décor. Un écran bridé à 30 images par seconde pour la batterie, même en pleine partie,
// n'est pas pris pour un téléphone lent.
import { settleFine } from './fineEffects.js';
import { FrameCadence } from './frameCadence.js';
import { gfx } from './gfx.js';
import { isProven, keepLevel } from './phoneDetail.js';
import { richestLevel } from './phoneTrial.js';
import { PixelBudget, SLOW_KEY } from './pixelBudget.js';
import { FULL_SCENERY } from './sceneryDetail.js';
import { noteGame } from './slowGames.js';

// Écran bridé ou téléphone qui peine : on chronomètre quelques images ; faites en moins de 16 ms, elles n'en demandaient pas 33.
const DOUBT = { frames: 5, workMs: 16 };

export class PhoneSharpness {
  /** setup : pixelBudget.renderSetup ; isNotedSlow : trouvé trop lent les parties d'avant. */
  constructor({ renderer, world, setup, isNotedSlow = false }) {
    this.renderer = renderer;
    this.world = world;
    this.ratio = setup.ratio;
    this.isNotedSlow = isNotedSlow;
    this.budget = setup.budget && !isProven(world.detail) ? new PixelBudget() : null;
    this.cadence = new FrameCadence();
    this.startedAt = 0; // (l'image en cours, ms)
    this.works = [];
    world.detail.canDoubt = true;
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

  /** L'essai d'un téléphone inconnu, derrière le voile (phoneTrial.js) ; paint() dessine la ferme. */
  tryOut(paint) {
    const { detail } = this.world;
    if (!detail.isUnknown) return;
    detail.isUnknown = false;
    const start = detail.level;
    const show = (level) => {
      detail.level = level;
      this.world.matchDetail();
      settleFine();
      this.apply();
    };
    const draw = (level) => {
      show(level);
      paint();
      this.waitForPicture();
    };
    const best = richestLevel({ from: FULL_SCENERY, to: detail.ceiling, draw });
    show(best ?? start);
    if (best === null) return;
    this.budget = null;
    keepLevel(best);
  }

  /** Attend que la carte graphique ait fini l'image. */
  waitForPicture() {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** L'image est dessinée. Dans le doute (sceneryDetail.js), son travail dit si l'écran est bridé ou si le téléphone peine. */
  drawn() {
    const { detail } = this.world;
    if (!detail.isInDoubt) return;
    this.waitForPicture();
    this.works.push(performance.now() - this.startedAt);
    if (this.works.length < DOUBT.frames) return;
    const [, , median] = this.works.sort((a, b) => a - b);
    this.works = [];
    detail.settle(median <= DOUBT.workMs);
    this.world.matchDetail();
  }

  /** Une image de dt secondes commence. Renvoie vrai quand ce téléphone vient d'être trouvé trop lent. */
  frame(dt) {
    this.startedAt = performance.now();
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
