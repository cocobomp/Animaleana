// 🧺 Ce qui cache un nouveau-né dans la scène de la naissance (src/ui/minigames/birth3d.js) : une couverture propre (chien,
// chat) ou une brassée de paille (les autres). Ça remue dessous ; on la soulève du doigt, elle s'écarte, et il est là.

import * as THREE from 'three';
import { fabricTexture } from './petTextures.js';
import { strawFloorTexture } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CLOTH = { cols: 30, rows: 24, wide: 1.2, deep: 1.7, folds: 9 };
/** La couverture qu'on soulève : son bord monte, puis s'enroule vers l'arrière (rad). */
const CURL = { root: 1.15, tip: 2.3 };
const HEAP = { strands: 300, wide: 1.25 };
const STRAW_COLORS = [0xe2b648, 0xd9a83c, 0xf0c95e, 0xc99634, 0xeccb6a];
const AWAY_TIME = 0.55; // (s : une fois lâchée, elle glisse à côté)
const FOLLOW = 14;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (k) => k * k * (3 - 2 * k);

/** Suite de nombres au hasard, toujours la même. */
function rng(seed) {
  let s = (seed % 9973) * 7919 + 13;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Le commun : posée quelque part, elle remue (stir), se soulève (lift, 0 → 1), puis s'en va (away). */
class Cover {
  constructor(stage, { r, h, seed = 3 }) {
    Object.assign(this, { stage, r, h, stir: 0, lift: 0, shown: 0, gone: 0, isAway: false, time: seed });
    this.group = new THREE.Group();
    this.trash = [];
    stage.scene.add(this.group);
  }

  keep(x) {
    this.trash.push(x);
    return x;
  }

  place(x, y, z) {
    this.group.position.set(x, y, z);
    this.home = this.group.position.clone();
  }

  /** Le bord qu'on tient, dans le monde. */
  edge() {
    return this.group.localToWorld(this.grip());
  }

  away() {
    this.isAway = true;
  }

  /** Écartée pour de bon : plus rien ne cache le petit. */
  get isGone() {
    return this.gone >= 1;
  }

  /** Reposée pour le suivant. */
  reset() {
    Object.assign(this, { stir: 0, lift: 0, shown: 0, gone: 0, isAway: false });
    this.group.visible = true;
    this.group.position.copy(this.home);
    this.group.rotation.set(0, 0, 0);
  }

  update(dt) {
    this.time += dt;
    this.shown += (this.lift - this.shown) * Math.min(1, dt * FOLLOW);
    if (this.isAway && this.gone < 1) this.gone = Math.min(1, this.gone + dt / AWAY_TIME);
    this.shape(smooth(clamp01(this.gone)));
  }

  dispose() {
    this.stage.scene.remove(this.group);
    for (const x of this.trash) x.dispose?.();
  }
}

/** La couverture : un tissu posé en dôme sur le petit, avec ses plis ; soulevée, elle s'enroule vers sa maman. */
class Blanket extends Cover {
  constructor(stage, o) {
    super(stage, o);
    const { cols, rows } = CLOTH;
    const geo = this.keep(new THREE.PlaneGeometry(1, 1, cols, rows));
    const tex = this.keep(fabricTexture('plaid', o.colors ?? ['#8fb7c9', '#f4efe2', '#d98c7a'], 9));
    tex.repeat.set(2, 2);
    this.mesh = new THREE.Mesh(geo, this.keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide })));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.shape(0);
  }

  /** La hauteur du tissu au-dessus du petit, en (x, z) (repère de la couverture). */
  dome(x, z) {
    const { r, h, time, stir } = this;
    const wx = Math.sin(time * 5.1) * 0.16 * r * stir;
    const wz = Math.cos(time * 3.7) * 0.12 * r * stir;
    const d = Math.hypot(x - wx, (z - wz) * 1.1) / r;
    const bump = Math.exp(-d * d * 1.9) * h * (1 + stir * 0.22 * Math.sin(time * 7.3));
    const a = Math.atan2(z, x);
    const fold = Math.sin(a * CLOTH.folds + 1.3 * Math.sin(a * 2)) * 0.05 * h * smooth(clamp01((d - 0.35) / 0.5)) * (1 - 0.6 * clamp01(d - 1));
    return Math.max(0.006, bump + fold + 0.01);
  }

  shape(gone) {
    const { cols, rows, wide, deep } = CLOTH;
    const p = this.mesh.geometry.attributes.position;
    const { r, shown: k } = this;
    const W = r * wide * 2;
    const D = r * deep;
    const step = D / rows;
    let y = 0;
    let z = -D / 2;
    for (let j = 0; j <= rows; j++) {
      const s = j / rows; // (0 : le bord du fond, posé ; 1 : le bord qu'on tient)
      const turn = k * (CURL.root + CURL.tip * s * s);
      if (j > 0) {
        y += Math.sin(turn) * step;
        z += Math.cos(turn) * step;
      }
      const flat = -D / 2 + D * s;
      for (let i = 0; i <= cols; i++) {
        const x = (i / cols - 0.5) * W * (1 - 0.18 * k * s);
        const up = this.dome(x, flat) * (1 - smooth(k));
        const sag = -0.1 * r * k * s * Math.cos((i / cols - 0.5) * Math.PI * 3);
        p.setXYZ(j * (cols + 1) + i, x, y + up + sag, z);
      }
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    // (lâchée, elle glisse derrière elle et se tasse)
    this.group.position.copy(this.home ?? V(0, 0, 0)).add(V(-gone * r * 2.6, gone * r * 0.25 * Math.sin(gone * Math.PI), -gone * r * 0.8));
    this.group.scale.setScalar(1 - 0.35 * gone);
    this.group.visible = gone < 1;
  }

  grip() {
    const { cols, rows } = CLOTH;
    return V(0, 0, 0).fromBufferAttribute(this.mesh.geometry.attributes.position, rows * (cols + 1) + Math.round(cols * 0.62));
  }
}

/** La brassée de paille : un tas de brins dorés ; soulevée, elle part d'un bloc et retombe à côté du nid. */
class Straw extends Cover {
  constructor(stage, o) {
    super(stage, o);
    const { r, h } = this;
    const core = new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = core.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const w = 0.86 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2.2);
      p.setXYZ(i, p.getX(i) * r * w, p.getY(i) * h * 0.86, p.getZ(i) * r * w);
    }
    core.computeVertexNormals();
    const tex = this.keep(strawFloorTexture());
    tex.repeat.set(1.6, 1);
    this.heap = new THREE.Group();
    this.heap.add(new THREE.Mesh(this.keep(core), this.keep(new THREE.MeshStandardMaterial({ map: tex, color: 0xffdf96, roughness: 1 }))), this.strands(o.seed ?? 3));
    this.heap.traverse((m) => {
      m.castShadow = m.isMesh;
      m.receiveShadow = m.isMesh;
    });
    this.group.add(this.heap);
    this.shape(0);
  }

  strands(seed) {
    const { r, h } = this;
    const n = rng(seed + 7);
    const inst = new THREE.InstancedMesh(this.keep(new THREE.BoxGeometry(1, 1, 1)), this.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 })), HEAP.strands);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    for (let i = 0; i < HEAP.strands; i++) {
      const a = n() * Math.PI * 2;
      const d = Math.sqrt(n()) * HEAP.wide;
      const top = d < 1 ? Math.sqrt(1 - d * d) * h * 0.88 : 0;
      e.set((n() - 0.5) * 0.7, n() * Math.PI, (n() - 0.5) * 0.7 - (d < 1 ? Math.cos(a) * d * 0.5 : 0));
      const w = r * (0.012 + n() * 0.008);
      m.compose(V(Math.cos(a) * d * r * 0.92, top + w, Math.sin(a) * d * r * 0.92), q.setFromEuler(e), V(r * (0.3 + n() * 0.5), w, w));
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, c.setHex(STRAW_COLORS[i % STRAW_COLORS.length]));
    }
    this.keep({ dispose: () => inst.dispose() });
    return inst;
  }

  shape(gone) {
    const { heap, r, h, stir, time, shown: k } = this;
    const wob = stir * (1 - k);
    heap.scale.set(1 + 0.05 * wob * Math.sin(time * 6.1), 1 + 0.16 * wob * Math.sin(time * 7.7), 1 + 0.05 * wob * Math.cos(time * 5.3));
    // (dans les bras : elle monte et penche ; lâchée : elle retombe à côté, en arrondi)
    const up = k * h * 2.3 * (1 - gone);
    heap.position.set(-k * r * 0.5 - gone * r * 1.9, up + Math.sin(gone * Math.PI) * h * 0.6, -k * r * 0.25);
    heap.rotation.set(0.05 * wob * Math.sin(time * 4.3), 0, 0.45 * k * (1 - gone) + 0.05 * wob * Math.sin(time * 5.7));
    heap.scale.multiplyScalar(1 - 0.25 * gone);
  }

  grip() {
    return V(this.heap.position.x + this.r * 0.55, this.heap.position.y + this.h * 0.35, this.r * 0.55);
  }
}

/** kind : 'blanket' | 'straw' ; r, h : ce qu'elle doit cacher (rayon et hauteur, m). */
export function buildCover(stage, kind, o) {
  return kind === 'straw' ? new Straw(stage, o) : new Blanket(stage, o);
}
