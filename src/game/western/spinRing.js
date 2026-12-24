// Le spin : un anneau doré se remplit sous le cheval pendant qu'il pivote ; vert quand le tour est fini.
import * as THREE from 'three';

const R = 1.75;
const WIDTH = 0.2;
const SEGMENTS = 60;
const GOLD = 0xffc53d;
const DONE = 0x3ddc6f;
const FULL = Math.PI * 2;
const CLOSE = 0.25; // (rad : assez près du tour entier)

export class SpinRing {
  constructor(parent) {
    const geo = new THREE.RingGeometry(R - WIDTH, R, SEGMENTS).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: GOLD, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0.03;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  hide() {
    this.mesh.visible = false;
  }

  /** turned : l'angle tourné (rad, signé) ; h : le cheval. */
  update(dt, turned, h) {
    const part = Math.min(1, Math.abs(turned) / FULL);
    this.mesh.visible = part > 0.02;
    if (!this.mesh.visible) {
      this.from = h.heading;
      return;
    }
    this.mesh.position.x = h.x;
    this.mesh.position.z = h.z;
    this.mesh.geometry.setDrawRange(0, Math.round(part * SEGMENTS) * 6);
    this.mesh.scale.set(turned > 0 ? 1 : -1, 1, 1);
    this.mesh.rotation.y = this.from;
    this.mesh.material.color.setHex(Math.abs(turned) > FULL - CLOSE ? DONE : GOLD);
  }
}
