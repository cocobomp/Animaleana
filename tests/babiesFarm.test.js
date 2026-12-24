// 🍼 Une maman prête, dans la ferme (src/game/Babies.js) : elle va dans son nid, prévient une seule fois, et ATTEND :
// rien ne naît sans la joueuse. L'appel laisse tranquille pendant une fenêtre, un soin, une activité ou un voyage.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fakeDocument } from './fixtures/careCtx.js';
import { installFakeDom } from './helpers/fakeDom.js';

let Babies;
let WAIT_MINUTES;
let expectBabies;
let createAnimal;
let createProfile;
let mother;
let game;

beforeAll(async () => {
  installFakeDom();
  const makeEl = document.createElement;
  fakeDocument();
  const makeCanvas = document.createElement;
  document.createElement = (tag) => (tag === 'canvas' ? makeCanvas() : makeEl(tag));
  ({ Babies } = await import('../src/game/Babies.js'));
  ({ WAIT_MINUTES, expectBabies } = await import('../src/sim/babies.js'));
  ({ createAnimal } = await import('../src/sim/animal.js'));
  ({ createProfile } = await import('../src/sim/profile.js'));
  (await import('../src/i18n.js')).setLang('fr');
}, 60000);

/** Ce que Babies.js lit du jeu : la partie, l'écran, le décor, et une AnimalEntity réduite. */
function fakeGame() {
  const profile = createProfile({ name: 'Test' });
  const sheep = (sex, name) => createAnimal({ species: 'sheep', breed: 'suffolk', sex, name, location: profile.place });
  Object.assign(profile, { animals: [], clock: 0 });
  mother = expectBabies(sheep('m', 'Max'), sheep('f', 'Rosie'), profile.clock);
  profile.animals.push(mother);
  const said = [];
  const position = { x: 0, y: 0, z: 0 };
  const entity = { data: mother, scale: 1, position, root: { position }, home: null };
  return {
    profile, said, isHome: true, entity,
    entities: new Map([[mother.id, entity]]),
    animalsHere: () => profile.animals,
    scene: { add() {} },
    world: { heightAt: () => 0 },
    player: { position: { x: 0, y: 0, z: 3 } },
    ui: { root: document.body, minigameOpen: false, isBlocking: () => false, showModal: (x) => said.push(x), hideModal() {}, toast: (x) => said.push(x) },
  };
}

beforeEach(() => { game = fakeGame(); });

describe('🍼 la maman prête', () => {
  it('avant l\'heure : ni nid, ni message', () => {
    const babies = new Babies(game);
    game.profile.clock = WAIT_MINUTES * 0.9;
    babies.tick();
    expect(game.said).toHaveLength(0);
    expect(babies.nests.size).toBe(0);
    expect(game.entity.belly).toBeGreaterThan(0.5);
  });

  it('à l\'heure : son nid, un seul message, la pastille ; et rien ne naît sans la joueuse', () => {
    const babies = new Babies(game);
    game.profile.clock = WAIT_MINUTES;
    babies.tick();
    expect(babies.nests.has(mother.id)).toBe(true);
    expect(game.said).toHaveLength(1);
    expect(babies.call.pill.hidden).toBe(false);
    for (let day = 1; day < 10; day++) {
      game.profile.clock += WAIT_MINUTES;
      babies.tick();
    }
    expect(game.said).toHaveLength(1);
    expect(game.profile.animals).toHaveLength(1);
    expect(mother.pregnant).toBeTruthy();
    babies.clear();
    expect(babies.nests.size).toBe(0);
    expect(babies.call.pill.hidden).toBe(true);
  });

  it('une fenêtre, un soin ou une activité ouverts : l\'appel attend', () => {
    const babies = new Babies(game);
    game.profile.clock = WAIT_MINUTES;
    game.ui.minigameOpen = true;
    babies.tick();
    expect(game.said).toHaveLength(0);
    game.ui.minigameOpen = false;
    game.activities = { active: {} };
    babies.tick();
    expect(game.said).toHaveLength(0);
    game.activities = null;
    babies.tick();
    expect(game.said).toHaveLength(1);
  });

  it('près d\'elle, sa bulle 🍼 et le gros bouton ; de loin, ou une fois partie : rien', () => {
    const babies = new Babies(game);
    game.profile.clock = WAIT_MINUTES;
    babies.tick();
    expect(game.entity.wish).toMatchObject({ id: 'birth', icon: '🍼' });
    game.player.position.z = 1;
    babies.tick();
    expect(babies.call.pill.hidden).toBe(true); // (le gros bouton la remplace)
    game.player.position.z = 60;
    babies.tick();
    expect(game.entity.wish).toBeNull();
    expect(babies.call.pill.hidden).toBe(false);
    game.player.position.z = 3;
    babies.tick();
    babies.clear();
    expect(game.entity.wish).toBeNull();
  });

  it('« Suis-moi » : elle reste couchée, et on le dit', () => {
    const babies = new Babies(game);
    game.profile.clock = WAIT_MINUTES;
    babies.tick();
    mother.following = true;
    babies.tick();
    expect(mother.following).toBe(false);
    expect(game.said.at(-1)).toContain('nid');
  });
});
