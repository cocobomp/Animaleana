// Le fond des scènes de soin dehors (src/game/care/backdrop.js) : les arbres et les buissons du kit nature de la ferme,
// des haies, des collines en herbe, des bâtiments au loin, le ciel et sa couche de nuages ; il suit la saison (plus de
// sapins l'hiver, les arbres nus), reste léger en qualité basse (moins d'arbres, moins de modèles, rien qui fait
// d'ombre), et l'herbe de l'hiver est paille et olive (winterGrass.js), pas le vert vif de la photo.
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

// (le kit nature n'est pas chargé dans node : ses forêts et ses buissons sont notés, pas construits)
const calls = { forest: [], bushes: [] };
vi.mock('../src/game/models/natureKit.js', () => ({
  hasNatureKit: () => true,
  kitForest: (type, spots, season, white, capped, opts) => {
    calls.forest.push({ type, spots, season, capped, opts });
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    g.children[0].castShadow = true;
    return g;
  },
  kitBushes: (spots, color, season, white, capped) => {
    calls.bushes.push({ spots, color, season, capped });
    return new THREE.Group();
  },
}));

const { kitBackdrop, hillHeight } = await import('../src/game/care/backdrop.js');
const { grassField } = await import('../src/game/care/careGrass.js');
const { farAway, skySphere } = await import('../src/game/care/outdoor.js');
const { strawGrass } = await import('../src/game/care/winterGrass.js');
const { careAmbience } = await import('../src/game/care/setting.js');
const { buildRain } = await import('../src/game/care/careRain.js');
const { closeGround } = await import('../src/game/care/closeGround.js');
const { buildPuddles } = await import('../src/game/care/puddles.js');
const { bag } = await import('../src/game/care/barnProps.js');
const { fakeDocument } = await import('./fixtures/careCtx.js');
fakeDocument(); // (l'herbe peinte, les touffes : des toiles 2D qui ne dessinent rien)

const compile = (mat, lib = THREE.ShaderLib.standard) => {
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  mat.onBeforeCompile(sh, null);
  return sh;
};

const build = (o) => {
  calls.forest.length = 0;
  calls.bushes.length = 0;
  const keep = bag();
  const far = kitBackdrop(keep, { xC: 0, zFar: -18.5, n: 13, spread: 4.2, ...o });
  return { far, keep, forest: [...calls.forest], bushes: [...calls.bushes] };
};
const treeCount = (forest, type) => forest.filter((f) => f.type === type).reduce((n, f) => n + f.spots.length, 0);

describe('le fond de campagne des soins dehors', () => {
  it("avec le kit nature, farAway pose le vrai fond (arbres, haies, collines), caché en voyage comme l'ancien", () => {
    const keep = bag();
    calls.forest.length = 0;
    const far = farAway(keep, { xC: 0, zFar: -18.5, season: 'summer', n: 13, spread: 4.2 });
    expect(far.kit).toBe(true);
    expect(far.group.userData.far).toBe(true);
    expect(calls.forest.length).toBeGreaterThan(0);
    // (les collines : blanchies par la neige et mouillées par la pluie avec le sol)
    expect(far.mats.length).toBe(1);
    keep.dispose();
  });

  it("l'hiver, plus de sapins parmi les arbres nus ; la neige se pose sur les branches quand elle tient (capped)", () => {
    const summer = build({ season: 'summer' });
    const winter = build({ season: 'winter' });
    const share = (f) => treeCount(f, 'pine') / (treeCount(f, 'pine') + treeCount(f, 'deciduous'));
    expect(share(winter.forest)).toBeGreaterThan(share(summer.forest) + 0.1);
    expect(winter.forest.every((f) => f.season === 'winter' && f.capped)).toBe(true);
    // (les haies prennent une couleur de saison : rousse l'automne, brune l'hiver, verte l'été)
    const hue = (c) => new THREE.Color(c).getHSL({}).h;
    expect(hue(winter.bushes[0].color)).toBeLessThan(hue(summer.bushes[0].color));
  });

  it('qualité basse : moins d\'arbres, des modèles allégés et moins variés, moins de buissons', () => {
    const high = build({ season: 'summer', high: true });
    const low = build({ season: 'summer', high: false });
    const all = (f) => f.reduce((n, x) => n + x.spots.length, 0);
    expect(all(low.forest)).toBeLessThan(all(high.forest) * 0.75);
    expect(low.forest.every((f) => f.opts.lodFrom === 0 && f.opts.variants > 0)).toBe(true);
    expect(high.forest.every((f) => f.opts.lodFrom > 0)).toBe(true);
    expect(low.bushes[0].spots.length).toBeLessThan(high.bushes[0].spots.length);
  });

  it("rien du fond ne fait d'ombre, et tout ce qu'il crée est libéré", () => {
    const { far, keep } = build({ season: 'autumn' });
    far.group.traverse((o) => {
      expect(o.castShadow).toBe(false);
    });
    const mats = [];
    far.group.traverse((o) => o.material && mats.push(...[].concat(o.material)));
    let freed = 0;
    for (const m of mats) m.addEventListener('dispose', () => freed++);
    keep.dispose();
    expect(freed).toBeGreaterThanOrEqual(mats.length);
  });

  it('le jardin : ni bâtiments ni haies de champ (il a sa haie), seulement les arbres et les collines', () => {
    const { bushes, far } = build({ season: 'summer', farm: false, center: { x: 0, z: 1.5 } });
    expect(bushes.length).toBe(0);
    let buildings = 0;
    far.group.traverse((o) => o.isMesh && o.geometry?.type === 'ExtrudeGeometry' && buildings++);
    expect(buildings).toBe(0);
  });

  it("les collines : sous le pré près de la scène, montent vers l'horizon, à portée de la caméra des soins (60 m)", () => {
    const c = { x: 0, z: 1.5 };
    expect(hillHeight(0, -15, c)).toBeLessThan(0.01);
    expect(hillHeight(0, -42, c)).toBeGreaterThan(2);
    const { far } = build({ season: 'summer' });
    const hill = far.group.children.find((o) => o.isMesh && o.geometry.type === 'PlaneGeometry');
    const p = hill.geometry.attributes.position;
    const cam = new THREE.Vector3(0, 1.5, 4.4);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) expect(v.fromBufferAttribute(p, i).distanceTo(cam)).toBeLessThan(58);
  });
});

describe('le ciel et ses nuages', () => {
  it('la couche de nuages suit la météo : quelques traînées au soleil, couvert sous la neige et la pluie', () => {
    const clear = careAmbience({ weather: 'clear' });
    const cloudy = careAmbience({ weather: 'cloudy' });
    const snow = careAmbience({ weather: 'snow' });
    expect(clear.clouds).toBeLessThan(cloudy.clouds);
    expect(cloudy.clouds).toBeLessThan(snow.clouds);
    expect(careAmbience({ weather: 'rain' }).clouds).toBeGreaterThan(0.8);
    // (la nuit, des nuages sombres : pas des taches blanches dans le ciel noir)
    const lum = (c) => new THREE.Color(c).getHSL({}).l;
    expect(lum(careAmbience({ hour: 23 }).cloudLit)).toBeLessThan(lum(careAmbience({ hour: 12 }).cloudLit) * 0.5);
  });

  it('le dôme du ciel peint les nuages par-dessus ses couleurs, et setClouds les règle', () => {
    const keep = bag();
    const sky = skySphere(keep);
    const sh = compile(sky.material, THREE.ShaderLib.basic);
    expect(sh.fragmentShader).toContain('cloudFbm');
    expect(sh.uniforms.uCloudCover).toBeTruthy();
    sky.setClouds(0.85, 0x223344, 0x111111);
    expect(sh.uniforms.uCloudCover.value).toBe(0.85);
    expect(sh.uniforms.uCloudLit.value.getHex()).toBe(0x223344);
    keep.dispose();
  });

  it('au beau temps, les vrais nuages de la ferme dans le bleu, sans plafond ; un autre ciel chaque jour', () => {
    const keep = bag();
    const sky = skySphere(keep);
    const sh = compile(sky.material, THREE.ShaderLib.basic);
    const { uniforms } = sky.children.find((o) => o.name === 'nuages').material;
    const { clouds, cloudLit, cloudShade, cloudCrowd } = careAmbience({ weather: 'clear' });
    sky.setClouds(clouds, cloudLit, cloudShade, cloudCrowd);
    expect(sh.uniforms.uCloudCover.value).toBe(0);
    expect(uniforms.cloudCrowd.value).toBe(cloudCrowd);
    expect(uniforms.cloudIn.value).toBe(1); // (là dès la première image)
    sky.startDay(3);
    const third = uniforms.cloudTurn.value;
    sky.startDay(4);
    expect(uniforms.cloudTurn.value).not.toBeCloseTo(third, 1);
    expect(careAmbience({ weather: 'fog' }).cloudCrowd).toBe(0);
    keep.dispose();
  });
});

describe('le sol vu de près', () => {
  it('la photo relue plus serrée dans main seulement, et l\'herbe d\'hiver se greffe par-dessus', () => {
    const mat = strawGrass(closeGround(new THREE.MeshStandardMaterial({ map: new THREE.Texture() })));
    const { fragmentShader } = compile(mat, THREE.ShaderLib.standard);
    const [shared, main] = fragmentShader.split('#define texture2D(photo, at)');
    expect(shared).toContain('vec4 closeGround(sampler2D photo, vec2 at)');
    expect(main).toContain('void main() {');
    expect(main).toContain('strawNoise(sp)');
    expect(mat.customProgramCacheKey()).toContain('-close');
  });
});

describe('la pluie des soins', () => {
  const SKY = { skyTop: new THREE.Color(0.3, 0.35, 0.4), skyLow: new THREE.Color(0.6, 0.65, 0.7) };
  const half = () => 0.5;

  it('des flaques aux places libres du sol, au plus une par place ; les ronds des gouttes avancent', () => {
    const keep = bag();
    const spots = [[1, 0, 0], [-1, 0, 0.5]];
    const puddles = buildPuddles(keep, { spots, count: 4, rng: half, size: 1, ...SKY });
    expect(puddles.children).toHaveLength(spots.length);
    for (const p of puddles.children) expect(p.position.y).toBeGreaterThan(0);
    puddles.userData.step(0.1);
    expect(puddles.children[0].material.uniforms.time.value).toBeCloseTo(0.1);
    expect(buildPuddles(keep, { spots: [], count: 4, rng: half, size: 1, ...SKY }).children).toHaveLength(0);
    keep.dispose();
  });

  it('les gouttes partent de la zone du soin, plus vite et plus penchées à l\'orage', () => {
    const keep = bag();
    const box = { x: 1, spanX: 6, z0: -3, z1: 4, top: 3 };
    const [rain, storm] = [false, true].map((isStorm) => buildRain(keep, { box, count: 20, rng: Math.random, isStorm, isNight: false }));
    const drops = rain.geometry.attributes.aDrop;
    for (let i = 0; i < drops.count; i++) {
      expect(Math.abs(drops.getX(i) - box.x)).toBeLessThanOrEqual(box.spanX / 2);
      expect(drops.getY(i)).toBeLessThanOrEqual(box.top);
      expect(drops.getZ(i)).toBeGreaterThanOrEqual(box.z0);
      expect(drops.getZ(i)).toBeLessThanOrEqual(box.z1);
    }
    for (const name of ['speed', 'lean']) expect(storm.material.uniforms[name].value).toBeGreaterThan(rain.material.uniforms[name].value);
    rain.userData.step(0.25);
    expect(rain.material.uniforms.time.value).toBeCloseTo(0.25);
    keep.dispose();
  });
});

describe("l'herbe de l'hiver", () => {
  it('le pré des soins jaunit l\'hiver (paille et olive) ; pas en été', () => {
    const keep = bag();
    const winter = grassField(keep, { season: 'winter' });
    const summer = grassField(keep, { season: 'summer' });
    expect(winter.mats.every((m) => m.userData.straw)).toBe(true);
    expect(summer.mats.some((m) => m.userData.straw)).toBe(false);
    keep.dispose();
  });

  it("la paille ne touche que la texture d'herbe : sous la neige (la texture blanche de la scène), le sol reste blanc", () => {
    const grass = new THREE.Texture();
    const m = strawGrass(new THREE.MeshStandardMaterial({ map: grass }));
    const sh = compile(m);
    const block = sh.fragmentShader.slice(sh.fragmentShader.indexOf('#include <map_fragment>'));
    expect(block.indexOf('#ifdef USE_MAP')).toBeGreaterThan(-1);
    expect(block.indexOf('#ifdef USE_MAP')).toBeLessThan(block.indexOf('dry * lum'));
    // (la luminosité de la photo garde le dessin des brins ; la couleur, celle de l'herbe sèche : un jaune, pas un vert)
    const dry = [...block.matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map((x) => x.slice(1).map(Number));
    for (const [r, g, b] of dry.slice(0, 2)) {
      expect(r).toBeGreaterThanOrEqual(g);
      expect(g).toBeGreaterThan(b * 2);
    }
    // (la neige ôte la texture, la scène en remet une blanche : plus de paille, un autre programme)
    const keyGrass = m.customProgramCacheKey();
    m.map = new THREE.Texture();
    expect(compile(m).fragmentShader).not.toContain('dry * lum');
    expect(m.customProgramCacheKey()).not.toBe(keyGrass);
    m.map = grass;
    expect(compile(m).fragmentShader).toContain('dry * lum');
    expect(m.customProgramCacheKey()).toBe(keyGrass);
  });
});
