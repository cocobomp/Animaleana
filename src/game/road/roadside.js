// Les bords de la route : des tronçons de paysage (arbres de la ferme, haies, clôtures, herbes, poteaux, panneaux) qui
// défilent. Un tronçon passé derrière nous revient devant ; s'il a changé de pays entre-temps, il est replanté.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { CONTACT_OPACITY, contactShadows } from '../contactShadows.js';
import { gfx } from '../gfx.js';
import { grassField } from '../models/grassField.js';
import { woodsOf } from '../models/essences.js';
import { hasNatureKit, kitBushes, kitForest } from '../models/natureKit.js';
import { bushes, forest, tintHSL } from '../models/nature.js';
import { snowCap } from '../models/snowCap.js';
import { roadsideHeight } from './roadGround.js';
import { copies, delineators, phoneLine, roadSign } from './roadSigns.js';

export const CHUNK = 140;
const CHUNKS = 4;
const BEHIND = 110;
const POST_STEP = 3.5;
const POLE_STEP = 46.667;
const RAILS = [0.42, 0.78, 1.12];
const DRY_GRASS = 0xb9a774;
const PINES = { winter: 0.4, other: 0.18 };
const DRY = { spring: 0.08, summer: 0.18, autumn: 0.3, winter: 0.45 };
// Arbres près de la route et au loin, haies et touffes d'herbe d'un tronçon, selon la qualité.
const COUNT = {
  high: { near: 14, far: 46, bush: 20, grass: 900 },
  low: { near: 9, far: 24, bush: 12, grass: 330 },
};
const SIGNS = ['town', 'bend', 'deer', 'limit'];

/** Libère un décor (sauf les textures partagées). */
export function disposeDecor(root) {
  root.traverse((o) => {
    if (!o.isMesh && !o.isLineSegments) return;
    o.geometry.dispose();
    o.userData.maskTex?.dispose();
    for (const m of [].concat(o.material)) {
      if (m.map && !m.map.userData?.shared) m.map.dispose();
      if (m.normalMap && !m.normalMap.userData?.shared) m.normalMap.dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
}

/** Clôture de bois : poteaux et lisses grises le long de x, sur tout un tronçon. */
function fence(x, isTrail) {
  const g = new THREE.Group();
  const wood = snowCap(new THREE.MeshStandardMaterial({ color: 0x81766a, roughness: 0.95 }), { threshold: 0.4 });
  const y = roadsideHeight(x, isTrail);
  const posts = [];
  const rails = [];
  for (let z = 0; z < CHUNK; z += POST_STEP) {
    const lean = Math.sin(z * 12.7 + x) * 0.04;
    posts.push({ x, y: y + 0.55, z, tilt: lean, r: z });
    for (const [k, h] of RAILS.entries()) rails.push({ x: x + 0.07, y: y + h + lean * 0.5, z: z + POST_STEP / 2, tilt: Math.sin(z * 3.1 + k * 5) * 0.008 });
  }
  g.add(copies(new THREE.CylinderGeometry(0.065, 0.075, 1.5, 8), wood, posts));
  g.add(copies(new THREE.CylinderGeometry(0.04, 0.045, POST_STEP + 0.15, 7).rotateX(Math.PI / 2), wood, rails));
  return g;
}

export class Roadside {
  /**
   * scene ; opts : { isTrail, season, clearSide (-1 ou 1 : côté des haltes), signText, landAt() } ; landAt : le pays
   * traversé maintenant { place, tree (part d'arbres), meadow (couleur), snowable, white }.
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.opts = opts;
    this.rng = mulberry32(opts.seed ?? 11);
    this.planted = 0;
    this.chunks = [];
    for (let i = 0; i < CHUNKS; i++) this.chunks.push(this.plant(-BEHIND + i * CHUNK));
  }

  /** Plante un tronçon qui commence en z. */
  plant(z) {
    const land = this.opts.landAt();
    const root = new THREE.Group();
    const stopSide = new THREE.Group();
    root.add(stopSide);
    root.position.z = z;
    const n = this.planted++;
    this.plantTrees(root, stopSide, land);
    this.plantEdges(root, stopSide, land, n);
    this.scene.add(root);
    return { root, stopSide, land };
  }

  spots(count, [from, to], sizes, side = 0) {
    const { rng } = this;
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = side || (rng() < 0.5 ? -1 : 1);
      const x = s * (from + rng() ** 1.5 * (to - from));
      out.push({ x, y: roadsideHeight(x, this.opts.isTrail), z: rng() * CHUNK, s: sizes[0] + rng() * (sizes[1] - sizes[0]), r: rng() * Math.PI * 2 });
    }
    return out;
  }

  woods(list, land, { near, mix }) {
    if (!list.length) return new THREE.Group();
    const { season } = this.opts;
    const type = land.place.trees;
    if (!hasNatureKit()) return forest(mix ? 'pine' : woodsOf(type).like, list, season, land.white);
    return kitForest(type, list, season, land.white, land.snowable, { lodFrom: near ? Infinity : 0, variants: near ? 0 : 2, mix });
  }

  plantTrees(root, stopSide, land) {
    const { season, clearSide, isTrail, bothSides } = this.opts;
    const count = COUNT[gfx.quality === 'high' ? 'high' : 'low'];
    const { besides } = woodsOf(land.place.trees);
    const others = besides ? PINES[season] ?? PINES.other : 0;
    const near = isTrail ? [6, 24] : [10.5, 28];
    const contacts = [];
    for (const side of [-1, 1]) {
      const parent = bothSides || side === clearSide ? stopSide : root;
      const list = this.spots(Math.round((count.near / 2) * land.tree), near, [0.8, 1.35], side);
      const cut = Math.round(list.length * others);
      parent.add(this.woods(list.slice(0, cut), land, { near: true, mix: besides?.mix }), this.woods(list.slice(cut), land, { near: true }));
      if (list.length) parent.add(contactShadows(list.map((p) => ({ x: p.x, z: p.z, radius: p.s * 1.7 })), (x) => roadsideHeight(x, isTrail)));
    }
    root.traverse((o) => { if (o.material?.opacity === CONTACT_OPACITY) contacts.push(o); });
    for (const o of contacts) o.material.opacity = CONTACT_OPACITY * (1 - 0.6 * gfx.snow.value);
    const far = this.spots(Math.round(count.far * land.tree), [30, 150], [0.9, 1.5]);
    const cut = Math.round(far.length * others);
    root.add(this.woods(far.slice(0, cut), land, { near: false, mix: besides?.mix }), this.woods(far.slice(cut), land, { near: false }));
  }

  plantEdges(root, stopSide, land, n) {
    const { season, clearSide, isTrail, signText, bothSides } = this.opts;
    const { rng } = this;
    const count = COUNT[gfx.quality === 'high' ? 'high' : 'low'];
    // D'un côté une clôture de pré, de l'autre une haie champêtre ; ça change d'un tronçon à l'autre.
    const hedgeSide = n % 2 ? 1 : -1;
    const at = isTrail ? 3.6 : 8.6;
    const parentOf = (side) => (bothSides || side === clearSide ? stopSide : root); // (bothSides : dégagé des deux côtés — src/game/town/TownRoad.js)
    parentOf(-hedgeSide).add(fence(-hedgeSide * at, isTrail));
    const hedge = [];
    for (let z = 0; z < CHUNK; z += 1.5) {
      if (Math.sin(z * 0.09 + n * 2) < -0.55) continue; // (des trouées)
      const x = hedgeSide * (at + 0.6 + rng() * 0.8);
      hedge.push({ x, y: roadsideHeight(x, isTrail), z, s: 1.0 + rng() * 0.75, r: rng() * 6.28 });
    }
    const loose = this.spots(count.bush, [isTrail ? 4 : 10, 60], [0.6, 1.2]);
    const color = tintHSL(new THREE.Color(land.white ? 0x4e7a3a : land.meadow), 0.02, 0, -0.13).getHex();
    const shrubs = (list) => (hasNatureKit() ? kitBushes(list, color, season, land.white, land.snowable) : bushes(list, color, land.white));
    parentOf(hedgeSide).add(shrubs(hedge));
    root.add(shrubs(loose));
    // Herbes hautes du bas-côté et du fossé.
    const tufts = this.spots(count.grass, isTrail ? [1.5, 7] : [4.9, 9.5], [1, 2.1]);
    const tuftColor = land.white ? DRY_GRASS : tintHSL(new THREE.Color(land.meadow), 0.012, -0.04, -0.02).getHex();
    root.add(grassField(tufts, tuftColor, { dry: DRY[season] ?? 0.15 }));
    if (isTrail) return;
    const posts = [];
    for (let z = 0; z < CHUNK; z += 35) for (const x of [-4.7, 4.7]) posts.push({ x, y: roadsideHeight(x) - 0.02, z: z + 6, tilt: Math.sin(z + x) * 0.03 });
    root.add(delineators(posts));
    root.add(phoneLine(12.5, roadsideHeight(12.5), [0, POLE_STEP, POLE_STEP * 2], POLE_STEP));
    if (typeof document === 'undefined') return;
    const sign = roadSign(SIGNS[n % SIGNS.length], signText);
    sign.position.set(-5.5, roadsideHeight(-5.5), 60);
    sign.rotation.y = -0.08;
    stopSide.add(sign);
  }

  /** Avance de step mètres ; keepClear ([z0, z1] ou null) : la halte, dont le côté est dégagé. */
  move(step, keepClear) {
    for (let i = 0; i < this.chunks.length; i++) {
      let c = this.chunks[i];
      c.root.position.z -= step;
      if (c.root.position.z < -BEHIND - CHUNK) {
        const z = c.root.position.z + CHUNK * CHUNKS;
        if (c.land !== this.opts.landAt()) {
          this.remove(c);
          c = this.plant(z);
          this.chunks[i] = c;
        } else c.root.position.z = z;
        c.stopSide.visible = true;
      }
      const z = c.root.position.z;
      if (keepClear && z < keepClear[1] && z + CHUNK > keepClear[0]) c.stopSide.visible = false;
    }
  }

  show(on) {
    for (const c of this.chunks) c.root.visible = on;
  }

  remove(c) {
    c.root.removeFromParent();
    disposeDecor(c.root);
  }

  dispose() {
    for (const c of this.chunks) this.remove(c);
    this.chunks = [];
  }
}
