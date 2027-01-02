// 🎯 Le défi du jour (src/sim/horseChallenge.js) : un défi par jour parmi ceux que tu sais faire, le même toute la
// journée, compté depuis le matin, réussi une seule fois ; chaque défi a son texte.
import { describe, it, expect, beforeAll } from 'vitest';
import {
  CHALLENGES, readyChallenges, pickChallenge, todayChallenge, challengeJustDone, challengeDef, challengeReward, CHALLENGE_REWARD,
  ADVANCED, isAdvanced, riderCtx,
} from '../src/sim/horseChallenge.js';
import { createProfile } from '../src/sim/profile.js';
import { xpForLevel } from '../src/sim/progress.js';

/** Les défis d'un débutant (sans les défis d'expert). */
const NOT_EXPERT = CHALLENGES.filter((c) => c.tier !== 'expert');

let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
});

describe('le défi du jour', () => {
  it('au début, seulement les défis simples ; plus tard, les sauts, le trot enlevé…', () => {
    const p = createProfile('Lou');
    expect(readyChallenges(p).map((c) => c.id)).toEqual(['pet3', 'brush1', 'treat2']);
    Object.assign(p.stats, { rides: 3, rideCanter: 1, horse_saddle: 1, horse_pet: 5, horse_feed: 3, rideMatchy: 1 });
    expect(readyChallenges(p)).toHaveLength(NOT_EXPERT.length);
  });

  it('jamais un défi impossible aujourd\'hui : cheval qui boite, loin des troncs, journée parfaite trop tard', () => {
    const p = createProfile('Lou');
    Object.assign(p.stats, { rides: 3, rideCanter: 1, horse_saddle: 1, horse_pet: 5, horse_feed: 3, rideMatchy: 1 });
    const ids = (ctx) => readyChallenges(p, ctx).map((c) => c.id);
    for (const id of ['ride2', 'canter1', 'post1', 'logs2', 'matchy1']) expect(ids({ canRide: false })).not.toContain(id);
    expect(ids({ home: false })).not.toContain('logs2');
    expect(ids({ home: false })).toContain('ride2');
    expect(ids({ hour: 15 })).not.toContain('perfect1');
    expect(ids({ hour: 8, home: true, canRide: true })).toHaveLength(NOT_EXPERT.length);
    for (let d = 1; d < 40; d++) {
      p.challenge = null;
      expect(['ride2', 'canter1', 'post1', 'logs2', 'matchy1']).not.toContain(todayChallenge(p, d, true, { canRide: false }).def.id);
    }
  });

  it('pas de cheval : pas de défi ; un défi par jour, le même toute la journée, différent de la veille', () => {
    const p = createProfile('Lou');
    expect(todayChallenge(p, 1, false)).toBeNull();
    const a = todayChallenge(p, 1);
    expect(a.fresh).toBe(true);
    expect(todayChallenge(p, 1)).toMatchObject({ fresh: false, def: a.def });
    for (let d = 2; d < 30; d++) {
      const prev = p.challenge.id;
      expect(todayChallenge(p, d).def.id).not.toBe(prev);
    }
    expect(pickChallenge(createProfile('Lou'), 5).id).toBe(pickChallenge(createProfile('Lou'), 5).id);
  });

  it('compté depuis le matin, réussi une seule fois', () => {
    const p = createProfile('Lou');
    p.stats.horse_pet = 10; // (fait avant : ne compte pas)
    let c;
    let day = 1;
    for (; day < 40; day++) { c = todayChallenge(p, day); if (c.def.id === 'pet3') break; }
    expect(c.def.id).toBe('pet3');
    expect(c.have).toBe(0);
    p.stats.horse_pet += 2;
    expect(todayChallenge(p, day).have).toBe(2);
    expect(challengeJustDone(p, day)).toBe(false);
    p.stats.horse_pet += 1;
    expect(challengeJustDone(p, day)).toBe(true);
    expect(challengeJustDone(p, day)).toBe(false);
    expect(todayChallenge(p, day).done).toBe(true);
  });

  it('chaque défi a son texte (français et anglais)', () => {
    const { t, setLang } = i18n;
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      for (const k of ['ch_title', 'ch_new', 'ch_done']) expect(t(k)).not.toBe(k);
      for (const c of CHALLENGES) expect(t(`ch_${c.id}`), `${lang} ${c.id}`).not.toBe(`ch_${c.id}`);
    }
    setLang('fr');
  });
});

// 🏅 Les défis grandissent avec le cavalier : plus de « caresse-le 3 fois » au niveau 13, des défis d'expert à la place.
const BASIC = ['pet3', 'brush1', 'treat2'];
/** Une partie qui a déjà tout fait (les défis de débutant comme ceux d'expert). */
function veteran(xp = 0) {
  const p = createProfile('Lou');
  p.xp = xp;
  Object.assign(p.stats, {
    rides: 30, rideCanter: 10, horse_saddle: 10, horse_pet: 50, horse_feed: 30, rideMatchy: 2,
    risingTrot: 6, jumpPerfect: 4, crossDone: 2, actvDressage: 2, cooldowns: 3, actvTrail: 2,
  });
  return p;
}
const all = { hour: 8, home: true, canRide: true };

describe('🏅 des défis qui grandissent avec toi', () => {
  it('confirmé : au niveau 6 ou avec le Galop 2 (un ctx sans niveau : un débutant)', () => {
    expect(ADVANCED).toEqual({ level: 6, galop: 2 });
    expect(isAdvanced()).toBe(false);
    expect(isAdvanced({ level: 5, galop: 1 })).toBe(false);
    expect(isAdvanced({ level: 6 })).toBe(true);
    expect(isAdvanced({ level: 1, galop: 2 })).toBe(true);
  });

  it('riderCtx : ton niveau et ton Galop, sans rien changer au profil', () => {
    const p = createProfile('Lou');
    const before = JSON.stringify(p);
    expect(riderCtx(p)).toEqual({ level: 1, galop: 0 });
    expect(JSON.stringify(p)).toBe(before);
    p.xp = xpForLevel(13);
    p.galops = { 1: 3, 2: 9 };
    expect(riderCtx(p)).toEqual({ level: 13, galop: 2 });
    expect(riderCtx(null)).toEqual({ level: 1, galop: 0 });
  });

  it('au niveau 13 : jamais « caresse-le 3 fois », « panse-le », « 2 friandises » (60 jours) ; des défis d\'expert', () => {
    const p = veteran(xpForLevel(13));
    const ctx = { ...all, ...riderCtx(p) };
    const ready = readyChallenges(p, ctx).map((c) => c.id);
    for (const id of BASIC) expect(ready).not.toContain(id);
    for (const c of CHALLENGES.filter((x) => x.tier === 'expert')) expect(ready).toContain(c.id);
    const seen = new Set();
    for (let d = 1; d <= 60; d++) {
      const c = todayChallenge(p, d, true, ctx);
      expect(BASIC).not.toContain(c.def.id);
      seen.add(c.def.tier ?? 'basic');
    }
    expect(seen.has('expert')).toBe(true);
    // (le Galop 2 suffit, même à un petit niveau)
    const q = veteran(0);
    q.galops = { 1: 1, 2: 4 };
    for (let d = 1; d <= 30; d++) expect(BASIC).not.toContain(todayChallenge(q, d, true, { ...all, ...riderCtx(q) }).def.id);
  });

  it('un débutant ne tire jamais un défi d\'expert, même s\'il a déjà tout fait', () => {
    const p = veteran(xpForLevel(5));
    for (const ctx of [{ ...all, ...riderCtx(p) }, all, {}]) {
      for (const c of readyChallenges(p, ctx)) expect(c.tier).not.toBe('expert');
      p.challenge = null;
      for (let d = 1; d <= 40; d++) expect(todayChallenge(p, d, true, ctx).def.tier).not.toBe('expert');
    }
  });

  it('un défi d\'expert seulement après l\'avoir réussi une fois (ou presque), et là où c\'est possible', () => {
    const p = createProfile('Lou');
    p.xp = xpForLevel(13);
    Object.assign(p.stats, { rides: 3, rideCanter: 1, horse_pet: 5 });
    const ids = (ctx) => readyChallenges(p, { ...all, ...riderCtx(p), ...ctx }).map((c) => c.id);
    expect(ids().filter((id) => challengeDef(id).tier === 'expert')).toEqual([]);
    Object.assign(p.stats, { jumpPerfect: 1, crossDone: 1, cooldowns: 1 });
    expect(ids()).toEqual(expect.arrayContaining(['jumpGreat2', 'crossClean1', 'cool1']));
    expect(ids({ home: false })).not.toContain('jumpGreat2');
    expect(ids({ home: false })).not.toContain('crossClean1');
    expect(ids({ canRide: false })).not.toContain('cool1');
  });

  it('rien d\'autre de possible aujourd\'hui (cheval boiteux, loin de la maison, l\'après-midi) : les défis de débutant', () => {
    const p = createProfile('Lou');
    p.xp = xpForLevel(13);
    const ctx = { hour: 15, home: false, canRide: false, ...riderCtx(p) };
    expect(readyChallenges(p, ctx).map((c) => c.id)).toEqual(BASIC);
    for (let d = 1; d <= 10; d++) expect(BASIC).toContain(todayChallenge(p, d, true, ctx).def.id);
  });

  it('cheval boiteux chez un cavalier confirmé : pas « appelle-le » tous les jours (il ne viendrait pas), les défis de débutant', () => {
    const p = veteran(xpForLevel(13));
    // (il boite : ni monté, ni appelé ; aucun défi d'expert possible)
    const lame = { hour: 15, home: true, canRide: false, canCall: false, ...riderCtx(p) };
    expect(readyChallenges(p, lame).map((c) => c.id)).toEqual(BASIC);
    for (let d = 1; d <= 20; d++) {
      p.challenge = null;
      expect(BASIC).toContain(todayChallenge(p, d, true, lame).def.id);
    }
    // (un cheval fatigué, pas blessé : il vient quand on l'appelle ; les défis de débutant reviennent à côté)
    const tired = { ...lame, canCall: true };
    expect(readyChallenges(p, tired).map((c) => c.id)).toEqual([...BASIC, 'call1']);
    const seen = new Set();
    for (let d = 1; d <= 30; d++) seen.add(pickChallenge(p, d, tired).id);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('confirmé sans défi d\'expert encore à sa portée (il n\'a presque pas monté) : les défis de débutant restent', () => {
    const p = createProfile('Lou');
    p.xp = xpForLevel(8); // (niveau 8 en soignant les animaux, presque sans monter)
    Object.assign(p.stats, { rides: 1, horse_pet: 5 });
    const ctx = { ...all, ...riderCtx(p) };
    expect(readyChallenges(p, ctx).map((c) => c.id)).toEqual(expect.arrayContaining([...BASIC, 'ride2', 'call1']));
    // (un seul défi d'expert possible suffit : ceux de débutant prennent leur retraite)
    p.stats.cooldowns = 1;
    const ready = readyChallenges(p, ctx).map((c) => c.id);
    expect(ready).toContain('cool1');
    for (const id of BASIC) expect(ready).not.toContain(id);
  });

  it('« appelle-le » jamais tiré si aucun cheval ici ne viendrait (il boite, il est malade), même pour un débutant', () => {
    const p = createProfile('Lou');
    p.stats.horse_pet = 5;
    expect(readyChallenges(p, { canCall: false }).map((c) => c.id)).not.toContain('call1');
    expect(readyChallenges(p, { canCall: true }).map((c) => c.id)).toContain('call1');
    expect(readyChallenges(p, {}).map((c) => c.id)).toContain('call1'); // (sans canCall : rien ne bloque)
  });

  it('le même défi toute la journée et pour ce jour (tirage déterministe), même si le niveau monte entre-temps', () => {
    const ctx = { ...all, level: 13, galop: 2 };
    for (let d = 1; d <= 20; d++) expect(pickChallenge(veteran(), d, ctx).id).toBe(pickChallenge(veteran(), d, ctx).id);
    const p = veteran(xpForLevel(5));
    const a = todayChallenge(p, 3, true, { ...all, ...riderCtx(p) });
    p.xp = xpForLevel(13);
    expect(todayChallenge(p, 3, true, { ...all, ...riderCtx(p) })).toMatchObject({ fresh: false, def: a.def });
  });

  it('une ancienne partie avec « caresse-le 3 fois » déjà tiré aujourd\'hui : il reste, se compte et se réussit', () => {
    const p = veteran(xpForLevel(13));
    p.challenge = { day: 7, id: 'pet3', base: 50, done: false };
    const ctx = { ...all, ...riderCtx(p) };
    expect(todayChallenge(p, 7, true, ctx)).toMatchObject({ fresh: false, have: 0, def: { id: 'pet3' } });
    p.stats.horse_pet += 3;
    expect(challengeJustDone(p, 7)).toBe(true);
    expect(challengeReward(challengeDef('pet3'))).toEqual({ coins: 30, bond: 2 });
    // (le lendemain : un défi de grand)
    expect(BASIC).not.toContain(todayChallenge(p, 8, true, ctx).def.id);
  });

  it('un défi d\'expert rapporte un peu plus (45 🪙, +3 de lien) ; les autres, comme avant (30 🪙, +2)', () => {
    expect(CHALLENGE_REWARD.coins).toBe(30);
    expect(CHALLENGE_REWARD.bond).toBe(2);
    expect(challengeReward(challengeDef('crossClean1'))).toEqual({ coins: 45, bond: 3 });
    expect(challengeReward(challengeDef('ride2'))).toEqual({ coins: 30, bond: 2 });
    expect(challengeReward(null)).toEqual({ coins: 30, bond: 2 });
  });
});
