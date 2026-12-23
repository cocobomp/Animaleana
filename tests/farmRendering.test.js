// Rendu de la ferme : tons étalonnés, ciel peint, ombres fixes du téléphone, vitres et pied des murs.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

import { fakeDocument } from './fixtures/careCtx.js';

let gfxMod;
let skyMod;
let shadowsMod;
let glassMod;
let facadeMod;
beforeAll(async () => {
  fakeDocument();
  gfxMod = await import('../src/game/gfx.js');
  skyMod = await import('../src/game/skyShader.js');
  shadowsMod = await import('../src/game/farmShadows.js');
  glassMod = await import('../src/game/models/windowGlass.js');
  facadeMod = await import('../src/game/models/facade.js');
});

const compile = (mat, lib = THREE.ShaderLib.standard) => {
  const sh = { uniforms: {}, vertexShader: lib.vertexShader ?? mat.vertexShader, fragmentShader: lib.fragmentShader ?? mat.fragmentShader };
  mat.onBeforeCompile(sh, null);
  return sh;
};

describe('tons de la ferme', () => {
  it("l'étalonnage est dans la courbe de tons de la ferme, les autres rendus gardent la courbe neutre", () => {
    const r = {};
    gfxMod.applyFarmTones(r);
    expect(r.toneMapping).toBe(THREE.CustomToneMapping);
    gfxMod.applyToneMapping(r);
    expect(r.toneMapping).toBe(THREE.NeutralToneMapping);
  });

  it('elle retient les clairs bien avant le blanc : un cheval blanc en plein soleil garde du relief', () => {
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    const farm = chunk.slice(chunk.indexOf('vec3 CustomToneMapping'));
    expect(farm).toContain('color *= toneMappingExposure;');
    expect(Number(farm.match(/gPeak > ([\d.]+)/)[1])).toBeLessThan(0.6);
  });
});

describe('ciel peint', () => {
  it('le ciel qui éclaire la scène partage les réglages, sans disque solaire ni nuages', () => {
    const sky = new Sky();
    const env = skyMod.paintSky(sky.material, 'low');
    expect(env.uniforms).toBe(sky.material.uniforms);
    expect(sky.material.defines).toHaveProperty('SUN_DISC');
    expect(env.defines).not.toHaveProperty('SUN_DISC');
    const seen = compile(sky.material, {}).fragmentShader;
    const lighting = compile(env, {}).fragmentShader;
    expect(seen).toContain('if (cloudCover > 0.001');
    expect(lighting).not.toContain('if (cloudCover > 0.001');
    expect(lighting).not.toContain('19000.0');
    expect(lighting).toContain('envGrey');
  });
});

describe('ombres fixes du téléphone', () => {
  const setup = () => {
    const drawn = [];
    const renderer = { shadowMap: { enabled: false, needsUpdate: false, render(l, scene) { drawn.push(scene.children.filter((o) => o.visible).map((o) => o.name)); } } };
    const group = Object.assign(new THREE.Group(), { name: 'decor' });
    const world = { group, colliders: [], sun: new THREE.DirectionalLight(), sunDir: new THREE.Vector3(0, 1, 0), moonDir: new THREE.Vector3(1, 0, 0) };
    return { drawn, renderer, world, shadows: new shadowsMod.StillShadows(renderer, world) };
  };

  it('la carte ne se refait que si le joueur, le soleil ou le décor ont bougé', () => {
    const { renderer, world, shadows } = setup();
    const at = new THREE.Vector3();
    const redone = (now) => {
      renderer.shadowMap.needsUpdate = false;
      shadows.update(at, now);
      return renderer.shadowMap.needsUpdate;
    };
    expect(redone(0)).toBe(true);
    expect(redone(1000)).toBe(false);
    at.x = 9;
    expect(redone(2000)).toBe(true);
    world.sunDir.set(0.1, 1, 0).normalize();
    expect(redone(3000)).toBe(true);
    world.colliders.push({});
    expect(redone(4000)).toBe(true);
    expect(redone(5000)).toBe(false);
  });

  it('seul le décor porte une ombre, et tout est remis visible ensuite', () => {
    const { drawn, renderer, world } = setup();
    const scene = new THREE.Scene();
    const horse = Object.assign(new THREE.Group(), { name: 'cheval' });
    scene.add(world.group, horse);
    renderer.shadowMap.render([], scene, null);
    expect(drawn).toEqual([]);
    renderer.shadowMap.needsUpdate = true;
    renderer.shadowMap.render([], scene, null);
    expect(drawn).toEqual([['decor']]);
    expect(horse.visible).toBe(true);
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('hsHalf');
  });

  it('la carte se lit par sa profondeur, sa couleur ne sert qu\'à la dessiner ; appareil trop lent : elle est libérée', () => {
    const { world, shadows } = setup();
    const { map } = world.sun.shadow;
    expect(map.texture).toBe(map.depthTexture);
    expect(map.depthTexture.compareFunction).toBe(THREE.LessEqualCompare);
    expect(map.textures[0].format).toBe(THREE.RedFormat);
    shadows.stop();
    expect(world.sun.shadow.map).toBeNull();
  });
});

describe('silhouettes au sol (téléphone)', () => {
  it("plus longues quand le soleil est bas, larges quand l'animal est vu de côté par le soleil", async () => {
    const { castShape } = await import('../src/game/castBlobs.js');
    const horse = { heading: 0, len: 1.8, height: 1.3, thick: 0.6 };
    const noon = castShape(horse, { x: 0.3, y: 0.95, z: 0 });
    const evening = castShape(horse, { x: 0.95, y: 0.3, z: 0 });
    expect(evening.length).toBeGreaterThan(noon.length * 2);
    expect(evening.width).toBeCloseTo(1.8);
    expect(castShape(horse, { x: 0, y: 0.3, z: 0.95 }).width).toBeCloseTo(0.6);
  });

  it('les visiteurs en ont une aussi, tournée comme eux', async () => {
    const { CastBlobs } = await import('../src/game/castBlobs.js');
    const visitor = new THREE.Group();
    visitor.userData.visitor = {};
    visitor.rotation.y = 1.2;
    const gone = new THREE.Group();
    gone.userData.visitor = {};
    gone.visible = false;
    const game = { entities: new Map(), helpers: new Map(), player: { mount: {} }, scene: { children: [visitor, gone, new THREE.Group()] } };
    const bodies = CastBlobs.prototype.bodies.call({}, game);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ position: visitor.position, heading: 1.2 });
  });
});

describe('façades', () => {
  it("la vitre reflète le ciel de l'instant et s'allume la nuit", () => {
    const m = glassMod.windowGlass();
    const sh = compile(m);
    expect(sh.uniforms.gTop).toBe(glassMod.glassLight.top);
    expect(sh.fragmentShader).toContain('vec3 mirror');
    expect(m.emissiveIntensity).toBe(0);
  });

  it('chaque mur connaît la hauteur de son pied, une fois posé', () => {
    const m = new THREE.MeshStandardMaterial();
    m.userData.base = { value: -1000 };
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 1), m);
    wall.position.y = 5;
    const root = new THREE.Group();
    root.add(wall);
    facadeMod.groundFacades(root);
    expect(m.userData.base.value).toBeCloseTo(3);
  });
});
