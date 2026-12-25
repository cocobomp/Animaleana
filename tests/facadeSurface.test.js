// Le relief, la brillance et la pluie des façades (facadeSurface.js) : qui lit un relief, dans quel sens, et où il pleut.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { BUILDING_TEX, hasRelief } from '../src/game/textureAssets.js';
import { fakeDocument } from './fixtures/careCtx.js';

vi.mock('../src/game/textureAssets.js', async (original) => ({ ...(await original()), sharedTexture: (file) => Object.assign(new THREE.Texture(), { name: file }) }));

const RED = 0x9a4a38;
const INSIDE_LAYER = 2;
let facade;
let interior;
let snowCap;

/** Les codes et les uniformes d'une matière après ses greffes, sur ceux de three. */
const compiled = (material) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(sh);
  return sh;
};

const WORLD = Object.assign(new THREE.Scene(), { fog: new THREE.Fog(0xffffff) });
/** Ce que three appelle juste avant de dessiner une matière. */
const drawFrom = (material, camera, scene = WORLD) => material.onBeforeRender(null, scene, camera);

beforeAll(async () => {
  fakeDocument();
  facade = await import('../src/game/models/facade.js');
  interior = await import('../src/game/models/interiorKit.js');
  ({ snowCap } = await import('../src/game/models/snowCap.js'));
});

afterEach(() => {
  gfx.quality = 'high';
  gfx.wet.value = 0;
});

describe('le relief des façades', () => {
  it('au téléphone, seulement là où il se voit, sans télécharger les autres', () => {
    gfx.quality = 'low';
    const read = Object.keys(BUILDING_TEX).filter((kind) => hasRelief(BUILDING_TEX[kind]));
    expect(read.sort()).toEqual(['cobble', 'siding', 'slate', 'stone', 'tiles']);
    expect(compiled(facade.facadeMaterial('stone', RED)).uniforms.tRelief.value.name).toBe(BUILDING_TEX.stone.normal);
    const plaster = compiled(facade.facadeMaterial('plaster', RED));
    expect(plaster.uniforms.tRelief).toBeUndefined();
    expect(plaster.fragmentShader).not.toContain('tRelief');
  });

  it("à l'ordinateur, chaque photo a le sien", () => {
    gfx.quality = 'high';
    for (const kind of Object.keys(BUILDING_TEX)) expect(compiled(facade.facadeMaterial(kind, RED)).fragmentShader, kind).toContain('uniform sampler2D tRelief;');
  });

  it('tourne les biseaux du bardage vers le ciel, planches debout ou couchées, et suit le fil de chaque planche peinte', () => {
    const FOLLOWS_GRAIN = 'if (vWall.z > 0.5) nm.xy = nm.yx;';
    for (const rotate of [false, true]) expect(compiled(facade.facadeMaterial('siding', RED, { rotate })).fragmentShader).not.toContain(FOLLOWS_GRAIN);
    expect(compiled(facade.facadeMaterial('paint', RED)).fragmentShader).toContain(FOLLOWS_GRAIN);
  });

  it('la neige comble les pavés ; un toit garde son relief là où la sienne ne tient pas', () => {
    const cobble = compiled(facade.facadeMaterial('cobble', RED));
    expect(cobble.uniforms.uSnowTop).toBe(gfx.snowTop);
    expect(cobble.fragmentShader).toContain('fHeld = fNear * (1.0 - smoothstep(0.0, 0.500, uSnowTop)');
    expect(compiled(facade.facadeMaterial('slate', RED)).fragmentShader).not.toContain('uSnowTop');
  });

  it('un toit sec reste mat au soleil bas, un mur garde ses reflets', () => {
    const LESS_SUN = 'reflectedLight.directSpecular *= 1.0 - 0.500 * uFine * (1.0 - fSoak);';
    expect(compiled(facade.facadeMaterial('tiles', RED)).fragmentShader).toContain(LESS_SUN);
    expect(compiled(facade.facadeMaterial('stone', RED)).fragmentShader).not.toContain(LESS_SUN);
  });

  it('la neige juge la pente du mur, pas celle de ses planches ; elle recouvre le relief d\'un toit', () => {
    const drawn = (kind) => {
      const { fragmentShader } = compiled(snowCap(facade.facadeMaterial(kind, RED), {}));
      return ['if (gSnowTop > 0.01)', 'if (fNear > 0.0)'].map((step) => fragmentShader.indexOf(step));
    };
    const [[wallSnow, wallRelief], [roofSnow, roofRelief]] = [drawn('siding'), drawn('slate')];
    expect(Math.min(wallSnow, wallRelief, roofSnow, roofRelief)).toBeGreaterThan(0);
    expect(wallRelief).toBeGreaterThan(wallSnow);
    expect(roofRelief).toBeLessThan(roofSnow);
  });

  it("s'éteint avec les effets fins : rien n'est calculé à zéro", () => {
    const { uniforms, fragmentShader } = compiled(facade.facadeMaterial('slate', RED));
    expect(uniforms.uFine).toBe(gfx.fine);
    expect(fragmentShader).toContain('if (uFine > 0.0) {');
    expect(fragmentShader).toContain('fNear = uFine *');
  });
});

describe('la pluie sur les façades', () => {
  const outside = new THREE.PerspectiveCamera();
  const inside = new THREE.PerspectiveCamera();
  inside.layers.enable(INSIDE_LAYER);

  it('mouille ce qui est dehors, pas ce que l\'on voit depuis une pièce', () => {
    const wall = facade.facadeMaterial('stone', RED);
    const { uRain } = compiled(wall).uniforms;
    gfx.wet.value = 0.8;
    drawFrom(wall, outside);
    expect(uRain.value).toBe(0.8);
    drawFrom(wall, inside);
    expect(uRain.value).toBe(0);
  });

  it('laisse sèche la vignette d\'un bâtiment, dessinée un jour de pluie', () => {
    const wall = facade.facadeMaterial('stone', RED);
    const { uRain } = compiled(wall).uniforms;
    gfx.wet.value = 1;
    drawFrom(wall, outside);
    drawFrom(wall, outside, new THREE.Scene());
    expect(uRain.value).toBe(0);
  });

  it("ne mouille jamais un mur du dedans, même vu du dehors", () => {
    const wall = interior.indoorMaterial('planks', RED);
    const { uRain } = compiled(wall).uniforms;
    gfx.wet.value = 1;
    drawFrom(facade.facadeMaterial('stone', RED), outside);
    drawFrom(wall, outside);
    expect(uRain.value).toBe(0);
  });
});
