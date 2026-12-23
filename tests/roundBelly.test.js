// Le ventre rond d'une femelle qui attend des petits (src/game/models/roundBelly.js), sur les vrais modèles : le tronc
// mesuré entre les pattes, le ventre plus bas et plus large à terme, le dos et les pieds qui ne bougent pas, rien ne se
// replie, et le doigt touche le ventre là où on le voit.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadPets, buildPetModel } from './fixtures/petStage.js';
import { loadFarm } from './fixtures/farmStage.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';
import { addBelly, bellyShift, trunkOf } from '../src/game/models/roundBelly.js';

const models = {};
let animal;
beforeAll(async () => {
  ({ animal } = await loadPets());
  const farm = await loadFarm();
  const { buildRealHorseModel } = await import('../src/game/models/horseReal.js');
  const make = (species, breed) => animal.createAnimal({ species, breed, colorIndex: 0, ageDays: 900, seed: 7, sex: 'f' });
  for (const [species, breed] of [['dog', 'labrador'], ['cat', 'europeen'], ['rabbit', 'belier']]) models[species] = buildPetModel(make(species, breed));
  models.teckel = buildPetModel(make('dog', 'teckel'));
  for (const species of ['sheep', 'goat', 'cow']) models[species] = farm.ruminant.buildRuminantModel(make(species), farm.gltf[species]);
  const mare = make('horse');
  models.horse = buildRealHorseModel(animal.stageLook(mare), mare.breed, await loadRealHorseGltf());
}, 120000);

const uniformsOf = (md) => {
  let u = null;
  const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  md.coatMesh.material.onBeforeCompile(sh);
  if (sh.uniforms.rbAt) u = sh.uniforms;
  return u;
};

describe('le ventre rond', () => {
  for (const name of ['dog', 'teckel', 'cat', 'rabbit', 'horse', 'cow', 'sheep', 'goat']) {
    it(`${name} : plus bas et plus large à terme, le dos et les pieds en place`, () => {
      const md = models[name];
      const u = uniformsOf(md);
      const T = trunkOf(md.coatMesh);
      expect(T.shoulder).toBeGreaterThan(T.hip);
      expect(T.back).toBeGreaterThan(T.belly);
      const midZ = T.hip + (T.shoulder - T.hip) * 0.42;
      const at = (x, y, z) => bellyShift(u, new THREE.Vector3(x, y, z));
      md.setBelly(0);
      expect(at(T.half, T.belly, midZ).y).toBe(T.belly);
      let last = 0;
      for (const k of [0.25, 0.6, 1]) {
        md.setBelly(k);
        const drop = T.belly - at(0, T.belly, midZ).y;
        const wide = at(T.half, (T.belly + T.back) / 2, midZ).x / T.half;
        expect(drop).toBeGreaterThan(last);
        expect(wide).toBeGreaterThan(1 + 0.2 * k);
        last = drop;
      }
      // (à terme, on le voit au premier coup d'œil ; le dos et le sol ne bougent pas)
      expect(last).toBeGreaterThan(Math.min((T.back - T.belly) * 0.15, T.belly * 0.4));
      expect(T.belly - last).toBeGreaterThan(0);
      expect(at(0, T.back, midZ).y).toBeCloseTo(T.back, 2);
      if (name !== 'rabbit') expect(at(T.half * 0.6, 0.02, T.hip).distanceTo(new THREE.Vector3(T.half * 0.6, 0.02, T.hip))).toBeLessThan(name === 'teckel' ? 0.012 : 1e-6);
      // (rien ne se replie : en descendant le long du flanc, les points restent dans l'ordre)
      let prev = Infinity;
      for (let i = 0; i <= 40; i++) {
        const y = at(T.half * 0.5, T.back + (T.belly * 0.3 - T.back) * (i / 40), midZ).y;
        expect(y).toBeLessThan(prev);
        prev = y;
      }
      md.setBelly(0);
    });
  }

  it('couchée, il s\'étale au lieu de descendre ; le doigt le suit', () => {
    const md = models.dog;
    const u = uniformsOf(md);
    md.setBelly(1);
    const standing = u.rbR.value.w;
    md.setBelly(1, true);
    expect(u.rbR.value.w).toBeLessThan(standing * 0.5);
    const T = trunkOf(md.coatMesh);
    const p = md.coatMesh.geometry.attributes.position;
    let i = 0;
    const [from, to] = [0.35, 0.5].map((k) => T.hip + (T.shoulder - T.hip) * k);
    while (Math.abs(p.getX(i)) < T.half * 0.8 || p.getZ(i) < from || p.getZ(i) > to) i++;
    const flat = new THREE.Vector3().fromBufferAttribute(p, i);
    md.root.updateMatrixWorld(true);
    const round = md.coatMesh.getVertexPosition(i, new THREE.Vector3());
    md.setBelly(0);
    expect(Math.abs(round.x)).toBeGreaterThan(Math.abs(md.coatMesh.getVertexPosition(i, flat).x));
  });

  it('une seule fois dans le programme, et la normale suit la bosse', () => {
    const sh = { vertexShader: '#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>' };
    addBelly(sh);
    expect(sh.vertexShader.match(/uniform vec4 rbAt;/g)).toHaveLength(1);
    expect(sh.vertexShader.indexOf('objectNormal = normalize')).toBeLessThan(sh.vertexShader.indexOf('transformed +='));
    expect(sh.vertexShader.indexOf('transformed +=')).toBeLessThan(sh.vertexShader.indexOf('skinning_vertex'));
  });
});
