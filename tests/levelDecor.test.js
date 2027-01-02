// 🌸 Une décoration de plus à chaque niveau, du 12 au 23 : au catalogue, nommée en français et en anglais, débloquée
// aussi pour les parties déjà avancées, posée selon les mêmes règles que les autres, et leurs gestes (src/sim/decorLife.js).
import { describe, expect, it, vi } from 'vitest';

import {
  build, canBuild, decorSolids, footprint, LEVEL_DECOR, STRUCTURES, structureShown, validatePlacement,
} from '../src/sim/construction.js';
import {
  bathBird, BATH_BIRDS, bladeSpeed, butterfliesOut, butterfly, doveFlight, follow, isWet, lanternGlow, swingAngle, vaneHeading,
  visitLift,
} from '../src/sim/decorLife.js';
import { createProfile, migrate } from '../src/sim/profile.js';
import { addXp, levelOf, UNLOCKS, xpForLevel } from '../src/sim/progress.js';
import { t, setLang } from '../src/i18n.js';

const LEVELS = Array.from({ length: 12 }, (_, i) => 12 + i);
const flat = { heightAt: () => 0, isWater: () => false };
const atLevel = (n, mode = 'manage') => {
  const p = createProfile('A', mode);
  p.money = 5000;
  p.xp = xpForLevel(n);
  return p;
};

describe('🌸 décorations des niveaux 12 à 23', () => {
  it('chaque niveau de 12 à 23 débloque une seule chose : une décoration du catalogue', () => {
    for (const n of LEVELS) {
      const keys = Object.keys(UNLOCKS).filter((k) => UNLOCKS[k] === n);
      expect(keys, `niveau ${n}`).toHaveLength(1);
      expect(STRUCTURES[keys[0]]?.cat, keys[0]).toBe('decor');
    }
    expect(LEVEL_DECOR.map((k) => UNLOCKS[k])).toEqual(LEVELS);
    // (les déblocages d'avant n'ont pas bougé)
    expect(Math.max(...Object.values(UNLOCKS).filter((n) => n < 12))).toBe(11);
  });

  it('chaque nouveauté de la progression existe (équipement, aide ou construction)', async () => {
    const { EQUIPMENT, HELPERS } = await import('../src/sim/farm.js');
    for (const k of Object.keys(UNLOCKS)) expect(!!(STRUCTURES[k] || EQUIPMENT[k] || HELPERS[k]), k).toBe(true);
  });

  it('chaque décoration a son nom et sa description, en français et en anglais, un prix et un genre', () => {
    vi.stubGlobal('document', { documentElement: {} }); // (setLang note la langue de la page)
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      for (const k of LEVEL_DECOR) {
        for (const key of [`con_n_${k}`, `con_d_${k}`]) expect(t(key), `${lang} ${key}`).not.toBe(key);
      }
    }
    setLang('fr');
    vi.unstubAllGlobals();
    for (const k of LEVEL_DECOR) {
      expect(STRUCTURES[k].price, k).toBeGreaterThan(0);
      expect(['f', 'm', 'mp', 'fp']).toContain(STRUCTURES[k].g);
    }
  });

  it('les noms au pluriel s\'accordent : « Pots de fleurs construits », « Bottes de paille construites »', () => {
    vi.stubGlobal('document', { documentElement: {} });
    setLang('fr');
    const said = (key, type) => t(key, { name: t(`con_n_${type}`), g: STRUCTURES[type].g });
    expect(said('con_built', 'flowerPots')).toBe('🎉 Pots de fleurs construits !');
    expect(said('con_built', 'strawBales')).toBe('🎉 Bottes de paille construites !');
    expect(said('con_moved', 'flowerPots')).toBe('↔️ Pots de fleurs déplacés.');
    expect(said('con_demolished', 'strawBales')).toBe('🗑️ Bottes de paille démolies.');
    // (le singulier ne bouge pas)
    expect(said('con_built', 'lantern')).toBe('🎉 Lanterne construite !');
    expect(said('con_built', 'windmill')).toBe('🎉 Petit moulin construit !');
    // (chaque accord au pluriel a ses trois phrases)
    for (const k of LEVEL_DECOR.filter((type) => STRUCTURES[type].g.endsWith('p'))) {
      for (const key of ['con_built', 'con_moved', 'con_demolished']) {
        expect(t(key, { name: 'X', g: STRUCTURES[k].g }), `${k} ${key}`).not.toBe(t(key, { name: 'X' }));
      }
    }
    setLang('en');
    expect(said('con_built', 'flowerPots')).toBe('🎉 Flower pots built!');
    expect(said('con_demolished', 'strawBales')).toBe('🗑️ Straw bales demolished.');
    setLang('fr');
    vi.unstubAllGlobals();
  });

  it('on gagne les deux décorations des niveaux 12 et 13 en passant du 11 au 13', () => {
    const p = atLevel(11);
    p.xp = xpForLevel(12) - 1;
    const up = addXp(p, 'care', 100);
    expect(up.level).toBe(13);
    expect(up.unlocked).toEqual(['flowerPots', 'flowerBarrel']);
  });

  it('une vieille partie déjà au niveau 17 les a tout de suite, jusqu\'à la girouette', () => {
    // (une sauvegarde d'avant : ni ces décorations, ni rien de nouveau ; seulement son expérience)
    const old = atLevel(17);
    delete old.structures;
    const p = migrate(JSON.parse(JSON.stringify(old)));
    expect(levelOf(p.xp)).toBe(17);
    for (const k of LEVEL_DECOR) {
      expect(structureShown(p, k), k).toBe(true);
      expect(canBuild(p, k).ok, k).toBe(UNLOCKS[k] <= 17);
    }
    expect(canBuild(p, 'birdBath')).toMatchObject({ ok: false, reason: 'locked', level: 18 });
    const r = build(p, 'weatherVane', p.home, 40, 0, 0);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(5000 - STRUCTURES.weatherVane.price);
  });

  it('elles se posent comme les autres : pas sur la cour, pas les unes sur les autres', () => {
    for (const k of LEVEL_DECOR) {
      expect(validatePlacement(k, 40, 0, 0, flat).ok, k).toBe(true);
      expect(validatePlacement(k, 0, -5, 0, flat).reason, k).toBe('core');
      expect(validatePlacement(k, 95, 0, 0, flat).reason, k).toBe('bounds');
      const structures = [{ id: 'a', type: k, x: 40, z: 0, rot: 0 }];
      expect(validatePlacement(k, 40, 0, 1, { ...flat, structures }).reason, k).toBe('overlap');
      // (une décoration n'a pas d'entrée à garder libre : on peut en poser une juste à côté)
      const f = footprint(k, 40, 0, 0);
      expect(validatePlacement('flowerBed', 40 + f.hw + 1, 0, 0, { ...flat, structures }).ok, k).toBe(true);
    }
  });

  it('l\'arche n\'arrête que ses poteaux (on passe dessous), tournée ou non', () => {
    const s = { type: 'flowerArch', x: 10, z: 20, rot: 0 };
    const posts = decorSolids(s);
    expect(posts).toHaveLength(2);
    expect(posts.some((r) => Math.abs(10 - r.x) < r.hw && Math.abs(20 - r.z) < r.hd)).toBe(false);
    const turned = decorSolids({ ...s, rot: 1 });
    expect(turned.map((r) => Math.round(r.x))).toEqual([10, 10]);
    expect(turned.every((r) => r.hw > 0 && r.hd > 0)).toBe(true);
    // (chaque obstacle reste dans l'emprise)
    for (const k of LEVEL_DECOR) {
      for (const rot of [0, 1, 2, 3]) {
        const f = footprint(k, 0, 0, rot);
        for (const r of decorSolids({ type: k, x: 0, z: 0, rot }) ?? []) {
          expect(Math.abs(r.x) + r.hw, k).toBeLessThanOrEqual(f.hw + 1e-9);
          expect(Math.abs(r.z) + r.hd, k).toBeLessThanOrEqual(f.hd + 1e-9);
        }
      }
    }
    expect(decorSolids({ type: 'lantern', x: 0, z: 0, rot: 0 })).toBeNull();
  });
});

describe('🐦 la vie des décorations', () => {
  it('un oiseau arrive, reste posé, repart, puis reste au loin', () => {
    const cycle = { period: 10, stay: 4, travel: 1 };
    expect(visitLift(0, cycle)).toBeCloseTo(1);
    expect(visitLift(0.5, cycle)).toBeCloseTo(0.5);
    expect(visitLift(3, cycle)).toBe(0);
    expect(visitLift(5.5, cycle)).toBeCloseTo(0.5);
    expect(visitLift(8, cycle)).toBe(1);
    expect(visitLift(13, cycle)).toBe(visitLift(3, cycle));
    for (let t = -20; t < 20; t += 0.37) {
      const v = visitLift(t, cycle);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('au bain, les oiseaux se relaient le jour, et ne viennent ni la nuit ni sous la pluie', () => {
    let seen = 0;
    for (let t = 0; t < 60; t += 0.5) {
      const here = Array.from({ length: BATH_BIRDS }, (_, k) => bathBird(t, k).lift === 0).filter(Boolean).length;
      seen = Math.max(seen, here);
    }
    expect(seen).toBeGreaterThan(0);
    for (const k of [0, 1, 2]) {
      expect(bathBird(12, k, { night: 0.9 }).lift).toBe(1);
      expect(bathBird(12, k, { rain: true }).lift).toBe(1);
      expect(bathBird(12, k, { calm: true })).toEqual({ lift: 0, peck: 0 }); // (moins d'animations : posés, tranquilles)
    }
  });

  it('les pigeons font des tours puis se reposent ; la nuit ils dorment', () => {
    const lifts = Array.from({ length: 120 }, (_, i) => doveFlight(i * 0.5, 0).lift);
    expect(Math.max(...lifts)).toBe(1);
    expect(Math.min(...lifts)).toBe(0);
    expect(doveFlight(30, 1, { night: 1 }).lift).toBe(0);
    expect(doveFlight(30, 1, { calm: true }).lift).toBe(0);
  });

  it('la girouette suit le vent, les ailes tournent plus vite quand il souffle, la balançoire reste douce', () => {
    expect(bladeSpeed(2.2)).toBeGreaterThan(bladeSpeed(0.3));
    expect(bladeSpeed(2.2, true)).toBeLessThan(bladeSpeed(0.3));
    const still = [0, 5, 10].map((t) => vaneHeading(t, 1, true));
    expect(new Set(still.map((v) => v.toFixed(3))).size).toBe(3); // (le vent tourne lentement, même au calme)
    for (let t = 0; t < 30; t += 0.3) {
      expect(Math.abs(vaneHeading(t, 2.2))).toBeLessThan(2);
      expect(Math.abs(swingAngle(t, 2.2))).toBeLessThan(0.35);
      expect(Math.abs(swingAngle(t, 2.2, true))).toBeLessThanOrEqual(0.04);
    }
  });

  it('la neige compte comme la pluie (papillons cachés, pas d\'oiseaux au bain), même au printemps', () => {
    for (const w of ['rain', 'storm', 'snow']) expect(isWet(w), w).toBe(true);
    for (const w of ['clear', 'cloudy', 'fog', undefined]) expect(isWet(w), w).toBe(false);
    expect(butterfliesOut({ rain: isWet('snow'), season: 'spring' })).toBe(false);
    expect(bathBird(12, 0, { rain: isWet('snow') }).lift).toBe(1);
  });

  it('un oiseau rejoint son cycle en volant : la nuit qui tombe ne le fait pas disparaître d\'un coup', () => {
    expect(follow(undefined, 1, 0.05, 1)).toBe(1); // (au premier appel : tout de suite à sa place)
    expect(follow(0, 1, 0.25, 1)).toBeCloseTo(0.25);
    expect(follow(1, 0, 0.25, 2)).toBeCloseTo(0.5);
    expect(follow(0.9, 1, 1, 1)).toBe(1); // (sans dépasser)
    expect(follow(0.4, 0.4, 1, 1)).toBe(0.4);
    expect(follow(0.3, 1, 0, 1)).toBe(0.3); // (en pause : rien ne bouge)
  });

  it('la lanterne s\'allume la nuit ; les papillons sortent les jours secs, pas l\'hiver', () => {
    expect(lanternGlow(0)).toBe(0);
    expect(lanternGlow(1)).toBeGreaterThan(1);
    expect(butterfliesOut({ night: 0 })).toBe(true);
    expect(butterfliesOut({ night: 0.9 })).toBe(false);
    expect(butterfliesOut({ rain: true })).toBe(false);
    expect(butterfliesOut({ season: 'winter' })).toBe(false);
    const p = butterfly(3, 1);
    for (const v of [p.x, p.y, p.z]) expect(Math.abs(v)).toBeLessThan(1.3);
  });
});
