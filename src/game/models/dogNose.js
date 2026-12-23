// Truffe des chiens réalistes, peinte par le shader de la robe (dogCoat.js, cNose) au lieu de celle de la texture du
// modèle : une tache sombre floue, sans narines, cernée de poil clair sur les robes sombres. Ici : sa place (repère de
// repos du modèle), sa taille et sa couleur — noire, ou brune (« foie ») sur les robes chocolat, rousses et feu.
import * as THREE from 'three';

/** Truffe noire et brune (sRGB). */
const NOSE_BLACK = 0x262120;
const NOSE_LIVER = 0x3a2219;
/** Truffe brune du lagotto (robes orange : plus claire). */
const NOSE_LAGOTTO = 0x2b1b15;
const NOSE_LAGOTTO_ORANGE = 0x523020;
/** Rayon de la truffe peinte, rapporté à celui de la sphère gardée de la texture. */
const RADIUS = 0.74;
/** Museau court (carlin, bouledogue) : la truffe rétrécit jusqu'à cette part de sa taille (le museau tassé la
 * gonflait sur les lèvres) ; chiot : truffe un peu plus petite (la tête grossie la grossissait aussi). */
const SHORT_SNOUT = 0.72;
const PUPPY = 0.84;
/** Chiot : truffe bien sombre (tirée vers le noir de cette part, même sur une robe chocolat), comme une truffe neuve. */
const PUPPY_DARK = 0.6;
/** Avancée du centre (rapportée au rayon de la sphère de la texture). */
const FORWARD = 0.08;

const isOrange = (hsl) => hsl.s > 0.45 && hsl.l > 0.45 && hsl.l < 0.8 && hsl.h < 0.12;
// (chocolat, foie, roux foncé : teinte chaude, sombre et saturée)
const isLiver = (hsl) => hsl.h < 0.1 && hsl.s > 0.3 && hsl.l < 0.32;

/** Couleur de la truffe selon la robe (couleur sRGB du pelage) et la race. */
export function noseColor(coat, ringlets) {
  const hsl = new THREE.Color(coat ?? 0xffffff).getHSL({}, THREE.SRGBColorSpace);
  if (ringlets) return isOrange(hsl) ? NOSE_LAGOTTO_ORANGE : NOSE_LAGOTTO;
  return isLiver(hsl) ? NOSE_LIVER : NOSE_BLACK;
}

/**
 * Peint la truffe : sphere est la sphère gardée de la texture ({ s : centre et rayon, l : seuil de luminance }), mise
 * à zéro (la texture n'y est plus gardée) ; opts : { keepNose (réglage du modèle : [rayon, seuil]), ringlets, coat,
 * snout (longueur du museau de la race), puppy, shaped (tête remodelée, dogForme.js : la truffe y a déjà sa taille) }.
 */
export function paintNose(uniforms, sphere, { keepNose, ringlets, coat, snout = 1, puppy = false, shaped = false }) {
  const s0 = sphere.s;
  let r = s0.w * RADIUS;
  if (snout < 1) r *= SHORT_SNOUT + (1 - SHORT_SNOUT) * Math.max(0, (snout - 0.25) / 0.75);
  if (puppy && !shaped) r *= PUPPY;
  uniforms.cNose.value.set(s0.x, s0.y, s0.z + keepNose[0] * FORWARD, r);
  uniforms.cNoseC.value.setHex(noseColor(coat, ringlets));
  if (puppy) uniforms.cNoseC.value.lerp(new THREE.Color(NOSE_BLACK), PUPPY_DARK);
  sphere.l = 0;
}
