// 🧖 Une petite serviette tenue dans la main (la naissance) : posée sur le petit, elle en épouse le dos et suit le geste
// avec un temps de retard, comme un vrai tissu.

import * as THREE from 'three';

import { drawOver } from './drawOver.js';
import { fabricTexture } from './petTextures.js';

const SHAPE = { wide: 0.66, deep: 0.52, cols: 14, rows: 10 };
/** De combien elle retombe : à peine le long du dos, davantage de chaque côté. */
const DRAPE = { along: 0.2, across: 0.9 };
const OFF = 0.02; // (posée juste au-dessus du poil, part de sa taille)
/** Une truffe ou une oreille jusque-là devant elle reste dessous (part de sa taille) ; la main, encore devant. */
const OVER = { towel: 0.34, hand: 0.42 };
const LAG = 9;

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();

/** size : sa taille (m) ; celle du petit à sécher, moins pour un poulain ou un veau. */
export class Towel {
  constructor(stage, size) {
    this.stage = stage;
    this.off = size * OFF;
    const { wide, deep, cols, rows } = SHAPE;
    this.geo = new THREE.PlaneGeometry(size * wide, size * deep, cols, rows);
    const p = this.geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / size;
      const y = p.getY(i) / size;
      const fold = 0.018 * Math.sin(x * 17 + y * 9) + 0.013 * Math.cos(y * 21 - x * 6);
      p.setZ(i, size * (fold - DRAPE.along * x * x - DRAPE.across * y * y));
    }
    this.geo.computeVertexNormals();
    this.map = fabricTexture('plaid', ['#fdfaf2', '#a9d3e6', '#f3b9a5'], 12);
    this.over = { towel: { value: size * OVER.towel }, hand: size * OVER.hand };
    const mat = new THREE.MeshStandardMaterial({ map: this.map, roughness: 1, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => drawOver(sh, this.over.towel);
    mat.customProgramCacheKey = () => 'towel-v1';
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    stage.scene.add(this.mesh);
  }

  /** Sous la main (strokeHand.js), à plat sur le poil. */
  follow(hand, dt) {
    const isFirst = !this.mesh.visible;
    this.mesh.visible = hand.hand.visible;
    this.hand = hand;
    hand.over.value = this.mesh.visible ? this.over.hand : 0;
    if (!this.mesh.visible) return;
    const n = hand.normal;
    _x.setFromMatrixColumn(this.stage.camera.matrixWorld, 0);
    _x.addScaledVector(n, -_x.dot(n)).normalize();
    _y.crossVectors(n, _x);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, n));
    this.mesh.quaternion.slerp(_q, isFirst ? 1 : Math.min(1, dt * LAG));
    this.mesh.position.copy(hand.pos).addScaledVector(n, this.off - hand.lift * 0.35);
  }

  hide() {
    this.mesh.visible = false;
    if (this.hand) this.hand.over.value = 0;
  }

  dispose() {
    this.hide();
    this.stage.scene.remove(this.mesh);
    this.geo.dispose();
    this.mesh.material.dispose();
    this.map.dispose?.();
  }
}
