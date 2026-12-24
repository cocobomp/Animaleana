// Quelles mottes de pré dessiner (sodPatch.js) : les carrés que la caméra voit, et eux seuls. Téléphone tenu debout, l'écran
// ne montre qu'un cinquième de ce qui entoure la joueuse : l'herbe qu'on ne dessine plus sur les côtés et dans le dos est
// plantée devant. Les places sont fixes dans le monde : rien ne glisse quand on marche.

import * as THREE from 'three';

/** Mottes au plus par tapis (la taille du tableau que lit le shader). */
export const MAX_TILES = 150;
// Ce qu'une motte prend en plus de son carré (m) : brins penchés au-dehors, terrain en pente, hauteur des brins.
const ROOM = { side: 0.1, slope: 0.18, tall: 0.3 };

const _frustum = new THREE.Frustum();
const _view = new THREE.Matrix4();
const _box = new THREE.Box3();
/** Quart de tour d'une motte (toujours le même à la même place) : [cosinus, sinus]. */
const TURNS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const turnOf = (i, j) => TURNS[(((i * 7 + j * 13 + i * j) % 4) + 4) % 4];

/** Demi-largeur de la vue à un mètre de la caméra : 0,27 au téléphone debout, 1 sur un écran large. */
export const halfWidth = (camera) => 1 / camera.projectionMatrix.elements[0];

export class SodTiles {
  /** side : côté (m) d'une motte ; heightAt(x, z) : la hauteur du sol. */
  constructor({ side, heightAt }) {
    this.side = side;
    this.heightAt = heightAt;
    this.count = 0;
    /** Quatre nombres par motte : x, z de son milieu, cosinus et sinus de son quart de tour. */
    this.data = new Float32Array(MAX_TILES * 4);
  }

  /** Range les mottes que voit camera, de from à to mètres d'elle. */
  aim(camera, from, to) {
    const { side, data } = this;
    _view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_view);
    const { 12: ex, 14: ez } = camera.matrixWorld.elements;
    const half = side * Math.SQRT1_2;
    const [wide, slope] = [side / 2 + ROOM.side, side * ROOM.slope];
    this.count = 0;
    const [i0, i1] = [Math.floor((ex - to) / side), Math.ceil((ex + to) / side)];
    const [j0, j1] = [Math.floor((ez - to) / side), Math.ceil((ez + to) / side)];
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1 && this.count < MAX_TILES; j++) {
        const [x, z] = [(i + 0.5) * side, (j + 0.5) * side];
        const d = Math.hypot(x - ex, z - ez);
        if (d > to + half || d < from - half) continue;
        const y = this.heightAt(x, z);
        _box.min.set(x - wide, y - slope, z - wide);
        _box.max.set(x + wide, y + slope + ROOM.tall, z + wide);
        if (!_frustum.intersectsBox(_box)) continue;
        const [c, s] = turnOf(i, j);
        data.set([x, z, c, s], this.count * 4);
        this.count += 1;
      }
    }
  }
}
