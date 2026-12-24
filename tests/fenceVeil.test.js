// 🎥 La clôture entre la caméra et elle s'efface (src/game/models/fenceVeil.js) : dans le jeu à la 3e personne, et les
// clôtures seulement.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

let veilFence;
let veilFencesBefore;
let SeeThrough;
let paddock;
let buildStructureModel;

beforeAll(async () => {
  const ctx2d = new Proxy({}, {
    get: (_, k) => {
      if (k === 'measureText') return () => ({ width: 40 });
      if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      return () => ctx2d;
    },
  });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }) };
  ({ veilFence, veilFencesBefore } = await import('../src/game/models/fenceVeil.js'));
  ({ SeeThrough } = await import('../src/game/seeThrough.js'));
  ({ paddock } = await import('../src/game/models/buildings.js'));
  ({ buildStructureModel } = await import('../src/game/models/structures.js'));
});

const player = { position: new THREE.Vector3(3, 1, -2), eyeHeight: 1.5 };
const scene = new THREE.Scene();

/** La place dégagée (m) dans une clôture dessinée dans cette scène, et son programme. */
function drawn(material, where = scene) {
  const sh = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
  material.onBeforeCompile(sh, null);
  material.onBeforeRender(null, where);
  return { room: sh.uniforms.veiled.value.w, at: sh.uniforms.veiled.value, code: sh.fragmentShader };
}

describe('la matière d\'une clôture', () => {
  it('garde ce qu\'elle faisait déjà, avec un programme à elle', () => {
    const m = new THREE.MeshStandardMaterial();
    let isKept = false;
    m.onBeforeCompile = () => { isKept = true; };
    m.customProgramCacheKey = () => 'bois';
    veilFence(m);
    expect(drawn(m).code).toContain('discard');
    expect(isKept).toBe(true);
    expect(m.customProgramCacheKey()).toBe('bois-veiled');
  });

  it('dégage toute sa hauteur, seulement dans la scène du jeu et derrière elle', () => {
    const m = veilFence(new THREE.MeshStandardMaterial());
    const world = { scene, group: new THREE.Group(), watched: { at: player.position, wide: 0.15 } };
    veilFencesBefore(world, player);
    const { room, at } = drawn(m);
    expect(at.y - room).toBeLessThan(player.position.y);
    expect(at.y + room).toBeGreaterThan(player.position.y + player.eyeHeight);
    expect(drawn(m, new THREE.Scene()).room).toBe(0); // (une vignette)
    world.watched = null; // (vue d'en haut, dans un véhicule)
    expect(drawn(m).room).toBe(0);
  });

  it('entière à la première personne et en photo', () => {
    const m = veilFence(new THREE.MeshStandardMaterial());
    const world = { scene, group: new THREE.Group(), watched: { at: player.position, wide: 0.15 } };
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(3, 3, 5);
    const seeThrough = new SeeThrough();
    seeThrough.frame(0.016, { camera, player, world });
    expect(drawn(m).room).toBeGreaterThan(1);
    seeThrough.restore();
    expect(drawn(m).room).toBe(0);
  });
});

describe('les clôtures du jeu', () => {
  const programs = (root) => {
    const keys = [];
    root.traverse((o) => { if (o.isMesh) keys.push({ isFence: o.material.customProgramCacheKey().includes('-veiled'), isPosts: !!o.isInstancedMesh }); });
    return keys;
  };

  it('le paddock et les enclos construits : poteaux et lisses', () => {
    for (const model of [paddock(12, 10), buildStructureModel('paddockSmall'), buildStructureModel('pasture')]) {
      const keys = programs(model);
      expect(keys.filter((k) => k.isPosts).every((k) => k.isFence)).toBe(true);
      expect(keys.filter((k) => k.isFence).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('pas les murs', () => {
    expect(programs(buildStructureModel('shelter')).some((k) => k.isFence)).toBe(false);
  });
});
