// Fabrique des arbres en cartes transparentes : tronc, branches et grappes de feuilles tirés de l'atlas (treeAtlas.js),
// dans une seule géométrie. La couleur de chaque sommet porte trois mesures, lues par treeMaterial.js : R la clarté
// (cœur sombre), G la neige qui peut s'y poser, B la part de feuille (0 : bois, que la teinte de l'arbre ne change pas).

import * as THREE from 'three';

import { barkRun } from './barkRun.js';
import { cellOf } from './treeAtlas.js';

const UP = new THREE.Vector3(0, 1, 0);

export class TreeCards {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }

  vertex(p, n, u, v, [shade, snow, leaf]) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(shade, snow, leaf);
  }

  /**
   * Une bande de la case cell, le long de points (rows : { at, side (demi-largeur, vecteur), t, normal, look (les trois
   * mesures, ou une paire : un bord, l'autre) }) : la case se lit de t = 0 à 1 dans sa hauteur (along 'v') ou dans sa
   * largeur (along 'u').
   */
  strip(cell, rows, along = 'v') {
    const c = cellOf(cell);
    const base = this.pos.length / 3;
    for (const r of rows) {
      for (const s of [0, 1]) {
        const p = r.at.clone().addScaledVector(r.side, s * 2 - 1);
        const [u, v] = along === 'v' ? [s, r.t] : [r.t, s];
        this.vertex(p, r.normal, c.u + u * c.w, c.v + v * c.h, Array.isArray(r.look[0]) ? r.look[s] : r.look);
      }
    }
    for (let i = 0; i < rows.length - 1; i++) {
      const a = base + i * 2;
      this.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }

  /** Une carte carrée de la case cell, centrée en at, de côtés u et v (vecteurs) ; normalOf(p) et look(p) par coin. */
  card(cell, at, u, v, { normalOf, look }) {
    const c = cellOf(cell);
    const base = this.pos.length / 3;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = at.clone().addScaledVector(u, a - 0.5).addScaledVector(v, b - 0.5);
      this.vertex(p, normalOf(p), c.u + a * c.w, c.v + b * c.h, look(p));
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /**
   * Un bout de branche : la même carte, dont le milieu avance de bulge (vecteur) : huit triangles, un léger volume. Sans
   * bulge : une carte plate.
   */
  leafage(cell, at, u, v, { bulge, normalOf, look }) {
    if (!bulge.lengthSq()) {
      this.card(cell, at, u, v, { normalOf, look });
      return;
    }
    const c = cellOf(cell);
    const base = this.pos.length / 3;
    for (let b = 0; b < 3; b++) {
      for (let a = 0; a < 3; a++) {
        const p = at.clone().addScaledVector(u, a / 2 - 0.5).addScaledVector(v, b / 2 - 0.5).addScaledVector(bulge, 1 - Math.abs(a - 1) * 0.6 - Math.abs(b - 1) * 0.6);
        this.vertex(p, normalOf(p), c.u + (a / 2) * c.w, c.v + (b / 2) * c.h, look(p));
      }
    }
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = base + b * 3 + a;
      this.idx.push(k, k + 1, k + 4, k, k + 4, k + 3);
    }
  }

  /**
   * Un tronc ou une branche : tube le long de points (rayons), écorce de la case cell ; shade : clarté (ou une par
   * point) ; turns : tours de l'image ; along : images par mètre.
   */
  tube(cell, points, radii, sides, { shade = 1, snow = 0.2, turns = 1, along = 0.9 } = {}) {
    const c = cellOf(cell);
    const base = this.pos.length / 3;
    const dir = new THREE.Vector3();
    const n = new THREE.Vector3();
    const b = new THREE.Vector3();
    const wave = (x) => 1 - Math.abs(((x % 2) + 2) % 2 - 1); // (l'image se retourne au lieu de se répéter)
    const run = barkRun(points, along);
    const lit = Array.isArray(shade) ? shade : points.map(() => shade);
    points.forEach((p, i) => {
      dir.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
      n.crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
      b.crossVectors(dir, n).normalize();
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const out = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
        this.vertex(p.clone().addScaledVector(out, radii[i]), out, c.u + wave((s / sides) * 2 * turns) * c.w, c.v + run[i] * c.h, [lit[i], snow, 0]);
      }
    });
    const row = sides + 1;
    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const a = base + i * row + s;
        this.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}
