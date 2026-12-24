// Vieux bâtiments : ombre douce cuite dans les murs, fenêtres percées, toit qui fléchit, clôture de planches usées.
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { fakeDocument } from './fixtures/careCtx.js';

vi.mock('../src/game/textureAssets.js', async (original) => ({ ...(await original()), sharedTexture: () => new THREE.Texture() }));

const PLAN = { w: 10, d: 7, h: 3, roofH: 2.2, overhang: 0.5 };
let shade;
let cuts;
let windows;
let roofs;
let finish;
let pack;
let fences;
let facade;
let kit;
let props;

/** Les codes et les uniformes d'une matière après ses greffes, sur ceux de three. */
const compiled = (material) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(sh);
  return sh;
};

beforeAll(async () => {
  fakeDocument();
  shade = await import('../src/game/models/wallShade.js');
  cuts = await import('../src/game/models/wallCuts.js');
  windows = await import('../src/game/models/deepWindow.js');
  roofs = await import('../src/game/models/oldRoof.js');
  finish = await import('../src/game/models/finishBuilding.js');
  pack = await import('../src/game/models/packNormals.js');
  fences = await import('../src/game/models/boardFence.js');
  facade = await import('../src/game/models/facade.js');
  kit = await import('../src/game/models/exteriorKit.js');
  props = await import('../src/game/models/propKit.js');
});

const area = (geo) => {
  const p = geo.attributes.position;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) sum += new THREE.Triangle(a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, i + 1), c.fromBufferAttribute(p, i + 2)).getArea();
  return sum;
};

/** Un mur de façade de 20 cm, dont la face extérieure est au ras de la profondeur du plan. */
function frontWall(material = new THREE.MeshStandardMaterial()) {
  const geometry = new THREE.BoxGeometry(PLAN.w, PLAN.h, 0.2).toNonIndexed();
  const wall = new THREE.Mesh(geometry.translate(0, PLAN.h / 2, PLAN.d / 2), material);
  const root = new THREE.Group();
  root.add(wall);
  return { root, wall };
}

/** Moyenne d'une voie de l'ombre cuite sur les sommets de la face avant que keep(x, y) retient. */
function bakedMean({ geometry }, channel, keep) {
  const { position: p, normal: n, wallShade: s } = geometry.attributes;
  const values = [];
  for (let i = 0; i < p.count; i++) if (n.getZ(i) > 0.9 && keep(p.getX(i), p.getY(i))) values.push(s.array[i * 4 + channel] / 255);
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

describe('ombre douce cuite dans les murs', () => {
  const eave = PLAN.h - (PLAN.roofH / (PLAN.d / 2)) * PLAN.overhang;

  it("le mur est plus sombre sous l'avant-toit et à son pied qu'à mi-hauteur", () => {
    const { root, wall } = frontWall();
    shade.shadeWalls([root], PLAN, [wall.material]);
    const under = bakedMean(wall, 0, (x, y) => y > eave - 0.25 && y < eave);
    const middle = bakedMean(wall, 0, (x, y) => y > 0.55 && y < 1.75);
    const foot = bakedMean(wall, 0, (x, y) => y < 0.05);
    expect(under).toBeGreaterThan(middle + 0.2);
    expect(foot).toBeGreaterThan(middle + 0.1);
  });

  it("l'eau coule sous le bout des appuis, et la fenêtre ne perce que la face du dehors", () => {
    const unit = { at: [0, 1.6, PLAN.d / 2 + 0.11], w: 0.95, h: 1, shutters: false };
    const opening = windows.windowOpening(unit);
    const { root, wall } = frontWall();
    const whole = area(wall.geometry);
    shade.shadeWalls([root], { ...PLAN, openings: [opening] }, [wall.material]);
    const { hole, sill, y0 } = opening;
    expect(whole - area(wall.geometry)).toBeCloseTo((hole.u1 - hole.u0) * (hole.y1 - hole.y0), 3);
    const wet = bakedMean(wall, 1, (x, y) => Math.abs(x - sill.u1) < 0.02 && y < y0 && y > y0 - 0.4);
    const dry = bakedMean(wall, 1, (x, y) => Math.abs(x) > 3 && y < y0 && y > y0 - 0.6);
    expect(wet).toBeGreaterThan(dry + 0.25);
  });

  it('couper une face garde sa surface, et ne touche ni aux petites pièces ni aux faces couchées', () => {
    const lines = () => ({ u: [-1, 0.3, 2], y: [0.4, 1.1] });
    const wall = new THREE.BoxGeometry(6, 3, 0.2).toNonIndexed();
    const cut = cuts.cutFaces(wall, lines);
    expect(area(cut.geometry)).toBeCloseTo(area(wall), 4);
    expect(cut.geometry.attributes.position.count).toBeGreaterThan(wall.attributes.position.count);
    const knob = new THREE.BoxGeometry(0.2, 0.2, 0.2).toNonIndexed();
    expect(cuts.cutFaces(knob, () => ({ u: [0], y: [0] })).geometry.attributes.position.count).toBe(knob.attributes.position.count);
  });
});

describe('un bâtiment entier', () => {
  it("une pièce par matière, et la place de chaque vitre reste connue pour la lueur du soir", () => {
    const K = kit.facadeKit({ wall: 0xf3e7d3, shutter: 0x4f8796, door: 0x7a4a2c, roof: 0x5d6670 });
    const [lower, upper, group] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    group.add(lower, upper);
    const units = [-3, 3].map((x) => ({ at: [x, 1.7, PLAN.d / 2 + 0.11], w: 0.95, h: 1 }));
    upper.add(new THREE.Mesh(frontWall().wall.geometry, K.wall));
    for (const unit of units) windows.deepWindow(upper, K, unit);
    finish.finishBuilding({ lower, upper }, { glass: K.glass, walls: [K.wall], plan: { ...PLAN, openings: units.map(windows.windowOpening) } });
    const meshes = [];
    upper.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes.length).toBe(new Set(meshes.map((m) => m.material)).size);
    const { panes } = meshes.find((m) => m.material === K.glass).userData;
    expect(panes.map(({ at }) => at.x)).toEqual([-3, 3]);
    for (const { out } of panes) expect(out.z).toBeCloseTo(1);
  });

  it('ses normales tiennent sur quatre octets et regardent toujours du même côté', () => {
    const { root, wall } = frontWall();
    wall.rotation.y = 0.3;
    wall.updateMatrix();
    wall.geometry.applyMatrix4(wall.matrix);
    const before = wall.geometry.attributes.normal.clone();
    pack.packNormals(root);
    const { normal } = wall.geometry.attributes;
    expect(normal.array.byteLength).toBe(before.count * 4);
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < before.count; i++) expect(a.fromBufferAttribute(normal, i).angleTo(b.fromBufferAttribute(before, i))).toBeLessThan(0.006);
  });

  it('le toit a fléchi au milieu, pas aux pignons, et son bord a une épaisseur', () => {
    const K = kit.facadeKit({ wall: 0xf3e7d3, shutter: 0x4f8796, door: 0x7a4a2c, roof: 0x5d6670 });
    const g = new THREE.Group();
    roofs.oldRoof(g, K, { w: PLAN.w, d: PLAN.d, h: PLAN.roofH, wallH: PLAN.h });
    const high = new Map();
    g.traverse((o) => {
      if (!o.isMesh || o.material !== K.roof) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) < 1e-6) high.set(p.getX(i).toFixed(2), Math.max(p.getY(i), high.get(p.getX(i).toFixed(2)) ?? 0));
    });
    const line = [...high].map(([x, y]) => [Number(x), y]).sort((a, b) => a[0] - b[0]);
    const [end, middle] = [line[0][1], line[Math.floor(line.length / 2)][1]];
    expect(end - middle).toBeGreaterThan(0.05);
    expect(end - middle).toBeLessThan(0.3);
    expect(line.at(-1)[1]).toBeCloseTo(end, 5);
  });
});

describe('clôture de planches peintes', () => {
  const path = [[1.5, 5], [6, 5], [6, -5], [-6, -5], [-6, 5], [-1.5, 5]];

  function built() {
    const parent = new THREE.Group();
    const boards = [];
    const batch = { add: (geo, material, at) => boards.push({ geo, at }) };
    const posts = fences.fencePosts(path);
    fences.boardFence(parent, batch, { posts, rails: [0.55, 1.1], ground: () => 0, wood: new THREE.MeshStandardMaterial() });
    return { posts, boards, poles: parent.children[0] };
  }

  it('un poteau à chaque coin, et deux planches entre deux poteaux, clouées du côté des chevaux', () => {
    const { posts, boards, poles } = built();
    for (const corner of path) expect(posts.some((p) => p[0] === corner[0] && p[1] === corner[1])).toBe(true);
    expect(poles.count).toBe(posts.length);
    expect(boards.length).toBe((posts.length - 1) * 2);
    for (const { at } of boards) expect(Math.abs(at[0]) < 6 && Math.abs(at[2]) < 5).toBe(true);
  });

  it("la peinture s'en va au pied des poteaux, et chaque planche a passé à sa façon", () => {
    const { boards, poles } = built();
    const { position: p, wallShade: s } = poles.geometry.attributes;
    const wearAt = (test) => Math.max(...Array.from({ length: p.count }, (_, i) => (test(p.getY(i)) ? s.array[i * 4 + 1] : 0)));
    expect(wearAt((y) => y < 0.05)).toBeGreaterThan(wearAt((y) => y > 0.9 && y < 1.2) + 100);
    expect(new Set(boards.map(({ geo }) => geo.attributes.wallShade.array[0])).size).toBeGreaterThan(boards.length / 3);
  });

  it('le bois mis à nu ne se dessine que sur les boiseries, dans le sens du fil', () => {
    const program = (kind, opts) => compiled(facade.facadeMaterial(kind, 0xddd5c6, opts)).fragmentShader;
    expect(program('paint')).toContain('float fBare');
    expect(program('paint')).toContain('if (vWall.z > 0.5) fUv = fUv.yx;');
    expect(program('paint', { rotate: true })).not.toContain('if (vWall.z > 0.5)');
    expect(program('plaster')).not.toContain('float fBare');
  });

  it('un mur passe par plaques ; une porte garde sa couleur, avec le même programme ; un sol reste propre', () => {
    const [wall, door, ground] = [props.plastered(0xf4efe4), props.painted(0x35618a), facade.facadeMaterial('plaster', 0x8f8a80, { isWorn: false })];
    expect(compiled(wall).uniforms.facadeFade.value).toBeGreaterThan(0);
    expect(compiled(door).uniforms.facadeFade.value).toBe(0);
    expect(door.customProgramCacheKey()).toBe(wall.customProgramCacheKey());
    expect(compiled(door).fragmentShader).toBe(compiled(wall).fragmentShader);
    for (const stain of ['float fWorn', 'float fMud', 'float fMoss']) expect(compiled(ground).fragmentShader).not.toContain(stain);
  });
});
