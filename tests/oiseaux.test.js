// Les oiseaux réalistes : poules rousse et blanche, coq et moineau de Rocketbox (MIT) ; clips des poules calculés par
// tools/oiseaux/make_hen.py, moineau et rouge-gorge animés par le code (tools/oiseaux/, src/game/models/henReal.js,
// smallBirdReal.js, robinCoat.js).
// Les GLB sont chargés dans node sans leurs textures (comme le mouton : tests/fixtures/realSheepGltf.js).
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { glbJson, withoutTextures, loadRealSheepGltf } from './fixtures/realSheepGltf.js';
import { MODELS } from '../src/game/assets.js';
import { createHen, henApi, BIRD_MODEL_KEYS, HEN_KEY, HEN_WHITE_KEY, ROOSTER_KEY, SPARROW_KEY, ROBIN_KEY, HEN_TINT } from '../src/game/models/henReal.js';
import { HEN_KINDS } from '../src/sim/hens.js';
import { createSmallBird } from '../src/game/models/smallBirdReal.js';
import { robinize } from '../src/game/models/robinCoat.js';
import { RUN, litterY } from '../src/game/models/coop.js';
import { extraModel } from '../src/game/care/extras.js';
import { bag } from '../src/game/care/barnProps.js';
import { MODEL_CREDITS } from '../src/ui/credits.js';

const file = (name) => new URL(`../public/models/${name}`, import.meta.url);
const gltfs = {};

/** Un GLB du jeu chargé dans node (sans textures). */
function load(name) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => loader.parse(withoutTextures(fs.readFileSync(file(name))), '', resolve, reject));
}

/** Un tirage au sort rejouable. */
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

beforeAll(async () => {
  await loadRealSheepGltf(); // (pose le faux document de node)
  gltfs.hen = await load('hen.glb');
  gltfs.white = await load('hen_white.glb');
  gltfs.rooster = await load('rooster.glb');
  gltfs.sparrow = await load('sparrow.glb');
  gltfs.robin = await load('robin.glb');
});

describe('les GLB des oiseaux', () => {
  it('rangés dans MODELS, légers, compressés, crédités', () => {
    expect(BIRD_MODEL_KEYS).toEqual([HEN_KEY, HEN_WHITE_KEY, ROOSTER_KEY, SPARROW_KEY, ROBIN_KEY]);
    const max = { 'hen.glb': 160, 'hen_white.glb': 160, 'rooster.glb': 160, 'sparrow.glb': 110, 'robin.glb': 180 };
    for (const k of BIRD_MODEL_KEYS) {
      const name = MODELS[k];
      expect(max[name], k).toBeTruthy();
      const buf = fs.readFileSync(file(name));
      expect(buf.length / 1024, name).toBeLessThan(max[name]);
      const json = glbJson(buf);
      expect(json.extensionsUsed, name).toContain('EXT_meshopt_compression');
      for (const img of json.images ?? []) expect(img.mimeType, name).toBe('image/webp');
      const credit = MODEL_CREDITS.find((c) => c.file === name);
      expect(credit, name).toBeTruthy();
    }
    for (const lic of ['microsoft-rocketbox-poules.txt', 'microsoft-rocketbox-moineau.txt']) {
      expect(fs.existsSync(new URL(`../public/models/LICENSES/${lic}`, import.meta.url)), lic).toBe(true);
    }
    for (const lic of ['microsoft-rocketbox-poules.txt', 'microsoft-rocketbox-moineau.txt']) {
      expect(fs.readFileSync(new URL(`../public/models/LICENSES/${lic}`, import.meta.url), 'utf8')).toContain('Copyright (c) 2020 Microsoft');
    }
  });

  it('la poule et le coq ont leurs clips ; le moineau n\'en a pas (le code l\'anime)', () => {
    const names = (g) => g.animations.map((c) => c.name).sort();
    const common = ['idle', 'look', 'peck1', 'peck2', 'peck3', 'peck_begin', 'peck_end', 'walk'];
    expect(names(gltfs.hen)).toEqual([...common, 'eat'].sort());
    expect(names(gltfs.white)).toEqual([...common, 'eat'].sort());
    expect(names(gltfs.rooster)).toEqual([...common, 'crow'].sort());
    expect(gltfs.sparrow.animations).toEqual([]);
    const bones = [];
    gltfs.sparrow.scene.traverse((o) => o.isBone && bones.push(o.name));
    for (const b of ['spine', 'neck', 'head', 'tail', 'armL', 'armR', 'forearmL', 'clavR', 'thighL', 'calfR']) expect(bones).toContain(b);
  });
});

describe('createHen : une poule qui vit seule', () => {
  it('sans GLB (chargement pas fini), rien : l\'appelant garde la poule dessinée', () => {
    expect(createHen()).toBeNull();
    expect(createSmallBird()).toBeNull();
    const keep = bag();
    const m = extraModel('poule', keep, 3);
    expect(m.userData.real).toBeFalsy();
    expect(typeof m.userData.step).toBe('function');
    keep.dispose();
  });

  it('debout sur ses pattes, à la bonne taille, et sa boîte la contient vraiment (pour se placer)', () => {
    for (const [g, rooster, h] of [[gltfs.hen, false, 0.46], [gltfs.rooster, true, 0.6]]) {
      const hen = createHen({ gltf: g, rooster, rand: rng(3) });
      hen.userData.step(1 / 30);
      hen.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(hen);
      expect(box.min.y, 'pieds au sol').toBeGreaterThan(-0.03);
      expect(box.min.y).toBeLessThan(0.03);
      expect(box.max.y, 'taille').toBeGreaterThan(h * 0.9);
      expect(box.max.y).toBeLessThan(h * 1.4);
    }
  });

  it('poules : queue ouverte en éventail (pas une lame), crête debout au-dessus de la tête', () => {
    for (const gltf of [gltfs.hen, gltfs.white]) {
      const g = createHen({ gltf, rand: rng(4) });
      g.updateMatrixWorld(true);
      const mesh = g.getObjectByProperty('isSkinnedMesh', true);
      const inv = g.children[0].children[0].matrixWorld.clone().invert();
      const v = new THREE.Vector3();
      const tail = new THREE.Box3();
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
        if (v.z < -0.17 && v.y > 0.25) tail.expandByPoint(v);
      }
      expect(tail.max.x - tail.min.x, 'largeur de la queue').toBeGreaterThan(0.06);
      expect(new THREE.Box3().setFromObject(g, true).max.y, 'crête').toBeGreaterThan(0.475);
    }
  });

  it('au poulailler, elles marchent sur la litière, pas dedans', () => {
    const middle = litterY(0, (RUN.z0 + RUN.z1) / 2);
    expect(middle).toBeGreaterThan(0.045);
    expect(middle).toBeLessThan(0.075);
    for (const x of [RUN.x0, RUN.x1]) for (const z of [RUN.z0, RUN.z1]) {
      expect(litterY(x, z)).toBeGreaterThanOrEqual(0);
      expect(litterY(x, z)).toBeLessThan(middle);
    }
  });

  it('va et vient le long de sa place (± range), marche, picore, regarde ; le coq chante', () => {
    for (const [g, rooster] of [[gltfs.hen, false], [gltfs.rooster, true]]) {
      const hen = createHen({ gltf: g, rooster, rand: rng(rooster ? 11 : 7) });
      hen.userData.range = 0.3;
      const seen = new Set();
      let far = 0;
      let moved = 0;
      const body = hen.children[0];
      const last = body.position.clone();
      for (let k = 0; k < 30 * 120; k++) {
        hen.userData.step(1 / 30);
        seen.add(henApi(hen).state);
        far = Math.max(far, Math.abs(body.position.x), Math.abs(body.position.z) * 10);
        moved += body.position.distanceTo(last);
        last.copy(body.position);
      }
      expect(far, 'jamais au-delà de sa place').toBeLessThanOrEqual(0.3 + 1e-6);
      expect(moved, 'elle se promène').toBeGreaterThan(0.5);
      for (const s of ['walk', 'peck', 'idle']) expect(seen, `${rooster ? 'coq' : 'poule'} : ${s}`).toContain(s);
      if (rooster) expect(seen).toContain('crow');
    }
  });

  it('becquée : le bout du bec descend au sol ; poule blanche : son propre GLB, mêmes gestes', () => {
    // (la poule regarde vers +x ; debout : le plus en avant des sommets, le bout du bec ; en becquée : le plus bas des
    // sommets bien devant les doigts)
    const tip = (g, rooster, coat, clip, t, front = false) => {
      const hen = createHen({ gltf: g, rooster, coat, rand: rng(2) });
      const scene = hen.children[0].children[0];
      const mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(g.animations.find((c) => c.name === clip)).play();
      mixer.setTime(t);
      hen.updateMatrixWorld(true);
      let best = null;
      const v = new THREE.Vector3();
      scene.traverse((m) => {
        if (!m.isSkinnedMesh) return;
        m.skeleton.update();
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
          if (front ? !best || v.x > best.x : v.x > 0.12 && (!best || v.y < best.y)) best = v.clone();
        }
      });
      return best ?? new THREE.Vector3(0, 1, 0);
    };
    for (const [g, rooster, coat] of [[gltfs.hen, false, 'rousse'], [gltfs.white, false, 'blanche'], [gltfs.rooster, true, 'rousse']]) {
      expect(tip(g, rooster, coat, 'idle', 0, true).y, coat).toBeGreaterThan(rooster ? 0.45 : 0.35);
      expect(tip(g, rooster, coat, 'peck1', 0.16).y, coat).toBeLessThan(0.03);
    }
  });

  it('les races noire, bleue et dorée : la poule blanche, plumes teintes dans le nuanceur (crête et bec gardés)', () => {
    const tintOf = (hen) => {
      let u = null;
      hen.traverse((o) => { if (o.isMesh) u = o.material.userData.featherTint ?? u; });
      return u;
    };
    for (const kind of Object.keys(HEN_KINDS).filter((k) => HEN_KINDS[k].tint)) expect(HEN_TINT[HEN_KINDS[kind].tint], kind).toBeTruthy();
    for (const coat of ['rousse', 'blanche']) expect(tintOf(createHen({ gltf: gltfs.white, coat, rand: rng(1) })), coat).toBe(null);
    expect(tintOf(createHen({ gltf: gltfs.white, coat: 'noire', rooster: true, rand: rng(1) }))).toBe(null);
    for (const coat of Object.keys(HEN_TINT)) {
      const hen = createHen({ gltf: gltfs.white, coat, rand: rng(1) });
      const u = tintOf(hen);
      expect(u.value.toArray(), coat).toEqual(HEN_TINT[coat]);
      let mat = null;
      hen.traverse((o) => { if (o.isMesh) mat = o.material; });
      const shader = { uniforms: {}, fragmentShader: 'void main() {\n#include <map_fragment>\n}' };
      mat.onBeforeCompile(shader);
      expect(shader.uniforms.uFeatherTint).toBe(u);
      expect(shader.fragmentShader).toContain('uniform vec3 uFeatherTint;');
      expect(shader.fragmentShader).toContain('diffuseColor.rgb * uFeatherTint');
      expect(mat.customProgramCacheKey()).toBe('henFeatherTint'); // (un seul programme pour toutes les teintes)
    }
  });

  it('dans un rectangle (le futur poulailler) ; on peut l\'envoyer quelque part et la faire picorer', () => {
    const area = { x0: -1, x1: 1, z0: -0.5, z1: 0.5 };
    const hen = createHen({ gltf: gltfs.hen, area, rand: rng(5), calm: 0.2 });
    const body = hen.children[0];
    for (let k = 0; k < 30 * 60; k++) {
      hen.userData.step(1 / 30);
      expect(body.position.x).toBeGreaterThanOrEqual(area.x0 - 1e-6);
      expect(body.position.x).toBeLessThanOrEqual(area.x1 + 1e-6);
      expect(body.position.z).toBeGreaterThanOrEqual(area.z0 - 1e-6);
      expect(body.position.z).toBeLessThanOrEqual(area.z1 + 1e-6);
    }
    henApi(hen).goTo(0.8, 0.4);
    for (let k = 0; k < 30 * 30 && body.position.distanceTo(new THREE.Vector3(0.8, 0, 0.4)) > 0.03; k++) hen.userData.step(1 / 30);
    expect(body.position.distanceTo(new THREE.Vector3(0.8, 0, 0.4))).toBeLessThan(0.03);
    henApi(hen).peck(2);
    expect(henApi(hen).state).toBe('peck_begin');
  });
});

describe('createSmallBird : le moineau animé par le code', () => {
  it('sautille autour de sa place, picore, tourne la tête, ouvre les ailes ; les pieds restent au sol hors des bonds', () => {
    const b = createSmallBird({ gltf: gltfs.sparrow, range: 0.05, rand: rng(9) });
    const body = b.children[0];
    const head = b.getObjectByName('head');
    const armL = b.getObjectByName('armL');
    const rest = { head: head.quaternion.clone(), arm: armL.quaternion.clone() };
    let turned = 0;
    let opened = 0;
    let far = 0;
    let up = 0;
    for (let k = 0; k < 30 * 60; k++) {
      b.userData.step(1 / 30);
      turned = Math.max(turned, head.quaternion.angleTo(rest.head));
      opened = Math.max(opened, armL.quaternion.angleTo(rest.arm));
      far = Math.max(far, Math.hypot(body.position.x, body.position.z));
      up = Math.max(up, body.position.y);
      expect(body.position.y).toBeGreaterThan(-0.01);
    }
    expect(turned, 'la tête tourne').toBeGreaterThan(0.3);
    expect(opened, 'les ailes s\'ouvrent').toBeGreaterThan(0.3);
    expect(up, 'il sautille').toBeGreaterThan(0.01);
    expect(far, 'pas loin de sa place').toBeLessThan(0.05 + 0.04);
  });

  it('en vol : ailes déployées qui battent', () => {
    const b = createSmallBird({ gltf: gltfs.sparrow, mode: 'fly' });
    const armL = b.getObjectByName('armL');
    b.userData.flap(Math.PI / 2);
    const upQ = armL.quaternion.clone();
    b.userData.flap(-Math.PI / 2);
    expect(armL.quaternion.angleTo(upQ)).toBeGreaterThan(1);
    b.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(b);
    expect(box.max.z - box.min.z, 'envergure (de côté)').toBeGreaterThan(0.15);
  });
});

describe('le vrai rouge-gorge', () => {
  it('a les os que le code anime, pieds au sol, taille d\'un petit oiseau ; il sautille et picore sans s\'enfoncer', () => {
    const bones = [];
    gltfs.robin.scene.traverse((o) => o.isBone && bones.push(o.name));
    for (const b of ['spine', 'neck', 'head', 'tail', 'armL', 'armR', 'clavL', 'thighL', 'thighR']) expect(bones).toContain(b);
    const b = createSmallBird({ gltf: gltfs.robin, rand: rng(4) });
    const box = new THREE.Box3();
    b.updateMatrixWorld(true);
    box.setFromObject(b, true);
    expect(box.min.y).toBeGreaterThan(-0.004);
    expect(box.max.y).toBeGreaterThan(0.09);
    expect(box.max.y).toBeLessThan(0.13);
    for (let k = 0; k < 30 * 20; k++) {
      b.userData.step(1 / 30);
      expect(b.children[0].position.y).toBeGreaterThan(-0.01);
    }
  });

  it('crédité (auteur, licence CC BY, modifications) dans le jeu, CREDITS.md et LICENSES', () => {
    const c = MODEL_CREDITS.find((x) => x.file === 'robin.glb');
    expect(c.author).toContain('SDPM');
    expect(c.license.name).toBe('CC BY 4.0');
    expect(fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8')).toContain(c.url);
    expect(fs.readFileSync(new URL('../public/models/LICENSES/sdpm-robin.txt', import.meta.url), 'utf8')).toContain(c.url);
  });
});

describe('les robes repeintes', () => {
  const px = (r, g, b) => new Uint8ClampedArray([r, g, b, 255]);

  it('rouge-gorge : plastron orange, dessus olive, pattes du moineau gardées', () => {
    const w = 100;
    const data = new Uint8ClampedArray(w * w * 4);
    const put = (x, y, p) => data.set(p, (y * w + x) * 4);
    put(50, 40, px(200, 195, 190)); // (le plastron gris clair du moineau)
    put(20, 80, px(130, 80, 40)); // (l'aile rousse)
    put(10, 40, px(210, 160, 150)); // (une patte)
    robinize(data, w, w);
    const at = (x, y) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
    const [r, g, b] = at(50, 40);
    expect(r).toBeGreaterThan(g * 1.5);
    expect(g).toBeGreaterThan(b);
    const [wr, wg, wb] = at(20, 80);
    expect(wr - wb).toBeLessThan(130 - 40);
    expect(wg).toBeGreaterThan(wb);
    expect(at(10, 40)).toEqual([210, 160, 150]);
  });
});
