// Le cercle sous le veau visé : blanc tant qu'on est mal placé, vert quand on peut lâcher, orange si ce n'est pas lui.
import * as THREE from 'three';

const R = 0.92;
const WIDTH = 0.12;
const COLORS = { wait: 0xffffff, ready: 0x3ddc6f, wrong: 0xff9d3c };
const PULSE = 7;

export class AimRing {
  constructor(parent) {
    const geo = new THREE.RingGeometry(R - WIDTH, R, 40).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: COLORS.wait, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0.03;
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.time = 0;
  }

  hide() {
    this.mesh.visible = false;
  }

  /** look : 'wait' | 'ready' | 'wrong'. */
  show(dt, { x, z }, look) {
    this.time += dt;
    this.mesh.visible = true;
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    this.mesh.material.color.setHex(COLORS[look]);
    this.mesh.material.opacity = look === 'wait' ? 0.55 : 0.95;
    this.mesh.scale.setScalar(look === 'ready' ? 1 + 0.07 * Math.sin(this.time * PULSE) : 1);
  }
}
