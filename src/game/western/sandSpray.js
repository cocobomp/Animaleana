// Le sable qui gicle sous les sabots : des grains et de petites mottes, projetés vers l'extérieur du virage ou devant les
// postérieurs à l'arrêt glissé, qui retombent. Un seul objet, un seul appel de dessin (la poussière : rideFeel.js).
import * as THREE from 'three';

import { reducedMotion } from '../../ui/dom.js';

const MAX = 140;
const GRAVITY = 9;
const SAND = [0.4, 0.29, 0.165]; // (le sable retourné est plus sombre que la surface)
const NIGHT = 0.6; // (part de lumière perdue le soir)

/** Des grains ronds, de la miette à la petite motte (grain : taille de chacun), sans texture. */
function grainMaterial() {
  const mat = new THREE.PointsMaterial({ size: 0.055, vertexColors: true, sizeAttenuation: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('uniform float size;', 'uniform float size;\nattribute float grain;').replace('gl_PointSize = size;', 'gl_PointSize = size * grain;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n\tif (distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;');
  };
  return mat;
}

export class SandSpray {
  constructor(parent) {
    this.grains = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.points = new THREE.Points(geo, grainMaterial());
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
        vx: Math.sin(a) * v, vy: lift * (0.35 + Math.random() * 0.8), vz: Math.cos(a) * v, shade, grain: 0.45 + Math.random() ** 3 * 1.3, life: 1.1,
      });
    }
  }

  /** dusk : 0 en plein jour, 1 le soir. */
  update(dt, dusk = 0) {
    const { position, color, grain } = this.points.geometry.attributes;
    this.points.material.color.setScalar(1 - NIGHT * dusk);
    this.grains = this.grains.filter((p) => (p.life -= dt) > 0 && p.y >= p.floor - 0.02);
    this.grains.forEach((p, i) => {
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      position.setXYZ(i, p.x, p.y, p.z);
      color.setXYZ(i, SAND[0] * p.shade, SAND[1] * p.shade, SAND[2] * p.shade);
      grain.setX(i, p.grain);
    });
    position.needsUpdate = color.needsUpdate = grain.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.grains.length);
  }
}
