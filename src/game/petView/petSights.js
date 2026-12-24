// D'où regarder chaque partie de l'animal quand on vient d'y changer quelque chose. yaw : 0 de face, positif du côté gauche
// de l'animal (le droit est en miroir) ; pitch : la hauteur du regard ; zoom : 1, tout l'animal (petOrbit.js).

const SIGHTS = {
  ear: [0.7, 0.28, 2], eye: [0.62, 0.12, 2.1], cheek: [0.95, 0.1, 1.9], forehead: [0.25, 0.38, 2], blaze: [0.2, 0.2, 2],
  muzzle: [0.35, 0.1, 2.1], chin: [0.4, -0.05, 2], head: [0.65, 0.18, 1.8], neck: [1.1, 0.2, 1.5], chest: [0.35, 0.06, 1.5],
  back: [1.35, 0.75, 1.3], belly: [1.45, -0.08, 1.35], rump: [2.2, 0.35, 1.4], shoulder: [1.1, 0.18, 1.3], side: [1.5, 0.18, 1.25],
  thigh: [1.95, 0.18, 1.45], foreleg: [0.95, 0.08, 1.4], hindleg: [1.95, 0.08, 1.5], forepaw: [0.8, 0.12, 1.8],
  hindpaw: [1.9, 0.12, 1.8], tail: [2.2, 0.2, 1.4], tailTip: [2.2, 0.2, 1.7],
};
/** Rien de précis à montrer (sa couleur, son âge) : tout l'animal, d'où on est. */
const WHOLE = { yaw: null, pitch: undefined, zoom: 1 };

/** side : le côté de la marque ('both' : celui qu'on voit déjà, seenSide). */
export function sightOf({ zone, side }, seenSide) {
  const sight = SIGHTS[zone];
  if (!sight) return WHOLE;
  const [yaw, pitch, zoom] = sight;
  const from = side === 'left' || side === 'right' ? side : seenSide;
  return { yaw: from === 'right' ? -yaw : yaw, pitch, zoom };
}

/** De quel côté le voir en ouvrant : celui où il a le plus de taches (sa photo l'a montré de là). */
export function restSide(marks = []) {
  const count = (side) => marks.filter((mark) => mark.side === side).length;
  return count('right') > count('left') ? 'right' : 'left';
}
