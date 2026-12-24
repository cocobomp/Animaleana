// 🌳 L'arbre qui passe entre la caméra et le personnage, ou qui a la caméra dans ses branches, s'efface en un quart de
// seconde, par la trame de ses fondus (treeFade.js) : il n'en reste rien (un point sur cinq faisait un voile sur tout
// l'écran). Ni matière ni dessin en plus, et son ombre au sol reste entière (treeShade.js ne connaît pas cette trame).

import { fadeCode } from './treeFade.js';

const FADE_MS = 250;
// La silhouette : une demi-largeur par tranche de SLICE m de haut, sans les quelques feuilles qui dépassent (part gardée).
const SLICE = 0.5;
const WIDTH_AT = 0.75;
// Points regardés de la caméra au personnage, jusqu'à cette part du chemin (un arbre à côté d'elle ne la cache pas).
const LOOKS = 9;
const UP_TO = 0.92;
// (m) Place libre autour du regard : large à l'objectif (de tout près, un fût remplit l'écran), et celle du sujet au bout ;
// un arbre effacé le reste un peu plus loin (sinon il clignoterait à la limite).
const ROOM = { lens: 0.55, stay: 0.3 };

/** La silhouette d'un arbre de taille 1 : ses demi-largeurs (m), du pied à la cime. */
export function outlineOf({ attributes: { position: p } }) {
  const slices = [];
  for (let i = 0; i < p.count; i++) (slices[Math.max(0, Math.floor(p.getY(i) / SLICE))] ??= []).push(Math.hypot(p.getX(i), p.getZ(i)));
  let last = 0;
  return Array.from(slices, (radii) => {
    if (radii) last = radii.sort((a, b) => a - b)[Math.floor(radii.length * WIDTH_AT)];
    return last; // (entre deux anneaux du fût : la largeur d'en dessous)
  });
}

/** Le point à la part k du regard touche-t-il l'arbre t, à room m près ? */
function touches(t, { eye, at }, k, room) {
  const width = t.outline[Math.floor((eye.y + (at.y - eye.y) * k - t.y) / t.high / SLICE)];
  return width !== undefined && Math.hypot(eye.x + (at.x - eye.x) * k - t.x, eye.z + (at.z - eye.z) * k - t.z) < width * t.wide + room;
}

/** L'arbre t gêne-t-il ce regard ({ eye, at, wide : la place du sujet, en m }) ? */
export function isInTheWay(t, look) {
  const { eye, at, wide } = look;
  const [dx, dz] = [at.x - eye.x, at.z - eye.z];
  const stay = t.veil > 0 ? ROOM.stay : 0;
  const isHit = (k) => touches(t, look, k, ROOM.lens + (wide - ROOM.lens) * k + stay);
  const nearest = ((t.x - eye.x) * dx + (t.z - eye.z) * dz) / Math.max(1e-6, dx * dx + dz * dz);
  if (isHit(Math.max(0, Math.min(UP_TO, nearest)))) return true;
  for (let i = 0; i < LOOKS; i++) if (isHit((i / (LOOKS - 1)) * UP_TO)) return true;
  return false;
}

/** Avance l'effacement (veil : 0 entier, 1 effacé) d'un arbre de ms millisecondes ; rend vrai tant qu'il change. */
export function veilTree(t, isHiding, ms) {
  const goal = isHiding ? 1 : 0;
  if (t.veil === goal) return false;
  const step = ms / FADE_MS;
  t.veil = isHiding ? Math.min(goal, t.veil + step) : Math.max(goal, t.veil - step);
  return true;
}

/** Le code du fondu (treeFade.js) d'un arbre : sa forme qui arrive ou s'en va, et son effacement. */
export function codeOf(t, isLeaving) {
  if (!t.veil || isLeaving) return fadeCode(t.part, isLeaving);
  return fadeCode(Math.min(t.part, 1 - t.veil));
}
