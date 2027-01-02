import { describe, it, expect, beforeAll } from 'vitest';
import { FARM_TRICKS, farmTrick, trickDuration, voiceDue, TRICK_DURATION, VOICE_AT } from '../src/sim/farmTricks.js';
import { SPECIES } from '../src/sim/species.js';
import { createAnimal, trainTrick, BOND_FOR_TRICKS } from '../src/sim/animal.js';
import { showResult, knownTricks, MAX_ACTS, trickPoints } from '../src/sim/activities.js';
import { salePrice } from '../src/sim/sale.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';

const FARM = ['sheep', 'goat', 'cow'];
const make = (species) => {
  const a = createAnimal({ species, sex: 'f', ageDays: 3 * DAYS_PER_YEAR, rng: () => 0.5 });
  a.bond = Math.max(a.bond ?? 0, BOND_FOR_TRICKS ?? 0);
  a.needs.energy = 100;
  return a;
};

let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
});

describe('tours du mouton, de la chèvre et de la vache', () => {
  it('leurs nouveaux tours : couché et parler pour tous ; révérence (chèvre, vache), coup de tête (chèvre), saut (mouton)', () => {
    expect(SPECIES.sheep.tricks).toEqual(['come', 'jump', 'down', 'talk']);
    expect(SPECIES.goat.tricks).toEqual(['come', 'jump', 'bow', 'down', 'talk', 'butt']);
    expect(SPECIES.cow.tricks).toEqual(['come', 'bow', 'down', 'talk']);
  });

  it('chaque tour de leur liste a sa façon d\'être joué (pas de repli sur le saut)', () => {
    for (const sp of FARM) {
      for (const trick of SPECIES[sp].tricks) {
        const ft = FARM_TRICKS[sp][trick];
        expect(ft, `${sp}/${trick}`).toBeTruthy();
        expect(farmTrick(sp, trick)).toBe(ft);
        expect(['come', 'jump', 'down', 'bow', 'butt', null]).toContain(ft.pose);
        if (ft.pose === 'jump') expect(ft.hop).toBeGreaterThan(0);
      }
      // (rien dans la table que l'espèce ne puisse apprendre)
      for (const trick of Object.keys(FARM_TRICKS[sp])) expect(SPECIES[sp].tricks).toContain(trick);
    }
  });

  it('les clips : se coucher (lie_down), bêler ou meugler, coup de tête, révérence tête baissée', () => {
    expect(farmTrick('sheep', 'down')).toMatchObject({ pose: 'down', clip: 'lie_down' });
    expect(farmTrick('goat', 'down').clip).toBe('lie_down');
    expect(farmTrick('cow', 'down').clip).toBe('lie_down');
    expect(farmTrick('sheep', 'talk')).toMatchObject({ clip: 'bleat', voice: true, pose: null });
    expect(farmTrick('goat', 'talk')).toMatchObject({ clip: 'bleat', voice: true });
    expect(farmTrick('cow', 'talk')).toMatchObject({ clip: 'moo', voice: true });
    expect(farmTrick('goat', 'butt')).toMatchObject({ pose: 'butt', clip: 'headbutt' });
    expect(farmTrick('goat', 'bow').pose).toBe('bow');
    expect(farmTrick('cow', 'bow').pose).toBe('bow');
    expect(farmTrick('sheep', 'jump').pose).toBe('jump');
  });

  it('les autres espèces ne passent pas par cette table ; un tour inconnu : le saut, « viens » pour la vache', () => {
    expect(farmTrick('dog', 'sit')).toBeNull();
    expect(farmTrick('horse', 'bow')).toBeNull();
    expect(farmTrick(undefined, 'come')).toBeNull();
    expect(farmTrick('sheep', 'fetch').pose).toBe('jump');
    expect(farmTrick('cow', 'fetch').pose).toBe('come');
  });

  it('durée du tour : 2,6 s, plus quand le clip est plus long (se coucher puis rester couché, meugler)', () => {
    expect(trickDuration('dog', 'sit')).toBe(TRICK_DURATION);
    expect(trickDuration('sheep', 'jump')).toBe(TRICK_DURATION);
    // (se coucher : 2,2 s mouton, 2,4 s chèvre, 3,5 s vache — plus au moins une demi-seconde couché)
    expect(trickDuration('sheep', 'down')).toBeGreaterThanOrEqual(2.2 + 0.5);
    expect(trickDuration('goat', 'down')).toBeGreaterThanOrEqual(2.4 + 0.5);
    expect(trickDuration('cow', 'down')).toBeGreaterThanOrEqual(3.5 + 0.5);
    expect(trickDuration('cow', 'talk')).toBeGreaterThanOrEqual(2.5 + TRICK_DURATION * VOICE_AT);
    for (const sp of FARM) for (const tr of SPECIES[sp].tricks) expect(trickDuration(sp, tr)).toBeLessThan(6);
  });

  it('il parle une seule fois par tour, et de nouveau au tour suivant', () => {
    let prev;
    let n = 0;
    const run = () => {
      for (let f = 0; f <= 156; f++) {
        const k = f / 156;
        if (voiceDue(prev, k)) n++;
        prev = k;
      }
    };
    run();
    expect(n).toBe(1);
    run(); // (deuxième tour : k repart de 0)
    expect(n).toBe(2);
    expect(voiceDue(undefined, VOICE_AT)).toBe(true);
    expect(voiceDue(0.5, 0.6)).toBe(false);
  });

  it('textes en français et en anglais pour chaque tour de chaque espèce', () => {
    const { t, setLang } = i18n;
    const all = new Set(Object.values(SPECIES).flatMap((s) => s.tricks ?? []));
    expect(all.has('talk') && all.has('butt')).toBe(true);
    for (const trick of all) {
      setLang('fr');
      const fr = t(`trick_${trick}`);
      setLang('en');
      const en = t(`trick_${trick}`);
      expect(fr, trick).not.toBe(`trick_${trick}`);
      expect(en, trick).not.toBe(`trick_${trick}`);
      expect(en, trick).not.toBe(fr); // (l'anglais existe : pas le français en repli)
    }
    setLang('fr');
    expect(t('trick_talk')).toBe('Parler');
    expect(t('trick_butt')).toBe('Coup de tête');
  });
});

describe('apprendre et montrer ces tours', () => {
  it('trainTrick accepte les nouveaux tours (et refuse ceux d\'une autre espèce)', () => {
    for (const sp of FARM) {
      for (const trick of SPECIES[sp].tricks) {
        const a = make(sp);
        const r = trainTrick(a, trick, () => 0);
        expect(r.ok, `${sp}/${trick}`).toBe(true);
        expect(r.success).toBe(true);
        expect(a.tricks[trick]).toBeGreaterThan(0);
      }
    }
    expect(trainTrick(make('sheep'), 'butt', () => 0)).toMatchObject({ ok: false, reason: 'unknown' });
    expect(trainTrick(make('cow'), 'jump', () => 0)).toMatchObject({ ok: false, reason: 'unknown' });
  });

  it('au spectacle : les points restent plafonnés à MAX_ACTS tours, même avec six tours appris', () => {
    const goat = make('goat');
    for (const trick of SPECIES.goat.tricks) goat.tricks[trick] = 100;
    const known = knownTricks(goat);
    expect(known).toHaveLength(6);
    // (comme le programme du concours : au plus MAX_ACTS tours)
    const acts = known.slice(0, MAX_ACTS).map((trick) => ({ animalId: goat.id, trick, points: trickPoints(1) }));
    expect(acts).toHaveLength(MAX_ACTS);
    const r = showResult(acts);
    expect(r.points).toBeLessThanOrEqual(r.max);
    expect(r.stars).toBeLessThanOrEqual(5);
    expect(r.applause).toBeLessThanOrEqual(1);
  });

  it('la vente compte les tours appris (plafonnée)', () => {
    for (const sp of FARM) {
      const plain = make(sp);
      const one = make(sp);
      const all = make(sp);
      one.tricks = { [SPECIES[sp].tricks[1]]: 100 };
      for (const trick of SPECIES[sp].tricks) all.tricks[trick] = 100;
      expect(salePrice(one), sp).toBeGreaterThan(salePrice(plain));
      expect(salePrice(all), sp).toBeGreaterThan(salePrice(one));
    }
  });
});
