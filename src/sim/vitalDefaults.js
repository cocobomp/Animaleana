// Les valeurs de santé d'origine du jeu (sans mode choisi, et pour les anciennes parties en Facile).
// Partagées par src/sim/animal.js et src/sim/difficulty.js sans qu'ils s'importent l'un l'autre.

// Le sick-o-mètre : au-delà de NEGLECT_LIMIT heures de tristesse, l'animal tombe malade.
export const NEGLECT_LIMIT = 18;

/** La santé ne descend pas sous ces planchers : trop gros ou trop maigre, malade, très triste. */
export const DEFAULT_HEALTH_FLOORS = Object.freeze({ weight: 40, sick: 15, sad: 30 });
