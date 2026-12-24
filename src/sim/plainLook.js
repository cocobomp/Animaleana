// Une robe d'une seule couleur : le dessin de sa race s'en va (taches, rayures, plages blanches), sa forme et son poil restent.

import { mixColors } from './coatColors.js';

/** Dessins faits d'une nuance de la robe (rayures, rosettes) : ils suivent la couleur qu'on lui donne. */
export const TONE_ON_TONE = new Set(['tabby', 'classic', 'ticked', 'rosettes']);

const DARKEST = 0x17110d;
const STRIPE_DEPTH = 0.45;

/** Les rayures d'un poil de cette couleur. */
export const stripesOf = (coat) => mixColors(coat, DARKEST, STRIPE_DEPTH);

export const isPlain = (look) => look.secondary === look.coat || look.pattern === 'solid';

export const plainLook = (look, coat) => ({ ...look, coat, pattern: 'solid', secondary: coat, third: coat, white: undefined });
