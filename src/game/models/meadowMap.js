// La carte du pré, pour les brins que le shader plante lui-même (nearGrass.js) : la couleur de l'herbe (RGB, linéaire), la
// part d'herbe (A) et la hauteur du sol, centrées sur la ferme.

import * as THREE from 'three';

/** Côté de la carte (m : toute la vallée, on y galope aussi dans l'herbe) et pixels par côté. */
export const MAP_SPAN = 300;
const MAP_SIZE = { high: 512, low: 288 };

/**
 * world : heightAt, meadowColor(x, z, couleur), grassShare(x, z, avec les chemins ?) (0 à 1, ce qui ne change pas) et
 * builtBoxes() (rectangles { x, z, hw, hd } de ce qui est posé au sol). rect : le rectangle de la carte fine du sol
 * (groundMask.js), où les chemins sont lus au centimètre : ils ne comptent pas ici.
 */
export class MeadowMap {
  constructor(world, quality, rect = null) {
    const n = MAP_SIZE[quality] ?? MAP_SIZE.low;
    this.world = world;
    this.n = n;
    this.share = new Float32Array(n * n);
    this.heights = new Float32Array(n * n);
    this.look = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat);
    this.height = new THREE.DataTexture(new Uint16Array(n * n), n, n, THREE.RedFormat, THREE.HalfFloatType);
    const isDrawnFine = (x, z) => !!rect && x > rect.x && z > rect.y && (x - rect.x) * rect.z < 1 && (z - rect.y) * rect.w < 1;
    const c = new THREE.Color();
    this.each((x, z, k) => {
      world.meadowColor(x, z, c);
      this.look.image.data.set([c.r * 255, c.g * 255, c.b * 255], k * 4);
      this.heights[k] = world.heightAt(x, z);
      this.height.image.data[k] = THREE.DataUtils.toHalfFloat(this.heights[k]);
      this.share[k] = world.grassShare(x, z, !isDrawnFine(x, z));
    });
    for (const t of [this.look, this.height]) {
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    }
    this.refresh();
  }

  each(visit) {
    const { n } = this;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) visit(((i + 0.5) / n - 0.5) * MAP_SPAN, ((j + 0.5) / n - 0.5) * MAP_SPAN, j * n + i);
    }
  }

  /** La hauteur du sol au plus proche point de la carte (sans calcul : lue à chaque image pour chaque motte). */
  heightNear(x, z) {
    const at = (v) => Math.min(this.n - 1, Math.max(0, Math.floor((v / MAP_SPAN + 0.5) * this.n)));
    return this.heights[at(z) * this.n + at(x)];
  }

  /** Relit ce qui est construit (un enclos déplacé, un poulailler ajouté) : pas d'herbe dessous. */
  refresh() {
    const { data } = this.look.image;
    for (let k = 0; k < this.share.length; k++) data[k * 4 + 3] = this.share[k] * 255;
    const pixel = (v) => ((v / MAP_SPAN) + 0.5) * this.n - 0.5;
    const from = (v) => Math.max(0, Math.ceil(pixel(v)));
    const to = (v) => Math.min(this.n - 1, Math.floor(pixel(v)));
    for (const b of this.world.builtBoxes()) {
      for (let j = from(b.z - b.hd); j <= to(b.z + b.hd); j++) {
        for (let i = from(b.x - b.hw); i <= to(b.x + b.hw); i++) data[(j * this.n + i) * 4 + 3] = 0;
      }
    }
    this.look.needsUpdate = true;
  }

  dispose() {
    this.look.dispose();
    this.height.dispose();
  }
}
