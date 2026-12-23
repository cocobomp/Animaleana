// Petits outils des fiches de races ajoutées (moreDogs.js, moreCats.js, moreHorses.js, moreRabbits.js).

/** Une robe : son nom, sa couleur, la seconde couleur et ses détails (yeux, crins, motif…). */
export const robe = (fr, en, coat, secondary, extra = {}) => ({ name: { fr, en }, coat, secondary, ...extra });

/** Pays d'origine de plusieurs races, lus sur leur carte à l'animalerie. */
export const ENGLAND = { flag: '🇬🇧', fr: 'Angleterre', en: 'England' };
export const GERMANY = { flag: '🇩🇪', fr: 'Allemagne', en: 'Germany' };
export const CHINA = { flag: '🇨🇳', fr: 'Chine', en: 'China' };
