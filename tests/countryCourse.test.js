import { describe, expect, it } from 'vitest';
import { assist, wantsSlide, wayTo } from '../src/game/western/countryAssist.js';
import { CHORDS, midi, readBar, STEPS, TUNE } from '../src/game/western/countryTune.js';
import { BRIDGE, bridgeHeight, CHUTE, countryResult, countryTick, FIGURE_MAX_TIME, FIGURES, GATE, newCountryRun, RING, SLALOM, slalomPoles, SPIN, spinMark, STOP } from '../src/sim/countryCourse.js';

const DT = 1 / 30;
const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;
const figure = (id) => FIGURES.find((f) => f.id === id);
const horse = (over) => ({ x: 0, z: 0, heading: 0, speed: 1.5, scale: 1, spun: 0, ...over });

/** Joue une figure : steps, la suite des chevaux ; renvoie la note (ou null si elle n'est pas finie). */
function play(id, steps) {
  const f = figure(id);
  const s = f.begin();
  for (const h of steps) {
    const m = f.tick(s, horse(h), DT);
    if (m !== null) return m;
  }
  return null;
}
const line = (from, to, n, over = {}) => Array.from({ length: n + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / n, z: from.z + ((to.z - from.z) * i) / n, ...over }));

describe('les sept figures', () => {
  it('le portail : ouvert puis passé ; pas de note tant qu\'il est fermé', () => {
    const walk = line({ x: 12, z: GATE.z }, { x: 5, z: GATE.z }, 80, { heading: WEST });
    expect(play('gate', walk)).toBeNull();
    expect(play('gate', walk.map((h) => ({ ...h, opened: h.x < 11 })))).toBe(10);
    const slow = [...Array.from({ length: 450 }, () => ({ x: 10.6, z: GATE.z, speed: 0 })), ...walk.map((h) => ({ ...h, opened: true }))];
    expect(play('gate', slow)).toBeLessThan(8);
  });

  it('le loquet : à portée de main seulement', () => {
    const { canOpen } = figure('gate');
    expect(canOpen({ open: false }, horse({ x: 10.6, z: GATE.z - 0.5, speed: 0.4 }))).toBe(true);
    expect(canOpen({ open: false }, horse({ x: 14, z: GATE.z, speed: 0 }))).toBe(false);
    expect(canOpen({ open: true }, horse({ x: 10.6, z: GATE.z, speed: 0 }))).toBe(false);
  });

  it('le pont : 10 au milieu, moins au bord, et il porte le cheval', () => {
    const cross = (z) => play('bridge', line({ x: 3, z: BRIDGE.z + z }, { x: -5, z: BRIDGE.z + z }, 160));
    expect(cross(0)).toBe(10);
    expect(cross(0.5)).toBeLessThan(8);
    expect(cross(3)).toBe(3);
    expect(bridgeHeight(BRIDGE.x, BRIDGE.z)).toBe(BRIDGE.height);
    expect(bridgeHeight(BRIDGE.x, BRIDGE.z + 3)).toBe(0);
  });

  it('le slalom : à gauche, à droite ; deux fois du même côté coûte des points', () => {
    const weave = (sideOf) => slalomPoles().flatMap((p, i) => [{ x: p.x + sideOf(i), z: p.z - 0.6 }, { x: p.x + sideOf(i), z: p.z + 0.1 }]);
    expect(play('slalom', weave((i) => (i % 2 ? -1.1 : 1.1)))).toBe(10);
    expect(play('slalom', weave(() => 1.1))).toBeLessThan(4);
    expect(play('slalom', weave((i) => (i % 2 ? -0.2 : 0.2)))).toBeLessThan(5);
  });

  it('reculer : trois mètres, droit entre les barres', () => {
    const at = { x: CHUTE.front - 0.5, z: CHUTE.z };
    const goBack = (drift) => play('back', [{ ...at, heading: EAST, speed: 0.2 }, ...line(at, { x: at.x - 3.4, z: at.z + drift }, 60, { heading: EAST, speed: 0, backing: true })]);
    expect(goBack(0)).toBe(10);
    expect(goBack(0.7)).toBeLessThan(8);
  });

  it('le cercle : un tour, dans un sens ou dans l\'autre, sur la ligne', () => {
    const lap = (r, way) => play('circle', Array.from({ length: 220 }, (_, i) => ({ x: RING.x + Math.cos((way * i) / 32) * r, z: RING.z + Math.sin((way * i) / 32) * r, speed: 4.5 })));
    expect(lap(RING.r, 1)).toBe(10);
    expect(lap(RING.r, -1)).toBe(10);
    expect(lap(RING.r + 1.3, 1)).toBeLessThan(6);
  });

  it('le spin : un tour entier, arrêté en face', () => {
    const turn = (total) => play('spin', [...Array.from({ length: 60 }, () => ({ x: SPIN.x, z: SPIN.z, speed: 0, spun: total / 60 })), ...Array.from({ length: 20 }, () => ({ x: SPIN.x, z: SPIN.z, speed: 0, spun: 0 }))]);
    expect(turn(Math.PI * 2)).toBe(10);
    expect(turn(-Math.PI * 2)).toBe(10);
    expect(turn(Math.PI)).toBeNull();
    expect(spinMark(Math.PI * 1.5)).toBeLessThan(3);
  });

  it('l\'arrêt glissé : dans la zone', () => {
    const slide = (to) => play('stop', [...line({ x: 13, z: 0 }, { x: to + 4, z: 0 }, 40, { speed: 8 }), ...line({ x: to + 4, z: 0 }, { x: to, z: 0 }, 20, { speed: 4, sliding: true }), { x: to, z: 0, speed: 0 }]);
    expect(slide(-8)).toBe(10);
    expect(slide(-1)).toBeLessThan(7);
  });
});

describe('le parcours', () => {
  it('trop long : on passe à la suite avec une petite note, jusqu\'au bout', () => {
    const run = newCountryRun();
    const news = [];
    for (let i = 0; i < 7 * (FIGURE_MAX_TIME + 1) * 30 && news.length < 7; i++) {
      const n = countryTick(run, horse({ x: 18, z: 12, speed: 0 }), DT);
      if (n) news.push(n);
    }
    expect(news).toHaveLength(FIGURES.length);
    expect(news.every((n) => n.passed)).toBe(true);
    expect(news.at(-1).last).toBe(true);
    expect(countryResult(run.marks).stars).toBe(0);
  });

  it('les étoiles et la figure à retravailler', () => {
    const marks = FIGURES.map((f) => ({ id: f.id, mark: f.id === 'back' ? 4 : 9.5 }));
    const r = countryResult(marks);
    expect(r).toMatchObject({ stars: 3, percent: 87 });
    expect(r.worst.id).toBe('back');
    expect(countryResult(marks.map((m) => ({ ...m, mark: 5 }))).stars).toBe(1);
  });

  it('les figures ne se touchent pas et restent dans la carrière', () => {
    for (const f of FIGURES) {
      expect(Math.abs(f.at.x)).toBeLessThan(18.5);
      expect(Math.abs(f.at.z)).toBeLessThan(12);
      for (const p of wayTo(f, horse({ x: f.at.x + 3, z: f.at.z }))) expect(Math.abs(p.z)).toBeLessThan(12.6);
    }
    expect(SLALOM.from + (SLALOM.count - 1) * SLALOM.gap).toBeLessThan(CHUTE.z - 1.5);
  });
});

describe('ce que le cheval fait tout seul', () => {
  const handling = () => ({ limit: 9, canBack: true, canSpin: true });
  it('il s\'arrête devant le portail fermé, et repart une fois ouvert', () => {
    const h = handling();
    assist(figure('gate'), { open: false }, horse({ x: GATE.x + 1.3, z: GATE.z, heading: WEST }), h);
    expect(h.limit).toBeCloseTo(0, 6);
    assist(figure('gate'), { open: true }, horse({ x: GATE.x + 1.3, z: GATE.z, heading: WEST }), h);
    expect(h).toEqual({ limit: Infinity, canBack: false, canSpin: false });
  });

  it('il pivote seulement au milieu du cercle, et se pose une fois le tour fini', () => {
    const h = handling();
    assist(figure('spin'), { turned: 0 }, horse({ x: SPIN.x + 5, z: SPIN.z }), h);
    expect(h.canSpin).toBe(false);
    assist(figure('spin'), { turned: 0 }, horse({ x: SPIN.x, z: SPIN.z, speed: 0 }), h);
    expect(h).toMatchObject({ canSpin: true, limit: 0 });
    assist(figure('spin'), { turned: 6.5 }, horse({ x: SPIN.x, z: SPIN.z, speed: 0 }), h);
    expect(h.canSpin).toBe(false);
  });

  it('il glisse quand on lâche tout au galop, ou au fond de la zone', () => {
    expect(wantsSlide(horse({ x: 0, speed: 7 }), null)).toBe(true);
    expect(wantsSlide(horse({ x: 0, speed: 7 }), 0.1)).toBe(false);
    expect(wantsSlide(horse({ x: STOP.far + 1, speed: 7 }), 0.1)).toBe(true);
    expect(wantsSlide(horse({ x: 0, speed: 1.5 }), null)).toBe(false);
  });
});

describe('l\'air country', () => {
  it('trente-deux mesures de huit croches, des accords connus, des notes chantables', () => {
    expect(TUNE).toHaveLength(32);
    for (const bar of TUNE) {
      expect(CHORDS[bar.chord]).toBeTruthy();
      for (const n of bar.notes) {
        expect(n.step + n.length).toBeLessThanOrEqual(STEPS);
        expect(n.note).toBeGreaterThanOrEqual(midi('D4'));
        expect(n.note).toBeLessThanOrEqual(midi('A5'));
      }
    }
    expect(readBar('G4 - . A4')).toEqual([{ step: 0, note: 67, length: 2 }, { step: 3, note: 69, length: 1 }]);
  });
});
