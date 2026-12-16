// 🎪 Journée portes ouvertes (src/sim/openDay.js) : prévoir, préparer, la note des visiteurs, les chiens du refuge.
import { describe, it, expect } from 'vitest';
import {
  OPEN_DAY, FOSTER, TASKS, openDayState, canPlan, planOpenDay, daysUntil, isOpenDayToday, fixBoard, placeDecor,
  taskStatus, animalsCondition, openDayScore, starsFor, runOpenDay, welcomeFosters, fosterDogs, fosterReady,
  adoptionPick, adoptFoster, boardIds, decorIds, showAnimals,
} from '../src/sim/openDay.js';
import { createProfile } from '../src/sim/profile.js';
import { createAnimal, NEEDS } from '../src/sim/animal.js';
import { seeded } from '../src/sim/rng.js';

const dog = (needs = 90, extra = {}) => {
  const a = createAnimal({ species: 'dog', breed: 'labrador', ageDays: 40, rng: seeded(2) });
  for (const k of NEEDS) a.needs[k] = needs;
  return Object.assign(a, extra);
};
const allTasks = (ratio) => TASKS.map((t) => ({ ...t, ratio }));

describe('Portes ouvertes : prévoir', () => {
  it('une ancienne partie sans portes ouvertes : état vide, rien de prévu', () => {
    const p = createProfile('Test');
    delete p.openDay;
    const s = openDayState(p);
    expect(s).toMatchObject({ planned: null, lastDay: null, history: [], adopted: [] });
    expect(daysUntil(p, 5)).toBeNull();
  });

  it('prévue 2 jours à l\'avance, puis le compte à rebours jusqu\'au jour J', () => {
    const p = createProfile('Test');
    expect(planOpenDay(p, 10)).toBe(10 + OPEN_DAY.noticeDays);
    expect(daysUntil(p, 10)).toBe(2);
    expect(isOpenDayToday(p, 11)).toBe(false);
    expect(isOpenDayToday(p, 12)).toBe(true);
    expect(isOpenDayToday(p, 14)).toBe(true); // (jour J passé : on peut encore ouvrir, sans punition)
    expect(canPlan(p, 10)).toMatchObject({ ok: false, reason: 'planned' });
  });

  it('une fois par saison : pas de nouvelles portes ouvertes avant seasonDays jours', () => {
    const p = createProfile('Test');
    planOpenDay(p, 1);
    runOpenDay(p, 3, openDayScore({ tasks: allTasks(1), condition: 1 }));
    expect(canPlan(p, 4)).toMatchObject({ ok: false, reason: 'tooSoon', from: 3 + OPEN_DAY.seasonDays });
    expect(canPlan(p, 3 + OPEN_DAY.seasonDays).ok).toBe(true);
  });

  it('pas d\'ouverture avant le jour J', () => {
    const p = createProfile('Test');
    planOpenDay(p, 1);
    expect(runOpenDay(p, 2, openDayScore({ tasks: allTasks(1), condition: 1 }))).toBe(false);
  });
});

describe('Portes ouvertes : les travaux', () => {
  it('planches et décorations : chacune une fois, seulement si c\'est prévu', () => {
    const p = createProfile('Test');
    expect(fixBoard(p, 'b1')).toBe(false); // rien de prévu
    planOpenDay(p, 1);
    expect(fixBoard(p, 'b1')).toBe(true);
    expect(fixBoard(p, 'b1')).toBe(false);
    expect(fixBoard(p, 'zz')).toBe(false);
    expect(placeDecor(p, 'd2')).toBe(true);
    expect(boardIds()).toHaveLength(OPEN_DAY.boards);
    expect(decorIds()).toHaveLength(OPEN_DAY.decor);
  });

  it('la liste : nourris, brossés, boxes propres, planches, décorations', () => {
    const p = createProfile('Test');
    planOpenDay(p, 1);
    for (const id of boardIds()) fixBoard(p, id);
    const hungry = dog(90);
    hungry.needs.hunger = 20;
    const st = taskStatus(p, { animals: [dog(90), hungry], boxes: [100, 40], droppings: 0 });
    const by = Object.fromEntries(st.map((x) => [x.id, x]));
    expect(by.fence).toMatchObject({ done: true, n: OPEN_DAY.boards });
    expect(by.feed).toMatchObject({ done: false, n: 1, total: 2 });
    expect(by.brush.done).toBe(true);
    expect(by.clean.ratio).toBeCloseTo(0.75);
    expect(by.decor).toMatchObject({ done: false, n: 0 });
  });

  it('crottins par terre : la cour est moins propre', () => {
    const p = createProfile('Test');
    const clean = taskStatus(p, { animals: [], boxes: [], droppings: 0 }).find((x) => x.id === 'clean');
    const dirty = taskStatus(p, { animals: [], boxes: [], droppings: OPEN_DAY.droppingsMax }).find((x) => x.id === 'clean');
    expect(clean.ratio).toBe(1);
    expect(dirty.ratio).toBe(0.5);
  });

  it('les animaux des clients ne sont pas montrés aux visiteurs', () => {
    const p = createProfile('Test');
    p.animals.push(dog(90, { location: p.place }), dog(90, { location: p.place, client: { kind: 'pension' } }));
    expect(showAnimals(p)).toHaveLength(1);
  });
});

describe('Portes ouvertes : la note des visiteurs', () => {
  it('tout fait, animaux heureux : 5 étoiles et 100 points', () => {
    const r = openDayScore({ tasks: allTasks(1), condition: 1 });
    expect(r.score).toBe(100);
    expect(r.stars).toBe(5);
    expect(r.visitors).toBe(OPEN_DAY.baseVisitors + 5 * OPEN_DAY.visitorsPerStar);
    expect(r.money).toBeGreaterThan(0);
  });

  it('rien de fait, animaux tristes : 1 étoile, moins de visiteurs et moins d\'argent', () => {
    const best = openDayScore({ tasks: allTasks(1), condition: 1 });
    const worst = openDayScore({ tasks: allTasks(0), condition: 0 });
    expect(worst.score).toBe(0);
    expect(worst.stars).toBe(1);
    expect(worst.visitors).toBeLessThan(best.visitors);
    expect(worst.money).toBeLessThan(best.money);
  });

  it('chaque travail fait gagne des points (la note monte toujours)', () => {
    const base = openDayScore({ tasks: allTasks(0), condition: 0.5 }).score;
    for (const t of TASKS) {
      const tasks = allTasks(0).map((x) => (x.id === t.id ? { ...x, ratio: 1 } : x));
      expect(openDayScore({ tasks, condition: 0.5 }).score).toBe(base + t.weight);
    }
  });

  it('les poids font 100 avec l\'état des animaux', () => {
    const r = openDayScore({ tasks: allTasks(1), condition: 1 });
    expect(r.parts.reduce((s, p) => s + p.max, 0)).toBe(100);
  });

  it('étoiles : seuils croissants', () => {
    expect([0, 29, 30, 50, 70, 87, 88, 100].map(starsFor)).toEqual([1, 1, 2, 3, 4, 4, 5, 5]);
  });

  it('bac à sable : pas d\'argent', () => {
    expect(openDayScore({ tasks: allTasks(1), condition: 1, sandbox: true }).money).toBe(0);
  });

  it('état des animaux : heureux et en bonne santé > tristes ou malades', () => {
    expect(animalsCondition([dog(95)])).toBeGreaterThan(animalsCondition([dog(20)]));
    expect(animalsCondition([dog(95)])).toBeGreaterThan(animalsCondition([dog(95, { sick: 'cold' })]));
    expect(animalsCondition([])).toBe(0.5);
  });

  it('le jour J : payé, gardé dans l\'historique, prochaine fois à la saison suivante', () => {
    const p = createProfile('Test', 'manage');
    const before = p.money;
    planOpenDay(p, 1);
    const r = openDayScore({ tasks: allTasks(1), condition: 1 });
    expect(runOpenDay(p, 3, r)).toBe(true);
    expect(p.money).toBe(before + r.money);
    expect(p.openDay.history[0]).toMatchObject({ day: 3, stars: 5 });
    expect(p.openDay.planned).toBeNull();
    expect(p.stats.openDays).toBe(1);
  });
});

describe('Chiens du refuge', () => {
  it('le refuge confie FOSTER.max chiens, un peu fatigués, sans lien avec nous', () => {
    const p = createProfile('Test');
    const dogs = welcomeFosters(p, 4, { rng: seeded(1) });
    expect(dogs).toHaveLength(FOSTER.max);
    expect(fosterDogs(p)).toHaveLength(FOSTER.max);
    for (const a of dogs) {
      expect(a.species).toBe('dog');
      expect(a.foster).toEqual({ since: 4 });
      expect(a.location).toBe(p.home);
      expect(Math.max(...Object.values(a.needs))).toBeLessThanOrEqual(FOSTER.needs[1]);
    }
    expect(new Set(dogs.map((a) => a.name)).size).toBe(dogs.length);
    expect(welcomeFosters(p, 5, { rng: seeded(2) })).toHaveLength(0); // déjà au complet
  });

  it('pas prêts tant qu\'on ne s\'en occupe pas ; soignés : une famille peut adopter le plus heureux', () => {
    const p = createProfile('Test', 'manage');
    welcomeFosters(p, 1, { rng: seeded(3) });
    expect(adoptionPick(p)).toBeNull();
    const [a, b] = fosterDogs(p);
    for (const k of NEEDS) a.needs[k] = 95;
    for (const k of NEEDS) b.needs[k] = 80;
    expect(fosterReady(a)).toBe(true);
    expect(adoptionPick(p).id).toBe(a.id);
  });

  it('adoption : le chien part, la famille dit merci, on garde son souvenir', () => {
    const p = createProfile('Test', 'manage');
    welcomeFosters(p, 1, { rng: seeded(4) });
    const [a] = fosterDogs(p);
    const before = p.money;
    const r = adoptFoster(p, a.id, 7);
    expect(r).toMatchObject({ coins: FOSTER.reward, name: a.name });
    expect(p.animals.some((x) => x.id === a.id)).toBe(false);
    expect(p.money).toBe(before + FOSTER.reward);
    expect(p.openDay.adopted[0]).toMatchObject({ name: a.name, day: 7 });
    expect(adoptFoster(p, a.id, 7)).toBeNull(); // (déjà parti)
  });

  it('on n\'adopte pas un de nos animaux à nous', () => {
    const p = createProfile('Test');
    const mine = dog(95, { location: p.place });
    p.animals.push(mine);
    expect(adoptFoster(p, mine.id, 1)).toBeNull();
    expect(p.animals).toHaveLength(1);
  });
});

describe('Sauvegarde', () => {
  it('une partie gardée puis rechargée (migrate) garde les portes ouvertes, les chiens du refuge et les fiches de famille', async () => {
    const { migrate } = await import('../src/sim/profile.js');
    const { memorialEntry } = await import('../src/sim/pedigree.js');
    const p = createProfile('Test');
    planOpenDay(p, 2);
    fixBoard(p, 'b1');
    welcomeFosters(p, 2, { rng: seeded(6) });
    const old = dog(80);
    p.memorial.push(memorialEntry(old, 9, 10));
    const back = migrate(JSON.parse(JSON.stringify(p)));
    expect(back.openDay).toMatchObject({ planned: 4, prep: { boards: ['b1'] } });
    expect(fosterDogs(back)).toHaveLength(FOSTER.max);
    expect(back.memorial[0]).toMatchObject({ id: old.id, name: old.name, years: 10 });
  });

  it('les chiens du refuge ne comptent pas comme nos espèces (objectifs)', async () => {
    const { OBJECTIVES } = await import('../src/sim/objectives.js');
    const p = createProfile('Test');
    welcomeFosters(p, 1, { rng: seeded(8) });
    expect(OBJECTIVES.find((o) => o.id === 'species4').progress(p)[0]).toBe(0);
  });
});
