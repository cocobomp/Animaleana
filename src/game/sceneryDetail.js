// Détail du décor (brins d'herbe, poussières, feuilles) réglé tout seul sur l'appareil : on mesure la durée des images,
// on allège par paliers quand le jeu peine et on remonte, prudemment, quand il est à l'aise. Jamais de rechargement ni de
// recompilation : seul le nombre d'éléments dessinés change. Dans Réglages, « Haute » garde tout, « Économie » le minimum.
// Sur téléphone, une fois le décor complet, les paliers suivants affinent l'image (ratio : phoneSharpness.js).
// Logique pure (tests/sceneryDetail.test.js).

/** Part des éléments dessinés à chaque palier, du plus léger au plus riche. */
export const DETAIL_LEVELS = [0, 0.3, 0.6, 1];
/** Le palier où tout le décor est dessiné. */
export const FULL_SCENERY = DETAIL_LEVELS.length - 1;
/** Pixels par point de l'écran des paliers suivants, sur un téléphone. */
export const SHARP_RATIOS = [1.5, 1.75, 2];

const WARMUP_S = 3; // (compilation des shaders, modèles qui arrivent)
const SPAN_S = 2;
const SLOW_MS = 21; // sous 48 images par seconde : un palier de moins
const EASY_MS = 17.4; // 58 images par seconde tenues : un palier de plus
const EASY_SPANS = { fresh: 2, careful: 4 }; // … pendant ce nombre de mesures de suite (plus, sur un appareil qui a peiné)
const PAUSE_S = 0.25; // (au-delà : onglet en arrière-plan ou chargement, pas une image lente)
const SAVING_STRETCH = 1.3; // (écran ralenti pour économiser la batterie : l'image ne s'affine pas)

export class SceneryDetail {
  /** isAuto : false garde le palier de départ (qualité choisie à la main) ; sharpRatios : voir SHARP_RATIOS. */
  constructor({ level = FULL_SCENERY, isAuto = true, sharpRatios = [] } = {}) {
    this.sharpRatios = sharpRatios;
    this.ceiling = FULL_SCENERY + sharpRatios.length;
    this.level = Math.min(level, this.ceiling);
    this.isAuto = isAuto;
    this.stretch = 1; // (rythme de l'écran : frameCadence.js)
    this.elapsed = 0;
    this.frames = [];
    this.sum = 0;
    this.easySpans = 0;
    this.hasStruggled = false;
  }

  /** Part des éléments à dessiner (0 à 1). */
  get share() {
    return DETAIL_LEVELS[Math.min(this.level, FULL_SCENERY)];
  }

  /** Pixels par point de ce palier, ou null : la définition de départ. */
  get ratio() {
    return this.sharpRatios[this.level - DETAIL_LEVELS.length] ?? null;
  }

  /** L'image garde sa définition de départ (téléphone trouvé lent, ou qui économise sa batterie). */
  keepRatio() {
    this.ceiling = Math.min(this.ceiling, FULL_SCENERY);
    this.level = Math.min(this.level, this.ceiling);
  }

  /** Les limites suivent le rythme de l'écran (stretch : frameCadence.js). */
  follow(stretch) {
    this.stretch = stretch;
    if (stretch > SAVING_STRETCH) this.keepRatio();
  }

  /** Une image de dt secondes. Renvoie true si le palier vient de changer. */
  frame(dt) {
    if (!this.isAuto || !(dt > 0) || dt > PAUSE_S) return false;
    this.elapsed += dt;
    if (this.elapsed < WARMUP_S) return false;
    this.frames.push(dt * 1000);
    this.sum += dt;
    if (this.sum < SPAN_S) return false;
    const sorted = this.frames.sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    this.frames = [];
    this.sum = 0;
    return this.judge(median / this.stretch);
  }

  judge(medianMs) {
    if (medianMs > SLOW_MS) {
      this.easySpans = 0;
      this.hasStruggled = true;
      if (this.level === 0) return false;
      // (un palier trop lourd n'est pas réessayé : pas de va-et-vient visible)
      this.ceiling = this.level - 1;
      this.level -= 1;
      return true;
    }
    this.easySpans = medianMs < EASY_MS ? this.easySpans + 1 : 0;
    if (this.easySpans < (this.hasStruggled ? EASY_SPANS.careful : EASY_SPANS.fresh) || this.level >= this.ceiling) return false;
    this.easySpans = 0;
    this.level += 1;
    return true;
  }
}
