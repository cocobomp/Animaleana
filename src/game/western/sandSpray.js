// Le sable qui gicle sous les sabots : des grains et de petites mottes, projetés vers l'extérieur du virage ou devant les
// postérieurs à l'arrêt glissé, qui retombent. Un seul objet, un seul appel de dessin (la poussière : rideFeel.js).
import * as THREE from 'three';

import { reducedMotion } from '../../ui/dom.js';

const MAX = 140;
const GRAVITY = 9;
const SAND = [0.62, 0.5, 0.34];

export class SandSpray {
  constructor(parent) {
    this.grains = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.05, vertexColors: true, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.next = 0;
  }

  /** n grains depuis at ({ x, y, z }), vers dir (rad), à speed m/s, éventail spread (rad). */
  throw(at, dir, { n = 6, speed = 3, spread = 0.7, lift = 2.2 } = {}) {
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      if (this.grains.length >= MAX) this.grains.shift();
      const a = dir + (Math.random() - 0.5) * 2 * spread;
      const v = speed * (0.4 + Math.random() * 0.8);
      const shade = 0.75 + Math.random() * 0.5;
      this.grains.push({
        x: at.x + (Math.random() - 0.5) * 0.18, y: at.y + 0.03, z: at.z + (Math.random() - 0.5) * 0.18, floor: at.y,
        vx: Math.sin(a) * v, vy: lift * (0.35 + Math.random() * 0.8), vz: Math.cos(a) * v, shade, life: 1.1,
      });
    }
  }

  update(dt) {
    const { position, color } = this.points.geometry.attributes;
    this.grains = this.grains.filter((p) => (p.life -= dt) > 0 && p.y >= p.floor - 0.02);
    this.grains.forEach((p, i) => {
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      position.setXYZ(i, p.x, p.y, p.z);
      color.setXYZ(i, SAND[0] * p.shade, SAND[1] * p.shade, SAND[2] * p.shade);
    });
    position.needsUpdate = color.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.grains.length);
  }
}
