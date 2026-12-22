// Poil ras du cheval en couches (furShells.js) : dans les gros plans des soins seulement. Quelques millimètres de brins
// couchés dans le sens du poil : la silhouette n'est plus un bord net de plastique, et la robe accroche la lumière de
// près. Plus long l'hiver (gfx.winterCoat) et chez les poneys et chevaux de trait ; ras sur la tête et le bas des membres.

import { buildFurShells } from './furShells.js';

/** Longueur du poil (m) l'été, ajoutée l'hiver, et couches en gros plan (qualité haute, avant FUR_CLOSE_EXTRA). */
export const HORSE_FUR = { summer: 0.0032, winter: 0.0045, layers: 3 };

/** Poil d'un cheval d'après son gabarit et la saison (winter : 0 à 1). Pure (testée en node). */
export function horseFurPlan(build, winter = 0) {
  // (races rustiques et poulains : poil plus long, surtout l'hiver)
  const shaggy = Math.min(1, (build.feathers ?? 0) * 0.6 + (build.foal ? 0.7 : 0) + Math.max(0, (build.mane ?? 1) - 1.1));
  return {
    n: HORSE_FUR.layers,
    len: [HORSE_FUR.summer * (1 + 0.4 * shaggy) + HORSE_FUR.winter * winter * (0.8 + 0.7 * shaggy), 0, 0, 0],
    cell: 620 - 120 * winter,
    // (sens du poil au repos : vers l'arrière et le bas)
    bend: [0, -0.7, -1.5, 0],
    style: [0.16, 0.06, 0],
  };
}

// Tête et bas des membres : poil plus ras ; sabots et bout du nez : aucun.
const HORSE_LEN_V = /* glsl */ `
  len = cShellLen.x * cShellCut * (1.0 - 0.6 * hHead);
  float shLeg = step(1.5, hPart) * step(hPart, 6.5);
  len *= mix(1.0, 0.35 + 0.65 * smoothstep(0.25, 0.8, hHL.w), shLeg);
  len *= 1.0 - step(0.5, hHead) * smoothstep(0.78, 0.9, hHL.z);
  len *= 1.0 - step(5.5, hPart) * step(hPart, 8.5);`;

// Peau nue (paupières, naseaux, corne) : pas de poil.
const HORSE_KEEP_F = 'shCov *= 1.0 - smoothstep(0.2, 0.6, max(hBare, max(hLid, hHoofV)));';

/** Couches de poil d'un cheval : voir buildFurShells (geo, coatMat, uniforms, plan, make, parent, hb). */
export function makeHorseShells(o) {
  return buildFurShells({ ...o, len: HORSE_LEN_V, keep: HORSE_KEEP_F, pos: 'vHPos', key: `horse-shell-${o.coatMat.customProgramCacheKey()}` });
}
