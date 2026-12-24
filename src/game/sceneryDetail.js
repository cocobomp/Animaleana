// Détail du décor (brins d'herbe, poussières, feuilles) réglé tout seul sur l'appareil : on mesure la durée des images,
// on allège par paliers quand le jeu peine et on remonte, prudemment, quand il est à l'aise. Jamais de rechargement ni de
// recompilation : seul le nombre d'éléments dessinés change. Dans Réglages, « Haute » garde tout, « Économie » le minimum.
// Sur téléphone, une fois le décor complet, les paliers suivants épaississent l'herbe, puis affinent l'image (ratio :
// phoneSharpness.js).
// Logique pure (tests/sceneryDetail.test.js).

/** Part des éléments dessinés à chaque palier, du plus léger au plus riche. */
export const DETAIL_LEVELS = [0, 0.3, 0.6, 1];
/** Le palier où tout le décor est dessiné. */
export const FULL_SCENERY = DETAIL_LEVELS.length - 1;
/**
 * Les paliers suivants, sur un téléphone à l'aise : d'abord une herbe plus drue, jusqu'à deux fois (sur un écran de téléphone,
 * elle se voit bien plus que la finesse de l'image et coûte six fois moins)…
 */
export const RICH_SHARES = [1.5, 2];
/** … puis les pixels par point de l'écran. */
export const SHARP_RATIOS = [1.5, 1.75, 2];

const WARMUP_S = 3; // (compilation des shaders, modèles qui arrivent)
const SPAN_S = 2;
const SLOW_MS = 21; // sous 48 images par seconde : un palier de moins
const VERY_SLOW_MS = 32; // … et deux d'un coup sous 31
const EASY_MS = 17.4; // 58 images par seconde tenues : un palier de plus
const EASY_SPANS = { fresh: 2, careful: 4 }; // … pendant ce nombre de mesures de suite (plus, sur un appareil qui a peiné)
const PAUSE_S = 0.25; // (au-delà : onglet en arrière-plan ou chargement, pas une image lente)
const SAVING_STRETCH = 1.3; // (écran ralenti pour économiser la batterie : l'image ne s'affine pas)
// Un téléphone qui économise sa batterie bride l'écran à 30 images par seconde (ms entre deux, à peu près).
const SAVING = { ms: 1000 / 30, within: 1.5, stretch: 2 };

export class SceneryDetail {
  /** isAuto : false garde le palier de départ (qualité choisie à la main) ; richShares, sharpRatios : voir plus haut. */
  constructor({ level = FULL_SCENERY, isAuto = true, richShares = [], sharpRatios = [] } = {}) {
    this.shares = [...DETAIL_LEVELS, ...richShares];
    this.sharpRatios = sharpRatios;
    this.ceiling = this.shares.length + sharpRatios.length - 1;
    this.level = Math.min(level, this.ceiling);
    this.isAuto = isAuto;
    this.stretch = 1; // (rythme de l'écran : frameCadence.js)
    this.elapsed = 0;
    this.frames = [];
    this.sum = 0;
    this.easySpans = 0;
    this.hasStruggled = false;
    // (doute : 30 images par seconde pile, l'écran vient peut-être d'être bridé en pleine partie ; settle() le tranche)
    this.canDoubt = false;
    this.isInDoubt = false;
    this.hasDoubted = false;
  }

  /** Part des éléments à dessiner (0 à 1 ; jusqu'à 2 pour l'herbe d'un téléphone à l'aise). */
  get share() {
    return this.shares[Math.min(this.level, this.shares.length - 1)];
  }

  /** Pixels par point de ce palier, ou null : la définition de départ. */
  get ratio() {
    return this.sharpRatios[this.level - this.shares.length] ?? null;
  }

  /** Le décor complet et la définition de départ, sans plus (téléphone trouvé lent, ou qui économise sa batterie). */
  stayPlain() {
    this.ceiling = Math.min(this.ceiling, FULL_SCENERY);
    this.level = Math.min(this.level, this.ceiling);
  }

  /** Les limites suivent le rythme de l'écran (stretch : frameCadence.js). */
  follow(stretch) {
    this.stretch = stretch;
    if (this.isSaving) this.stayPlain();
  }

  /** L'écran est ralenti pour économiser la batterie. */
  get isSaving() {
    return this.stretch > SAVING_STRETCH;
  }

  /** Le doute est levé : l'écran est bridé, ou non (le jeu peine). */
  settle(isCapped) {
    this.isInDoubt = false;
    if (isCapped) this.follow(SAVING.stretch);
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
    if (medianMs > SLOW_MS) return !this.startsDoubt(medianMs) && this.stepDown(medianMs);
    this.hasDoubted = false;
    this.easySpans = medianMs < EASY_MS ? this.easySpans + 1 : 0;
    if (this.easySpans < (this.hasStruggled ? EASY_SPANS.careful : EASY_SPANS.fresh) || this.level >= this.ceiling) return false;
    this.easySpans = 0;
    this.level += 1;
    return true;
  }

  /** Des images lentes, mais pile au rythme d'un écran bridé : on doute une fois avant d'alléger. */
  startsDoubt(medianMs) {
    if (!this.canDoubt || this.hasDoubted || this.isSaving || Math.abs(medianMs - SAVING.ms) > SAVING.within) return false;
    this.hasDoubted = true;
    this.isInDoubt = true;
    return true;
  }

  stepDown(medianMs) {
    this.easySpans = 0;
    this.hasStruggled = true;
    if (this.level === 0) return false;
    // (un palier trop lourd n'est pas réessayé : pas de va-et-vient visible)
    this.ceiling = this.level - 1;
    this.level = Math.max(0, this.level - (medianMs > VERY_SLOW_MS ? 2 : 1));
    return true;
  }
}
