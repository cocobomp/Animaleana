// 👆 Le bouton vert « S'occuper de … » (src/sim/focusChoice.js, src/game/nearFocus.js, src/ui/heldPress.js) : il ne change pas
// d'animal tout seul, et il agit sur celui qu'on a lu.
import { describe, expect, it, vi } from 'vitest';

import { nearFocus } from '../src/game/nearFocus.js';
import { FocusChoice } from '../src/sim/focusChoice.js';
import { watchPress } from '../src/ui/heldPress.js';

const STEP = 1 / 60;
const at = (who, d, more) => ({ who, d, reach: 1.6, ...more });

/** Le nom écrit après `seconds` avec ces animaux autour (choice : la suite d'avant). */
function read(things, { choice = new FocusChoice(), seconds = STEP, isWalking = false } = {}) {
  let who = null;
  for (let s = 0; s < seconds; s += STEP) who = choice.pick(things, STEP, isWalking)?.who ?? null;
  return who;
}
/** La même suite, « Perle » déjà écrite. */
const onPerle = (options) => {
  const choice = new FocusChoice();
  choice.pick([at('Perle', 1)], STEP);
  return { choice, ...options };
};

describe('qui est visé', () => {
  it('le plus proche, s’il est à portée', () => {
    expect(read([at('Perle', 1.2), at('Nova', 0.8)])).toBe('Nova');
    expect(read([at('Perle', 1.7)])).toBe(null);
    expect(read([])).toBe(null);
  });

  it('un autre à peine plus proche ne prend jamais sa place ; nettement plus proche, si', () => {
    expect(read([at('Perle', 1.2), at('Nova', 0.7)], onPerle({ seconds: 5 }))).toBe('Perle');
    expect(read([at('Perle', 1.2), at('Nova', 0.3)], onPerle({ seconds: 1.2 }))).toBe('Nova');
  });

  it('un chien qui passe en courant ne change rien ; en marchant vers lui, le bouton suit vite', () => {
    const things = [at('Perle', 1.2), at('Nova', 0.3)];
    expect(read(things, onPerle({ seconds: 0.6 }))).toBe('Perle');
    expect(read(things, onPerle({ seconds: 0.3, isWalking: true }))).toBe('Nova');
  });

  it('il s’éloigne : visé encore un peu, puis plus ; moins longtemps si c’est nous qui partons', () => {
    expect(read([at('Perle', 3.4)], onPerle())).toBe('Perle');
    expect(read([at('Perle', 3.7)], onPerle())).toBe(null);
    expect(read([at('Perle', 3.7), at('Nova', 1.5)], onPerle())).toBe('Nova');
    expect(read([at('Perle', 2.7)], onPerle({ isWalking: true }))).toBe(null);
  });

  it('à distance égale, celui qui est devant', () => {
    expect(read([at('Perle', 0.8, { facing: -1 }), at('Nova', 1, { facing: 1 })])).toBe('Nova');
  });
});

const animal = (name, x, z, { radius = 0.4, following = false } = {}) => ({ position: { x, z }, radius, data: { id: name, name, following } });

/** Une partie avec ces animaux autour d'une joueuse debout au milieu, tournée vers le nord (z). */
const gameWith = (animals, interactables = []) => ({
  player: { position: { x: 0, z: 0 }, heading: 0, speed: 0 },
  entities: new Map(animals.map((a) => [a.data.id, a])),
  helpers: new Map(), dogTrainer: { focusNear: () => null }, world: { interactables },
});
/** Ce qui est écrit un peu plus d'une seconde plus tard. */
function written(game) {
  let focus = null;
  for (let s = 0; s < 1.2; s += STEP) focus = nearFocus(game, STEP);
  return focus?.entity?.data.name ?? focus?.kind ?? null;
}

describe('autour d’elle', () => {
  it('vingt secondes sans bouger parmi cinq chiens qui se promènent : deux textes au plus, contre une douzaine avant', () => {
    const dogs = ['Nova', 'Perle', 'Minou', 'Tempête', 'Onyx'].map((name) => animal(name, 0, 0));
    const game = gameWith(dogs);
    const texts = { before: [], now: [] };
    const note = (list, name) => { if (list.at(-1) !== name) list.push(name); };
    for (let s = 0; s < 20; s += STEP) {
      dogs.forEach((dog, i) => { // (chacun va et vient de 30 cm, à un bon mètre d'elle)
        const angle = i * 1.25 + 0.2 * Math.sin(s * 0.7 + i);
        const far = 1.25 + 0.15 * Math.sin(s * (0.8 + i * 0.13) + i * 2);
        dog.position = { x: Math.sin(angle) * far, z: Math.cos(angle) * far };
      });
      note(texts.now, nearFocus(game, STEP).entity.data.name);
      note(texts.before, [...dogs].sort((a, b) => Math.hypot(a.position.x, a.position.z) - Math.hypot(b.position.x, b.position.z))[0].data.name);
    }
    expect(texts.before.length).toBeGreaterThan(8);
    expect(texts.now.length).toBeLessThanOrEqual(2);
  });

  it('avec le chien au pied, le bouton passe au cheval vers qui on va, puis revient au chien', () => {
    const dog = animal('Nova', 0.75, 0.35, { following: true });
    const horse = animal('Perle', 0, 4, { radius: 1.1 });
    const game = gameWith([dog, horse]);
    game.player.speed = 1;
    expect(written(game)).toBe('Nova');
    horse.position.z = 2;
    expect(written(game)).toBe('Perle');
    game.player.speed = 0; // (arrêtée devant lui, le chien assis contre elle)
    expect(written(game)).toBe('Perle');
    Object.assign(game.player, { heading: Math.PI, speed: 1 });
    dog.position = { x: -0.75, z: -0.35 };
    horse.position.z = 2.8;
    expect(written(game)).toBe('Nova');
  });

  it('une porte passe après l’animal à portée, et ne lui prend pas sa place', () => {
    const goat = animal('Minou', 0, 1.4);
    const door = { kind: 'pen', x: 0, z: 0.5 };
    const game = gameWith([goat], [door]);
    expect(written(game)).toBe('Minou');
    goat.position.z = 2.1; // (elle fait deux pas : avant, le même toucher ouvrait la bergerie)
    expect(written(game)).toBe('Minou');
    goat.position.z = 6;
    expect(written(game)).toBe('pen');
  });

  it('un animal rentré dans sa maison ou dans le sac n’est pas visé', () => {
    const cat = Object.assign(animal('Minou', 0, 1), { inside: true });
    expect(written(gameWith([cat]))).toBe(null);
  });
});

describe('le doigt posé dessus', () => {
  const press = (type, pointerId = 1) => Object.assign(new Event(type), { pointerId });

  it('le texte ne bouge plus du poser du doigt jusqu’au clic', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const page = new EventTarget();
    const button = new EventTarget();
    const isHeld = watchPress(button, page);
    expect(isHeld()).toBe(false);
    button.dispatchEvent(press('pointerdown'));
    page.dispatchEvent(press('pointerup', 7)); // (l'autre pouce lâche le joystick)
    now.mockReturnValue(3000);
    expect(isHeld()).toBe(true);
    page.dispatchEvent(press('pointerup'));
    now.mockReturnValue(3300);
    expect(isHeld()).toBe(true); // (le clic d'un iPhone arrive un peu après)
    button.dispatchEvent(new Event('click'));
    expect(isHeld()).toBe(false);
    now.mockRestore();
  });

  it('le doigt a glissé dehors, ou le lever s’est perdu : il se remet à changer', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const page = new EventTarget();
    const button = new EventTarget();
    const isHeld = watchPress(button, page);
    button.dispatchEvent(press('pointerdown'));
    page.dispatchEvent(press('pointercancel'));
    expect(isHeld()).toBe(false);
    button.dispatchEvent(press('pointerdown', 2));
    now.mockReturnValue(9000);
    expect(isHeld()).toBe(false);
    now.mockRestore();
  });
});
