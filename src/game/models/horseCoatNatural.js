// Robes plus naturelles du cheval : couleurs moins orangées, zones plus sombres ou plus claires comme sur un vrai cheval
// (dessus charbonné, fanons et coudes plus clairs, bout du nez foncé, membres noirs bien nets), un peu différentes d'un
// cheval à l'autre. Branché dans le shader de la robe (horseCoat.js). La robe enregistrée (look.coat) ne change pas.

import * as THREE from 'three';

/**
 * Robes rousses et dorées (teinte de 8 à 48°, saturées) : saturation et clarté × ces nombres à pleine force. (Réglées sous
 * la lumière étalonnée du soleil d'hiver : à 0,82 et 0,92, un bai y paraissait orange clair.)
 */
export const NATURAL = { sat: 0.76, light: 0.84, hue: 0.008, vary: 0.07 };
/** Robes jaunes (isabelle, palomino, doré) : moins saturées, et plus chaudes (tour de teinte) — l'herbe et le ciel les tiraient vers le kaki. */
const YELLOW = { sat: 0.8, hue: -0.016 };

const ramp = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
/** Nombre de 0 à 1 propre à ce cheval et à ce réglage. */
const own = (seed, k) => {
  const x = Math.sin((seed % 997) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Couleur de fond naturelle (linéaire) d'une robe, d'après sa couleur nominale (linéaire). */
export function naturalCoat(base, seed = 1) {
  const c = base.clone();
  const hsl = c.getHSL({}, THREE.SRGBColorSpace);
  const hue = hsl.h * 360;
  const red = ramp(4, 12, hue) * ramp(54, 44, hue) * ramp(0.2, 0.42, hsl.s) * ramp(0.84, 0.74, hsl.l);
  if (red <= 0) return c;
  // (palomino et isabelle, déjà clairs : la clarté reste, seule la saturation baisse)
  const dark = NATURAL.light + (1 - NATURAL.light) * ramp(0.45, 0.62, hsl.l);
  const yellow = ramp(26, 38, hue);
  const vary = 1 + (own(seed, 1) - 0.5) * 2 * NATURAL.vary;
  return c.setHSL(
    hsl.h + (NATURAL.hue * (own(seed, 2) - 0.2) + YELLOW.hue * yellow) * red,
    hsl.s * (1 + (NATURAL.sat * (1 + (YELLOW.sat - 1) * yellow) - 1) * red),
    Math.min(0.9, hsl.l * (1 + (dark * vary - 1) * red)),
    THREE.SRGBColorSpace,
  );
}

/**
 * Nuances de ce cheval (vec4) : charbonné du dessus, clair des dessous (pangaré léger), bout du nez foncé, netteté des
 * membres noirs. traits : horseCoatTraits ; luminance : celle de la robe (0 à 1).
 */
export function naturalShades(traits, luminance, seed = 1) {
  const plain = traits.grey > 0 || traits.leopard > 0 || traits.pinto > 0 ? 0 : 1;
  const visible = plain * ramp(0.06, 0.16, luminance);
  return new THREE.Vector4(
    visible * (0.45 + 0.4 * own(seed, 3)),
    visible * (0.4 + 0.4 * own(seed, 4)),
    (traits.leopard > 0 ? 0 : traits.grey > 0 ? 0.35 : 0.75) * (traits.mealy > 0 ? 0.4 : 1),
    traits.points ? 1 : 0,
  );
}

/** Après les robes unies et dorées, avant les motifs : dessus charbonné, dessous des plis plus clairs. */
export const NATURAL_BODY = /* glsl */ `
  {
    float nz = hFbm(P * vec3(2.6, 3.4, 1.9) + hSeed * 2.3) - 0.5;
    float topN = bodyL * smoothstep(0.25, 0.95, up + nz * 0.7);
    c *= mix(vec3(1.0), vec3(0.6, 0.56, 0.55), topN * hNatS.x);
    // (passage de sangle, grasset, gorge : poil plus fin et plus clair)
    float soft = bodyL * smoothstep(0.25, -0.5, up + nz * 0.5) * (1.0 - smoothstep(1.25, 1.55, h));
    c = mix(c, c * 1.4 + vec3(0.03, 0.02, 0.008), soft * hNatS.y);
    // (chanfrein et pourtour des yeux un peu plus sombres que les joues)
    c *= 1.0 - 0.16 * headW * smoothstep(0.1, 0.2, hl.y) * (0.7 + nz) * hNatS.x;
  }`;

/** Après les marques en tête : bout du nez foncé, peau fine et poil ras, sauf sous une marque blanche. */
export const NATURAL_MUZZLE = /* glsl */ `
  {
    float mz = isHead * smoothstep(0.76, 0.95, hl.z + (hFbm(P * 16.0) - 0.5) * 0.07 - hl.y * 0.25);
    // (velours gris-brun, teinté de la robe : pas un bout de nez noir verni)
    // (robe presque noire : il reste noir)
    float grey = min(1.0, 0.2 + 8.0 * dot(hNatCoat, vec3(0.2126, 0.7152, 0.0722)));
    c = mix(c, hSkin * 0.8 + c * 0.12 + vec3(0.075, 0.067, 0.064) * grey, mz * hNatS.z * (1.0 - clamp(face, 0.0, 1.0)));
  }`;
