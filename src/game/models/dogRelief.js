// Relief du poil des chiens réalistes : les mèches peintes dans la texture de chaque modèle, tirées une fois hors
// ligne (tools/chien/relief.mjs → public/textures/dog_<modèle>_relief.webp), servent de relief et de rugosité au
// shader de la robe (dogCoat.js, RELIEF_F) : le poil recoloré garde le volume de ses mèches au lieu d'une peau lisse.
import { loadTexture } from '../textureAssets.js';

/** Hauteur des mèches (m pour une hauteur de carte de 1) : poil ras, poil moyen, poil long (fur ≥ 0,02). */
// (bien moins qu'avant — 5, 8 et 12 mm — : de près, la robe se lisait en peau d'orange, une peluche ; ce sont les
// traînées de poils du shader, dogCoat.js, et les couches de brins qui font la matière)
const STRAND_SHORT = 0.0012;
const STRAND_MID = 0.0022;
const STRAND_LONG = 0.004;
/** Ombre des creux entre les mèches (0 → 1) et écart de rugosité entre le dessus et le creux des mèches. */
const CAVITY = 0.16;
const ROUGH_SPREAD = 0.3;
/** Relief de la face (poil court et serré) rapporté à celui du corps. */
const FACE = 0.55;
/** Relief du modèle du jack russell : sa texture peint aussi des bosses d'ombre (poil froissé, papier chiffonné
 * en relief) ; ses mèches comptent beaucoup moins, et leurs creux à peine. */
const JACK = 0.08;
const JACK_CAVITY = 0.25;
/** Chiot : poil doux et clair, à peine de relief et presque pas d'ombre entre les mèches (la robe reste lumineuse). */
const PUPPY = 0.55;
const PUPPY_CAVITY = 0.3;
/** Poil ras (labrador, dalmatien, boxer…) sur le modèle du shiba : les mèches de spitz peintes dans sa texture
 * bosselaient la robe comme une couette ondulée ; un poil ras et lisse n'en garde qu'un soupçon, et presque pas de
 * creux. */
const SHORT_SMOOTH = 0.3;
const SHORT_CAVITY = 0.4;
/** Poil frisé ou bouclé : son propre relief domine, celui des mèches peintes est réduit. */
const CURLY = 0.45;

/** Charge la carte de relief d'un modèle (une fois) et la donne aux chiens de ce modèle (uniforme commun). */
export function loadDogRelief(landUniforms, kind) {
  return loadTexture(`dog_${kind}_relief.webp`).then((tex) => {
    if (!tex) return;
    // (copie : les textures des GLB ne sont pas retournées, celles du TextureLoader le sont)
    const t = tex.clone();
    t.flipY = false;
    t.needsUpdate = true;
    landUniforms.cRelief.value = t;
  });
}

/** Réglages du relief d'une race (gabarit dogBuild) : [hauteur, creux, rugosité, face] pour cReliefK. */
export function reliefParams(B) {
  const fur = B.fur ?? 0;
  let h = STRAND_MID;
  if (fur < 0) h = STRAND_SHORT;
  else if (fur >= 0.02) h = STRAND_LONG;
  if (B.curly || B.ringlets) h *= CURLY;
  let cavity = CAVITY;
  if (fur < 0 && B.model !== 'jack') {
    h *= SHORT_SMOOTH;
    cavity *= SHORT_CAVITY;
  }
  if (B.model === 'jack') {
    h *= JACK;
    cavity *= JACK_CAVITY;
  }
  if (B.puppy) {
    h *= PUPPY;
    cavity *= PUPPY_CAVITY;
  }
  return [h, cavity, ROUGH_SPREAD, FACE];
}
