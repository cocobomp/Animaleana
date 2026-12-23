// Cordelette en selle, sans filet : le dessus de la boucle passe par les deux mains du cavalier (Player.updateReins).
import * as THREE from 'three';
import { RADIAL, ROPE_R, ropePoint } from './neckRope.js';
import { LAY, ropeTube } from './rope.js';

/** Anneaux du tube, d'un côté de l'encolure à l'autre. */
const HELD_ROWS = 30;
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();

/** Le dessus de la boucle, tenu dans les deux mains du cavalier (un tube refait à chaque image). */
export class HeldRope {
  constructor(scene) {
    this.scene = scene;
    this.rope = null;
    this.path = Array.from({ length: 6 }, () => new THREE.Vector3());
    this.curve = new THREE.CatmullRomCurve3(this.path, false, 'centripetal');
    this.rows = Array.from({ length: HELD_ROWS }, () => new THREE.Vector3());
    const geo = ropeTube(this.rows.map((_, i) => new THREE.Vector3(0, 0, i * 0.01)), { r: ROPE_R, radial: RADIAL });
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    this.blank = this.mesh.material;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.userData.handheld = true; // (se voit aussi dans un bâtiment : src/game/insideView.js)
    scene.add(this.mesh);
  }

  get visible() {
    return this.mesh.visible;
  }

  /** rope : userData.neckRope du harnachement ({ mesh, low, ends }) ; hands : [droite, gauche]. */
  hold(rope, hands) {
    if (this.rope !== rope) this.release();
    this.rope = rope;
    rope.mesh.geometry.setDrawRange(0, rope.low);
    this.mesh.material = rope.mesh.material;
    this.mesh.visible = true;
    const [right, left] = rope.ends;
    ropePoint(rope.mesh, right.before, this.path[0]);
    ropePoint(rope.mesh, right.last, this.path[1]);
    hands[0].getWorldPosition(this.path[2]);
    hands[1].getWorldPosition(this.path[3]);
    ropePoint(rope.mesh, left.last, this.path[4]);
    ropePoint(rope.mesh, left.before, this.path[5]);
    this.shape();
  }

  /** Refait le tube le long de la ligne qui passe par les mains. */
  shape() {
    const { position, normal, uv } = this.mesh.geometry.attributes;
    this.rows.forEach((p, i) => this.curve.getPoint(i / (HELD_ROWS - 1), p));
    let length = 0;
    _u.set(0, 0, 1);
    for (let i = 0; i < HELD_ROWS; i++) {
      if (i) length += this.rows[i].distanceTo(this.rows[i - 1]);
      _t.subVectors(this.rows[Math.min(HELD_ROWS - 1, i + 1)], this.rows[Math.max(0, i - 1)]).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)).normalize();
      _v.crossVectors(_t, _u);
      for (let j = 0; j <= RADIAL; j++) {
        const a = (j / RADIAL) * Math.PI * 2;
        _p.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a));
        const k = i * (RADIAL + 1) + j;
        normal.setXYZ(k, _p.x, _p.y, _p.z);
        position.setXYZ(k, this.rows[i].x + _p.x * ROPE_R, this.rows[i].y + _p.y * ROPE_R, this.rows[i].z + _p.z * ROPE_R);
        uv.setY(k, length / (ROPE_R * LAY));
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
    uv.needsUpdate = true;
  }

  /** On la lâche : la boucle entière revient sur l'encolure. */
  release() {
    this.rope?.mesh.geometry.setDrawRange(0, Infinity);
    this.rope = null;
    this.mesh.visible = false;
    this.mesh.material = this.blank;
  }
}
