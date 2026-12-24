// Le décor de la ferme l'hiver et sous les nuages : herbe olive et paille (pas bleu givré), ombres adoucies par temps
// couvert, ardoises grises sans damier, carrière en sable photographié, et la scène de soin qui suit la saison et la
// neige tombée.
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/game/textureAssets.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sharedTexture: () => new THREE.Texture(), // (les photos « chargées »)
}));
vi.mock('../src/game/textures.js', async (importOriginal) => ({
  ...(await importOriginal()),
  terrainDetail: () => new THREE.Texture(), // (pas de canvas dans node)
}));

const { shadowStrength } = await import('../src/game/World.js');
const { grassField } = await import('../src/game/models/grassField.js');
const { facadeMaterial } = await import('../src/game/models/facade.js');
const { terrainMaterial } = await import('../src/game/terrainMaterial.js');
const { careAmbience, gameAmbience } = await import('../src/game/care/setting.js');
const { photoBoost, PHOTO_BOOST, GRASS_TINT } = await import('../src/game/care/careGrass.js');

const compile = (mat) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: mat.defines };
  mat.onBeforeCompile(sh, null);
  return sh;
};
const hsl = (hex) => new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace);

describe('les ombres sous les nuages', () => {
  it('franches au soleil, pâles par temps couvert, jamais nulles', () => {
    expect(shadowStrength(0, 0)).toBe(1);
    expect(shadowStrength(0.5, 0)).toBeLessThan(0.5);
    expect(shadowStrength(1, 1)).toBeGreaterThan(0);
    // (un soleil d'hiver bas étire les ombres : elles pâlissent un peu)
    expect(shadowStrength(0, 1)).toBeLessThan(shadowStrength(0, 0));
  });
});

describe("l'herbe de l'hiver", () => {
  it('des touffes sèches couleur paille selon la saison', () => {
    const spots = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 0.5, y: 0, z: Math.floor(i / 20) * 0.5, s: 1, r: (i * 0.618) % 6.28 }));
    const yellowness = (dry) => {
      const field = grassField(spots, 0x767946, { dry });
      let sum = 0;
      let n = 0;
      const c = new THREE.Color();
      field.traverse((o) => {
        if (!o.isInstancedMesh) return;
        for (let i = 0; i < o.count; i++) {
          o.getColorAt(i, c);
          sum += c.r - c.b;
          n++;
        }
      });
      return sum / n;
    };
    expect(yellowness(0.45)).toBeGreaterThan(yellowness(0));
  });

  it('des brins fins, pas des feuilles larges', () => {
    const field = grassField([{ x: 0, y: 0, z: 0, s: 1, r: 0.3 }], 0x767946);
    const im = field.children[0];
    const p = im.geometry.attributes.position;
    // (largeur au pied d'un brin : ses deux premiers sommets)
    const w = Math.hypot(p.getX(1) - p.getX(0), p.getZ(1) - p.getZ(0));
    expect(w).toBeLessThan(0.04);
  });

  it('le sol ne tire plus la couleur de la photo vers le bleu : la luminosité seule, un soupçon de teinte', () => {
    const look = { mask: { texture: new THREE.DataTexture(new Uint8Array(4), 1, 1), rect: new THREE.Vector4(0, 0, 1, 1) }, leaves: 0, snow: 0 };
    const sh = compile(terrainMaterial({ high: true, dirt: new THREE.Color(0x6f5339), look }));
    expect(sh.fragmentShader).toContain('gLum');
    expect(sh.fragmentShader).toContain('gRim');
  });
});

describe('les ardoises', () => {
  it('gris-bleu d\'ardoise naturelle (pas bleu nuit, pas brun), rangs décalés au hasard', () => {
    const m = facadeMaterial('slate', 0x3e4a52);
    const c = m.color.getHSL({}, THREE.SRGBColorSpace);
    expect(c.s).toBeLessThan(0.1);
    expect(c.h).toBeGreaterThan(0.5);
    expect(c.h).toBeLessThan(0.7);
    expect(c.l).toBeGreaterThanOrEqual(0.35);
    expect(compile(m).fragmentShader).toContain('fRow');
  });

  it('les autres matières ne sont pas décalées par rangs', () => {
    expect(compile(facadeMaterial('tiles', 0xaa5533)).fragmentShader).not.toContain('fRow');
  });

  it('les tuiles : une seule terre cuite patinée, moins vive qu\'une tuile neuve', () => {
    const vivid = facadeMaterial('tiles', 0xb4553a).color.getHSL({}, THREE.SRGBColorSpace);
    const dark = facadeMaterial('tiles', 0x9a4a32).color.getHSL({}, THREE.SRGBColorSpace);
    expect(vivid.s).toBeLessThanOrEqual(0.361);
    expect(Math.abs(vivid.l - dark.l)).toBeLessThan(0.06);
    expect(compile(facadeMaterial('tiles', 0xb4553a)).fragmentShader).toContain('fMoss');
  });
});

describe('la scène de soin suit la saison et la neige', () => {
  it("l'herbe de l'hiver est olive et paille, pas le vert de l'été", () => {
    const winter = new THREE.Color(GRASS_TINT.winter).multiply(photoBoost('winter'));
    const summer = new THREE.Color(GRASS_TINT.summer).multiply(PHOTO_BOOST);
    expect(winter.g / winter.r).toBeLessThan(summer.g / summer.r);
    expect(hsl(GRASS_TINT.winter).h).toBeLessThan(0.2); // (jaune paille, pas vert-bleu)
  });

  it('la neige tombée qui tient encore blanchit le décor, même quand il ne neige plus', () => {
    expect(careAmbience({ weather: 'cloudy', season: 'winter' }).snowGround).toBe(false);
    expect(careAmbience({ weather: 'cloudy', season: 'winter', snowCover: 0.8 }).snowGround).toBe(true);
    expect(careAmbience({ weather: 'snow', season: 'winter' }).snowGround).toBe(true);
    const amb = gameAmbience({ hour: 12, weather: 'clear', season: 'winter', snowCover: 0.9, world: { snowy: false } });
    expect(amb.snowy).toBe(false);
    expect(amb.snowGround).toBe(true);
    expect(gameAmbience({ hour: 12, weather: 'clear', season: 'winter', world: { snowy: true } }).snowGround).toBe(true);
  });
});
