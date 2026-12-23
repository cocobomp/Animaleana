// La rencontre en 3D (src/ui/minigames/meet3d.js), jouée sans navigateur : les deux vrais animaux arrivent, on caresse le
// timide, ils se sentent, se tournent autour, jouent, et ça finit bien ; ils ne se traversent pas quand ils sont face à
// face, « Passer » finit tout de suite, et la scène fermée ne garde rien.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { loadPets, makePetStage, buildPetModel, ctxFor, run } from './fixtures/petStage.js';

let meet3dGame;
beforeAll(async () => {
  await loadPets();
  ({ meet3dGame } = await import('../src/ui/minigames/meet3d.js'));
}, 120000);
afterEach(() => new Promise((resolve) => setImmediate(resolve)));

const PAIRS = [
  { species: 'dog', breed: 'chihuahua', with: 'bouvier_bernois' },
  { species: 'cat', breed: 'europeen', with: 'maine_coon' },
  { species: 'rabbit', breed: 'nain', with: 'belier' },
];

function open({ species, breed, with: other }) {
  const { a, sc } = makePetStage({ species, breed });
  const { a: partner } = makePetStage({ species, breed: other, name: 'Max' });
  const ctx = ctxFor(a, sc);
  const game = meet3dGame(ctx, { partner, model: buildPetModel(partner) });
  return { ctx, sc, game };
}

/** Avance jusqu'à cette étape (au plus `most` secondes). */
function until({ ctx, game, sc }, step, most = 40) {
  for (let s = 0; s < most && game.peek().step !== step; s += 0.5) run(ctx, game, sc, 0.5);
  expect(game.peek().step).toBe(step);
}

describe('la rencontre en 3D', () => {
  for (const pair of PAIRS) {
    it(`${pair.species} : du premier regard au jeu, et ça finit bien`, () => {
      const m = open(pair);
      until(m, 'pet');
      run(m.ctx, m.game, m.sc, 1.5);
      for (let k = 0; k < 9 && m.game.peek().calm < 1; k++) {
        const [p, q] = m.game.peek().back;
        m.game.down(p);
        for (let i = 1; i <= 12; i++) m.game.move({ x: p.x + ((q.x - p.x) * i) / 12, y: p.y + ((q.y - p.y) * i) / 12 }, true);
        m.game.up();
        run(m.ctx, m.game, m.sc, 0.2);
      }
      expect(m.game.peek().calm).toBe(1);
      until(m, 'near');
      m.game.key('Enter', true);
      // (nez à nez, ils ne se traversent pas)
      const [one, two] = m.game.pair.members;
      let closest = Infinity;
      for (let s = 0; s < 20 && m.game.peek().step === 'sniff'; s += 0.25) {
        run(m.ctx, m.game, m.sc, 0.25);
        if (m.game.peek().step === 'sniff') closest = Math.min(closest, Math.hypot(one.walk.x - two.walk.x, one.walk.z - two.walk.z));
      }
      expect(closest).toBeGreaterThan((one.shape.nose + two.shape.nose) * 0.9);
      until(m, 'turn');
      until(m, 'play');
      m.game.key('Enter', true);
      until(m, 'love');
      run(m.ctx, m.game, m.sc, 9);
      expect(m.ctx.finished?.q).toBe(1);
      expect(m.game.peek().hearts).toBe(1);
      m.game.destroy();
      expect(m.sc.scene.children).not.toContain(m.game.bold.unit.holder);
      m.sc.dispose();
    }, 60000);
  }

  it('« Passer » : ils s\'adorent tout de suite', () => {
    const m = open(PAIRS[2]);
    run(m.ctx, m.game, m.sc, 1);
    m.game.skip();
    expect(m.game.peek()).toMatchObject({ step: 'love', hearts: 1 });
    run(m.ctx, m.game, m.sc, 9);
    expect(m.ctx.done).toBeTruthy();
    m.game.destroy();
    m.sc.dispose();
  }, 60000);
});
