// Les plaines : une zone qu'un lieu aplanit (les rizières du Japon), avec un raccord doux tout autour.

/** Part d'aplanissement du terrain en (x, z), de 0 à 1. plain : { x, z, hw, hd (demi-côtés, m), soft (largeur du raccord, m) }. */
export function plainShare({ x: cx, z: cz, hw, hd, soft }, x, z) {
  const off = Math.hypot(Math.max(0, Math.abs(x - cx) - hw), Math.max(0, Math.abs(z - cz) - hd));
  const t = Math.max(0, 1 - off / soft);
  return t * t * (3 - 2 * t);
}
