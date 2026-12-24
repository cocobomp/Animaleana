// La grande animalerie, bâtie sans rendu : tous les rayons, les jouets, les gamelles ; rien ne dépasse des murs.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { keepShop } from '../src/game/models/avatarSeller.js';
import { BOWL_MODELS } from '../src/sim/petBowls.js';
import { SHELF_IDS, SHELVES, TREATS } from '../src/sim/petMarket.js';
import { PET_TOYS } from '../src/sim/petToys.js';

vi.setConfig({ testTimeout: 60000 });

let market;
let toys;
const MAX_VERTICES = 260000;
let bowls;
let plan;

beforeAll(async () => {
  const ctx2d = new Proxy({}, {
    get: (_, k) => {
      if (k === 'measureText') return () => ({ width: 40 });
      if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray((w | 0 || 1) * (h | 0 || 1) * 4), width: w, height: h });
      return () => ctx2d;
    },
  });
  globalThis.document ??= {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } },
    getElementById: () => null, createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }),
  };
  globalThis.window ??= { addEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  toys = await import('../src/game/models/petToyModels.js');
  bowls = await import('../src/game/models/petBowlModels.js');
  plan = await import('../src/game/town/petMarketPlan.js');
  market = await import('../src/game/town/petMarketModel.js');
}, 60000);

const boxOf = (object) => new THREE.Box3().setFromObject(object);

describe('les jouets et les gamelles', () => {
  it.each(Object.keys(PET_TOYS))('%s : posé au sol, à sa vraie taille', (id) => {
    for (const color of PET_TOYS[id].colors) {
      const mesh = toys.petToyModel(id, color);
      const box = boxOf(mesh);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.abs(box.min.y)).toBeLessThan(0.012);
      expect(size.y).toBeGreaterThan(toys.TOY_SIZE[id].h * 0.7);
      expect(size.y).toBeLessThan(toys.TOY_SIZE[id].h * 1.35);
      expect(Math.max(size.x, size.z) / 2).toBeLessThan(toys.TOY_SIZE[id].r * 1.35);
      toys.disposeToy(mesh);
    }
  });

  it.each(Object.keys(BOWL_MODELS))('gamelle %s : à son nom', (model) => {
    const group = bowls.petBowlModel({ model, color: 'sky', name: 'Perle' });
    expect(group.children).toHaveLength(2);
    expect(boxOf(group).max.y).toBeLessThan(0.13);
    bowls.disposeBowl(group);
  });

  it.each(Object.keys(BOWL_MODELS))('gamelle %s : son nom se lit en entier, rien ne passe devant', (model) => {
    const group = bowls.petBowlModel({ model, color: 'sky', name: 'Perle' });
    const label = group.children[1];
    group.updateMatrixWorld(true);
    const { position, normal } = label.geometry.attributes;
    const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).multiplyScalar(0.999);
      n.fromBufferAttribute(normal, i);
      const ray = new THREE.Raycaster(p.clone().addScaledVector(n, 0.05), n.clone().negate(), 0, 0.0495);
      expect(ray.intersectObject(group.children[0]), `${model} ${i}`).toHaveLength(0);
    }
    bowls.disposeBowl(group);
  });

  it.each(Object.keys(TREATS))('bocal %s : les friandises tiennent dans le verre', (id) => {
    const [full] = bowls.treatModel(id).children;
    const p = full.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (y > 0.03) expect(Math.hypot(x, z)).toBeLessThan(0.0625);
    }
  });
});

describe('le magasin', () => {
  it('se construit, tient dans ses murs et reste léger', () => {
    const m = market.petMarketModel('Animalerie');
    const { w, d } = market.PET_MARKET;
    let meshes = 0;
    m.detail.traverse((o) => { if (o.isMesh) meshes += 1; });
    expect(meshes).toBeLessThan(60);
    let vertices = 0;
    m.detail.traverse((o) => { if (o.isMesh) vertices += o.geometry.attributes.position.count; });
    expect(vertices).toBeLessThan(MAX_VERTICES);
    const inside = m.rects.slice(m.walls);
    for (const r of inside) {
      expect(Math.abs(r.lx) + r.hx).toBeLessThanOrEqual(w / 2);
      expect(Math.abs(r.lz) + r.hz).toBeLessThanOrEqual(d / 2);
    }
    m.update(1);
  });

  it('la vendeuse est entière dès le début, lève la main puis la repose', () => {
    const m = market.petMarketModel('Animalerie');
    const { host, seller } = m;
    for (const part of ['root', 'head', 'torso']) expect(seller[part], part).toBeInstanceOf(THREE.Object3D); // (keepShop)
    const isWhole = () => seller.root.traverse((o) => expect(o.quaternion.toArray().every(Number.isFinite), o.name).toBe(true));
    const hand = new THREE.Vector3();
    const handY = () => {
      seller.root.updateMatrixWorld(true);
      return seller.elbows[1].localToWorld(hand.set(0, -0.2, 0)).y;
    };
    isWhole();
    // (comme Interiors.updateRooms : c'est keepShop qui l'anime, à chaque image)
    const live = (n) => { for (let i = 0; i < n; i++) keepShop(seller, 1 / 30, null, m.hello); };
    live(1);
    const rest = handY();
    host.greet();
    live(40);
    expect(handY()).toBeGreaterThan(rest + 0.4);
    live(90);
    expect(handY()).toBeCloseTo(rest, 1);
    isWhole();
  });

  it('chaque rayon a sa place, et on s’y tient sans rien traverser', () => {
    const m = market.petMarketModel('Animalerie');
    const inside = m.rects.slice(m.walls);
    for (const id of SHELF_IDS) {
      const p = plan.SHELF_PLAN[id];
      expect(SHELVES[id].items.length).toBeGreaterThan(2);
      for (const r of inside) {
        const isOn = Math.abs(p.stand[0] - r.lx) < r.hx + 0.25 && Math.abs(p.stand[1] - r.lz) < r.hz + 0.25;
        expect(isOn, `${id} : la joueuse est dans un meuble`).toBe(false);
      }
    }
  });
});
