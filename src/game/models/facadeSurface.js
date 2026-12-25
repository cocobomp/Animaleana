// La surface des façades (facadeShader.js) : le relief des planches, des pierres, des tuiles et des pavés, leur brillance, qui
// change de l'une à l'autre, et l'eau de pluie, qui fonce les toits et suit les coulures des murs. Tout suit gfx.fine
// (fineEffects.js) : à 0, rien n'est lu ni calculé. Le relief s'efface avec la distance, où il scintillerait.

import { gfx } from '../gfx.js';

// (m) : le relief est entier jusque-là, puis s'efface. L'ordinateur, plus net, le garde plus loin.
const REACH = { low: [12, 32], high: [35, 70] };
// Couche de neige (0 à 1) qui comble tout le relief d'un sol ou d'un rebord : sans ça, des pavés enneigés ont l'air d'un
// carrelage. (Un toit garde le sien : sa neige l'efface là où elle tient, snowCap.js.)
const SNOW_FILLS = 0.5;
// Une surface trempée : part de sa couleur qui reste, sa rugosité, et la part que l'eau en prend.
const SOAKED = { color: 0.55, roughness: 0.42, share: 0.85 };
// Un ciel de pluie ne blanchit pas un toit (comme wetGlare.js) : part des reflets gardée, clarté dont ils s'approchent au plus.
const GLARE = { kept: 0.4, brightest: 0.16 };
// Rugosité au moins, à sec. Un toit est mat : ses pièces diffèrent peu (varies), et il perd une part du reflet du soleil
// (sunLost) : au soleil bas, sans cela, il blanchit et l'on n'en voit plus les tuiles.
const LEAST_ROUGH = 0.25;
const ROOF = { varies: 0.16, leastRough: 0.75, sunLost: 0.5 };

const f = (v) => v.toFixed(3);

/** À écrire en tête : les uniformes, et ce que la peinture de la façade laisse à l'éclairage. */
export const surfaceHead = ({ relief, isRoof }) => `
#ifndef FINE_EFFECTS
#define FINE_EFFECTS
uniform float uFine;
#endif
uniform float uRain;${relief ? `
uniform sampler2D tRelief;
uniform float uForce;${isRoof ? '' : '\nuniform float uSnowTop;'}` : ''}
float fNear = 0.0;
float fRough = 0.0;
float fSoak = 0.0;
vec3 fNr = vec3(0.5);`;

/** Un toit : chaque pièce a sa brillance ; le lichen et la mousse sont mats, et la mousse boit l'eau. */
const roofSurface = ({ courses: { rows, cols } }) => `
    float fLine = floor((1.0 - fract(fUv.y)) * ${f(rows)});
    float fPiece = fHash(vec2(floor(fUv.x * ${f(cols)} + mod(fLine, 2.0) * 0.5), fLine + floor(fUv.y) * 37.0) + 3.1);
    fRough = (fPiece - 0.5) * ${f(ROOF.varies)} + fTone * 0.3 + (1.0 - fLum) * 0.15 + 0.25 * fCrust + 0.2 * fMoss;
    fSoak = 1.0 - 0.6 * fMoss;`;

/** Un mur : mat dans ses creux, sa mousse et sa terre ; l'eau suit les coulures, tient au pied et sur les rebords, pas à l'abri. */
const wallSurface = ({ grime, worn, isGrained }) => `
    fRough = fTone * 0.5 + (1.0 - fLum) * 0.3${worn ? ' + 0.3 * fWorn' : ''}${isGrained ? ' + 0.3 * fBare' : ''}${grime > 0 ? ' + 0.25 * fMoss + 0.15 * min(1.0, fMud)' : ''};
    fSoak = ${grime > 0
    ? 'clamp(0.2 + 0.7 * fRun + 0.8 * smoothstep(1.2, 0.1, fUp + fTone * 1.6) + max(0.0, vFacadeN.y), 0.0, 1.0) * mix(1.0, 0.3, vWall.x) * step(-0.5, vFacadeN.y)'
    : '0.85 * smoothstep(-0.1, 0.8, vFacadeN.y + 0.25)'};`;

/** Des pavés, un bois peint : leur brillance est dans l'image du relief (bleu) ; les joints sont trempés, les pierres moins. */
const PACKED = `
    if (fNear > 0.0) fNr = textureGrad(tRelief, fUv, fGx, fGy).rgb;
    fRough = (fNr.b - 0.5) * 0.9 + fTone * 0.25;
    fSoak *= mix(0.85, mix(0.75, 1.0, smoothstep(0.45, 0.8, fNr.b)), fNear);`;

/** À écrire à la fin de la peinture (elle connaît la photo, la mousse et les coulures) : brillance et eau, et la couleur mouillée. */
export const paintSurface = (o) => `
  if (uFine > 0.0) {
    fNear = uFine * smoothstep(${f(REACH[gfx.quality][1])}, ${f(REACH[gfx.quality][0])}, vViewPosition.z);${o.isRoof ? roofSurface(o) : wallSurface(o)}${o.isPacked ? PACKED : ''}
    fRough *= fNear;
    fSoak *= uFine * uRain;
    diffuseColor.rgb *= mix(1.0, ${f(SOAKED.color)}, fSoak);
  }`;

/** Après roughnessmap_fragment. */
export const roughSurface = ({ isRoof }) => `#include <roughnessmap_fragment>
if (uFine > 0.0) roughnessFactor = mix(clamp(roughnessFactor + fRough, ${f(isRoof ? ROOF.leastRough : LEAST_ROUGH)}, 1.0), ${f(SOAKED.roughness)}, fSoak * ${f(SOAKED.share)});`;

/**
 * Où le relief se pose (à la suite). Un toit : avant la neige, dont la couche le recouvre. Le reste : après elle ; elle juge ainsi
 * la pente du mur et non celle de ses planches, dont les biseaux se couvraient de points blancs (snowCap.js).
 */
export const reliefAnchor = ({ isRoof }) => (isRoof ? '#include <normal_fragment_maps>' : '#include <emissivemap_fragment>');

/**
 * Le relief. Le bardage (rotate) garde ses pentes vers le haut et le bas : ses biseaux prennent le ciel et ses fentes restent
 * noires, sur les quatre murs et à l'ombre. Une boiserie, elle, suit le fil de chaque planche.
 */
export const reliefSurface = ({ rotate, isGrained, isPacked, isRoof }) => `
if (fNear > 0.0) {
  vec3 nm = ${isPacked ? 'vec3(fNr.xy * 2.0 - 1.0, 0.0);\n  nm.z = sqrt(max(0.0, 1.0 - dot(nm, nm)))' : 'textureGrad(tRelief, fUv, fGx, fGy).xyz * 2.0 - 1.0'};
  float fHeld = fNear${isRoof ? '' : ` * (1.0 - smoothstep(0.0, ${f(SNOW_FILLS)}, uSnowTop) * step(0.7, vFacadeN.y))`};
  nm.xy *= uForce * fHeld;${isGrained && !rotate ? '\n  if (vWall.z > 0.5) nm.xy = nm.yx;' : ''}
  normal = normalize(normal * mix(1.0, nm.z, fHeld) + (viewMatrix * vec4(fT * nm.x + fB * nm.y, 0.0)).xyz);
}`;

/** Après lights_fragment_end : un toit sec calme le soleil ; l'eau renvoie un ciel gris, jamais un ciel blanc. */
export const calmSurface = ({ isRoof }) => `${isRoof ? `
reflectedLight.directSpecular *= 1.0 - ${f(ROOF.sunLost)} * uFine * (1.0 - fSoak);` : ''}
if (fSoak > 0.0) {
  float fKept = mix(1.0, ${f(GLARE.kept)}, fSoak);
  float fLit = luminance(reflectedLight.indirectSpecular + reflectedLight.directSpecular) * fKept + 1e-4;
  fKept *= mix(1.0, ${f(GLARE.brightest)} * (1.0 - exp(-fLit / ${f(GLARE.brightest)})) / fLit, fSoak);
  reflectedLight.indirectSpecular *= fKept;
  reflectedLight.directSpecular *= fKept;
}`;

/** Les uniformes de la surface. relief : l'image du relief (ou null) ; force : la sienne ; rain ({ value }) : l'eau qu'elle reçoit. */
export const surfaceUniforms = ({ relief, force, rain }) => ({
  uFine: gfx.fine,
  uRain: rain,
  ...(relief ? { tRelief: { value: relief }, uForce: { value: force }, uSnowTop: gfx.snowTop } : {}),
});
