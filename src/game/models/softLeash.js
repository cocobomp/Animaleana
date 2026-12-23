// 🦮 Une laisse souple entre la main et le collier : un ruban rond qui pend quand il y a du mou, se tend quand le chien
// s'éloigne. Un seul maillage par laisse, refait à chaque image sans rien allouer.

import * as THREE from 'three';

const ROWS = 14;
const RADIAL = 5;
const RADIUS = 0.0085; // (m)
const EXTRA = 0.2; // (m) : longueur au-delà de laquelle elle est droite
const SAG = 0.38; // part du mou qui pend
const GROUND_GAP = 0.06; // (m) : elle ne traîne jamais dans le sol

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function emptyTube() {
  const n = ROWS * (RADIAL + 1);
  const index = [];
  for (let i = 0; i < ROWS - 1; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = i * (RADIAL + 1) + j;
      index.push(a, a + 1, a + RADIAL + 1, a + 1, a + RADIAL + 2, a + RADIAL + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  return geo;
}

export class SoftLeash {
  constructor(scene, color = 0xb23a35) {
    this.scene = scene;
    this.mesh = new THREE.Mesh(emptyTube(), new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
    this.mesh.frustumCulled = false;
    this.mesh.userData.handheld = true; // (se voit aussi dans un bâtiment : src/game/insideView.js)
    this.mesh.userData.noOccluder = true;
    scene.add(this.mesh);
  }

  /** De la main au collier ; length : la longueur de la laisse (m) ; floor : hauteur du sol. */
  hold(hand, neck, length, floor = -Infinity) {
    const slack = Math.max(0, length + EXTRA - hand.distanceTo(neck)) * SAG;
    const { position, normal } = this.mesh.geometry.attributes;
    for (let i = 0; i < ROWS; i++) {
      this.pointAt(i / (ROWS - 1), hand, neck, slack, floor, _a);
      this.pointAt(Math.min(1, (i + 1) / (ROWS - 1)), hand, neck, slack, floor, _t);
      this.pointAt(Math.max(0, (i - 1) / (ROWS - 1)), hand, neck, slack, floor, _b);
      _t.sub(_b).normalize();
      _u.crossVectors(_t, UP).normalize();
      _v.crossVectors(_u, _t);
      for (let j = 0; j <= RADIAL; j++) {
        const w = (j / RADIAL) * Math.PI * 2;
        _b.copy(_u).multiplyScalar(Math.cos(w)).addScaledVector(_v, Math.sin(w));
        const k = i * (RADIAL + 1) + j;
        normal.setXYZ(k, _b.x, _b.y, _b.z);
        position.setXYZ(k, _a.x + _b.x * RADIUS, _a.y + _b.y * RADIUS, _a.z + _b.z * RADIUS);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  pointAt(t, hand, neck, slack, floor, out) {
    out.lerpVectors(hand, neck, t);
    out.y = Math.max(out.y - Math.sin(t * Math.PI) * slack, Math.min(out.y, floor + GROUND_GAP));
    return out;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
