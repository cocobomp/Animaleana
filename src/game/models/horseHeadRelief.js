// Reliefs fins de la tête du cheval, au shader : crête faciale, veines sous la peau, rebord souple des naseaux, plis de la
// paupière. Le maillage est trop large pour les porter ; ils accrochent la lumière comme un vrai relief (horseCoat.js).

/** Hauteurs (m) : veine, rebord du naseau, crête sous l'œil, pli au-dessus de la paupière. */
const RISE = { vein: 0.0011, nostril: 0.0021, crest: 0.0018, fold: 0.0005 };
/** Demi-largeur d'une veine, en longueurs de tête. */
const VEIN_WIDTH = 0.0075;
/** Tracé des veines, vu de côté (z vers le nez, y vers le chanfrein) : de la crête faciale à la ganache, et vers le naseau. */
const VEINS = [
  [[0.5, 0.0], [0.56, 0.045], [0.66, 0.075]], [[0.5, 0.0], [0.45, -0.05], [0.4, -0.125]], [[0.56, 0.045], [0.6, 0.0], [0.68, -0.015]],
];
/** Force des veines selon le type de cheval. */
const VEINS_OF = { hotblood: 1, warmblood: 0.7, stock: 0.6, baroque: 0.55, cob: 0.3, draft: 0.3, pony: 0.2, mini: 0.1 };

/** Force des veines (0 à 1) d'un gabarit : aucune sur un poulain. */
export const headVeins = (build) => (build.foal ? 0 : VEINS_OF[build.type] ?? 0.5);

const f = (x) => Number(x).toFixed(4);
const vec = ([z, y]) => `vec2(${f(z)}, ${f(y)})`;
const segments = VEINS.flatMap((line) => line.slice(1).map((to, i) => `d = min(d, hSegment(q, ${vec(line[i])}, ${vec(to)}));`));

/**
 * hHeadRelief(hl, nd, eyeD) : hauteur (m) en un point de la tête. hl : repère de la tête, en longueurs de tête ; nd :
 * distance au naseau (1 : son bord) ; eyeD : distance à l'œil, en rayons du globe.
 */
export const HEAD_RELIEF_GLSL = /* glsl */ `
float hSegment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}
float hHeadRelief(vec3 hl, float nd, float eyeD) {
  vec2 q = hl.zy + (vec2(hNoise(hl * 14.0 + hSeed), hNoise(hl * 14.0 - hSeed)) - 0.5) * 0.03;
  float d = 9.0;
  ${segments.join('\n  ')}
  float side = smoothstep(0.045, 0.08, abs(hl.x));
  float vein = exp(-pow(d / ${f(VEIN_WIDTH)}, 2.0)) * side * hVein;
  float crest = exp(-pow((hl.y + 0.012 - 0.1 * (hl.z - 0.4)) / 0.02, 2.0)) * smoothstep(0.3, 0.38, hl.z) * (1.0 - smoothstep(0.5, 0.58, hl.z)) * side;
  // (l'aile du naseau : épaisse derrière et dessous, fondue vers le chanfrein — un anneau complet faisait un beignet)
  float rim = exp(-pow((nd - 1.35) / 0.34, 2.0)) * smoothstep(0.03, -0.03, hl.y - hNos.y + (hl.z - hNos.z) * 0.6);
  float fold = exp(-pow((eyeD - 1.68) / 0.12, 2.0)) * smoothstep(0.01, 0.05, hl.y - hEye.y) * (0.3 + 0.7 * hVein);
  return ${f(RISE.vein)} * vein + ${f(RISE.crest)} * crest + ${f(RISE.nostril)} * rim - ${f(RISE.fold)} * fold;
}`;

/** Penche la normale selon la pente de hHeadRise à l'écran. */
export const HEAD_BUMP = /* glsl */ `
{
  vec2 hdR = vec2( dFdx( hHeadRise ), dFdy( hHeadRise ) );
  vec3 hRx = dFdx( - vViewPosition );
  vec3 hRy = dFdy( - vViewPosition );
  vec3 hC1 = cross( hRy, normal );
  vec3 hC2 = cross( normal, hRx );
  float hRd = dot( hRx, hC1 ) * faceDirection;
  if ( abs( hRd ) > 1e-14 && abs( hdR.x ) + abs( hdR.y ) > 1e-7 ) {
    normal = normalize( abs( hRd ) * normal - sign( hRd ) * ( hdR.x * hC1 + hdR.y * hC2 ) );
  }
}`;
