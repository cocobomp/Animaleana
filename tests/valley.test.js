// 🏮 La vallée (src/sim/valley.js) : l'histoire d'un bout à l'autre, l'énigme des lanternes, les courses, et les textes.
import { describe, expect, it } from 'vitest';

import { WATER_LEVEL, World } from '../src/game/World.js';
import { PLACES } from '../src/sim/places.js';
import { createProfile } from '../src/sim/profile.js';
import * as V from '../src/sim/valley.js';
import { VALLEY_EN, VALLEY_FR, VALLEY_TALK } from '../src/ui/valleyTexts.js';

const WORLD_LIMIT = 180; // (bord du monde : World.resolveCollisions)
const FARM_RADIUS = 75;
const at = (step) => Object.assign(createProfile('Alex', 'manage', 'maison'), { valley: { step } });

describe('🏮 la vallée', () => {
  it('l\'histoire va jusqu\'au bout : cinq chapitres, une récompense chacun, la grille au quatrième', () => {
    const p = at(0);
    const chapters = [];
    for (const step of V.STEPS) {
      expect(V.gateOpen(p)).toBe(['reach', 'light'].includes(step.kind) || step.who === 'odileRelay');
      const r = V.advance(p);
      if (r.chapter) chapters.push([r.chapter, r.coins]);
    }
    expect(chapters).toEqual(V.CHAPTER_COINS.map((coins, i) => [i + 1, coins]));
    expect(V.isFinished(p)).toBe(true);
    expect(V.advance(p)).toMatchObject({ chapter: null, coins: 0, finished: true });
  });

  it('une partie ancienne ou abîmée est réparée', () => {
    const p = createProfile('Alex', 'manage', 'maison');
    expect(V.valleyState(p)).toEqual({ step: 0, pages: [], lit: [], races: {} });
    p.valley = { step: 99, pages: ['oak', 'oak', 'x'], lit: 'non', races: null };
    expect(V.valleyState(p)).toEqual({ step: V.STEPS.length, pages: ['oak'], lit: [], races: {} });
  });

  it('les pages : seulement au bon moment, chacune une fois, la flèche vers la plus proche', () => {
    expect(V.takePage(at(0), 'oak')).toBe(null);
    const p = at(1);
    expect(V.stepTarget(p, V.PAGES.mill)).toBe(V.PAGES.mill);
    expect(V.takePage(p, 'mill')).toEqual({ left: 2 });
    expect(V.takePage(p, 'mill')).toBe(null);
    expect(V.stepTarget(p, V.PAGES.mill)).not.toBe(V.PAGES.mill);
  });

  it('les lanternes : l\'ordre du carnet, une erreur éteint tout, pas de flèche', () => {
    const p = at(6);
    expect(V.stepTarget(p)).toBe(null);
    expect(V.lightLantern(p, 'washhouse')).toBe('lit');
    expect(V.lightLantern(p, 'stones')).toBe('wrong');
    expect(V.valleyState(p).lit).toEqual([]);
    expect(V.LANTERN_ORDER.map((id) => V.lightLantern(p, id))).toEqual(['lit', 'lit', 'done']);
  });

  it('les courses s\'ouvrent avec l\'histoire ; celle d\'une étape est toujours ouverte à cette étape', () => {
    V.STEPS.forEach((s, i) => { if (s.kind === 'race') expect(V.raceOpen(at(i), s.race)).toBe(true); });
    expect(V.RACES.filter((r) => V.raceOpen(at(0), r.id))).toEqual([]);
    expect(V.RACES.every((r) => V.raceOpen(at(V.STEPS.length), r.id))).toBe(true);
  });

  it.each(V.RACES.map((r) => [r.id, r]))('%s : les portes dans l\'ordre, médaille et record', (id, race) => {
    const p = at(V.STEPS.length);
    const go = (time) => {
      const run = V.startRace(id);
      const dt = time / (race.points.length - 1);
      const seen = race.points.slice(1).map((gate) => V.raceTick(run, dt, gate));
      expect(seen.at(-1)).toBe('done');
      return V.finishRace(p, run, { id: 'c1', scale: 1 });
    };
    const { bronze, gold } = V.raceTargets(race);
    expect(go(bronze - 0.5)).toEqual({ medal: 'bronze', record: true, gap: null });
    expect(go(gold - 0.5)).toMatchObject({ medal: 'gold', record: true });
    expect(go(bronze + 20)).toMatchObject({ medal: null, record: false });
    expect(V.bestMedal(p, id)).toBe('gold');
    // (une porte sautée ne compte pas)
    expect(V.raceTick(V.startRace(id), 1, race.points[3])).toBe(null);
  });

  it('tout est dans le monde, hors de la ferme ; seul le vallon est derrière le mur', () => {
    const open = [...Object.values(V.PAGES), ...Object.values(V.LANTERNS), V.PEOPLE.odile, V.PEOPLE.mael, ...V.RACES.slice(0, 2).flatMap((r) => r.points)];
    const hollow = [V.SPOTS.relay, V.GREAT_LANTERN, V.PEOPLE.odileRelay, ...V.raceById('hollow').points];
    const toHollow = (p) => Math.hypot(p.x - V.HOLLOW.x, p.z - V.HOLLOW.z);
    for (const p of [...open, ...hollow]) {
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(WORLD_LIMIT);
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(FARM_RADIUS);
    }
    for (const p of open) expect(toHollow(p)).toBeGreaterThan(V.HOLLOW.r + 4);
    for (const p of hollow) expect(toHollow(p)).toBeLessThan(V.HOLLOW.r - 4);
  });

  it.each(Object.keys(PLACES))('%s : la vallée est au sec et praticable à cheval, où que soit la ferme', (id) => {
    const world = Object.assign(Object.create(World.prototype), { place: PLACES[id], hasValley: true });
    const height = (x, z) => world.heightAt(x, z);
    const spots = [V.SPOTS, V.PAGES, V.LANTERNS, V.PEOPLE].flatMap((group) => Object.values(group));
    // (les courses : tout le tracé, mètre par mètre)
    const tracks = V.RACES.flatMap(({ points }) => points.slice(1).flatMap((b, i) => {
      const a = points[i];
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
    }));
    for (const { x, z } of [...spots, ...tracks]) {
      if (PLACES[id].sea || PLACES[id].lake) expect(height(x, z), `${x}, ${z}`).toBeGreaterThan(WATER_LEVEL + 0.15);
      expect(Math.hypot(height(x + 2, z) - height(x - 2, z), height(x, z + 2) - height(x, z - 2)) / 4, `${x}, ${z}`).toBeLessThan(0.4);
    }
  });

  it('textes : mêmes clés en FR et EN, une réplique pour chaque étape parlée', () => {
    expect(Object.keys(VALLEY_EN)).toEqual(Object.keys(VALLEY_FR));
    V.STEPS.forEach((s, i) => {
      expect(VALLEY_FR[`va_s${i}`]).toBeTruthy();
      if (!['talk', 'light'].includes(s.kind)) return;
      expect(VALLEY_TALK.fr[i].length).toBeGreaterThan(0);
      expect(VALLEY_TALK.en[i]).toHaveLength(VALLEY_TALK.fr[i].length);
    });
    expect(VALLEY_TALK.fr[2][0]).toContain(VALLEY_FR.va_poem.replace(/[«»]/g, '').trim());
  });
});
