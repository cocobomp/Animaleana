// Le projet d'écurie (src/sim/stableProjects.js) : voies, étapes au choix, réputation, récompenses.
import { describe, it, expect } from 'vitest';
import { createAnimal } from '../src/sim/animal.js';
import { GEAR, buyGear, owned, TACK_CATEGORIES } from '../src/sim/gear.js';
import { createProfile, migrate } from '../src/sim/profile.js';
import { PATHS, STAGES, RANKS, choosePath, projectsView, projectTick, reputation } from '../src/sim/stableProjects.js';

const profile = () => {
  const p = createProfile('Alex', 'manage', 'maison');
  p.animals.push(createAnimal({ species: 'horse', breed: 'shetland', name: 'Pixel', sex: 'm', location: 'maison' }));
  return p;
};
const view = (p, id) => projectsView(p).find((x) => x.id === id);

describe('projet d\'écurie', () => {
  it('une ancienne partie n\'a pas de projet et rien ne casse', () => {
    const old = profile();
    delete old.projects;
    const p = migrate(JSON.parse(JSON.stringify(old)));
    expect(projectTick(p)).toBeNull();
    expect(reputation(p)).toEqual({ points: 0, rank: 0, next: 1 });
    expect(projectsView(p).every((x) => !x.active && x.stage === 0)).toBe(true);
    p.projects = { active: 'inconnu', paths: null };
    expect(projectTick(p)).toBeNull();
  });

  it('quatre étapes, deux options différentes à chaque fois', () => {
    for (const path of PATHS) {
      expect(path.stages).toHaveLength(STAGES);
      for (const s of path.stages) expect(new Set(s.map((o) => o.id)).size).toBe(2);
    }
  });

  it('ne compte que ce qui est fait après avoir choisi ; une seule des deux options suffit', () => {
    const p = profile();
    p.stats.freeJumps = 100;
    choosePath(p, 'cross');
    expect(view(p, 'cross').options.map((o) => o.have)).toEqual([0, 0]);
    p.stats.freeJumps = 111;
    expect(projectTick(p)).toBeNull();
    p.stats.freeJumps = 112;
    expect(projectTick(p)).toMatchObject({ path: 'cross', stage: 1, rankUp: true });
    expect(projectTick(p)).toBeNull(); // (l'étape suivante repart de zéro)
  });

  it('changer de voie puis revenir ne perd rien', () => {
    const p = profile();
    choosePath(p, 'cross');
    p.stats.jumpPerfect = 3;
    choosePath(p, 'trail');
    p.stats.jumpPerfect = 4;
    choosePath(p, 'cross');
    expect(view(p, 'cross').options[0].have).toBe(4);
    expect(view(p, 'cross').active).toBe(true);
  });

  it('la deuxième étape donne le tapis de la voie, à la taille du cheval ; il ne s\'achète pas', () => {
    const p = profile();
    const money = p.money;
    choosePath(p, 'trail');
    p.stats.rideMeters = 2000;
    projectTick(p);
    p.stats.praises = 5;
    expect(projectTick(p).reward.pad).toBe('padTrail');
    expect(owned(p, 'padTrail')).toBe(1);
    expect(p.items['padTrail@pony']).toBe(1);
    expect(p.money).toBeGreaterThan(money);
    expect(buyGear(p, 'padTrail')).toEqual({ ok: false, reason: 'reward' });
    for (const x of PATHS) expect(TACK_CATEGORIES.some((c) => c.items.includes(x.pad)) && !!GEAR[x.pad].reward).toBe(true);
  });

  it('tout fini : plus d\'option, réputation au plus haut', () => {
    const p = profile();
    p.projects = { active: 'cross', paths: Object.fromEntries(PATHS.map((x) => [x.id, { stage: STAGES, base: {} }])) };
    expect(view(p, 'cross')).toMatchObject({ options: [], reward: null });
    expect(projectTick(p)).toBeNull();
    expect(reputation(p)).toEqual({ points: 12, rank: RANKS.length - 1, next: null });
  });
});
