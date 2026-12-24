// Dans un bâtiment, vu en coupe (src/game/insideView.js) : seule la pièce se dessine, les murs entre la caméra et le
// joueur s'effacent, le nombre de lumières ne change pas, et tout redevient comme avant en sortant.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

const any = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
  set: () => true,
});
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => any }) };

let interiors;
let InsideView;
let INSIDE_LAYER;
beforeAll(async () => {
  interiors = await import('../src/game/Interiors.js');
  ({ InsideView, INSIDE_LAYER } = await import('../src/game/insideView.js'));
});

const BUILDINGS = ['stable', 'house', 'tackroom', 'petshop', 'refuge', 'vet', 'pethouse'];
const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });

function game() {
  interiors.setStableExt(0);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 8, 80);
  const world = {
    group: new THREE.Group(), sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), placeShadowLight() {},
    heightAt: () => 0, colliders: [], interactables: [], camVolumes: [], clearZones: [],
  };
  interiors.buildInteriors(world, world.group, true);
  const player = { root: new THREE.Group(), position: new THREE.Vector3() };
  player.root.add(new THREE.Mesh());
  scene.add(world.group, world.sun, world.hemi, player.root);
  return { scene, world, player, camera: new THREE.PerspectiveCamera(), mgmt: { active: false }, renderer: { shadowMap: {} } };
}

const NOON = { day: 1, clear: 1 };
const shown = (g, o) => g.camera.layers.test(o.layers);
/** La caméra au point (lx, lz) du repère du bâtiment. */
function look(g, b, lx, lz) {
  const p = toWorld(b, lx, lz);
  g.camera.position.set(p.x, 4, p.z);
}

describe('la pièce vue en coupe', () => {
  it('chaque bâtiment a son intérieur ; seuls le bâtiment, le joueur et les lumières se dessinent', () => {
    const g = game();
    const view = new InsideView(g);
    const tree = new THREE.Mesh();
    g.world.group.add(tree);
    for (const id of BUILDINGS) {
      const b = g.world.interiors[id];
      view.show(b);
      look(g, b, 0, b.d / 2 + 3);
      view.frame(0.016, NOON);
      expect(shown(g, tree), id).toBe(false);
      expect(shown(g, g.player.root.children[0]), id).toBe(true);
      for (const l of [g.world.sun, g.world.hemi]) expect(shown(g, l), id).toBe(true); // (leur nombre reste le même)
      expect(b.shell.group.visible, id).toBe(true);
      expect(shown(g, b.shell.sides.back.children[0]), id).toBe(true);
      expect(b.model.upper.visible, id).toBe(false);
    }
  });

  it('le lieu rechargé pendant qu\'on est dedans (retour à la ferme, langue changée) : on voit le dehors', () => {
    const g = game();
    const view = new InsideView(g);
    view.show(g.world.interiors.petshop);
    view.frame(0.016, NOON);
    const rig = { dist: 3, pitch: 0.3 };
    const { onPlaceLoaded, leaveRoom } = interiors.Interiors.prototype;
    onPlaceLoaded.call({ world: {}, view, game: { rig }, inside: 'petshop', outdoorView: { dist: 7, pitch: 0.5 }, leaveRoom });
    view.frame(0.016, NOON);
    const tree = new THREE.Mesh();
    expect(shown(g, tree)).toBe(true);
    expect(rig).toEqual({ dist: 7, pitch: 0.5 });
  });

  it('les murs entre la caméra et la pièce s\'effacent, les autres montent jusqu\'au plafond', () => {
    const g = game();
    const view = new InsideView(g);
    const b = g.world.interiors.house;
    view.show(b);
    const sides = () => Object.entries(b.shell.sides).filter(([, s]) => s.visible).map(([n]) => n).sort();
    look(g, b, 0, b.d / 2 + 3);
    view.frame(0.016, NOON);
    expect(sides()).toEqual(['back', 'left', 'right']);
    expect(b.model.doorHinge.visible).toBe(false); // (la porte part avec la façade)
    look(g, b, b.w / 2 + 3, 0);
    view.frame(0.016, NOON);
    expect(sides()).toEqual(['back', 'front', 'left']);
    expect(b.model.doorHinge.visible).toBe(true);
    expect(b.shell.ceiling.visible).toBe(false);
    g.rig = { mode: 'first' }; // (par les yeux du joueur : les quatre murs et le plafond)
    view.frame(0.016, NOON);
    expect(sides()).toEqual(['back', 'front', 'left', 'right']);
    expect(b.shell.ceiling.visible).toBe(true);
    const box = new THREE.Box3().setFromObject(b.shell.sides.back);
    expect(box.max.y - b.model.group.position.y).toBeGreaterThan(2.7);
  });

  it('un animal dans la pièce se voit, pas celui resté dehors (ni son étiquette)', () => {
    const g = game();
    const view = new InsideView(g);
    const b = g.world.interiors.refuge;
    const animal = (lx, lz) => {
      const e = { root: new THREE.Group() };
      e.root.add(new THREE.Mesh());
      const p = toWorld(b, lx, lz);
      e.root.position.set(p.x, 0, p.z);
      g.scene.add(e.root);
      return e;
    };
    const near = animal(1, 1);
    const far = animal(0, b.d / 2 + 6);
    expect(view.hides(far)).toBe(false); // (dehors : on voit tout le monde)
    view.show(b);
    view.frame(0.016, NOON);
    expect([view.hides(near), view.hides(far)]).toEqual([false, true]);
    expect([shown(g, near.root.children[0]), shown(g, far.root.children[0])]).toEqual([true, false]);
    near.root.position.copy(far.root.position); // il sort
    view.frame(0.016, NOON);
    expect(view.hides(near)).toBe(true);
  });

  it('en sortant, ou vu d\'en haut, tout le lieu se dessine à nouveau', () => {
    const g = game();
    const view = new InsideView(g);
    const b = g.world.interiors.stable;
    view.show(b);
    view.frame(0.016, NOON);
    g.mgmt.active = true;
    view.frame(0.016, NOON);
    expect(g.camera.layers.mask).toBe(1);
    g.mgmt.active = false;
    view.frame(0.016, NOON);
    expect(g.camera.layers.mask).toBe(1 << INSIDE_LAYER);
    view.show(null);
    expect(g.camera.layers.mask).toBe(1);
    expect(b.model.upper.visible).toBe(true);
    expect(b.shell.group.visible).toBe(false);
    b.model.group.traverse((o) => expect(o.layers.mask & (1 << INSIDE_LAYER)).toBe(0));
    b.model.upper.traverse((o) => expect(o.layers.mask).toBe(1));
  });

  it('elle sort par la porte : la façade reste effacée tant que la caméra est dans la pièce, puis revient derrière nous', () => {
    const g = game();
    const view = new InsideView(g);
    const b = g.world.interiors.pethouse;
    const isFrontShown = () => b.model.upper.visible && (b.model.outer ?? []).every((o) => o.visible) && (b.model.doorHinge?.visible ?? true);
    const street = toWorld(b, 0, b.d / 2 + 9);
    g.player.position.set(street.x, 0, street.z);
    view.show(b);
    look(g, b, 0, 0);
    view.frame(0.016, NOON);
    view.show(null);
    view.frame(0.016, NOON);
    expect(view.front).toBe(b);
    expect(isFrontShown()).toBe(false);
    expect(g.camera.layers.mask).toBe(1); // (la rue, elle, se voit)
    look(g, b, 0, b.d / 2 + 0.8);
    view.frame(0.016, NOON);
    expect(isFrontShown()).toBe(false); // (sous l'auvent)
    look(g, b, 0, b.d / 2 + 2);
    view.frame(0.016, NOON);
    expect(view.front).toBeNull();
    expect(isFrontShown()).toBe(true);
    view.show(b); // (elle rentre aussitôt, puis va ailleurs : rien ne reste effacé)
    look(g, b, 0, 0);
    view.show(null);
    view.show(g.world.interiors.house);
    expect(isFrontShown()).toBe(true);
  });

  it('près de la porte, la caméra peut encore passer dans la pièce ; plus loin, le bâtiment est un mur ; une écurie, toujours', () => {
    const g = game();
    const view = new InsideView(g);
    const b = g.world.interiors.pethouse;
    const walkTo = (lz) => {
      const p = toWorld(b, 0, lz);
      g.player.position.set(p.x, 0, p.z);
    };
    view.show(b);
    walkTo(b.d / 2 + 1);
    look(g, b, 0, b.d / 2 + 5); // (elle est sortie en marchant vers la caméra)
    view.show(null);
    expect(view.front).toBe(b);
    expect(b.model.upper.visible).toBe(true);
    look(g, b, 0, 0); // (… qui se remet derrière elle)
    view.frame(0.016, NOON);
    expect(b.model.upper.visible).toBe(false);
    walkTo(b.d / 2 + 9);
    look(g, b, 0, b.d / 2 + 2.5);
    view.frame(0.016, NOON);
    expect(view.front).toBeNull();
    expect(b.model.upper.visible).toBe(true);
    const stable = g.world.interiors.stable;
    view.show(stable);
    look(g, stable, 0, 0);
    view.show(null);
    expect(view.front).toBeNull();
    expect(stable.model.upper.visible).toBe(true);
  });
});
