// Beaucoup de petits objets de couleurs différentes en un seul appel de dessin : la couleur est portée par les sommets.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class PaintedSet {
  constructor() {
    this.parts = [];
    this.at = new THREE.Object3D();
  }

  /** Ajoute geo peinte en color, posée en pos, tournée de rot, à l'échelle scale (nombre ou [x, y, z]). */
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
    const { at } = this;
    at.position.set(...pos);
    at.rotation.set(...rot);
    if (Array.isArray(scale)) at.scale.set(...scale);
    else at.scale.setScalar(scale);
    at.updateMatrix();
    const g = geo.clone();
    geo.dispose();
    g.applyMatrix4(at.matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); // (tous indexés : quatre fois moins de sommets à garder)
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(size, color, pos, rot) {
    return this.add(new THREE.BoxGeometry(...size), color, pos, rot);
  }

  tube(r, len, color, pos, rot, sides = 10) {
    return this.add(new THREE.CylinderGeometry(r, r, len, sides), color, pos, rot);
  }

  /** Le maillage de tout l'ensemble ; options : celles de la matière (map, roughness, metalness…). */
  build(options = {}) {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...options }));
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.noOccluder = true;
    return mesh;
  }
}
