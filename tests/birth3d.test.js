// La naissance en 3D (src/ui/minigames/birth3d.js), jouée sans navigateur : on caresse la maman, on soulève la couverture,
// on sèche chaque petit, on le pose contre elle, il tète, on lui donne son prénom, et toute la famille est là. Rien ne
// naît sans nous ; on peut quitter au milieu et retrouver les petits déjà nés ; la scène fermée ne garde rien.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { loadPets, makePetStage, buildPetModel, ctxFor, run } from './fixtures/petStage.js';
import { loadFarm, farmStage } from './fixtures/farmStage.js';

// (la carte du prénom est du HTML : ici, on donne le prénom directement)
vi.mock('../src/ui/babiesName.js', () => ({ namePanel: () => ({}) }));

let birth3dGame;
let flatBirthGame;
let createAnimal;
let farm;
beforeAll(async () => {
  const pets = await loadPets();
  ({ createAnimal } = pets.animal);
  farm = await loadFarm();
  ({ birth3dGame } = await import('../src/ui/minigames/birth3d.js'));
  ({ flatBirthGame } = await import('../src/ui/minigames/babiesFlat.js'));
}, 120000);
afterEach(() => new Promise((resolve) => setImmediate(resolve)));

/** Une portée toute neuve de cette race. */
const litterOf = (species, breed, n) => Array.from({ length: n }, (_, i) => createAnimal({ species, breed, colorIndex: 0, ageDays: 0, seed: 40 + i, sex: i % 2 ? 'm' : 'f', name: `Petit ${i + 1}` }));

function open({ species, breed, n, born = 0, isDry = false }) {
  const { a, sc } = species === 'cow' ? farmStage({ species, breed }) : makePetStage({ species, breed });
  a.pregnant = { at: 0, father: 'x', litter: litterOf(species, a.breed, n), born, isDry };
  const ctx = Object.assign(ctxFor(a, sc), { panels: [], panel(el) { this.panels.push(el); } });
  const saved = [];
  const models = (baby) => (species === 'cow' ? farm.ruminant.buildRuminantModel(baby, farm.gltf.cow) : buildPetModel(baby));
  const onPhoto = vi.fn();
  sc.render = () => {};
  const game = birth3dGame(ctx, { mother: a, onBaby: () => saved.push(a.pregnant.born), onPhoto, models });
  return { a, ctx, sc, game, saved, onPhoto };
}

const step = (m) => m.game.peek().step;
function until(m, wanted, most = 30) {
  for (let s = 0; s < most && step(m) !== wanted; s += 0.25) run(m.ctx, m.game, m.sc, 0.25);
  expect(step(m)).toBe(wanted);
}
/** Le geste montré, au doigt, jusqu'à ce que l'étape change. */
function gesture(m, from, most = 60) {
  for (let k = 0; k < most && step(m) === from; k++) {
    const [p, q] = m.game.peek().path;
    if (!p || !q) {
      run(m.ctx, m.game, m.sc, 0.2);
      continue;
    }
    m.game.down(p);
    for (let i = 1; i <= 12 && step(m) === from; i++) m.game.move({ x: p.x + ((q.x - p.x) * i) / 12, y: p.y + ((q.y - p.y) * i) / 12 }, true);
    m.game.up(q);
    run(m.ctx, m.game, m.sc, 0.15);
  }
}

describe('la naissance en 3D', () => {
  for (const c of [{ species: 'dog', breed: 'labrador', n: 2 }, { species: 'cat', breed: 'europeen', n: 2 }, { species: 'rabbit', breed: 'belier', n: 3 }]) {
    it(`${c.species} : ${c.n} petits, du premier souffle à la photo de famille`, () => {
      const m = open(c);
      expect(step(m)).toBe('breathe');
      gesture(m, 'breathe');
      for (let i = 0; i < c.n; i++) {
        until(m, 'moves');
        gesture(m, 'moves');
        until(m, 'dry');
        expect(m.game.peek().wet).toBe(1);
        gesture(m, 'dry');
        until(m, 'put');
        gesture(m, 'put');
        until(m, 'name');
        expect(m.a.pregnant.born).toBe(i); // (compté seulement une fois nommé)
        m.game.named(`Nom ${i + 1}`);
        expect(m.saved).toHaveLength(i + 1);
      }
      until(m, 'family');
      run(m.ctx, m.game, m.sc, 3);
      expect(m.ctx.finished?.q).toBe(1);
      expect(m.onPhoto).toHaveBeenCalledTimes(1);
      expect(m.a.pregnant.litter.map((b) => b.name)).toEqual(Array.from({ length: c.n }, (_, i) => `Nom ${i + 1}`));
      // (tous contre son ventre, sans se marcher dessus)
      const at = m.game.babies.map((b) => b.unit.holder.position);
      for (let i = 1; i < at.length; i++) expect(Math.abs(at[i].x - at[i - 1].x)).toBeGreaterThan(m.game.mum.shape.len * 0.05);
      m.game.destroy();
      for (const b of m.game.babies) expect(m.sc.scene.children).not.toContain(b.unit.holder);
      m.sc.dispose();
    }, 90000);
  }

  it('on revient au milieu : les petits déjà nés tètent, on reprend au suivant', () => {
    const m = open({ species: 'dog', breed: 'labrador', n: 3, born: 2 });
    expect(step(m)).toBe('moves');
    run(m.ctx, m.game, m.sc, 1);
    expect(m.game.babies).toHaveLength(3);
    expect(m.game.babies.slice(0, 2).every((b) => b.isNursing && b.wet === 0)).toBe(true);
    m.game.destroy();
    m.sc.dispose();
  }, 60000);

  it('le poulain ou le veau déjà séché et nommé : en revenant, il ne reste qu\'à le faire lever', () => {
    const m = open({ species: 'cow', breed: undefined, n: 1, isDry: true });
    expect(step(m)).toBe('stand');
    expect(m.game.peek().wet).toBe(0);
    m.game.destroy();
    m.sc.dispose();
  }, 60000);

  it('sans 3D (dessin) : chaque petit sèche sous le doigt, et la portée est complète', () => {
    const m = open({ species: 'cat', breed: 'europeen', n: 2 });
    m.game.destroy();
    const onBaby = vi.fn();
    const flat = flatBirthGame(m.ctx, { mother: m.a, onBaby });
    flat.down({ x: 100, y: 200 });
    for (let i = 1; i < 60 && !m.ctx.finished; i++) flat.move({ x: 100 + (i % 2) * 90, y: 200 }, true);
    expect(onBaby).toHaveBeenCalledTimes(2);
    expect(m.a.pregnant.born).toBe(2);
    expect(m.ctx.finished?.q).toBe(1);
    m.sc.dispose();
  }, 60000);

  it('sans geste, rien ne naît : elle attend', () => {
    const m = open({ species: 'cat', breed: 'europeen', n: 2 });
    run(m.ctx, m.game, m.sc, 40);
    expect(step(m)).toBe('breathe');
    expect(m.a.pregnant.born).toBe(0);
    m.game.destroy();
    m.sc.dispose();
  }, 60000);

  it('le veau retombe deux fois, puis il est debout ; sa mère se lève et il va téter', () => {
    const m = open({ species: 'cow', breed: undefined, n: 1 });
    gesture(m, 'breathe');
    until(m, 'moves');
    gesture(m, 'moves');
    until(m, 'dry');
    gesture(m, 'dry');
    until(m, 'name');
    m.game.named('Praline');
    let falls = 0;
    for (let k = 0; k < 200 && !['up', 'nurse'].includes(step(m)); k++) {
      if (step(m) === 'stand' && !m.game.isTrying) {
        if (m.game.tries) falls += 1;
        m.game.key('Enter', true);
      }
      run(m.ctx, m.game, m.sc, 0.25);
    }
    expect(falls).toBe(2);
    until(m, 'nurse');
    until(m, 'family');
    expect(m.a.pregnant.born).toBe(1);
    const calf = m.game.babies[0];
    expect(calf.isUp && m.game.mum.isUp).toBe(true);
    expect(new THREE.Vector2(calf.x, calf.z).length()).toBeLessThan(m.game.mum.shape.len);
    m.game.destroy();
    m.sc.dispose();
  }, 90000);
});
