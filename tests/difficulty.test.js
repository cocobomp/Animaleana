import { describe, it, expect } from 'vitest';
import {
  DIFFICULTY_RULES, rulesFor, simRules, normalizeDifficulty, vitalTick, switchToEasy, isCritical, criticalAnimals,
  emergencyCare, notePerished, hardcoreOffered, vitalStage,
} from '../src/sim/difficulty.js';
import { createAnimal, tickAnimal, NEGLECT_LIMIT, canRide } from '../src/sim/animal.js';
import { createProfile, migrate } from '../src/sim/profile.js';
import { mulberry32 } from '../src/sim/rng.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';

const rng = () => mulberry32(7);
const adult = (species = 'dog') => createAnimal({ species, sex: 'f', ageDays: 5 * DAYS_PER_YEAR, rng: rng() });
const HC = DIFFICULTY_RULES.hardcore;
const starve = (a) => {
  for (const n of Object.keys(a.needs)) a.needs[n] = 0;
};
/** Fait passer `hours` heures de jeu, heure par heure (comme la boucle du jeu). */
const live = (a, hours, rules = HC, ctx = {}) => {
  const events = [];
  for (let i = 0; i < hours; i++) events.push(...tickAnimal(a, 1, { rng: rng(), rules, ...ctx }));
  return events;
};

describe('règles des deux modes', () => {
  it('Facile : besoins plus lents, jamais de mort, vieillesse = doyen à la retraite', () => {
    const r = DIFFICULTY_RULES.easy;
    expect(r.needDecay).toBe(0.75);
    expect(r.neglectLimit).toBe(30);
    expect(r.canDie).toBe(false);
    expect(r.oldAge).toBe('retire');
  });

  it('Hardcore : besoins plus rapides, planchers à 0, seuils d\'alerte', () => {
    expect(HC.needDecay).toBe(1.15);
    expect(HC.neglectLimit).toBe(14);
    expect(HC.canDie).toBe(true);
    expect(HC.weakAt).toBe(40);
    expect(HC.criticalAt).toBe(20);
    expect(HC.lastChanceHours).toBe(12);
    expect(Object.values(HC.healthFloors).every((v) => v === 0)).toBe(true);
  });

  it('une ancienne partie (sans difficulté) garde son rythme : besoins ×1.0', () => {
    const p = migrate({ name: 'Léa', mode: 'manage', animals: [] });
    expect(p.difficulty).toBe('easy');
    expect(p.legacyPace).toBe(true);
    const r = rulesFor(p);
    expect(r.needDecay).toBe(1);
    expect(r.neglectLimit).toBe(NEGLECT_LIMIT);
    expect(r.canDie).toBe(false);
  });

  it('une nouvelle partie Facile a le rythme doux, et le garde au rechargement', () => {
    const p = createProfile('Tom', 'manage', 'maison', 'easy');
    expect(rulesFor(migrate(JSON.parse(JSON.stringify(p)))).needDecay).toBe(0.75);
    const h = createProfile('Zoé', 'manage', 'maison', 'hardcore');
    expect(migrate(JSON.parse(JSON.stringify(h))).difficulty).toBe('hardcore');
  });

  it('une difficulté inconnue redevient Facile', () => {
    expect(normalizeDifficulty('nightmare')).toBe('easy');
    expect(normalizeDifficulty(undefined)).toBe('easy');
    expect(normalizeDifficulty('hardcore')).toBe('hardcore');
  });

  it('Hardcore n\'est proposé que sur le web pour l\'instant', () => {
    expect(hardcoreOffered({ native: false })).toBe(true);
    expect(hardcoreOffered({ native: true })).toBe(false);
  });

  it('simRules dit si une mort est encore possible aujourd\'hui (une par jour au plus)', () => {
    const p = createProfile('Zoé', 'manage', 'maison', 'hardcore');
    expect(simRules(p, 3).perishBlocked).toBe(false);
    notePerished(p, 3);
    expect(simRules(p, 3).perishBlocked).toBe(true);
    expect(simRules(p, 4).perishBlocked).toBe(false);
  });
});

describe('tickAnimal lit les règles', () => {
  it('sans règles, rien ne change (plancher de santé, pas de mort de négligence)', () => {
    const a = adult('rabbit');
    starve(a);
    const events = live(a, 120, null);
    expect(events).not.toContain('perished');
    expect(a.health).toBeGreaterThanOrEqual(15);
  });

  it('les besoins baissent selon needDecay', () => {
    const slow = adult();
    const fast = adult();
    tickAnimal(slow, 4, { rng: rng(), rules: DIFFICULTY_RULES.easy });
    tickAnimal(fast, 4, { rng: rng(), rules: HC });
    expect(slow.needs.hunger).toBeGreaterThan(fast.needs.hunger);
  });

  it('Facile : un très vieil animal devient doyen à la retraite, une seule fois, et ne meurt pas', () => {
    const a = adult('rabbit');
    a.ageDays = (a.lifespanYears + 1) * DAYS_PER_YEAR;
    const first = tickAnimal(a, 1, { rng: rng(), rules: DIFFICULTY_RULES.easy });
    expect(first).toContain('retired');
    expect(first).not.toContain('died');
    expect(a.retired).toBe(true);
    expect(tickAnimal(a, 1, { rng: rng(), rules: DIFFICULTY_RULES.easy })).not.toContain('retired');
  });

  it('un doyen à la retraite ne se monte plus', () => {
    const a = adult('horse');
    a.retired = true;
    expect(canRide(a)).toEqual({ ok: false, reason: 'retired' });
  });

  it('Hardcore : pas de mort de vieillesse pendant un saut de temps', () => {
    const a = adult('rabbit');
    a.ageDays = (a.lifespanYears + 1) * DAYS_PER_YEAR;
    expect(tickAnimal(a, 1, { rng: rng(), rules: HC, skipped: true })).not.toContain('died');
    expect(tickAnimal(a, 1, { rng: rng(), rules: HC })).toContain('died');
  });
});

describe('Hardcore : avertissements puis dernière chance', () => {
  it('un animal affamé passe par faible, critique, dernière chance, puis meurt après 12 h de jeu', () => {
    const a = adult();
    starve(a);
    a.health = 60;
    const events = live(a, 200);
    const order = ['weak', 'critical', 'lastChance', 'perished'].map((e) => events.indexOf(e));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(events.filter((e) => e === 'perished')).toHaveLength(1);
    expect(a.vital.warnings).toBeGreaterThanOrEqual(HC.minWarnings);
  });

  it('jamais de mort avant 12 h en dernière chance', () => {
    const a = adult();
    starve(a);
    a.health = 1;
    a.vital = { stage: 'critical', warnings: 2, lastChanceHours: 0, remindIn: 0 };
    const events = live(a, HC.lastChanceHours - 1);
    expect(events).toContain('lastChance');
    expect(events).not.toContain('perished');
  });

  it('jamais pendant un saut de temps, une nuit ou un voyage (skipped)', () => {
    const a = adult();
    starve(a);
    a.health = 60;
    const events = live(a, 400, HC, { skipped: true });
    expect(events).not.toContain('perished');
    expect(a.health).toBeGreaterThan(0);
  });

  it('jamais pour un animal de client, ni pour un bébé de moins de 2 jours', () => {
    const client = adult();
    client.client = { kind: 'boarding' };
    starve(client);
    client.health = 60;
    expect(live(client, 300)).not.toContain('perished');
    expect(client.health).toBeGreaterThanOrEqual(HC.criticalAt);
    const baby = createAnimal({ species: 'dog', sex: 'm', ageDays: 0.1, rng: rng() });
    starve(baby);
    baby.health = 30;
    expect(live(baby, 40)).not.toContain('perished');
    expect(baby.health).toBeGreaterThanOrEqual(HC.criticalAt);
  });

  it('au plus une mort par jour : bloqué, il reste en dernière chance', () => {
    const a = adult();
    starve(a);
    a.health = 60;
    const events = live(a, 200, { ...HC, perishBlocked: true });
    expect(events).not.toContain('perished');
    expect(vitalStage(a)).toBe('lastChance');
  });

  it('il guérit quand on s\'en occupe : la santé remonte et l\'alerte s\'efface', () => {
    const a = adult();
    a.health = 10;
    a.vital = { stage: 'critical', warnings: 2, lastChanceHours: 0, remindIn: 0 };
    expect(isCritical(a)).toBe(true);
    emergencyCare(a);
    expect(isCritical(a)).toBe(false);
    expect(a.health).toBeGreaterThanOrEqual(HC.recoverAt);
    expect(a.needs.hunger).toBeGreaterThanOrEqual(50);
  });

  it('vitalTick ne fait rien en Facile', () => {
    const a = adult();
    starve(a);
    a.health = 1;
    expect(vitalTick(a, 50, DIFFICULTY_RULES.easy, {})).toEqual([]);
  });
});

describe('Passer en Facile', () => {
  it('est toujours permis et efface les alertes', () => {
    const p = createProfile('Zoé', 'manage', 'maison', 'hardcore');
    const a = adult();
    a.health = 5;
    a.vital = { stage: 'lastChance', warnings: 3, lastChanceHours: 6, remindIn: 0 };
    p.animals.push(a);
    expect(criticalAnimals(p)).toEqual([a]);
    expect(switchToEasy(p)).toBe(true);
    expect(p.difficulty).toBe('easy');
    expect(a.vital).toBeUndefined();
    expect(criticalAnimals(p)).toEqual([]);
    expect(rulesFor(p).needDecay).toBe(0.75);
  });
});

describe('sauvegarde', () => {
  it('un fichier avec une difficulté inconnue est refusé', async () => {
    const { profileProblem } = await import('../src/sim/saveFile.js');
    const p = createProfile('Zoé', 'manage', 'maison', 'hardcore');
    expect(profileProblem(p)).toBeNull();
    expect(profileProblem({ ...p, difficulty: 'nightmare' })).toBe('difficulty');
  });
});
