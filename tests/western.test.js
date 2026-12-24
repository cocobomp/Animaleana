import { describe, expect, it } from 'vitest';
import { barrelBest, barrelResult, barrelTargets, barrelTick, barrelTouch, BARRELS, cloverTrack, ghostAt, ghostRecord, knock, newBarrelRun, nextBarrel, runTime } from '../src/sim/barrelRace.js';
import { aimAt, aimHelp, callNumbers, flightTime, judgeThrow, lassoStars, levelOpen, missPoint, suggestedLevel, THROW } from '../src/sim/lasso.js';
import { collectedPace, collectedTurn, finishWestern, firstTime, training, westernProgress, westernRecord } from '../src/sim/western.js';
import { seeded } from '../src/sim/rng.js';

const horse = (over = {}) => ({ id: 'h', species: 'horse', skills: { speed: 10, obedience: 10, dressage: 10, jump: 10 }, needs: { energy: 80, exercise: 20, affection: 50 }, ...over });

/** Fait suivre au cheval une ligne de points, à 5 m/s, et renvoie tout ce qui arrive. */
function ride(run, points, speed = 5) {
  const events = [];
  const dt = 1 / 60;
  let at = { ...points[0] };
  for (const to of points.slice(1)) {
    for (let guard = 0; guard < 5000 && Math.hypot(to.x - at.x, to.z - at.z) > 1e-6; guard++) {
      const d = Math.hypot(to.x - at.x, to.z - at.z);
      const k = Math.min(1, (speed * dt) / d);
      const next = { x: at.x + (to.x - at.x) * k, z: at.z + (to.z - at.z) * k };
      const e = barrelTick(run, at, next, dt);
      if (e) events.push(e);
      at = next;
    }
  }
  return events;
}
const { right } = BARRELS.spots;
const CLOVER = cloverTrack(1.6);

describe('les tonneaux', () => {
  it('le trèfle entier : départ à la ligne, trois tours, arrivée', () => {
    const run = newBarrelRun();
    const events = ride(run, CLOVER);
    expect(events.map((e) => e.what)).toEqual(['start', 'turned', 'turned', 'turned', 'done']);
    expect(events.filter((e) => e.what === 'turned').map((e) => e.id)).toEqual(['right', 'left', 'top']);
    expect(events.at(-1).time).toBeGreaterThan(12);
    expect(run.splits).toHaveLength(3);
  });

  it('on peut commencer par la gauche', () => {
    const run = newBarrelRun();
    ride(run, CLOVER.map(({ x, z }) => ({ x, z: -z })));
    expect(run.order).toEqual(['left', 'right', 'top']);
    expect(run.phase).toBe('done');
  });

  it('passer à côté d’un tonneau ne compte pas, repasser la ligne trop tôt non plus', () => {
    const run = newBarrelRun();
    const events = ride(run, [{ x: 20, z: 0 }, { x: right.x, z: right.z + 1.6 }, { x: 20, z: 0 }]);
    expect(events.map((e) => e.what)).toEqual(['start', 'early']);
    expect(nextBarrel(run)).toBe('right');
  });

  it('le chrono est le même à 30 et à 120 images par seconde', () => {
    const time = (fps) => {
      const run = newBarrelRun();
      let x = 14;
      for (let i = 0; i < fps * 2; i++) {
        barrelTick(run, { x, z: 0 }, { x: x - 5 / fps, z: 0 }, 1 / fps);
        x -= 5 / fps;
      }
      return run.t;
    };
    expect(time(30)).toBeCloseTo(time(120), 2);
  });

  it('un tonneau renversé coûte 5 s, une seule fois', () => {
    const run = newBarrelRun();
    run.t = 10;
    expect(knock(run, 'left')).toBe(true);
    expect(knock(run, 'left')).toBe(false);
    expect(runTime(run)).toBe(15);
  });

  it('le corps du cheval touche, effleure ou évite un tonneau', () => {
    const at = (x) => barrelTouch({ x: 0, z: 0 }, { x, z: 0, heading: 0, scale: 1 });
    expect(at(1)).toBe(null);
    expect(at(0.55).what).toBe('brush');
    expect(at(0.3).what).toBe('fall');
    expect(Math.abs(at(0.3).away)).toBeCloseTo(Math.PI / 2, 5);
    // (devant le poitrail aussi, et un poney passe plus près)
    expect(barrelTouch({ x: 0, z: 1.3 }, { x: 0, z: 0, heading: 0, scale: 1 })).not.toBe(null);
    expect(barrelTouch({ x: 0.5, z: 0 }, { x: 0, z: 0, heading: 0, scale: 0.55 })).toBe(null);
  });

  it('les médailles tiennent compte de la taille du cheval', () => {
    const big = barrelTargets(1.1);
    const pony = barrelTargets(0.55);
    expect(big.gold).toBeLessThan(big.silver);
    expect(pony.gold).toBeGreaterThan(big.gold);
    expect(barrelResult(big.gold, 1.1)).toEqual({ medal: 'gold', stars: 3 });
    expect(barrelResult(999, 1)).toEqual({ medal: null, stars: 0 });
  });

  it('le fantôme rejoue le meilleur passage', () => {
    const track = [];
    for (let i = 0; i <= 60; i++) ghostRecord(track, i / 60, { x: i / 60, z: 0, heading: 0 });
    expect(track.length % 3).toBe(0);
    expect(ghostAt(track, 0.5).x).toBeCloseTo(0.5, 1);
    expect(ghostAt(track, 50)).toBe(null);
    expect(ghostAt(undefined, 1)).toBe(null);
  });

  it('le record : premier temps, battu, gardé', () => {
    const run = { ...newBarrelRun(), splits: [5, 9, 14] };
    expect(barrelBest({}, run, { time: 20, horse: 'Caramel', track: [] })).toMatchObject({ record: true, gap: null, extra: { time: 20 } });
    expect(barrelBest({ time: 20 }, run, { time: 21, horse: 'Caramel', track: [] })).toMatchObject({ record: false, gap: 1, extra: {} });
  });
});

describe('le cheval western', () => {
  it('il se rassemble pour tourner et repart tout droit', () => {
    expect(collectedPace(8, 0)).toBe(8);
    expect(collectedPace(8, 1.6)).toBeLessThan(4);
    expect(collectedPace(2, 1.6)).toBe(2);
    const slow = collectedTurn(0, 1.5, { speed: 3.8, dt: 1 });
    const fast = collectedTurn(0, 1.5, { speed: 8, dt: 1 });
    expect(slow).toBeGreaterThan(fast * 1.5);
  });

  it('l’entraînement le rend plus vif', () => {
    const green = training(horse(), 'barrels');
    const pro = training(horse({ skills: { speed: 90, obedience: 90 }, western: { barrels: 12 } }), 'barrels');
    expect(green).toBeLessThan(0.15);
    expect(pro).toBeGreaterThan(0.9);
    expect(collectedPace(8, 1.6, { train: pro })).toBeGreaterThan(collectedPace(8, 1.6, { train: green }));
  });

  it('les récompenses : pièces par étoile nouvelle, trophée une fois', () => {
    const p = { money: 0 };
    const a = horse();
    expect(firstTime(p, 'barrels')).toBe(true);
    expect(finishWestern(p, a, 'barrels', { stars: 2 })).toMatchObject({ trophy: 'silver', gained: 2 });
    const before = p.money;
    expect(finishWestern(p, a, 'barrels', { stars: 1 })).toMatchObject({ trophy: null, gained: 0 });
    expect(p.money - before).toBeLessThan(10);
    expect(westernRecord(p, 'barrels')).toMatchObject({ stars: 2, runs: 2 });
    expect(a.western.barrels).toBe(2);
    expect(firstTime(p, 'barrels')).toBe(false);
  });

  it('une ancienne partie, sans western, se lit sans rien écrire', () => {
    const p = {};
    expect(westernRecord(p, 'lasso')).toEqual({ stars: 0, runs: 0 });
    expect(p).toEqual({});
  });

  it('il progresse, sans dépasser 100', () => {
    const a = horse({ skills: { speed: 100, obedience: 50 } });
    expect(westernProgress(a, 'barrels')).toEqual({ obedience: 1 });
    expect(a.needs.energy).toBeLessThan(80);
  });
});

describe('le lasso', () => {
  it('bien placé et la boucle lancée : attrapé ; sinon on sait pourquoi', () => {
    const ok = { dist: 5, angle: 0.1, held: 1, help: 0 };
    expect(judgeThrow(ok)).toMatchObject({ hit: true, why: null });
    expect(judgeThrow({ ...ok, held: 0.1 }).why).toBe('spin');
    expect(judgeThrow({ ...ok, dist: 9 }).why).toBe('far');
    expect(judgeThrow({ ...ok, dist: 1 }).why).toBe('close');
    expect(judgeThrow({ ...ok, angle: 1.2 }).why).toBe('side');
  });

  it('raté au galop : la boucle retombe devant le cheval, jamais sous ses pieds ni sur le veau', () => {
    const speed = 7;
    for (const [target, why] of [[{ dist: 14, angle: 0.1 }, 'far'], [{ dist: 5, angle: -1.2 }, 'side'], [{ dist: 1.2, angle: 0 }, 'close']]) {
      const time = flightTime(target.dist);
      const miss = missPoint(target, why, { help: 0, speed, time });
      expect(miss.dist - speed * time, why).toBeGreaterThan(2);
      if (why === 'far') expect(miss.dist - speed * time).toBeLessThan(target.dist - 3);
      if (why === 'side') expect(Math.sign(miss.angle)).toBe(-1);
    }
  });

  it('l’aide est large au début et s’efface', () => {
    expect(judgeThrow({ dist: 9, angle: 0.8, held: 1, help: aimHelp(0) }).hit).toBe(true);
    expect(judgeThrow({ dist: 9, angle: 0.8, held: 1, help: aimHelp(THROW.learned) }).hit).toBe(false);
  });

  it('on vise le veau le mieux placé', () => {
    const calves = [{ id: 'a', dist: 6, angle: 0.4 }, { id: 'b', dist: 4, angle: 0.05 }, { id: 'c', dist: 20, angle: 0 }];
    expect(aimAt(calves, 1, 0).id).toBe('b');
    expect(aimAt([calves[2]], 1, 0)).toMatchObject({ id: 'c', hit: false });
    expect(aimAt([], 1, 0)).toBe(null);
  });

  it('les niveaux s’ouvrent l’un après l’autre', () => {
    expect(suggestedLevel(undefined)).toBe('1');
    expect(levelOpen({}, '2')).toBe(false);
    expect(suggestedLevel({ 1: 2 })).toBe('2');
    expect(suggestedLevel({ 1: 2, 2: 3, 3: 3 })).toBe('1');
    expect(suggestedLevel({ 1: 3, 2: 3, 3: 3 })).toBe('3');
  });

  it('les numéros appelés font partie du troupeau, sans doublon', () => {
    const called = callNumbers([1, 2, 3, 4, 5], 2, seeded('western'));
    expect(new Set(called).size).toBe(2);
    expect(called.every((n) => n >= 1 && n <= 5)).toBe(true);
  });

  it('finir donne toujours une étoile ; un poney a plus de temps', () => {
    expect(lassoStars('1', 999)).toBe(1);
    expect(lassoStars('1', 40)).toBe(3);
    expect(lassoStars('1', 55, 0.5)).toBe(3);
    expect(lassoStars('1', 55, 1)).toBe(2);
  });
});
