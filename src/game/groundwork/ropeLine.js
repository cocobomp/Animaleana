// Une corde qui bouge à chaque image (travail à pied) : un tube torsadé le long de points donnés, dans un tampon fixe.
// Sert à la longe tendue entre ta main et sa tête, et à la cordelette au bout du stick (matière : ropeMat, tackModels.js).
import * as THREE from 'three';

import { LAY, ropeTube } from '../models/rope.js';
import { ropeMat } from '../models/tackModels.js';

const SIDES = 6;
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();

export class RopeLine {
  /** rows : anneaux du tube ; r : rayon (m) ; color : une couleur de la sellerie. */
  constructor(scene, { rows = 26, r = 0.0095, color = 'brownWhite' } = {}) {
    this.scene = scene;
    this.r = r;
    this.points = Array.from({ length: rows }, () => new THREE.Vector3());
    const straight = this.points.map((_, i) => new THREE.Vector3(0, 0, i * 0.01));
    this.mesh = new THREE.Mesh(ropeTube(straight, { r, radial: SIDES }), ropeMat(color));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.userData.handheld = true; // (se voit aussi dans un bâtiment : src/game/insideView.js)
    scene.add(this.mesh);
  }

  /** Refait le tube le long de this.points. */
  shape() {
    const { position, normal, uv } = this.mesh.geometry.attributes;
    const rows = this.points.length;
    let length = 0;
    _u.set(0, 1, 0.01);
    for (let i = 0; i < rows; i++) {
      const at = this.points[i];
      if (i) length += at.distanceTo(this.points[i - 1]);
      _t.subVectors(this.points[Math.min(rows - 1, i + 1)], this.points[Math.max(0, i - 1)]).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)).normalize();
      _v.crossVectors(_t, _u);
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        _p.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a));
        const k = i * (SIDES + 1) + j;
        normal.setXYZ(k, _p.x, _p.y, _p.z);
        position.setXYZ(k, at.x + _p.x * this.r, at.y + _p.y * this.r, at.z + _p.z * this.r);
        uv.setY(k, length / (this.r * LAY));
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
    uv.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); // (la matière est partagée avec la sellerie)
  }
}
