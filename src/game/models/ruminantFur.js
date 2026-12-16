// Laine des moutons (sheepReal.js) et poil des chèvres (goatReal.js) en couches (furShells.js, comme les chats, les
// chiens et les lapins).
//
// Mouton : sur la toison seulement (ni la face, ni le bas des pattes, ni les onglons), des fibres groupées en mèches
// frisées qui ne retombent presque pas : la silhouette n'est plus un bord lisse de pâte, elle s'effrange en laine ; la
// toison tondue (cible « shorn », sState.x) n'en garde qu'un duvet. Laine longue (islandais) : plus longue, elle pend.
// Chèvre : poil ras et lustré sur le corps (deux couches, un velours), long et tombant des races à poil long
// (poitevine, col noir), barbe plus fournie ; rien sur la tête, les cornes, la mamelle ni le bas des pattes.
// Vache et taureau : poil court et serré (un velours sur le corps, plus court sur la tête et le bas des membres,
// plus doux et plus long chez le veau, plus fourni sur la Highland sous ses mèches) ; rien sur le mufle, les cornes,
// les onglons ni la mamelle.

import { buildFurShells } from './furShells.js';

/** Laine du mouton en couches d'après son gabarit (sheepLook.js sheepBuild). Pure (testée en node). */
export function sheepFurPlan(B) {
  const long = B.long ?? 0;
  const young = B.stage === 'baby' || B.lamb;
  const wool = (young ? 0.005 : 0.0075) + long * 0.012;
  return {
    n: long > 0 ? 3 : 2,
    len: [wool, 0, 0, 0],
    cell: young ? 340 : 260,
    bend: [0, 0, 0, long > 0 ? 0.55 : 0.12],
    style: [0.12, 0.04, 2.2],
  };
}

/** Poil de la chèvre en couches d'après son gabarit (goatLook.js). Pure (testée en node). */
export function goatFurPlan(B) {
  const long = B.long ?? 0;
  if (long > 0) return { n: 3, len: [0.006 + long * 0.008, 0.012, 0, 0], cell: 430, bend: [0, -0.4, -0.5, 0.6], style: [0.14, 0.05, 0] };
  return { n: 2, len: [0.0048, 0.008, 0, 0], cell: 640, bend: [0, -0.4, -1.0, 0.05], style: [0.12, 0.08, 0] };
}

/** Poil de la vache ou du taureau en couches d'après son gabarit (cowLook.js cowBuild). Pure (testée en node). */
export function cowFurPlan(B) {
  const calf = B.calf ? 1 : B.stage === 'young' ? 0.45 : 0;
  const hair = B.hair ?? 0;
  return {
    n: hair > 0 ? 3 : 2,
    len: [0.006 + calf * 0.004 + hair * 0.012, 0, 0, 0],
    cell: 820 - calf * 180,
    bend: [0, -0.35, -0.9, hair > 0 ? 0.5 : 0.1],
    style: [0.1, 0.06, 0],
  };
}

// Corps et tête (moins), bas des membres (moins) ; ni mufle (en avant des yeux), ni cornes, ni mamelle, ni onglons.
const COW_LEN_V = /* glsl */ `
  float shHead = smoothstep(0.3, 0.7, cowMask.y);
  float shMuzzle = shHead * smoothstep(cHead.x + 0.02, cHead.x + 0.12, position.z);
  float shBody = (1.0 - cowMask.w) * (1.0 - smoothstep(0.2, 0.5, cowPart.x)) * (1.0 - smoothstep(0.2, 0.5, cowPart.y))
    * (1.0 - shMuzzle) * (1.0 - 0.45 * shHead) * (1.0 - 0.4 * cowMask.z);
  len = cShellLen.x * shBody * cShellCut;`;

// Toison (sheepMask.x), ni la tête (y), ni le bas des membres (z), ni les onglons (w) ; tondue : un duvet.
const SHEEP_LEN_V = /* glsl */ `
  float shWool = smoothstep(0.35, 0.8, sheepMask.x) * (1.0 - sheepMask.y) * (1.0 - sheepMask.z) * (1.0 - sheepMask.w);
  len = cShellLen.x * shWool * (1.0 - 0.8 * clamp(sState.x, 0.0, 1.0)) * cShellCut;`;

// Corps (ni la tête, ni le bas des membres, ni les onglons, ni les cornes, ni la mamelle) ; barbe (goatPart.z).
const GOAT_LEN_V = /* glsl */ `
  float shBody = (1.0 - goatMask.y) * (1.0 - goatMask.z) * (1.0 - goatMask.w) * (1.0 - goatPart.x) * (1.0 - goatPart.y);
  len = (cShellLen.x * shBody + cShellLen.y * goatPart.z) * cShellCut;`;

/** Couches de laine d'un mouton (furShells.js buildFurShells ; options : voir makeDogShells). */
export function makeSheepShells(o) {
  return buildFurShells({ ...o, len: SHEEP_LEN_V, pos: 'vSRest', key: 'sheep-shell-v1', keepNormalMap: true });
}

/** Couches de poil d'une vache ou d'un taureau (furShells.js buildFurShells ; options : voir makeDogShells). */
export function makeCowShells(o) {
  return buildFurShells({ ...o, len: COW_LEN_V, pos: 'vCRest', key: 'cow-shell-v1', head: 'uniform vec4 cHead;', keepAoMap: true });
}

/** Couches de poil d'une chèvre (furShells.js buildFurShells ; options : voir makeDogShells). */
export function makeGoatShells(o) {
  return buildFurShells({ ...o, len: GOAT_LEN_V, pos: 'vGRest', key: 'goat-shell-v1' });
}
