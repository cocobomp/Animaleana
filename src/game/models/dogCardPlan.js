// Le poil de chaque race en mèches (dogCards.js) : longueurs, tenue et lustre, d'après son gabarit (dogLook.js dogBuild).
// Longueurs relevées sur des chiens vrais, en mètres pour un chien de taille 1 (les petits sont réduits ensuite).
import * as THREE from 'three';

import { CARD_KIND } from './furSow.js';

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** Poil mi-long à partir de cette longueur (B.fur, m) ; en dessous, un poil ras couché. */
const LONG_FUR = 0.006;
/** Poil ras : B.fur du lévrier au berger, et longueur du poil du corps à ces deux bouts (m). */
const SMOOTH = { from: -0.02, to: 0.006, short: 0.012, long: 0.03 };
/** Petits chiens à poil ras (jack russell, carlin, teckel, bouledogue, chihuahua) : longueur du poil du corps (m). */
const SMALL_SMOOTH = 0.016;
/** Oreilles droites : poil ras, vers la pointe (m) ; semi-tombantes : part des franges d'une oreille qui pend. */
const ERECT_EAR = 0.013;
const SEMI_EAR = 0.6;
/** Mèches semées : le poil ras, plus court, en demande davantage pour couvrir la peau. */
const COUNT = { smooth: 14000, long: 13000 };
/** Lumière des mèches (furCards.js look : grain, clarté au fond, bande de lumière, relief). */
const LOOK = {
  smooth: [0.5, 0.95, 0.7, 0.45, 0.08],
  long: [1, 0.7, 0.5, 0.7],
  silk: [0.85, 0.72, 0.95, 0.5],
  wool: [1, 0.78, 0.15, 0.45, 0.08],
  down: [0.6, 0.8, 0.2, 0.5],
};
/** Oreilles qui pendent : le poil du crâne coule par-dessus leur attache. */
const HANGING = new Set(['floppy', 'long', 'drop', 'button']);
const ERECT = new Set(['pointed', 'bat']);
/** Queues de spitz : tout le pelage se dresse, en boule — un poil plus court et plus serré qu'un poil qui tombe. */
const SPITZ_TAILS = new Set(['curl', 'flat']);
const PLUSH = { body: 0.72, ruff: 0.56, fringe: 0.7, tail: 0.75, lift: 0.5 };
/** Crinière de lion autour de la face (chow-chow, B.mane) : longueur (m). */
const MANE = 0.05;
/** Longueur du duvet d'un chiot rapportée au poil de l'adulte, et sa tenue. */
const DOWN = { len: 0.8, min: 0.015, lift: 0.36, spread: 0.55 };

/** Tenue du poil : 1 dressé (spitz, samoyède, akita, shiba), 0 couché. */
function standing(B) {
  if (B.ears !== 'pointed' && !B.puppy) return 0;
  if (SPITZ_TAILS.has(B.tail)) return 1;
  return B.tail === 'sickle' ? 0.5 : 0;
}

/** Poil ras à court, couché et lustré (labrador, beagle, dalmatien, boxer, carlin…) ; berger et shiba : plus fourni. */
function smoothPlan(B, fur) {
  const span = THREE.MathUtils.clamp((fur - SMOOTH.from) / (SMOOTH.to - SMOOTH.from), 0, 1);
  const body = B.model === 'jack' ? SMALL_SMOOTH : mix(SMOOTH.short, SMOOTH.long, span);
  const feather = Math.max(0, B.feather ?? 0);
  return {
    body, ruff: body * 1.2, tail: body * 1.3, fringe: body * 1.15 + 0.03 * feather, ear: Math.min(0.012, body * 0.7) + 0.02 * feather,
    face: Math.min(body, 0.012), kind: CARD_KIND.short, lift: 0.13, spread: 0.18, wide: 0.52, grain: 0.65, count: COUNT.smooth, look: LOOK.smooth,
  };
}

/** Poil mi-long et long (golden, colley, bouvier bernois, husky, samoyède…). */
function longPlan(B, fur) {
  const long = smooth(fur, 0.006, 0.024);
  const feather = Math.max(0, B.feather ?? 0);
  return {
    body: mix(0.029, 0.056, long),
    ruff: mix(0.04, 0.074, long) * (1 + 0.25 * Math.max(0, B.ruff ?? 0)),
    tail: 0.045 + 0.04 * feather + (B.tail === 'plume' ? 0.022 : 0),
    fringe: 0.034 + 0.042 * feather,
    ear: 0.028 + 0.029 * feather,
    face: 0.016,
    kind: feather > 0.5 || long > 0.5 ? CARD_KIND.long : CARD_KIND.short,
    lift: 0.26, spread: 0.3, earWide: 0.2, count: COUNT.long, look: LOOK.long,
  };
}

/** Yorkshire : un rideau de soie qui tombe droit jusqu'au sol, moustache et barbe comprises. */
const silkPlan = () => ({
  body: 0.095, ruff: 0.09, tail: 0.07, fringe: 0.09, ear: 0.016, face: 0.02, beard: 0.07, kind: CARD_KIND.long,
  lift: 0.14, spread: 0.1, fall: 1, isErect: true, count: COUNT.smooth, look: LOOK.silk,
});

/** Caniche : une laine en fins flocons ; labradoodle, lagotto : des bouclettes en S. En tous sens. */
const woolPlan = (B) => ({
  body: 0.021, ruff: 0.022, tail: 0.022, fringe: 0.021, ear: 0.017, face: 0.014,
  beard: 0.017 + 0.006 * (B.beard ?? 0), pom: 0.022,
  kind: B.pompons ? CARD_KIND.short : CARD_KIND.long, isCurly: true, lift: 0.5, spread: Math.PI,
  wide: B.pompons ? 0.6 : 0.75, least: 0.013, count: COUNT.long, look: LOOK.wool,
});

/** Poil d'une race : longueurs (m), genre, relevé, désordre, nombre de mèches et lumière. */
export function dogCardPlan(B) {
  const fur = B.fur ?? 0;
  if (B.curly || B.ringlets) return woolPlan(B);
  if (B.silky && !B.puppy) return silkPlan();
  const plan = fur < LONG_FUR ? smoothPlan(B, fur) : longPlan(B, fur);
  const stand = standing(B);
  for (const part of ['body', 'ruff', 'fringe', 'tail']) plan[part] *= mix(1, PLUSH[part], stand);
  if (stand === 1) plan.kind = CARD_KIND.short;
  Object.assign(plan, { lift: mix(plan.lift, PLUSH.lift, stand), isHanging: HANGING.has(B.ears), isErect: ERECT.has(B.ears) });
  if (plan.isErect) plan.ear = ERECT_EAR;
  else if (!plan.isHanging) plan.ear *= SEMI_EAR;
  if (B.mane > 0) plan.nape = MANE * B.mane;
  if (!B.puppy) return plan;
  for (const part of ['body', 'ruff', 'tail', 'fringe', 'ear', 'face']) plan[part] = Math.max(DOWN.min * (part === 'face' ? 0.7 : 1), plan[part] * DOWN.len);
  return Object.assign(plan, { lift: DOWN.lift, spread: DOWN.spread, look: LOOK.down });
}
