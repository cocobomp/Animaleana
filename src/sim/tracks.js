// Les traces au sol (logique pure, tests/tracks.test.js) : où un pas laisse une marque, de quelle force, et combien on en
// garde. Neige fraîche et sable les gardent bien, la terre un peu, l'herbe pas. Dessin : src/game/groundTracks.js.

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const TRACK_KIND = { hoof: 0, shoe: 1, paw: 2, cloven: 3 };
/** Traces gardées à la fois (les plus vieilles sont remplacées) et durée de vie (s) ; elles s'effacent sur la fin. */
export const TRACKS = { low: 260, high: 520, life: { snow: 110, sand: 70, dirt: 30 }, min: 0.12 };
/** Taille d'une trace (m, longueur du carré dessiné) pour un animal de taille 1. */
export const TRACK_SIZE = { hoof: 0.23, shoe: 0.36, paw: 0.12, cloven: 0.2 };

/** (part de sa vie) à partir de là, une trace s'efface. */
export const FADES_FROM = 0.55;

const TROD = 0.5; // (ce que la terre battue retire à la neige, comme le sol dessiné : terrainMaterial.js, trod)
const SAME_PLACE = { shoe: 0.15, hoof: 0.11 }; // (m, taille 1) deux traces si proches se recouvrent
const ON_THE_SPOT = 0.6; // (m/s) plus lent que ça, on piétine ou on se tourne presque sur place
const KEPT = { still: 1, moving: 3 }; // (traces au même endroit)

/**
 * Le sol est assez marqué ici : une trace de plus y creuserait un rond noir (tu pivotes au milieu du cercle,
 * src/game/Groundwork.js, ou il tourne sur un sabot). countNear(r) : les traces pareilles à moins de r mètres.
 */
export function isMarked(kind, { size = 1, speed = 0 }, countNear) {
  return countNear(SAME_PLACE[kind] * size) >= (speed < ON_THE_SPOT ? KEPT.still : KEPT.moving);
}

/**
 * L'épaisseur de neige à cette place (0 à 1), d'après la même règle que le sol (groundSnow.js, SNOW_FIELD) sans son détail
 * fin : cover, la neige qui tient partout ; more, ce que la place y change (snowPlace) ; packed, la part de terre battue
 * (0 à 1), où la neige est foulée puis dégagée.
 */
export const snowDepth = (cover, more, packed = 0) => clamp01((cover * 1.6 - 0.86 + more - packed * TROD) * 2.2 + 0.35);

/** Ce que garde le sol : { surface, strength } ; surface nulle quand un pas n'y laisse rien. */
export function printOn({ snow, isSand, dirt }, out = {}) {
  out.surface = null;
  out.strength = 0;
  if (isSand && snow > 0.25) {
    // (neige mince sur le sable de la carrière : le pas la perce, on voit le sable sombre)
    out.surface = 'sand';
    out.strength = 0.5 + 0.35 * snow;
  } else if (snow > 0.25) {
    out.surface = 'snow';
    out.strength = 0.55 + 0.45 * snow;
  } else if (isSand) {
    out.surface = 'sand';
    out.strength = 0.5;
  } else if (dirt > 0.5) {
    out.surface = 'dirt';
    out.strength = 0.3 * dirt;
  }
  return out;
}

const KICK = { snow: 1, sand: 0.8, dirt: 0.5 };
/** Neige ou poussière soulevée par un pas : nombre de petits nuages (0 au pas ; speed : m/s, taille 1). */
export function kickUp(kind, surface, speed) {
  if (kind === 'paw' || !KICK[surface]) return 0;
  const from = kind === 'shoe' ? 3.6 : 2.2;
  return Math.round(KICK[surface] * clamp01((speed - from) / 3) * 1.6);
}
