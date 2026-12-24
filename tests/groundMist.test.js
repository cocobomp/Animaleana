// 🌫️ La brume couchée au ras du sol : ses heures, ses plafonds, et rien du tout là où elle n'a pas sa place.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const NOON = { morning: 0, golden: 0, clear: 1, weather: 'clear', ground: 0 };
const SUNRISE = { ...NOON, morning: 1, golden: 1 };
const EVENING = { ...NOON, golden: 1 };
const FOG = { ...NOON, clear: 0, weather: 'fog' };
const EYE = 2.6; // (m : la caméra derrière la joueuse)
const EYE_THICK = 23; // (place de l'épaisseur à hauteur d'œil dans uMist)
const LEVEL = 0;

const chunks = { ...THREE.ShaderChunk };
let mist = null;
let gfx = null;

/** L'épaisseur que voit l'œil, à la hauteur eye, pour ce moment. */
function seen(moment, eye = EYE) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe9d5bd, 26, 907);
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = eye;
  mist.aimMist(moment);
  mist.placeMist(camera, scene, new THREE.DirectionalLight());
  const thick = mist.MIST[EYE_THICK];
  mist.clearMist();
  return thick;
}

beforeEach(async () => {
  vi.resetModules();
  Object.assign(THREE.ShaderChunk, chunks);
  mist = await import('../src/game/groundMist.js');
  ({ gfx } = await import('../src/game/gfx.js'));
  gfx.fine.value = 1;
  gfx.time.value = 0;
});

afterEach(() => Object.assign(THREE.ShaderChunk, chunks));

describe('les heures de la brume couchée', () => {
  beforeEach(() => mist.layMist());

  it('est là le matin, un soupçon le soir, et pas du tout à midi par beau temps', () => {
    expect(seen(NOON)).toBe(0);
    expect(seen(SUNRISE)).toBeGreaterThan(0.01);
    expect(seen(EVENING)).toBeGreaterThan(0);
    expect(seen(EVENING)).toBeLessThan(seen(SUNRISE) / 2);
  });

  it('est plus haute et plus épaisse par temps de brouillard, à toute heure', () => {
    expect(seen(FOG)).toBeGreaterThan(seen(SUNRISE));
    expect(seen(FOG, 6)).toBeGreaterThan(seen(SUNRISE, 6) * 2);
  });

  it('s\'en va sous les nuages', () => {
    expect(seen({ ...SUNRISE, clear: 0, weather: 'rain' })).toBe(0);
  });
});

describe('les plafonds', () => {
  beforeEach(() => mist.layMist());

  it('ne cache jamais plus que prévu, même en bas d\'une descente de cinq mètres', () => {
    for (const up of [-6, -3, 0, 1, 3]) {
      expect(seen(SUNRISE, up)).toBeLessThanOrEqual(0.0351);
      expect(seen(FOG, up)).toBeLessThanOrEqual(0.0601);
    }
  });

  it('s\'allège vue d\'en haut, pour la vue d\'ensemble de la ferme', () => {
    const { mistAtEye } = mist;
    expect(mistAtEye(1e6, 20, 'fog')).toBeCloseTo(mistAtEye(1e6, 2, 'fog') * 0.4, 6);
  });

  it('suit le sol en douceur, et tout de suite en changeant de lieu', () => {
    mist.aimMist({ ...SUNRISE, ground: 5 });
    expect(mist.MIST[LEVEL]).toBe(5);
    gfx.time.value = 0.5;
    mist.aimMist({ ...SUNRISE, ground: 0 });
    expect(mist.MIST[LEVEL]).toBeGreaterThan(3);
    gfx.time.value = 20;
    mist.aimMist({ ...SUNRISE, ground: 0 });
    expect(mist.MIST[LEVEL]).toBeLessThan(0.1);
    mist.aimMist({ ...SUNRISE, ground: 30 });
    expect(mist.MIST[LEVEL]).toBe(30);
    mist.aimMist({ ...SUNRISE, ground: NaN });
    expect(mist.MIST[LEVEL]).toBe(30);
  });
});

describe('les rayons de soleil de l\'ordinateur', () => {
  /** Leur force pendant le dessin, pour ce moment. */
  function beams(moment) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xe9d5bd, 26, 907);
    mist.aimMist(moment);
    mist.placeMist(new THREE.PerspectiveCamera(), scene, new THREE.DirectionalLight());
    const force = mist.mistBeams();
    mist.clearMist();
    return force;
  }

  it('percent la brume le matin et le soir, jamais à midi, la nuit ou sous les nuages', () => {
    mist.layMist({ isInImage: true });
    expect(beams({ ...SUNRISE, day: 1 })).toBe(1);
    expect(beams({ ...EVENING, day: 0.5 })).toBe(0.5);
    expect(beams({ ...NOON, day: 1 })).toBe(0);
    expect(beams({ ...SUNRISE, day: 0 })).toBe(0);
    expect(beams({ ...FOG, day: 1 })).toBe(0);
    expect(mist.mistBeams()).toBe(0);
  });
});

describe('là où elle n\'a pas sa place', () => {
  it('ne reste pas après le dessin : ni dans les soins, ni dans les vignettes', () => {
    mist.layMist();
    expect(seen(FOG)).toBeGreaterThan(0);
    expect(mist.MIST[EYE_THICK]).toBe(0);
  });

  it('s\'efface avec les effets fins, et rend leur place aux rideaux de brume', () => {
    mist.layMist();
    mist.aimMist(SUNRISE);
    expect(mist.mistCover()).toBe(1);
    gfx.fine.value = 0;
    expect(seen(FOG)).toBe(0);
    expect(mist.mistReady()).toBe(0);
    expect(mist.mistCover()).toBe(0);
  });

  it('ne change aucune matière d\'un téléphone déjà trouvé trop lent', () => {
    const shade = new THREE.MeshBasicMaterial();
    mist.fadeInMist(shade);
    expect(shade.defines).toBeUndefined();
    expect(THREE.ShaderChunk.fog_vertex).toBe(chunks.fog_vertex);
    expect(mist.mistReady()).toBe(0);
  });

  it('laisse les matières intactes à l\'ordinateur : elle se pose sur l\'image finie', () => {
    mist.layMist({ isInImage: true });
    expect(THREE.ShaderChunk.fog_vertex).toBe(chunks.fog_vertex);
    expect(mist.mistReady()).toBe(1);
  });

  it('s\'écrit une seule fois dans les matières du téléphone', () => {
    mist.layMist();
    mist.layMist();
    expect(THREE.ShaderChunk.fog_vertex.split('mistOver').length).toBe(2);
    expect(THREE.ShaderLib.standard.uniforms.uMist.value).toBe(mist.MIST);
  });
});
