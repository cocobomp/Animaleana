// Le travail à pied (src/sim/groundwork.js) : exercices débloqués un par un, étoiles gardées par cheval, réponse à la voix.
import { describe, expect, it } from 'vitest';

import { createAnimal } from '../src/sim/animal.js';
import {
  BADGES, EXERCISES, GROUNDWORK, badgeOf, canWork, doneCount, effort, finishExercise, hasJoined, isOpen, newGoal, nextExercise,
  reply, starsEarned, starsFor, topGait, totalStars, trackGoal, trustOf,
} from '../src/sim/groundwork.js';

const DT = 1 / 30;
const horse = (over = {}) => Object.assign(createAnimal({ species: 'horse', breed: 'selle_francais', ageDays: 96, name: 'Tempête' }), over);
const frame = (over = {}) => ({ events: [], arc: 0, gait: 'walk', free: false, follow: null, ...over });
const events = (...types) => frame({ events: types.map((type) => ({ type })) });
/** Fait tourner laps tours à cette allure. */
function turn(goal, laps, over = {}) {
  let last = null;
  const n = 200;
  for (let i = 0; i < n; i++) last = trackGoal(goal, frame({ arc: (laps * Math.PI * 2) / n, ...over }), DT);
  return last;
}

describe('les exercices se débloquent avec ce cheval', () => {
  it('un par un, dans l\'ordre, et chaque cheval a les siens', () => {
    const a = horse();
    const b = horse();
    expect(nextExercise(a)).toBe('walk');
    expect(isOpen(a, 'trot')).toBe(false);
    const r = finishExercise(a, 'walk', 2, 3);
    expect(r).toMatchObject({ isFirst: true, opened: 'trot', stars: 2 });
    expect(isOpen(a, 'trot')).toBe(true);
    expect(nextExercise(a)).toBe('trot');
    expect(starsFor(b, 'walk')).toBe(0);
    expect(nextExercise(b)).toBe('walk');
  });

  it('une vieille partie (sans a.groundwork) se lit sans rien casser', () => {
    const a = horse();
    delete a.groundwork;
    expect([doneCount(a), totalStars(a), badgeOf(a), hasJoined(a)]).toEqual([0, 0, null, false]);
    a.groundwork = { stars: { walk: 'x', trot: 99 } };
    expect(starsFor(a, 'walk')).toBe(0);
    expect(starsFor(a, 'trot')).toBe(3);
  });

  it('les badges arrivent au troisième, au septième et au dernier exercice', () => {
    const a = horse();
    const won = EXERCISES.map((e) => finishExercise(a, e.id, 1).badge);
    expect(won.filter(Boolean)).toEqual(BADGES.map(([id]) => id));
    expect(won[2]).toBe('listens');
    expect(hasJoined(a)).toBe(true);
    expect(nextExercise(a)).toBe(null);
  });

  it('jamais moins d\'étoiles qu\'avant ; le lien et l\'obéissance montent, refaire rapporte peu', () => {
    const a = horse({ bond: 20 });
    a.skills.obedience = 20;
    finishExercise(a, 'walk', 3, 1);
    const { bond, obedience } = GROUNDWORK.first;
    expect([a.bond, a.skills.obedience]).toEqual([20 + bond, 20 + obedience]);
    finishExercise(a, 'walk', 1, 1);
    expect(starsFor(a, 'walk')).toBe(3);
    for (let i = 0; i < 30; i++) finishExercise(a, 'walk', 1, 1);
    expect(a.bond).toBeCloseTo(20 + bond + GROUNDWORK.againDay * GROUNDWORK.again.bond, 5);
  });
});

describe('ce que compte chaque exercice', () => {
  it('au trot : deux tours sans repasser au pas ; sinon le tour recommence, pas les précédents', () => {
    const goal = newGoal('trot');
    turn(goal, 1.5, { gait: 'trot' });
    for (let i = 0; i < 60; i++) trackGoal(goal, frame({ gait: 'walk', arc: 0.01 }), DT);
    expect(goal.value).toBe(1);
    expect(goal.breaks).toBe(1);
    expect(turn(goal, 1.01, { gait: 'trot' }).done).toBe(true);
  });

  it('une petite faute d\'allure d\'une demi-seconde ne compte pas', () => {
    const goal = newGoal('trot');
    turn(goal, 0.8, { gait: 'trot' });
    for (let i = 0; i < 15; i++) trackGoal(goal, frame({ gait: 'walk' }), DT);
    expect(goal.value).toBeCloseTo(0.8, 2);
  });

  it('l\'arrêt : il doit rester sans bouger un instant', () => {
    const goal = newGoal('halt');
    trackGoal(goal, { ...events('halted'), gait: 'halt' }, DT);
    expect(goal.value).toBe(0);
    expect(goal.isHeld).toBe(true); // (il était déjà arrêté : on peut le faire partir)
    trackGoal(goal, frame({ gait: 'walk' }), DT);
    trackGoal(goal, { ...events('halted'), gait: 'halt' }, DT);
    expect(goal.isHeld).toBe(false);
    for (let i = 0; i < 60; i++) trackGoal(goal, frame({ gait: 'halt' }), DT);
    expect(goal.value).toBe(1);
    expect(goal.isHeld).toBe(true);
  });

  it('les hanches : des deux côtés, pas deux fois du même', () => {
    const goal = newGoal('hips');
    const side = (s) => trackGoal(goal, frame({ events: [{ type: 'yielded', side: s }] }), DT);
    side(1);
    expect(side(1).done).toBe(false);
    expect(side(-1).done).toBe(true);
  });

  it('en liberté : la longe ne compte pas', () => {
    const goal = newGoal('free');
    expect(turn(goal, 3).done).toBe(false);
    expect(turn(goal, 2.01, { free: true }).done).toBe(true);
  });

  it('le join-up : te suivre et s\'arrêter deux fois avec toi', () => {
    const goal = newGoal('joinup');
    expect(trackGoal(goal, frame({ follow: { dist: 40, stops: 0 } }), DT).done).toBe(false);
    expect(trackGoal(goal, frame({ follow: { dist: 40, stops: 2 } }), DT).done).toBe(true);
  });

  it('chaque exercice se termine, et prévient à chaque fois réussie', () => {
    for (const [id, type] of [['change', 'changed'], ['come', 'came'], ['back', 'backed'], ['poles', 'poles'], ['jump', 'jumped']]) {
      const goal = newGoal(id);
      const { need } = EXERCISES.find((e) => e.id === id);
      let r = null;
      for (let i = 0; i < need; i++) {
        r = trackGoal(goal, events(type), DT);
        expect(r.isUp).toBe(true);
      }
      expect(r.done).toBe(true);
    }
  });
});

describe('il t\'écoute', () => {
  const shy = () => {
    const a = horse({ bond: 5 });
    a.skills.obedience = 5;
    return a;
  };
  const friend = () => {
    const a = horse({ bond: 95 });
    a.skills.obedience = 95;
    return a;
  };
  const mean = (a, o) => {
    let i = 0;
    const rng = () => ((i += 1) * 0.61803) % 1;
    const all = Array.from({ length: 200 }, () => reply(a, o, rng));
    return { delay: all.reduce((s, r) => s + r.delay, 0) / 200, antics: all.filter((r) => r.antic).length };
  };

  it('un complice répond tout de suite, un nouveau hésite un peu (jamais plus de deux secondes)', () => {
    expect(mean(friend()).delay).toBeLessThan(0.3);
    expect(mean(shy()).delay).toBeGreaterThan(0.6);
    expect(mean(shy()).antics).toBeGreaterThan(mean(friend()).antics * 3);
    for (const r of [0, 0.5, 0.999]) expect(reply(shy(), {}, () => r).delay).toBeLessThan(2.1);
  });

  it('le stick et l\'habitude l\'aident à comprendre', () => {
    expect(mean(shy(), { isClear: true }).delay).toBeLessThan(mean(shy()).delay);
    expect(mean(shy(), { stars: 3 }).delay).toBeLessThan(mean(shy()).delay);
  });

  it('les étoiles viennent avec la confiance et la régularité', () => {
    expect(trustOf(friend())).toBeGreaterThan(trustOf(shy()));
    expect(starsEarned(friend(), newGoal('trot'))).toBe(3);
    expect(starsEarned(shy(), newGoal('trot'), { steady: 0.4 })).toBe(1);
  });

  it('dix minutes de pas et de trot le fatiguent sans l\'épuiser', () => {
    const a = horse();
    a.needs.energy = 90;
    a.needs.exercise = 20;
    for (let i = 0; i < 600; i++) effort(a, i % 60 < 30 ? 'walk' : 'trot', 1);
    expect(a.needs.energy).toBeGreaterThan(50);
    expect(a.needs.energy).toBeLessThan(65);
    expect(a.needs.exercise).toBeGreaterThan(80);
  });

  it('malade, boiteux, épuisé ou bébé : on attend ; pleine ou fatigué : pas de galop', () => {
    expect(canWork(horse()).ok).toBe(true);
    expect(canWork(horse({ sick: { id: 'cold' } })).reason).toBe('sick');
    expect(canWork(horse({ lame: { day: 1 } })).reason).toBe('lame');
    const tired = horse();
    tired.needs.energy = 5;
    expect(canWork(tired).reason).toBe('tired');
    expect(canWork(createAnimal({ species: 'horse', breed: 'selle_francais', ageDays: 2, name: 'B' })).reason).toBe('baby');
    expect(topGait(horse())).toBe('canter');
    expect(topGait(horse({ pregnant: { due: 9 } }))).toBe('walk');
    tired.needs.energy = 22;
    expect(topGait(tired)).toBe('trot');
  });
});
