// Pieds des chiens réalistes.
// Petits chiens (modèle du jack russell) : doigts et griffes peints. Son maillage a des pieds lisses en chaussettes ; le
// shader de la robe (dogCoat.js, cmpToes) y ombre les sillons entre les quatre doigts et peint une griffe sombre au bout
// de chacun, d'après la place des pieds au repos mesurée ici une fois par modèle.
// Moyens et grands (modèle du shiba) : griffes modelées, ramenées à leur taille après la déformation de la race.
import * as THREE from 'three';

/** Pieds : sommets à moins de cette hauteur (m) et de cette distance de l'os des doigts (m, de côté et en long). */
const FOOT_Y = 0.04;
const FOOT_DX = 0.05;
const FOOT_DZ = 0.06;
const TOE_BONES = ['toesL', 'toesR', 'htoesL', 'htoesR'];

/**
 * Repères des quatre pieds au repos (centre de côté, os des doigts en long, demi-largeur, avancée du bout du pied
 * devant l'os) : Vector4 × 4, ou null si le modèle n'a pas ses os de doigts.
 */
export function measureFeet(heads, index, pos) {
  const feet = [];
  for (const nm of TOE_BONES) {
    const t = heads[index.get(nm)];
    if (!t) return null;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3];
      const z = pos[i * 3 + 2];
      if (pos[i * 3 + 1] > FOOT_Y || Math.abs(x - t.x) > FOOT_DX || Math.abs(z - t.z) > FOOT_DZ) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
    if (!(x1 > x0)) return null;
    feet.push(new THREE.Vector4((x0 + x1) / 2, t.z, (x1 - x0) / 2, z1 - t.z));
  }
  return feet;
}

/** Griffes modelées, ergots compris : petits morceaux du maillage à part, tout entiers sous cette hauteur (m). */
const CLAW_Y = 0.15;
/** Taille des griffes : un peu moins que celles du modèle, déjà longues — une patte épaissie les étirait en serres. */
const CLAW_SIZE = 0.8;
/** Racine d'une griffe, prise dans le doigt : part arrière de sa longueur. */
const CLAW_ROOT = 0.3;

/** Morceaux du maillage (listes de sommets) : ceux qu'un triangle ou une couture (weld) relie vont ensemble. */
function meshPieces({ index, count, weld }) {
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const top = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const firstOf = new Map();
  for (let i = 0; i < count; i++) {
    if (firstOf.has(weld[i])) parent[top(i)] = top(firstOf.get(weld[i]));
    else firstOf.set(weld[i], i);
  }
  for (let t = 0; t < index.length; t++) if (t % 3) parent[top(index[t])] = top(index[t - 1]);
  const pieces = new Map();
  for (let i = 0; i < count; i++) {
    const k = top(i);
    if (!pieces.has(k)) pieces.set(k, []);
    pieces.get(k).push(i);
  }
  return [...pieces.values()];
}

/** Longueur d'un morceau (diagonale de sa boîte). */
function extent(P, list) {
  let sum = 0;
  for (let c = 0; c < 3; c++) {
    const at = list.map((i) => P[i * 3 + c]);
    sum += (Math.max(...at) - Math.min(...at)) ** 2;
  }
  return Math.sqrt(sum);
}

/** Griffes du maillage au repos (peau coat) : leurs sommets, ceux de leur racine et leur longueur. */
export function findClaws(coat) {
  const { pos } = coat;
  return meshPieces(coat).filter((list) => list.every((i) => pos[i * 3 + 1] < CLAW_Y)).map((all) => {
    const along = all.map((i) => pos[i * 3 + 2]);
    const [back, front] = [Math.min(...along), Math.max(...along)];
    return { all, root: all.filter((i) => pos[i * 3 + 2] <= back + CLAW_ROOT * (front - back)), size: extent(pos, all) };
  });
}

/** Ramène les griffes à leur taille autour de leur racine, dans la peau P déformée pour la race. */
export function trimClaws(P, claws) {
  for (const { all, root, size } of claws) {
    const gain = (CLAW_SIZE * size) / extent(P, all);
    for (let c = 0; c < 3; c++) {
      const from = root.reduce((sum, i) => sum + P[i * 3 + c], 0) / root.length;
      for (const i of all) P[i * 3 + c] = from + (P[i * 3 + c] - from) * gain;
    }
  }
}
