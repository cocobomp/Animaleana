// Met dans les maillages d'une forme d'arbre (treeMeshes.js) les arbres du moment : ceux que voit la caméra d'abord, seuls
// dessinés à l'écran ; puis les autres arbres proches, pour leur ombre seulement. Rien ne repart vers la carte graphique
// tant que ce sont les mêmes.

import * as THREE from 'three';

import { codeOf } from './treeVeil.js';

const WHITE = new THREE.Color(1, 1, 1);
const isAnywhere = () => true;
// Ce que porte chaque forme (par son premier maillage) : { list, codes, seen }.
const filled = new WeakMap();
// Listes de travail, réutilisées à chaque image : les arbres, et où en est leur fondu.
const list = [];
const hidden = [];
const codes = [];

/** Remplit list : les arbres qui ont cette forme (level) ou la quittent (left, fondu en cours) ; rend combien sont en vue. */
function collect(trees, { level, isSeen, hasShadow }) {
  list.length = 0;
  hidden.length = 0;
  for (const t of trees) {
    if (t.level !== level && (t.left !== level || t.part >= 1)) continue;
    if (isSeen(t)) list.push(t);
    else if (hasShadow) hidden.push(t);
  }
  const seen = list.length;
  list.push(...hidden);
  return seen;
}

const isSame = (was, seen) => was && was.seen === seen && was.list.length === list.length && was.list.every((t, i) => t === list[i] && was.codes[i] === codes[i]);

/** Écrit l'arbre t à la place i des maillages (le bois en photo garde sa couleur) ; code : son fondu (treeFade.js). */
function write(meshes, i, t, code) {
  for (const { userData, instanceMatrix, instanceColor } of meshes) {
    t.matrix.toArray(instanceMatrix.array, i * 16);
    (userData.isBark ? WHITE : t.color).toArray(instanceColor.array, i * 3);
    instanceColor.array[i * 3] += code;
  }
}

/** Remplit les maillages d'une forme avec les arbres de trees qui l'ont en ce moment ; isSeen(arbre) : la caméra le voit ? */
export function fill(meshes, trees, level, isSeen = isAnywhere) {
  const seen = collect(trees, { level, isSeen, hasShadow: meshes[0].castShadow });
  codes.length = 0;
  for (const t of list) codes.push(codeOf(t, t.level !== level));
  if (isSame(filled.get(meshes[0]), seen)) return;
  filled.set(meshes[0], { list: [...list], codes: [...codes], seen });
  list.forEach((t, i) => write(meshes, i, t, codes[i]));
  for (const im of meshes) show(im, list.length, seen);
}

/** Montre les n premières instances d'un maillage rempli, dont seen à l'écran : seules leurs données repartent. */
export function show(im, n, seen = n) {
  im.userData.drawn = { seen, all: n };
  im.count = seen;
  im.visible = n > 0;
  im.boundingSphere = null; // (pour les rayons des photos : à refaire avec les arbres du moment)
  if (!n) return;
  for (const data of [im.instanceMatrix, im.instanceColor]) {
    data.clearUpdateRanges();
    data.addUpdateRange(0, n * data.itemSize);
    data.needsUpdate = true;
  }
}

/** Dans la carte d'ombre, un maillage montre aussi ses arbres hors de l'image. */
export function shadeAll(im) {
  im.onBeforeShadow = () => { im.count = im.userData.drawn.all; };
  im.onAfterShadow = () => { im.count = im.userData.drawn.seen; };
}
