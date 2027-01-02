// ⛄ Le bonhomme de neige de la cour (src/sim/snowman.js) : seulement à la ferme, quand la neige tient ; une pièce à
// chaque toucher ; il fond quand la neige s'en va, puis disparaît.
import { describe, it, expect, beforeAll } from 'vitest';
import { SNOWMAN, PARTS, FULL, canBuild, meltScale, meltLook, snowDay, snowmanOf, snowmanSpots, addPart, settleSnowman } from '../src/sim/snowman.js';
import { MEMORIES, PHOTO_MEMORIES } from '../src/sim/memories.js';
import { LOGBOOK } from '../src/sim/galops.js';
import { createProfile, migrate } from '../src/sim/profile.js';

let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
});

const JAN = new Date(2027, 0, 10, 15, 0);
const at = { x: -2.6, z: -9.9 };
const build = (p, n, o = {}) => {
  let r = null;
  for (let i = 0; i < n; i++) r = addPart(p, { at, scarf: 0x3f7cc4, cover: 0.6, isHome: true, date: JAN, ...o });
  return r;
};

describe('le bonhomme de neige', () => {
  it('pas sans neige, ni loin de la ferme', () => {
    expect(canBuild(0.6, true)).toBe(true);
    expect(canBuild(SNOWMAN.buildFrom, true)).toBe(true);
    expect(canBuild(0.3, true)).toBe(false); // (de vieilles plaques seulement)
    expect(canBuild(0, true)).toBe(false);
    expect(canBuild(1, false)).toBe(false); // (en voyage, en ville)
    const p = {};
    expect(addPart(p, { at, cover: 0.2, isHome: true, date: JAN })).toBeNull();
    expect(addPart(p, { at, cover: 0.9, isHome: false, date: JAN })).toBeNull();
    expect(p.snowman).toBeUndefined();
    expect(addPart(p, { at: null, cover: 0.9, isHome: true, date: JAN })).toBeNull(); // (pas de place : rien)
  });

  it('une pièce à chaque fois : la grosse boule, le ventre, la tête, le visage, l\'écharpe', () => {
    expect(PARTS).toEqual(['base', 'body', 'head', 'face', 'scarf']);
    const p = {};
    const seen = [];
    for (let i = 0; i < FULL; i++) seen.push(build(p, 1));
    expect(seen.map((r) => r.part)).toEqual(PARTS);
    expect(seen.map((r) => r.step)).toEqual([1, 2, 3, 4, 5]);
    expect(seen.map((r) => r.done)).toEqual([false, false, false, false, true]);
    expect(p.snowman).toMatchObject({ x: at.x, z: at.z, step: FULL, scarf: 0x3f7cc4, day: '2027-01-10', melt: 1 });
    expect(build(p, 1)).toBeNull(); // (fini : plus rien à ajouter)
    expect(p.snowman.step).toBe(FULL);
  });

  it('l\'écharpe prend la couleur du pull, posée à la fin seulement', () => {
    const p = {};
    build(p, 4, { scarf: 0xff00aa });
    expect(p.snowman.scarf).toBeNull();
    build(p, 1, { scarf: 0xff00aa });
    expect(p.snowman.scarf).toBe(0xff00aa);
    const q = {};
    build(q, FULL, { scarf: undefined });
    expect(typeof q.snowman.scarf).toBe('number'); // (une couleur par défaut)
  });

  it('il garde sa place, même si on la redonne ailleurs', () => {
    const p = {};
    build(p, 1);
    addPart(p, { at: { x: 50, z: 50 }, cover: 0.6, isHome: true, date: JAN });
    expect(p.snowman).toMatchObject({ x: at.x, z: at.z, step: 2 });
  });

  it('la fonte : entier dans la neige, il penche en dessous de 0,3, plus rien en dessous de 0,08', () => {
    expect(meltScale(1)).toBe(1);
    expect(meltScale(SNOWMAN.tiltBelow)).toBe(1);
    expect(meltScale(0.2)).toBeGreaterThan(0);
    expect(meltScale(0.2)).toBeLessThan(1);
    expect(meltScale(SNOWMAN.goneBelow)).toBe(0);
    expect(meltScale(0)).toBe(0);
    for (let c = 0; c < 1; c += 0.02) expect(meltScale(c + 0.02)).toBeGreaterThanOrEqual(meltScale(c));
    expect(meltLook(1)).toEqual({ scale: 1, tilt: 0 });
    const half = meltLook(0.5);
    expect(half.scale).toBeLessThan(1);
    expect(half.tilt).toBeGreaterThan(0);
    expect(meltLook(0).tilt).toBeCloseTo(SNOWMAN.tiltMax, 6);
    expect(meltLook(0).scale).toBeGreaterThan(0);
  });

  it('il fond sans regrossir, et disparaît à zéro (tout recommence à la neige suivante)', () => {
    const p = {};
    build(p, FULL);
    expect(settleSnowman(p, 0.56, JAN).melt).toBe(1);
    expect(settleSnowman(p, 0.2, JAN).melt).toBeCloseTo(meltScale(0.2), 6);
    expect(settleSnowman(p, 0.9, JAN).melt).toBeCloseTo(meltScale(0.2), 6); // (la neige fraîche ne le refait pas)
    expect(settleSnowman(p, 0.05, JAN)).toBeNull();
    expect(p.snowman).toBeUndefined();
    expect(build(p, 1).step).toBe(1); // (un nouveau, à la prochaine neige)
  });

  it('il fond peu à peu (en rouvrant la partie, le sol peut être vert d\'un coup) : jamais d\'un seul coup', () => {
    const p = {};
    build(p, FULL);
    // (la neige tombée n'est pas sauvegardée : au retour, le sol est vert ; lui, il fond sous tes yeux)
    expect(settleSnowman(p, 0, JAN, 0.5).melt).toBeCloseTo(1 - SNOWMAN.meltPerSecond * 0.5, 6);
    let t = 0.5;
    while (settleSnowman(p, 0, JAN, 0.5)) t += 0.5;
    expect(t).toBeGreaterThan(60); // (plus d'une minute pour fondre tout à fait)
    expect(t).toBeLessThan(120);
    expect(p.snowman).toBeUndefined();
    // (peu de neige qui reste : il s'arrête à ce qu'elle permet)
    const q = {};
    build(q, FULL);
    for (let i = 0; i < 400; i++) settleSnowman(q, 0.2, JAN, 0.5);
    expect(q.snowman.melt).toBeCloseTo(meltScale(0.2), 6);
    expect(settleSnowman(q, 0.2, JAN, -5).melt).toBeCloseTo(meltScale(0.2), 6); // (un temps négatif ne le refait pas)
  });

  it('une pièce de plus le refait tout neuf, s\'il avait commencé à fondre', () => {
    const p = {};
    build(p, 2);
    settleSnowman(p, 0.2, JAN);
    expect(p.snowman.melt).toBeLessThan(1);
    build(p, 1);
    expect(p.snowman.melt).toBe(1);
  });

  it('un bonhomme d\'un autre hiver a fondu depuis longtemps', () => {
    const p = {};
    build(p, FULL);
    expect(settleSnowman(p, 0.56, new Date(2027, 1, 20))).not.toBeNull();
    expect(settleSnowman(p, 1, new Date(2027, 11, 20))).toBeNull(); // (décembre suivant)
    expect(p.snowman).toBeUndefined();
  });

  it('anciennes parties : pas de bonhomme, et une sauvegarde abîmée ne casse rien', () => {
    const old = createProfile('Lou');
    delete old.snowman;
    const p = migrate(JSON.parse(JSON.stringify(old)));
    expect(snowmanOf(p)).toBeNull();
    expect(settleSnowman(p, 0.6, JAN)).toBeNull();
    expect(build(p, 1).step).toBe(1);
    for (const bad of [null, 'oui', { x: 1 }, { x: 1, z: 2, step: 0 }, { x: NaN, z: 0, step: 2 }]) {
      const q = { snowman: bad };
      expect(snowmanOf(q)).toBeNull();
      expect(settleSnowman(q, 0.6, JAN)).toBeNull();
      expect(q.snowman).toBeUndefined();
      expect(build(q, 1)).toMatchObject({ step: 1, part: 'base' });
    }
    // (un bonhomme sauvegardé sans melt ni jour lisible : entier, et il reste)
    const r = { snowman: { x: 1, z: 2, step: 3 } };
    expect(settleSnowman(r, 0.6, JAN)).toMatchObject({ step: 3, melt: 1 });
    // (et il survit à la sauvegarde)
    const s = {};
    build(s, 3);
    expect(snowmanOf(migrate({ ...createProfile('Lou'), snowman: JSON.parse(JSON.stringify(s.snowman)) }))).toMatchObject({ step: 3 });
  });

  it('sa place : devant la maison, loin de la porte et du sapin de Noël', () => {
    const house = { x: 0, z: -16, c: 1, s: 0, d: 7 };
    const spots = snowmanSpots(house);
    expect(spots.length).toBeGreaterThan(2);
    for (const s of spots) expect(s.z).toBeGreaterThan(house.z + house.d / 2 + 1); // (devant la façade)
    expect(spots[0].x).toBeLessThan(0);
    expect(Math.hypot(spots[0].x - 2.15, spots[0].z - (house.z + house.d / 2 + 1.8))).toBeGreaterThan(2);
    // (une maison tournée : les places tournent avec elle)
    const turned = snowmanSpots({ x: 0, z: 0, c: 0, s: 1, d: 7 });
    expect(turned[0].x).toBeCloseTo(spots[0].z + 16, 6);
    expect(turned[0].face).toBeCloseTo(Math.PI / 2, 6);
  });

  it('le jour : « AAAA-MM-JJ »', () => {
    expect(snowDay(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  it('un souvenir (avec sa photo), une ligne du carnet, et des textes en français et en anglais', () => {
    expect(MEMORIES.some((m) => m.id === 'firstSnowman')).toBe(true);
    expect(PHOTO_MEMORIES.firstSnowman).toBeGreaterThan(0);
    expect(LOGBOOK.some((x) => x.id === 'snowmen')).toBe(true);
    const keys = [...[0, 1, 2, 3, 4].map((n) => `sm_step${n}`), 'sm_started', 'sm_done', 'sm_visit', 'lb_snowmen', 'mem_firstSnowman'];
    for (const lang of ['fr', 'en']) {
      i18n.setLang(lang);
      for (const k of keys) expect(i18n.t(k, { name: 'Étoile', g: 'f' }), `${lang} ${k}`).not.toBe(k);
    }
    i18n.setLang('fr');
    expect(i18n.t('sm_visit', { name: 'Étoile' })).toContain('Étoile');
  });

  it('le jeu : le tas, une pièce à chaque toucher, pas de bouton sans assez de neige, l\'animal qui vient voir', async () => {
    // (une toile qui ne dessine rien, pour les textures de la carotte)
    const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k] = v; return true; } });
    globalThis.document.createElement ??= () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 });
    const THREE = await import('three');
    const { Snowman } = await import('../src/game/Snowman.js');
    const { nearFocus } = await import('../src/game/nearFocus.js');
    i18n.setLang('fr');
    const p = { ...createProfile('Lou'), place: 'maison', home: 'maison' };
    p.tutorial = { ...(p.tutorial ?? {}), done: true };
    p.avatar = { ...p.avatar, top: 0x2e8b57 };
    const toasts = [];
    const remembered = [];
    const house = { x: 0, z: -16, c: 1, s: 0, d: 7 };
    const horse = {
      data: { id: 'h1', name: 'Étoile', sex: 'f', species: 'horse', bond: 10, needs: {} }, home: { x: 0, z: 4, hw: 20, hd: 6 },
      position: new THREE.Vector3(0, 0, 0), state: 'idle', radius: 0.8, emitted: [],
      comeTo(pp) { this.state = 'walk'; this.position.set(pp.x, 0, pp.z + 2); return true; },
      emit(e) { this.emitted.push(e); }, lookAtPlayer() { this.state = 'idle'; },
    };
    const g = {
      profile: p, isHome: true, snowPlace: null, settledSnow: 0.56, snowCover: 0, scene: new THREE.Scene(),
      world: { place: null, interiors: { house }, colliders: [], interactables: [], heightAt: () => 0, isWater: () => false },
      interiors: {}, entities: new Map([['h1', horse]]), helpers: new Map(), dogTrainer: { focusNear: () => null },
      player: { position: new THREE.Vector3(), heading: 0, speed: 0 },
      ui: { toast: (m) => toasts.push(m) }, remember: (a, id) => remembered.push([a.id, id]), save() {},
    };
    const sm = new Snowman(g);
    g.snowman = sm;
    sm.update(0.5);
    expect(sm.model.root.parent).toBe(g.scene); // (le tas de neige attend)
    const spot = snowmanSpots(house)[0];
    expect(sm.model.root.position.x).toBeCloseTo(spot.x, 6);
    g.player.position.set(spot.x + 1, 0, spot.z);
    const f = nearFocus(g, 0.1);
    expect(f?.label()).toBe('Faire un bonhomme de neige');
    f.run();
    expect(p.snowman.step).toBe(1);
    sm.update(0.5);
    sm.focusNear(g.player.position).focus.run();
    expect(p.snowman.step).toBe(2);
    // (la neige ne tient plus assez : le bonhomme pas fini reste, mais pas de bouton qui ne ferait rien)
    g.settledSnow = 0.35;
    sm.update(0.5);
    expect(sm.model.root.parent).toBe(g.scene);
    expect(sm.focusNear(g.player.position)).toBeNull();
    g.settledSnow = 0.56;
    sm.update(0.5);
    for (let i = 0; i < 3; i++) sm.focusNear(g.player.position).focus.run();
    expect(p.snowman).toMatchObject({ step: FULL, scarf: 0x2e8b57 });
    expect(sm.model.knit.color.getHex()).toBe(0x2e8b57); // (l'écharpe à la couleur du pull)
    expect(sm.focusNear(g.player.position)).toBeNull(); // (fini)
    expect(p.stats.snowmen).toBe(1);
    // (le cheval vient voir : un ⛄ et son souvenir)
    expect(sm.visitor?.e).toBe(horse);
    sm.update(0.1);
    expect(horse.emitted).toContain('⛄');
    expect(remembered).toEqual([['h1', 'firstSnowman']]);
    expect(toasts.some((m) => m.includes('Étoile'))).toBe(true);
    // (la neige s'en va : il fond peu à peu, puis plus rien)
    g.settledSnow = 0;
    sm.update(0.5);
    expect(p.snowman.melt).toBeLessThan(1);
    expect(p.snowman.melt).toBeGreaterThan(0.9);
    for (let i = 0; i < 400 && p.snowman; i++) sm.update(0.5);
    expect(p.snowman).toBeUndefined();
    expect(sm.model.root.parent).toBeNull();
    // (en visite chez un ami : pas de tas)
    g.settledSnow = 0.56;
    g.profile = { ...p, isVisit: true };
    sm.update(0.5);
    expect(sm.model.root.parent).toBeNull();
  });
});
