// Le rythme de l'écran : le temps entre deux images quand rien ne le retarde (60 par seconde le plus souvent, 30 quand un
// téléphone économise sa batterie). Sans lui, un téléphone simplement bridé passait pour un téléphone lent (pixelBudget.js).
// Mesuré derrière « La ferme se prépare… », où le jeu ne dessine rien. Logique pure (tests/frameCadence.test.js).

const USUAL_MS = 1000 / 60;
const PLAUSIBLE_MS = { min: 6, max: 36 }; // (de 165 à 28 images par seconde ; au-delà, la page était occupée)
const MIN_GAPS = 6;

export class FrameCadence {
  constructor() {
    this.gaps = [];
    this.last = null;
  }

  /** L'écran demande une image, à l'instant now (ms, celui que donne requestAnimationFrame). */
  tick(now) {
    const gap = now - (this.last ?? now);
    this.last = now;
    if (gap >= PLAUSIBLE_MS.min && gap <= PLAUSIBLE_MS.max) this.gaps.push(gap);
  }

  /** De combien l'écran espace ses images : 1 à 60 par seconde ou plus vite, 2 quand il est bridé à 30. */
  get stretch() {
    if (this.gaps.length < MIN_GAPS) return 1;
    // (le deuxième écart le plus court : une image en retard peut raccourcir le suivant une fois)
    const [, shortest] = [...this.gaps].sort((a, b) => a - b);
    return Math.max(1, shortest / USUAL_MS);
  }
}
