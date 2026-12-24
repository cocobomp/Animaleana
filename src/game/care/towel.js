// 🧖 Une petite serviette tenue dans la main (la naissance) : posée sur le petit, elle épouse ce qu'elle couvre (son dos,
// ses oreilles), retombe autour sans traverser le coussin, et suit le geste avec un temps de retard, comme un vrai tissu.

import * as THREE from 'three';

import { drawOver } from './drawOver.js';
import { keepFacing } from './facing.js';
import { fabricTexture } from './petTextures.js';

const SHAPE = { wide: 0.6, deep: 0.5, cols: 16, rows: 12 };
/** De combien elle retombe : à peine le long du dos, davantage de chaque côté. */
const DRAPE = { along: 0.3, across: 0.9 };
const OFF = 0.02; // (posée juste au-dessus du poil, part de sa taille)
const LAG = 9;
const FACING = 0.6; // (toujours un peu tournée vers nous : sur un flanc de profil, on ne la voyait que par la tranche)
/**
 * Ce qu'elle couvre : points relevés au plus, jusqu'où elle se soulève (une tête dressée la dépasse, elle passe derrière),
 * l'épaisseur du poil (parts de sa taille) ; combien elle s'arrondit.
 */
const COVER = { points: 1600, reach: 0.2, fur: 0.04, soften: 5, speed: 22 };
const CLEAR = 0.006; // (part de sa taille : au-dessus du coussin ou de la paille)
/** Un poil jusque-là devant elle reste dessous (part de sa taille) ; la main, encore devant. */
const OVER = { towel: 0.07, hand: 0.16 };

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);

export class Towel {
  /** size : sa taille (m) ; celle du petit à sécher, moins pour un poulain ou un veau. ground(x, z) : la hauteur du nid. */
  constructor(stage, size, { ground = () => 0 } = {}) {
    Object.assign(this, { stage, size, ground });
    this.off = size * OFF;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.geo = new THREE.PlaneGeometry(size * SHAPE.wide, size * SHAPE.deep, SHAPE.cols, SHAPE.rows);
    this.flat = this.geo.attributes.position.array.slice(); // (à plat, ses plis et sa retombée ; ensuite, ses sommets sont dans le monde)
    const { flat } = this;
    for (let i = 0; i < flat.length; i += 3) {
      const [x, y] = [flat[i] / size, flat[i + 1] / size];
      const fold = 0.018 * Math.sin(x * 17 + y * 9) + 0.013 * Math.cos(y * 21 - x * 6);
      flat[i + 2] = size * (fold - DRAPE.along * x * x - DRAPE.across * y * y);
    }
    const n = flat.length / 3;
    this.height = Float32Array.from({ length: n }, (_, i) => flat[i * 3 + 2]);
    this.under = new Float32Array(n);
    this.want = new Float32Array(n);
    this.map = fabricTexture('plaid', ['#fdfaf2', '#a9d3e6', '#f3b9a5'], 12);
    this.over = { towel: { value: size * OVER.towel }, hand: size * OVER.hand };
    const mat = new THREE.MeshStandardMaterial({ map: this.map, roughness: 1, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => drawOver(sh, this.over.towel);
    mat.customProgramCacheKey = () => 'towel-v1';
    this.mesh = new THREE.Mesh(this.geo, mat);
    Object.assign(this.mesh, { castShadow: true, receiveShadow: true, visible: false, frustumCulled: false });
    stage.scene.add(this.mesh);
  }

  /** Sous la main (strokeHand.js). skin : les sommets du petit dans le monde (stage.js, PickProxy.pos), qu'elle recouvre. */
  follow(hand, dt, skin = null) {
    const isFirst = !this.mesh.visible;
    this.mesh.visible = hand.hand.visible;
    this.hand = hand;
    hand.over.value = this.mesh.visible ? this.over.hand : 0;
    if (!this.mesh.visible) return;
    const n = keepFacing(_n.copy(hand.normal), _p.copy(this.stage.camera.position).sub(hand.pos).normalize(), { min: FACING });
    _x.setFromMatrixColumn(this.stage.camera.matrixWorld, 0);
    _x.addScaledVector(n, -_x.dot(n)).normalize();
    _y.crossVectors(n, _x);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, n));
    this.quat.slerp(_q, isFirst ? 1 : Math.min(1, dt * LAG));
    this.pos.copy(hand.pos).addScaledVector(n, this.off - hand.lift * 0.35);
    this.feel(skin);
    this.soften();
    this.settle(isFirst ? 1 : Math.min(1, dt * COVER.speed));
  }

  /** Ce qu'il y a sous chaque maille : le point du petit le plus haut (vers nous). */
  feel(skin) {
    const { under, size } = this;
    under.fill(-Infinity);
    if (!skin?.length) return;
    const { cols, rows, wide, deep } = SHAPE;
    _m.compose(this.pos, this.quat, ONE).invert();
    const step = 3 * Math.max(1, Math.ceil(skin.length / 3 / COVER.points));
    for (let i = 0; i < skin.length; i += step) {
      _p.fromArray(skin, i).applyMatrix4(_m);
      const c = Math.round((_p.x / (size * wide) + 0.5) * cols);
      const r = Math.round((0.5 - _p.y / (size * deep)) * rows);
      if (c < 0 || c > cols || r < 0 || r > rows || _p.z > size * COVER.reach) continue;
      const k = r * (cols + 1) + c;
      under[k] = Math.max(under[k], _p.z);
    }
  }

  /** La hauteur voulue de chaque maille : au-dessus de ce qu'elle couvre, et tendue entre deux bosses. */
  soften() {
    const { under, want, flat, size } = this;
    const wide = SHAPE.cols + 1;
    const around = (list, k, fn) => {
      const c = k % wide;
      for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) {
        const j = k + dc + dr * wide;
        if (c + dc >= 0 && c + dc < wide && j >= 0 && j < list.length) fn(list[j]);
      }
    };
    for (let k = 0; k < want.length; k++) {
      want[k] = flat[k * 3 + 2];
      around(under, k, (z) => { want[k] = Math.max(want[k], z + size * COVER.fur); });
    }
    for (let pass = 0; pass < COVER.soften; pass++) {
      for (let k = 0; k < want.length; k++) {
        let [sum, n] = [0, 0];
        around(want, k, (z) => { sum += z; n += 1; });
        want[k] = Math.max(want[k], sum / n);
      }
    }
  }

  /** Elle s'y pose, sans traverser le coussin. */
  settle(k) {
    const { flat, height, want, geo, size } = this;
    const { array } = geo.attributes.position;
    for (let i = 0; i < height.length; i++) {
      height[i] += (want[i] - height[i]) * k;
      _p.set(flat[i * 3], flat[i * 3 + 1], height[i]).applyQuaternion(this.quat).add(this.pos);
      _p.y = Math.max(_p.y, this.ground(_p.x, _p.z) + size * CLEAR);
      _p.toArray(array, i * 3);
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  }

  dispose() {
    if (this.hand) this.hand.over.value = 0;
    this.stage.scene.remove(this.mesh);
    this.geo.dispose();
    this.mesh.material.dispose();
    this.map.dispose?.();
  }
}
