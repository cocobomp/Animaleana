// Rendu et lumière (vague 1 du plan, docs/PLAN-REFONTE.md) : tons neutres partagés, reflets des scènes de soin,
// pelage jamais « plastique », ombre de contact des personnages, arbres aux normales lissées, herbe photographiée.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let gfxMod;
let envMod;
let avatar;
let rig;
let nature;
let careGrass;
let dogCoat;
beforeAll(async () => {
  fakeDocument();
  gfxMod = await import('../src/game/gfx.js');
  envMod = await import('../src/game/care/environment.js');
  avatar = await import('../src/game/models/avatarModel.js');
  rig = await import('../src/game/models/avatarRig.js');
  nature = await import('../src/game/models/gltfNature.js');
  careGrass = await import('../src/game/care/careGrass.js');
  dogCoat = await import('../src/game/models/dogCoat.js');
});

describe('tons de l\'image', () => {
  it('Khronos PBR Neutral partout, avec l\'exposition commune (multipliée pour les scènes de soin)', () => {
    expect(gfxMod.TONE_MAPPING).toBe(THREE.NeutralToneMapping);
    const r = { toneMapping: 0, toneMappingExposure: 1 };
    gfxMod.applyToneMapping(r);
    expect(r.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(r.toneMappingExposure).toBeCloseTo(gfxMod.TONE_EXPOSURE);
    gfxMod.applyToneMapping(r, 1.1);
    expect(r.toneMappingExposure).toBeCloseTo(gfxMod.TONE_EXPOSURE * 1.1);
  });
});

describe('reflets des scènes de soin', () => {
  it('sans WebGL (tests) : pas d\'environnement ; dehors, des reflets du ciel un peu plus forts que dedans', () => {
    expect(envMod.careEnvironment({ headless: true }, { outdoor: true })).toBeNull();
    expect(envMod.OUTDOOR_ENV_INTENSITY).toBeGreaterThanOrEqual(0.5);
    expect(envMod.OUTDOOR_ENV_INTENSITY).toBeLessThanOrEqual(0.7);
  });

  it('dehors : le ciel du monde est « photographié » par le rendu de la scène ; dedans, ou sans monde, la pièce', () => {
    const calls = [];
    const stage = (world) => ({
      headless: false, high: false, renderer: null, game: world ? { world } : null,
      track: (fn) => {
        try {
          return fn();
        } catch {
          calls.push('pmrem');
          return null;
        }
      },
    });
    // (sans WebGL, le PMREM échoue : on vérifie seulement qu'il est tenté, une fois par appel)
    envMod.careEnvironment(stage({ envScene: new THREE.Scene() }), { outdoor: true });
    envMod.careEnvironment(stage(null), { outdoor: true });
    envMod.careEnvironment(stage({ envScene: new THREE.Scene() }), { outdoor: false });
    expect(calls.length).toBe(3);
  });
});

describe('pelage du chien', () => {
  it('jamais sous 0,70 de rugosité sec, 0,55 mouillé, et la robe ×0,7 quand il est trempé', () => {
    expect(dogCoat.COAT_ROUGH_DRY).toBe(0.7);
    expect(dogCoat.COAT_ROUGH_WET).toBe(0.55);
    expect(dogCoat.COAT_WET_ALBEDO).toBe(0.7);
    const uniforms = dogCoat.makeCoatUniforms();
    const mat = dogCoat.coatMaterial({ map: null }, uniforms, { role: 'fur' });
    const sh = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>\n#include <skinning_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>',
    };
    mat.onBeforeCompile(sh);
    expect(sh.fragmentShader).toContain('max(roughnessFactor, 0.700)');
    expect(sh.fragmentShader).toContain('0.550, cWet');
    expect(sh.fragmentShader).toContain('mix(1.0, 0.700, cWet)');
  });
});

describe('ombre de contact des personnages', () => {
  const look = { skin: 0xf1c9a5, hair: 0x8a5a2b, hairStyle: 'short', top: 0xd9643a, bottom: 0x3b4a6b, shoes: 0x3b2a20 };

  it('posée au sol à côté du personnage ; plus petite et plus claire en haut d\'un rebond ; cachée à cheval', () => {
    const parent = new THREE.Group();
    const a = avatar.buildAvatar(look, 3);
    parent.add(a.root);
    const m = avatar.addAvatarShadow(a, parent);
    expect(m.parent).toBe(parent);
    expect(m.userData.contactShadow).toBe(true);
    expect(m.position.y).toBeGreaterThan(0);
    expect(m.position.y).toBeLessThan(0.02);
    const o0 = m.material.opacity;
    const s0 = m.scale.x;
    a.root.position.y = 0.2;
    rig.updateAvatarLife(a, 1 / 30, { speed: 6 });
    expect(m.visible).toBe(true);
    expect(m.material.opacity).toBeLessThan(o0);
    expect(m.scale.x).toBeLessThan(s0);
    expect(m.position.y).toBeLessThan(0.02); // (le rebond ne la soulève pas)
    rig.updateAvatarLife(a, 1 / 30, { speed: 3, riding: true });
    expect(m.visible).toBe(false);
    avatar.removeAvatarShadow(a);
    expect(m.parent).toBeNull();
    expect(a.shadow).toBeNull();
  });
});

describe('arbres', () => {
  it('normales lissées : les sommets confondus sont soudés, la normale est la moyenne des faces', () => {
    const faceted = new THREE.IcosahedronGeometry(1, 1); // (non indexée : une normale par face)
    faceted.deleteAttribute('uv'); // (comme les arbres : positions et normales seulement, gltfNature.js)
    const n0 = faceted.attributes.position.count;
    const smooth = nature.weldSmooth(faceted);
    expect(smooth.index).not.toBeNull();
    expect(n0).toBe(240);
    expect(smooth.attributes.position.count).toBe(42); // (un seul sommet, donc une seule normale, par coin)
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < smooth.attributes.position.count; i++) {
      p.fromBufferAttribute(smooth.attributes.position, i).normalize();
      n.fromBufferAttribute(smooth.attributes.normal, i);
      expect(n.dot(p)).toBeGreaterThan(0.9); // (sur une sphère, la normale lissée pointe vers l'extérieur)
    }
  });
});

describe('herbe des scènes de soin', () => {
  it('sans la photo (tests, fichier absent) : l\'herbe peinte, sans relief', () => {
    const own = [];
    const keep = (x) => {
      own.push(x);
      return x;
    };
    const field = careGrass.grassField(keep, { size: 20, high: false, flowers: 0 });
    const ground = field.mats[0];
    expect(ground.map).toBeTruthy();
    expect(ground.normalMap).toBeNull();
    for (const x of own) x.dispose?.();
  });
});
