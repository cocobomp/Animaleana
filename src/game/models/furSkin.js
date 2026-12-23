// La peau d'un animal au repos, rangée par petits cubes : le point de peau le plus proche d'un endroit. Les mèches de poil
// s'en servent pour épouser le corps (furSow.js) : au creux du cou, au-dessus du poitrail ou de la cuisse, une mèche
// droite s'enfoncerait dans la bosse d'après.

import * as THREE from 'three';

/** Côté d'un cube, en longueurs moyennes d'arête du maillage. */
const CELL_EDGES = 2;
/** Une peau tournée à l'opposé n'est pas celle qu'on longe (l'autre face d'une oreille, l'autre cuisse). */
const SAME_SIDE = -0.2;

/** Longueur du poil (m) qui commence à mettre la peau à l'ombre, et celle qui l'y met tout à fait. Ras, il la laisse au jour : entre ses pointes claires, une peau sombre faisait des mouchetures. */
const SHADE = { from: 0.02, to: 0.044 };

/** Lecteur des attributs du pelage en un point (w) d'un triangle (tri) : remplit root. */
export function skinReader(attributes) {
  const names = Object.keys(attributes).filter((k) => !k.startsWith('skin') && k !== 'furShade');
  const root = Object.fromEntries(names.map((k) => [k, new Array(attributes[k].itemSize).fill(0)]));
  const read = (tri, w) => {
    for (const k of names) {
      const a = attributes[k];
      const out = root[k];
      for (let c = 0; c < out.length; c++) out[c] = a.getComponent(tri[0], c) * w[0] + a.getComponent(tri[1], c) * w[1] + a.getComponent(tri[2], c) * w[2];
    }
    const l = Math.hypot(...root.normal) || 1;
    for (let c = 0; c < 3; c++) root.normal[c] /= l;
    return root;
  };
  return read;
}

/**
 * Ombre de la peau sous le poil, par sommet (attribut furShade, 0 à 1) : entre deux mèches, on voit le fond du pelage, pas une
 * peau aussi claire qu'elles. at : le poil en un point (furSow.js sowCards).
 */
export function shadeSkin(geo, at) {
  const { position } = geo.attributes;
  const shade = new THREE.BufferAttribute(new Uint8Array(position.count * 4), 4, true);
  const read = skinReader(geo.attributes);
  const alone = [1, 0, 0];
  for (const v of new Set(geo.index.array)) {
    const hair = at(read([v, v, v], alone));
    if (hair?.len > 0) shade.setX(v, THREE.MathUtils.smoothstep(hair.len, SHADE.from, SHADE.to));
  }
  geo.setAttribute('furShade', shade);
}

/** Longueur moyenne des arêtes (sur un échantillon de triangles). */
function meanEdge(position, index) {
  let total = 0;
  let n = 0;
  for (let i = 0; i < index.length - 2; i += 21) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    total += Math.hypot(position[a] - position[b], position[a + 1] - position[b + 1], position[a + 2] - position[b + 2]);
    n++;
  }
  return total / Math.max(1, n);
}

export class FurSkin {
  /** geo : le pelage (indexé, au repos). */
  constructor(geo) {
    const { position, normal } = geo.attributes;
    this.geo = geo;
    this.position = Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3));
    this.normal = Float32Array.from({ length: normal.count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3));
    const worn = Uint32Array.from(new Set(geo.index.array));
    this.cell = Math.max(1e-4, meanEdge(this.position, geo.index.array) * CELL_EDGES);
    this.sort(worn);
  }

  /** Range les sommets (worn) par cube : first[c] à first[c + 1] dans order. */
  sort(worn) {
    const p = this.position;
    this.min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const v of worn) for (let c = 0; c < 3; c++) {
      this.min[c] = Math.min(this.min[c], p[v * 3 + c]);
      max[c] = Math.max(max[c], p[v * 3 + c]);
    }
    this.size = max.map((x, c) => Math.floor((x - this.min[c]) / this.cell) + 1);
    const cellOf = (v) => this.cellAt(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
    this.first = new Uint32Array(this.size[0] * this.size[1] * this.size[2] + 1);
    for (const v of worn) this.first[cellOf(v) + 1]++;
    for (let c = 1; c < this.first.length; c++) this.first[c] += this.first[c - 1];
    const next = this.first.slice();
    this.order = new Uint32Array(worn.length);
    for (const v of worn) this.order[next[cellOf(v)]++] = v;
  }

  cellAt(x, y, z) {
    const [i, j, k] = [x, y, z].map((w, c) => Math.floor((w - this.min[c]) / this.cell));
    return i + this.size[0] * (j + this.size[1] * k);
  }

  /** Sommet de peau le plus proche de (x, y, z), du même côté que la normale n ; -1 s'il n'y en a pas tout près. */
  nearest({ x, y, z }, n) {
    const { cell, min, size, first, order, position: p, normal: m } = this;
    const lo = [x, y, z].map((w, c) => Math.max(0, Math.floor((w - min[c]) / cell) - 1));
    const hi = [x, y, z].map((w, c) => Math.min(size[c] - 1, Math.floor((w - min[c]) / cell) + 1));
    let best = Infinity;
    let found = -1;
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const c = i + size[0] * (j + size[1] * k);
      for (let o = first[c]; o < first[c + 1]; o++) {
        const v = order[o] * 3;
        const d = (p[v] - x) ** 2 + (p[v + 1] - y) ** 2 + (p[v + 2] - z) ** 2;
        if (d >= best || m[v] * n.x + m[v + 1] * n.y + m[v + 2] * n.z < SAME_SIDE) continue;
        best = d;
        found = order[o];
      }
    }
    return found;
  }

  /** Hauteur (m) de point au-dessus de la peau, au sommet v. */
  height(v, { x, y, z }) {
    const { position: p, normal: m } = this;
    const i = v * 3;
    return (x - p[i]) * m[i] + (y - p[i + 1]) * m[i + 1] + (z - p[i + 2]) * m[i + 2];
  }
}
