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
  it("la ferme a la courbe du cinéma, plus exposée la nuit ; les autres rendus gardent la courbe neutre", () => {
    const r = {};
    gfxMod.applyFarmTones(r);
    expect(r.toneMapping).toBe(THREE.CustomToneMapping);
    const byDay = r.toneMappingExposure;
    gfxMod.applyFarmTones(r, 0);
    expect(r.toneMappingExposure).toBeGreaterThan(byDay);
    gfxMod.applyToneMapping(r);
    expect(r.toneMapping).toBe(THREE.NeutralToneMapping);
  });

  it('le ciel et ses nuages gardent leur courbe, qui retient les clairs bien avant le blanc', () => {
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    const [farm, sky] = chunk.slice(chunk.indexOf('vec3 CustomToneMapping')).split('#ifdef SKY_TONES');
    expect(farm).toContain('color *= toneMappingExposure;');
    expect(sky).not.toContain('toneMappingExposure');
    expect(Number(sky.match(/gPeak > ([\d.]+)/)[1])).toBeLessThan(0.6);
    const { material } = new Sky();
    skyMod.paintSky(material, 'low');
    expect(material.defines).toHaveProperty('SKY_TONES');
    expect(compile(material).fragmentShader).toContain(gfxMod.SKY_TONES_FRAGMENT);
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
    // (éclairée par le dégradé peint, bien plus sombre que le ciel physique, l'ombre de la ferme virait au noir)
    expect(lighting).toContain('skyPaint * envPaint');
    expect(seen).toContain('mix(retColor, painted, skyPaint)');
    expect(env.uniforms.envPaint.value).toBe(0);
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

  it('la carte couvre toute l\'étendue voulue dès le départ, pas les 5 m de three.js', () => {
    const sun = new THREE.DirectionalLight();
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
    const renderer = { shadowMap: { render() {} } };
    new shadowsMod.StillShadows(renderer, { group: new THREE.Group(), colliders: [], sun });
    const edge = new THREE.Vector3(29, 0, -50).applyMatrix4(sun.shadow.camera.projectionMatrix);
    expect(Math.abs(edge.x)).toBeLessThan(1);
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

  it('la carte se lit par sa profondeur, sa couleur ne sert qu\'à la dessiner ; appareil trop lent : elle pâlit, sans refaire les matières', () => {
    const { world, shadows } = setup();
    const { map } = world.sun.shadow;
    expect(map.texture).toBe(map.depthTexture);
    expect(map.depthTexture.compareFunction).toBe(THREE.LessEqualCompare);
    expect(map.textures[0].format).toBe(THREE.RedFormat);
    shadows.stop();
    expect(world.sun.shadow.map).toBe(map);
    expect(world.sun.shadow.intensity).toBe(0);
    expect(world.sun.castShadow).toBe(true);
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
