// 🧑‍🏫 Donner des cours d'équitation (src/sim/ridingSchool.js).
import { describe, it, expect } from 'vitest';
import { createAnimal } from '../src/sim/animal.js';
import { createProfile } from '../src/sim/profile.js';
import {
  SCHOOL, ORDERS, rsState, makeStudent, nextVisitor, visitDue, lessonHorseFit, lessonPrep, lessonPlan, judgeOrder, lessonStars,
  applyLesson, ordersFor, studentRider, trackAt, trackLength, finalResult,
} from '../src/sim/ridingSchool.js';

const horse = (over = {}) => {
  const a = createAnimal({ species: 'horse', breed: 'selle_francais', ageDays: 80, rng: () => 0.5, personality: 'calm' });
  a.needs.energy = 90;
  a.needs.grooming = 90;
  a.skills.obedience = 70;
  a.gear = { bridle: { item: 'bridle' }, saddle: { item: 'saddle' } };
  return Object.assign(a, over);
};
const pony = (over = {}) => {
  const a = horse({ breed: 'shetland' });
  a.look.scale = 0.58;
  a.gear = { bridle: { item: 'bridle', size: 'pony' }, saddle: { item: 'saddle', size: 'pony' } };
  return Object.assign(a, over);
};
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const day = { hour: 11, night: false };

describe('les élèves', () => {
  it('un nouvel élève commence au niveau 1, petit ou grand', () => {
    const s = makeStudent(seq([0.1, 0.2, 0.3]));
    expect(s.level).toBe(1);
    expect(['small', 'tall']).toContain(s.height);
    expect(s.name).toBeTruthy();
    expect(s.lessons).toBe(0);
  });

  it('les élèves reviennent : un ancien élève revient plus souvent qu\'un nouveau n\'arrive', () => {
    const p = createProfile('Lou', 'manage');
    const first = nextVisitor(p, seq([0.5]));
    first.lessons = 1;
    const again = nextVisitor(p, () => 0.1);
    expect(again.id).toBe(first.id);
    expect(rsState(p).waiting).toBe(first.id);
  });

  it('pas plus d\'élèves que la place au club', () => {
    const p = createProfile('Lou', 'manage');
    for (let i = 0; i < SCHOOL.maxStudents + 4; i++) nextVisitor(p, () => 0.99);
    expect(rsState(p).students.length).toBeLessThanOrEqual(SCHOOL.maxStudents);
  });

  it('ils viennent le jour, pas la nuit, et pas tout le temps', () => {
    const p = createProfile('Lou', 'manage');
    expect(visitDue(p, { clock: 600, ...day })).toBe(true);
    expect(visitDue(p, { clock: 600, hour: 18, night: true })).toBe(false);
    expect(visitDue(p, { clock: 600, hour: 7, night: false })).toBe(false);
    rsState(p).waiting = 'x';
    expect(visitDue(p, { clock: 600, ...day })).toBe(false);
    rsState(p).waiting = null;
    rsState(p).nextVisitAt = 900;
    expect(visitDue(p, { clock: 600, ...day })).toBe(false);
  });
});

describe('choisir le cheval', () => {
  it('un petit élève monte un poney calme', () => {
    const small = { ...makeStudent(() => 0.1), height: 'small' };
    expect(lessonHorseFit(pony(), small).ok).toBe(true);
    const big = horse({ skills: { ...horse().skills, obedience: 50 } });
    expect(lessonHorseFit(big, small)).toMatchObject({ ok: false, reason: 'needPony' });
  });

  it('un débutant ne monte pas un cheval vif', () => {
    const s = { ...makeStudent(() => 0.9), height: 'tall' };
    expect(lessonHorseFit(horse({ skills: { ...horse().skills, obedience: 20 } }), s)).toMatchObject({ ok: false, reason: 'notCalm' });
  });

  it('un cheval fatigué ou malade se repose', () => {
    const s = { ...makeStudent(() => 0.9), height: 'tall' };
    expect(lessonHorseFit(horse({ needs: { ...horse().needs, energy: 10 } }), s).ok).toBe(false);
  });

  it('un grand élève ne monte pas un Shetland', () => {
    const s = { ...makeStudent(() => 0.9), height: 'tall' };
    expect(lessonHorseFit(pony(), s)).toMatchObject({ ok: false, reason: 'tooSmall' });
  });

  it('le gabarit : petit → enfant sur un poney, grand → cavalier', () => {
    expect(studentRider({ height: 'small', level: 1 }).weight).toBe('child');
    expect(studentRider({ height: 'tall', level: 4 })).toMatchObject({ weight: 'adult', level: 'medium' });
  });
});

describe('préparer', () => {
  it('il faut le panser et le seller', () => {
    expect(lessonPrep(horse())).toEqual({ groomed: true, saddled: true, ready: true });
    expect(lessonPrep(horse({ needs: { ...horse().needs, grooming: 30 } }))).toMatchObject({ groomed: false, ready: false });
    expect(lessonPrep(horse({ gear: { bridle: { item: 'bridle' } } }))).toMatchObject({ saddled: false, ready: false });
  });
});

describe('la leçon dans la carrière', () => {
  it('niveau 1 : pas, arrêt et tourner ; le trot arrive au niveau 2', () => {
    expect(ordersFor(1)).not.toContain('trot');
    expect(ordersFor(2)).toContain('trot');
    for (const o of ordersFor(5)) expect(ORDERS).toContain(o);
  });

  it('le plan commence au pas, ne répète pas la même consigne, et grandit avec le niveau', () => {
    const a = lessonPlan({ level: 1 }, () => 0.3);
    const b = lessonPlan({ level: 4 }, () => 0.3);
    expect(a[0]).toBe('walk');
    expect(b.length).toBeGreaterThan(a.length);
    for (let i = 1; i < b.length; i++) expect(b[i]).not.toBe(b[i - 1]);
  });

  it('après un arrêt, on repart au pas', () => {
    const plan = lessonPlan({ level: 3 }, seq([0.9, 0.1, 0.5, 0.7, 0.2]));
    plan.forEach((o, i) => { if (i > 0 && plan[i - 1] === 'halt') expect(o).toBe('walk'); });
  });

  it('le bon bouton au bon moment : parfait ; un peu tôt ou tard : bien ; sinon raté', () => {
    expect(judgeOrder('trot', 'trot', 0.2)).toBe('perfect');
    expect(judgeOrder('trot', 'trot', SCHOOL.goodWindow - 0.1)).toBe('good');
    expect(judgeOrder('trot', 'trot', SCHOOL.goodWindow + 0.5)).toBe('miss');
    expect(judgeOrder('trot', 'halt', 0)).toBe('wrong');
  });

  it('les étoiles : 3 si presque tout est parfait, au moins 1', () => {
    expect(lessonStars(['perfect', 'perfect', 'perfect', 'good'])).toBe(3);
    expect(lessonStars(['good', 'good', 'miss', 'perfect'])).toBe(2);
    expect(lessonStars(['miss', 'wrong', 'miss'])).toBe(1);
  });
});

describe('la fin du cours', () => {
  it('l\'élève paie, progresse, et monte de niveau', () => {
    const p = createProfile('Lou', 'manage');
    const s = nextVisitor(p, () => 0.99);
    let paid = 0;
    let r = null;
    for (let i = 0; i < 5; i++) r = applyLesson(p, s.id, { stars: 3 }, { day: 3, earn: (n) => { paid += n; } });
    expect(paid).toBeGreaterThan(0);
    expect(s.lessons).toBe(5);
    expect(s.level).toBeGreaterThan(1);
    expect(rsState(p).history.length).toBe(5);
    expect(rsState(p).waiting).toBeNull();
    expect(r.pay).toBeGreaterThanOrEqual(SCHOOL.basePay);
  });

  it('un élève de meilleur niveau paie un peu plus ; 3 étoiles donnent un pourboire', () => {
    const p = createProfile('Lou', 'manage');
    const s = nextVisitor(p, () => 0.99);
    const r1 = applyLesson(p, s.id, { stars: 2 }, { day: 1, earn: () => {} });
    s.level = 4;
    const r2 = applyLesson(p, s.id, { stars: 2 }, { day: 1, earn: () => {} });
    expect(r2.pay).toBeGreaterThan(r1.pay);
    const r3 = applyLesson(p, s.id, { stars: 3 }, { day: 1, earn: () => {} });
    expect(r3.tip).toBeGreaterThan(0);
  });

  it('le niveau s\'arrête au maximum', () => {
    const p = createProfile('Lou', 'manage');
    const s = nextVisitor(p, () => 0.99);
    for (let i = 0; i < 60; i++) applyLesson(p, s.id, { stars: 3 }, { day: 1, earn: () => {} });
    expect(s.level).toBe(SCHOOL.maxLevel);
  });

  it('une ancienne partie sans école d\'équitation en reçoit une vide', () => {
    const p = createProfile('Lou', 'manage');
    delete p.ridingSchool;
    expect(rsState(p)).toMatchObject({ students: [], waiting: null, history: [] });
  });
});

describe('la piste de la carrière', () => {
  const T = { L: 7, r: 9 };
  it('est une boucle sans saut', () => {
    const P = trackLength(T);
    let prev = trackAt(0, T);
    for (let s = 0.1; s <= P + 0.05; s += 0.1) {
      const q = trackAt(s, T);
      expect(Math.hypot(q.x - prev.x, q.z - prev.z)).toBeLessThan(0.15);
      prev = q;
    }
    const end = trackAt(P, T);
    const start = trackAt(0, T);
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(1e-6);
  });

  it('le cheval regarde là où il va', () => {
    for (const s of [3, 20, 40, 70]) {
      const a = trackAt(s, T);
      const b = trackAt(s + 0.05, T);
      const h = Math.atan2(b.x - a.x, b.z - a.z);
      expect(Math.abs(Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)))).toBeLessThan(0.05);
    }
  });

  it('une consigne parfaite après un appui trop tôt ne compte que « bien »', () => {
    expect(finalResult('perfect', { early: true })).toBe('good');
    expect(finalResult('perfect', {})).toBe('perfect');
    expect(finalResult('miss', { wrong: true })).toBe('miss');
  });
});
