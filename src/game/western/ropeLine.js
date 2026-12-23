// Une corde qui bouge : un tube torsadé (src/game/models/rope.js) refait à chaque image le long d'une ligne, ouverte (la
// corde) ou fermée (la boucle du lasso).
import * as THREE from 'three';

import { LAY, ropeTube } from '../models/rope.js';

const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

export class RopeLine {
  /** rows : anneaux ; r : rayon (m) ; closed : une boucle. */
  constructor(parent, material, { rows = 24, r = 0.012, radial = 6, closed = false } = {}) {
    this.r = r;
    this.radial = radial;
    this.closed = closed;
    // (une boucle répète son premier anneau : le tube se referme)
    this.points = Array.from({ length: rows + (closed ? 1 : 0) }, (_, i) => new THREE.Vector3(0, 0, i * 0.01));
    this.mesh = new THREE.Mesh(ropeTube(this.points, { r, radial }), material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    parent.add(this.mesh);
  }

  /** place(k, p) pose le point k (0 à 1 le long de la corde) dans p. */
  draw(place) {
    const { points } = this;
    const last = points.length - 1;
    points.forEach((p, i) => place(this.closed && i === last ? 0 : i / last, p));
    const { position, normal, uv } = this.mesh.geometry.attributes;
    let length = 0;
    _u.set(0.3, 1, 0.2);
    for (let i = 0; i <= last; i++) {
      if (i) length += points[i].distanceTo(points[i - 1]);
      const before = points[i ? i - 1 : (this.closed ? last - 1 : 0)];
      const after = points[i < last ? i + 1 : (this.closed ? 1 : last)];
      _t.subVectors(after, before).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)).normalize();
      _v.crossVectors(_t, _u);
      for (let j = 0; j <= this.radial; j++) {
        const a = (j / this.radial) * Math.PI * 2;
        const k = i * (this.radial + 1) + j;
        _n.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a));
        normal.setXYZ(k, _n.x, _n.y, _n.z);
        position.setXYZ(k, points[i].x + _n.x * this.r, points[i].y + _n.y * this.r, points[i].z + _n.z * this.r);
        uv.setY(k, length / (this.r * LAY));
      }
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
  }

  set visible(on) {
    this.mesh.visible = on;
  }
}
