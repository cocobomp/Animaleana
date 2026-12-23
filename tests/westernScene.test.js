// Le western en 3D, sans écran : l'arène, le parc à veaux, les obstacles du country, la corde du lasso d'un état à l'autre,
// et tout ce qui se libère à la fin.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

const HW = 20;
const HD = 13;
let m;

beforeAll(async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window ??= { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 10 })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document ??= {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {}, contains: () => false } }, getElementById: () => null,
    createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }),
  };
  globalThis.matchMedia ??= () => ({ matches: true });
  const load = (name) => import(`../src/game/western/${name}.js`);
  const names = ['arenaModel', 'WesternArena', 'calfPen', 'countryProps', 'lassoRope', 'guidePath', 'spinRing', 'aimRing', 'barrelModel', 'cowboyHat', 'countryAssist', 'ghostRider'];
  m = Object.assign({}, ...(await Promise.all(names.map(load))));
}, 60000);

/** Une arène réduite à ce que les obstacles demandent. */
function fakeArena() {
  const root = new THREE.Group();
  const walls = [];
  return { root, walls, add: (o) => { root.add(o); return o; }, block: (c) => { walls.push(c); return c; }, unblock: (c) => walls.splice(walls.indexOf(c), 1) };
}
const boxOf = (o) => {
  o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o);
};
const meshes = (o) => {
  const list = [];
  o.traverse((x) => { if (x.isMesh) list.push(x); });
  return list;
};

/** Un cheval d'un seul os, à sa place dans le monde, et la peau qui le suit. */
function boneHorse(x, z, heading) {
  const root = new THREE.Group();
  root.position.set(x, 0.4, z);
  root.rotation.y = heading;
  const bone = new THREE.Bone();
  bone.position.y = 1;
  const geometry = new THREE.BoxGeometry(0.4, 0.4, 2);
  const { count } = geometry.attributes.position;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const coatMesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  coatMesh.add(bone);
  root.add(coatMesh);
  root.updateMatrixWorld(true);
  coatMesh.bind(new THREE.Skeleton([bone]));
  return { root, model: { coatMesh } };
}

describe('les petits mots à l\'écran', () => {
  it('ni ponctuation seule à la ligne, ni mot composé coupé', async () => {
    const { keepTogether } = await import('../src/ui/westernHud.js');
    expect(keepTogether('Trop de côté, mets-toi derrière lui !')).toBe('Trop de côté, mets\u2011toi derrière lui\u00a0!');
    expect(keepTogether('Tonneau 1 ! −0,56 s')).toBe('Tonneau 1\u00a0! −0,56 s');
  });
});

describe('les ombres sur téléphone', () => {
  it("l'arène en porte avec le décor de la ferme, sans ce qui bouge", async () => {
    const { StillShadows } = await import('../src/game/farmShadows.js');
    const [farm, arena, horse] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    arena.userData.standsStill = true;
    const scene = new THREE.Scene().add(farm, arena, horse);
    let drawn = [];
    const shadowMap = { render: () => { drawn = [farm, arena, horse].map((o) => o.visible); } };
    new StillShadows({ shadowMap }, { group: farm, sun: { shadow: { mapSize: new THREE.Vector2() } } });
    shadowMap.needsUpdate = true;
    shadowMap.render([], scene, null);
    expect(drawn).toEqual([true, true, false]);
    expect(horse.visible).toBe(true);
  });

  it('les veaux prêtés font de l\'ombre comme les animaux de la ferme', async () => {
    const { CastBlobs } = await import('../src/game/castBlobs.js');
    const { LassoSession } = await import('../src/game/western/LassoSession.js');
    const calf = { root: new THREE.Group(), position: new THREE.Vector3(), heading: 0, scale: 0.6, data: { species: 'cow', look: { bodyLen: 1.6 } } };
    const session = Object.assign(Object.create(LassoSession.prototype), { herd: { calves: [{ e: calf }] } });
    const player = { root: new THREE.Group(), position: new THREE.Vector3() };
    const game = { entities: new Map(), helpers: new Map(), player, scene: new THREE.Scene(), activities: { session } };
    expect(CastBlobs.prototype.bodies.call({}, game).map((b) => b.kind)).toEqual(['cow', 'person']);
  });
});

describe('le fantôme des tonneaux', () => {
  it('la même silhouette, à la place du meilleur passage ; effacée tout près, et rien ne reste ensuite', () => {
    const scene = new THREE.Scene();
    const mount = boneHorse(3, -2, 0.7);
    const player = { mount, root: mount.root, avatar: null };
    const track = [10, 5, 1.6, 11, 5, 1.6, 12, 5, 1.6];
    const ghost = new m.GhostRider({ scene, player }, track, ({ x, z }) => ({ x: x - 1, z: z + 1 }));
    const [twin] = ghost.twins;
    expect(twin.visible).toBe(false);
    ghost.at(0.2);
    expect(twin.visible).toBe(true);
    expect(ghost.material.uniforms.uAlpha.value).toBe(1);
    scene.updateMatrixWorld(true);
    twin.onBeforeRender();
    const seen = new THREE.Vector3();
    const middle = new THREE.Vector3();
    const { count } = twin.geometry.attributes.position;
    for (let i = 0; i < count; i++) middle.addScaledVector(twin.getVertexPosition(i, seen).applyMatrix4(twin.matrixWorld), 1 / count);
    expect(middle.x).toBeCloseTo(10, 3); // (11 dans l'arène)
    expect(middle.z).toBeCloseTo(6, 3);
    expect(middle.y).toBeCloseTo(0.4, 3);
    const nose = twin.getVertexPosition(0, seen).applyMatrix4(twin.matrixWorld).clone().sub(middle).setY(0).normalize();
    const own = mount.model.coatMesh.getVertexPosition(0, new THREE.Vector3()).applyMatrix4(mount.model.coatMesh.matrixWorld).sub(mount.root.position).setY(0).normalize();
    expect(own.applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.6 - 0.7).distanceTo(nose)).toBeLessThan(0.001);
    mount.root.position.set(10.2, 0.4, 6);
    ghost.at(0.2);
    expect(ghost.material.uniforms.uAlpha.value).toBe(0);
    ghost.at(9);
    expect(twin.visible).toBe(false);
    ghost.dispose();
    expect(scene.children.length).toBe(0);
  });
});

describe('l\'arène', () => {
  it('des rondins posés au sol, autour de la piste, en peu de morceaux', () => {
    const decor = m.arenaDecorModel(HW, HD, { gate: 'WESTERN', town: 'RODÉO' });
    const box = boxOf(decor);
    expect(box.min.y).toBeGreaterThan(-0.2);
    expect(box.max.x).toBeGreaterThan(HW - 0.2);
    expect(box.min.x).toBeLessThan(-HW + 0.2);
    expect(meshes(decor).length).toBeLessThan(40);
  });

  it('le parc à veaux tient dans son coin, le portillon le ferme puis s\'ouvre vers la piste', () => {
    const arena = fakeArena();
    const pen = new m.CalfPen(arena);
    const box = boxOf(arena.root);
    expect(box.min.y).toBeGreaterThan(-0.2);
    expect(box.max.x).toBeLessThan(m.PEN.x1 + 0.6);
    const shut = boxOf(pen.leaf);
    expect(shut.min.z).toBeGreaterThan(m.PEN.gateZ - m.PEN.gateHalf - 0.1);
    expect(shut.max.z).toBeLessThan(m.PEN.gateZ + m.PEN.gateHalf + 0.2);
    pen.swing(true);
    for (let i = 0; i < 90; i++) pen.update(1 / 30);
    expect(boxOf(pen.leaf).max.z).toBeLessThan(m.PEN.gateZ - m.PEN.gateHalf + 0.6);
    expect(arena.walls).toHaveLength(2);
  });
});

describe('le parcours country', () => {
  it('tout est posé dans la carrière ; le portail s\'ouvre et laisse passer', () => {
    const arena = fakeArena();
    const props = new m.CountryProps(arena);
    const box = boxOf(arena.root);
    expect(box.min.y).toBeGreaterThan(-0.2);
    expect(Math.max(Math.abs(box.min.x), box.max.x)).toBeLessThan(HW);
    expect(Math.max(Math.abs(box.min.z), box.max.z)).toBeLessThan(HD);
    expect(meshes(arena.root).length).toBeLessThan(28);
    const before = arena.walls.length;
    props.swing(true);
    expect(arena.walls).toHaveLength(before - 1);
    for (let i = 0; i < 90; i++) props.update(1 / 30);
    expect(boxOf(props.leaf).min.x).toBeLessThan(9 - 2);
  });

  it('le chemin doré va du cheval à la figure', () => {
    const root = new THREE.Group();
    const guide = new m.GuidePath(root);
    const gate = { id: 'gate', at: { x: 10.9, z: -8.6 }, heading: -Math.PI / 2 };
    guide.show(m.wayTo(gate, { x: 16.6, z: -8.6, heading: -Math.PI / 2 }));
    const box = boxOf(guide.mesh);
    expect(box.max.x).toBeLessThan(16.6);
    expect(box.min.x).toBeLessThan(7);
    guide.show(null);
    expect(guide.mesh.visible).toBe(false);
  });
});

describe('le lasso', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const body = { hand: V(0, 2.3, 0), horn: V(0, 1.4, 0.4), heading: 0, scale: 1, floor: 0, neck: { c: V(0, 0.9, 5), axis: V(0, 0.4, 1).normalize(), r: 0.16 } };
  const run = (rope, seconds, until = null) => {
    const news = [];
    for (let i = 0; i < seconds * 60; i++) {
      const n = rope.update(1 / 60, body);
      if (n) news.push(n);
      if (n === until && until) break;
    }
    return news;
  };
  const isFinite3 = (rope) => [rope.loop, rope.line].every((r) => r.points.every((p) => Number.isFinite(p.x + p.y + p.z)));

  it('tourne au-dessus de la tête, vole jusqu\'au cou et s\'y resserre', () => {
    const rope = new m.LassoRope(new THREE.Group());
    rope.power = 1;
    rope.go('spin');
    expect(run(rope, 2).filter((n) => n === 'turn').length).toBeGreaterThanOrEqual(3);
    expect(boxOf(rope.loop.mesh).min.y).toBeGreaterThan(1.8);
    rope.fly(body.neck.c, 0.5, true);
    expect(run(rope, 1, 'landed')).toContain('landed');
    expect(rope.pose.c.distanceTo(body.neck.c)).toBeLessThan(0.2);
    rope.go('neck');
    run(rope, 0.5);
    expect(rope.pose.a).toBeCloseTo(body.neck.r, 2);
    expect(rope.line.points[0].distanceTo(body.horn)).toBeLessThan(0.01);
    expect(isFinite3(rope)).toBe(true);
  });

  it('ratée : elle tombe sur le sable, jamais dessous, et revient dans la main', () => {
    const rope = new m.LassoRope(new THREE.Group());
    rope.fly(V(1, 0, 6), 0.5, false);
    run(rope, 1, 'landed');
    rope.drop();
    expect(run(rope, 2, 'ready')).toContain('ready');
    expect(rope.isBusy).toBe(false);
    for (const p of [...rope.loop.points, ...rope.line.points]) expect(p.y).toBeGreaterThan(0);
    expect(isFinite3(rope)).toBe(true);
  });
});

describe('à la fin', () => {
  it('tout se libère : géométries, matières et textures', () => {
    const arena = fakeArena();
    new m.CountryProps(arena);
    new m.SpinRing(arena.root);
    new m.AimRing(arena.root);
    new m.GuidePath(arena.root);
    const freed = new Set();
    const list = meshes(arena.root);
    for (const x of list) x.geometry.addEventListener('dispose', () => freed.add(x.geometry));
    m.disposeTree(arena.root);
    expect(freed.size).toBe(new Set(list.map((x) => x.geometry)).size);
  });

  it('chaque épreuve range tout en se fermant (rien ne masque le drapeau « ended » de Session.end)', async () => {
    await import('../src/game/western/index.js');
    const { SESSION_TYPES } = await import('../src/game/Activities.js');
    for (const type of ['barrels', 'lasso', 'country']) {
      const s = Object.create(SESSION_TYPES[type].cls.prototype);
      let cleaned = 0;
      const nothing = () => {};
      Object.assign(s, {
        scripted: [], group: new THREE.Group(), hud: { remove: nothing }, mgr: {}, cleanup: () => { cleaned += 1; },
        game: { scene: { remove: nothing }, ui: { refresh: nothing } },
      });
      s.end(true);
      s.end(true);
      expect(cleaned, type).toBe(1);
    }
  }, 60000);
});
