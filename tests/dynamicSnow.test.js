// ❄️ La neige du décor suit la météo (gfx.snow, gfx.snowTop : src/game/seasonGround.js) : le sol en photos, l'herbe en
// brins, les toits, les branches et les rochers blanchissent quand il neige et reverdissent au soleil et au redoux,
// au lieu d'une neige posée tout l'hiver.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/game/textureAssets.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sharedTexture: () => new THREE.Texture(), // (les photos du sol « chargées »)
}));
vi.mock('../src/game/textures.js', async (importOriginal) => ({
  ...(await importOriginal()),
  terrainDetail: () => new THREE.Texture(), // (pas de canvas dans node)
}));

const { gfx } = await import('../src/game/gfx.js');
const { showSeasonGround, updateSeasonGround, snowTopOf } = await import('../src/game/seasonGround.js');
const { terrainMaterial } = await import('../src/game/terrainMaterial.js');
const { snowCap } = await import('../src/game/models/snowCap.js');
const { grassField } = await import('../src/game/models/grassField.js');

const fakeShader = () => ({
  uniforms: {},
  vertexShader: THREE.ShaderLib.standard.vertexShader,
  fragmentShader: THREE.ShaderLib.standard.fragmentShader,
});
const compile = (mat) => {
  const sh = fakeShader();
  mat.onBeforeCompile(sh, null);
  return sh;
};
const mask = () => ({ texture: new THREE.DataTexture(new Uint8Array(4), 1, 1), rect: new THREE.Vector4(0, 0, 1, 1) });
const SUN = { sunrise: 7, sunset: 17 };

describe('la neige du décor suit la météo', () => {
  beforeEach(() => {
    gfx.snow.value = 0;
    gfx.snowTop.value = 0;
  });

  it('il neige : le sol blanchit peu à peu ; au soleil à 5 °C, il reverdit', () => {
    const game = { weather: 'snow', temperature: -2, season: 'winter', hour: 12, sun: SUN, snowCover: 0 };
    updateSeasonGround(game, 3);
    for (let i = 0; i < 200; i++) showSeasonGround(game, 0.1);
    expect(gfx.snow.value).toBeGreaterThan(0.9);
    expect(gfx.snowTop.value).toBeCloseTo(gfx.snow.value);
    game.weather = 'sun';
    game.temperature = 5;
    updateSeasonGround(game, 10);
    for (let i = 0; i < 200; i++) showSeasonGround(game, 0.1);
    expect(gfx.snow.value).toBeLessThan(0.1);
    expect(gfx.snowTop.value).toBeLessThan(0.1); // (les toits fondent aussi)
  });

  it('dans un lieu enneigé, les toits et les branches restent blancs', () => {
    expect(snowTopOf(true, 0)).toBe(1);
    expect(snowTopOf(false, 0.4)).toBe(0.4);
    const game = { world: { snowy: true }, weather: 'sun', temperature: 8, season: 'winter', hour: 12, sun: SUN };
    updateSeasonGround(game, 1);
    showSeasonGround(game, 0.1);
    expect(gfx.snowTop.value).toBe(1);
  });

  it('on arrive dans un lieu : il a tout de suite son blanc, rien ne change sous les yeux', () => {
    const game = { world: { snowy: true, place: 'alpes' }, weather: 'sun', temperature: 1, season: 'winter', hour: 12, sun: { ...SUN, swing: -1 } };
    updateSeasonGround(game, 1);
    game.world = { place: 'ferme' };
    showSeasonGround(game, 0.016);
    const farm = gfx.snow.value;
    expect(farm).toBeGreaterThan(0.4); // (la vieille neige du cœur de l'hiver)
    for (let i = 0; i < 20; i++) showSeasonGround(game, 0.1);
    expect(gfx.snow.value).toBeCloseTo(farm);
    game.world = { place: 'andalousie', snowable: false };
    game.temperature = 12;
    showSeasonGround(game, 0.016);
    expect(gfx.snow.value).toBe(0);
  });

  it('le sol en photos lit gfx.snow (pas de neige figée par saison)', () => {
    const mat = terrainMaterial({ high: true, dirt: new THREE.Color(0x8a6a4a), look: { mask: mask(), leaves: 0, snow: 0 } });
    expect(mat.defines?.GROUND_SNOW).toBeUndefined();
    const sh = compile(mat);
    expect(sh.uniforms.gSnow).toBe(gfx.snow);
    expect(sh.uniforms.snowCover.value).toBe(0);
    expect(sh.fragmentShader).toContain('max(snowCover, gSnow)');
  });

  it('le sol peint (sans photos) lit aussi gfx.snow', () => {
    const sh = compile(terrainMaterial({ high: false, dirt: new THREE.Color(0x8a6a4a), look: null }));
    expect(sh.uniforms.gSnow).toBe(gfx.snow);
    expect(sh.fragmentShader).toContain('gSnow');
  });

  it('les brins d\'herbe se tassent et blanchissent sous la neige', () => {
    const field = grassField([{ x: 0, y: 0, z: 0, s: 1, r: 0.3 }], 0x6a8a40);
    const sh = compile(field.children[0].material);
    expect(sh.uniforms.gSnow).toBe(gfx.snow);
    expect(sh.vertexShader).toContain('gSnow');
  });

  it('la neige des toits suit gfx.snowTop', () => {
    const mat = snowCap(new THREE.MeshStandardMaterial(), { threshold: 0.5 });
    const sh = compile(mat);
    expect(sh.uniforms.gSnowTop).toBe(gfx.snowTop);
    expect(sh.fragmentShader).toContain('min(gSnowTop');
  });
});
