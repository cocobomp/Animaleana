// Détail du décor (brins d'herbe, poussières, feuilles) réglé tout seul sur l'appareil : on mesure la durée des images,
// on allège par paliers quand le jeu peine et on remonte, prudemment, quand il est à l'aise. Jamais de rechargement ni de
// recompilation : seul le nombre d'éléments dessinés change. Dans Réglages, « Haute » garde tout, « Économie » le minimum.
// Logique pure (tests/sceneryDetail.test.js).

/** Part des éléments dessinés à chaque palier, du plus léger au plus riche. */
export const DETAIL_LEVELS = [0, 0.3, 0.6, 1];

const WARMUP_S = 3; // (compilation des shaders, modèles qui arrivent)
const SPAN_S = 2;
const SLOW_MS = 21; // sous 48 images par seconde : un palier de moins
const EASY_MS = 17.4; // 58 images par seconde tenues : un palier de plus
const EASY_SPANS = 4; // … pendant ce nombre de mesures de suite
const PAUSE_S = 0.25; // (au-delà : onglet en arrière-plan ou chargement, pas une image lente)

export class SceneryDetail {
  /** isAuto : false garde le palier de départ (qualité choisie à la main). */
  constructor({ level = DETAIL_LEVELS.length - 1, isAuto = true } = {}) {
    this.level = level;
    this.isAuto = isAuto;
    this.ceiling = DETAIL_LEVELS.length - 1;
    this.elapsed = 0;
    this.frames = [];
    this.sum = 0;
    this.easySpans = 0;
  }

  /** Part des éléments à dessiner (0 à 1). */
  get share() {
    return DETAIL_LEVELS[this.level];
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
    return this.judge(median);
  }

  judge(medianMs) {
    if (medianMs > SLOW_MS) {
      this.easySpans = 0;
      if (this.level === 0) return false;
      // (un palier trop lourd n'est pas réessayé : pas de va-et-vient visible)
      this.ceiling = this.level - 1;
      this.level -= 1;
      return true;
    }
    this.easySpans = medianMs < EASY_MS ? this.easySpans + 1 : 0;
    if (this.easySpans < EASY_SPANS || this.level >= this.ceiling) return false;
    this.easySpans = 0;
    this.level += 1;
    return true;
  }
}
