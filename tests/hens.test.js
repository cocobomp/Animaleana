import { describe, it, expect } from 'vitest';
import { createProfile, migrate } from '../src/sim/profile.js';
import {
  defaultHens, normalizeHens, buyHen, layers, wellBeing, layChance, henMood, tickHens, giveGrain, fillWater,
  cleanLitter, collectEggs, boxesInStock, sellBoxes, clientOrder, fillOrder, nestRoom, eggDrop, eggScore,
  eggOf, eggTotal, noEggs, takeEggs, splitByFlock, rainbowBox, rainbowMissing, sellRainbowBox, stockColors,
  HEN_KINDS, HEN_KIND_IDS, EGG_COLORS, EGG_COLOR_IDS, COOP_CAPACITY, EGG_BOX, MARKET_BOX_PRICE, RAINBOW_BOX_PRICE,
  GRAIN_PRICE, LAY_HOUR,
} from '../src/sim/hens.js';
import { HEN_FR, HEN_EN } from '../src/ui/henTexts.js';

const HOUR = 60;
const DAY = 24 * HOUR;
const always = () => 0;
const never = () => 0.999;

/** Une partie en mode gestion avec un poulailler et des poules. */
function farm(kinds = ['rousse', 'blanche']) {
  const p = createProfile('A', 'manage');
  p.money = 1000;
  for (const k of kinds) buyHen(p, p.hens, k, { hasCoop: true, rand: always });
  return p;
}

describe('poules : achat', () => {
  it('une nouvelle partie a un poulailler vide, plein de grain, d\'eau et de litière propre', () => {
    const st = createProfile('A').hens;
    expect(st.flock).toEqual([]);
    expect(st.grain).toBe(100);
    expect(st.water).toBe(100);
    expect(st.litter).toBe(100);
    expect(st.nest).toBe(0);
    expect(st.stock).toBe(0);
  });

  it('on achète une poule seulement avec un poulailler et assez d\'argent', () => {
    const p = createProfile('A', 'manage');
    p.money = 100;
    expect(buyHen(p, p.hens, 'rousse', { hasCoop: false }).reason).toBe('noCoop');
    const r = buyHen(p, p.hens, 'rousse', { hasCoop: true, rand: always });
    expect(r.ok).toBe(true);
    expect(r.hen.kind).toBe('rousse');
    expect(typeof r.hen.name).toBe('string');
    expect(p.money).toBe(100 - HEN_KINDS.rousse.price);
    p.money = 0;
    expect(buyHen(p, p.hens, 'blanche', { hasCoop: true }).reason).toBe('money');
    expect(buyHen(p, p.hens, 'dragon', { hasCoop: true }).reason).toBe('unknown');
  });

  it('un seul coq, et pas plus de poules que de places au poulailler', () => {
    const p = farm(['coq']);
    expect(buyHen(p, p.hens, 'coq', { hasCoop: true }).reason).toBe('oneRooster');
    while (p.hens.flock.length < COOP_CAPACITY) buyHen(p, p.hens, 'rousse', { hasCoop: true });
    expect(buyHen(p, p.hens, 'blanche', { hasCoop: true }).reason).toBe('full');
  });

  it('deux poules n\'ont pas le même prénom', () => {
    const p = farm(['rousse', 'rousse', 'rousse', 'blanche', 'blanche']);
    const names = p.hens.flock.map((h) => h.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('le coq ne pond pas', () => {
    const p = farm(['rousse', 'coq']);
    expect(layers(p.hens).map((h) => h.kind)).toEqual(['rousse']);
  });
});

describe('poules : bien-être et ponte', () => {
  it('le bien-être est la moyenne du grain, de l\'eau et de la litière, un peu plus avec le coq', () => {
    const st = { ...defaultHens(), grain: 90, water: 60, litter: 30 };
    expect(wellBeing(st)).toBe(60);
    st.flock = [{ id: 'c', kind: 'coq', name: 'Gaston' }];
    expect(wellBeing(st)).toBeGreaterThan(60);
  });

  it('plus elles sont bien, plus elles pondent ; rien quand tout manque', () => {
    expect(layChance(100)).toBeGreaterThan(layChance(55));
    expect(layChance(55)).toBeGreaterThan(layChance(25));
    expect(layChance(5)).toBe(0);
    expect(henMood(95)).toBe('happy');
    expect(henMood(50)).toBe('ok');
    expect(henMood(10)).toBe('sad');
  });

  it('le grain, l\'eau et la litière baissent avec les heures', () => {
    const p = farm();
    tickHens(p.hens, 8 * HOUR, always);
    tickHens(p.hens, 14 * HOUR, always);
    expect(p.hens.grain).toBeLessThan(100);
    expect(p.hens.water).toBeLessThan(100);
    expect(p.hens.litter).toBeLessThan(100);
    expect(p.hens.water).toBeLessThan(p.hens.litter); // (l'eau part plus vite que la litière ne se salit)
  });

  it('chaque poule pond un œuf le matin quand tout va bien', () => {
    const p = farm(['rousse', 'blanche', 'coq']);
    tickHens(p.hens, 8 * HOUR, always); // (jour 1, 8 h : première visite)
    const laid = tickHens(p.hens, DAY + 8 * HOUR, always); // (jour 2, 8 h : le matin est passé)
    expect(laid).toBe(2);
    expect(p.hens.nest).toBe(2);
  });

  it('pas d\'œuf avant le matin suivant', () => {
    const p = farm();
    tickHens(p.hens, 8 * HOUR, always);
    expect(tickHens(p.hens, 20 * HOUR, always)).toBe(0);
    expect(tickHens(p.hens, DAY + LAY_HOUR * HOUR - 1, always)).toBe(0);
    expect(tickHens(p.hens, DAY + LAY_HOUR * HOUR + 1, always)).toBe(2);
  });

  it('des poules mal soignées pondent moins', () => {
    const run = (care) => {
      const p = farm(['rousse', 'rousse', 'rousse', 'rousse']);
      tickHens(p.hens, 8 * HOUR, () => 0.5);
      let eggs = 0;
      for (let d = 1; d <= 6; d++) {
        if (care) {
          giveGrain(p, p.hens);
          fillWater(p.hens);
          cleanLitter(p.hens);
        }
        eggs += tickHens(p.hens, d * DAY + 8 * HOUR, () => 0.5);
        collectEggs(p.hens, { placed: p.hens.nest });
      }
      return eggs;
    };
    expect(run(true)).toBeGreaterThan(run(false));
  });

  it('un long saut de temps ne pond pas plus que pour une semaine', () => {
    const p = farm();
    tickHens(p.hens, 8 * HOUR, always);
    tickHens(p.hens, 100 * DAY, always);
    expect(p.hens.nest).toBeLessThanOrEqual(nestRoom(p.hens) + p.hens.nest);
    expect(p.hens.nest).toBeLessThanOrEqual(14);
  });

  it('les nids débordent : elles attendent qu\'on ramasse', () => {
    const p = farm();
    tickHens(p.hens, 8 * HOUR, always);
    for (let d = 1; d <= 6; d++) {
      giveGrain(p, p.hens);
      fillWater(p.hens);
      cleanLitter(p.hens);
      tickHens(p.hens, d * DAY + 8 * HOUR, always);
    }
    expect(nestRoom(p.hens)).toBe(0);
    expect(p.hens.nest).toBe(2 * 3);
  });

  it('sans poule, rien ne baisse et rien ne pond', () => {
    const p = createProfile('A', 'manage');
    tickHens(p.hens, 8 * HOUR, always);
    expect(tickHens(p.hens, 3 * DAY, always)).toBe(0);
    expect(p.hens.grain).toBe(100);
  });
});

describe('poules : soins', () => {
  it('le grain coûte un sac (gratuit en bac à sable), l\'eau et la litière sont gratuites', () => {
    const p = farm();
    p.hens.grain = 20;
    const before = p.money;
    expect(giveGrain(p, p.hens).ok).toBe(true);
    expect(p.hens.grain).toBe(100);
    expect(p.money).toBe(before - GRAIN_PRICE);
    expect(giveGrain(p, p.hens).reason).toBe('full');
    p.hens.water = 10;
    expect(fillWater(p.hens).ok).toBe(true);
    expect(p.hens.water).toBe(100);
    p.hens.litter = 10;
    expect(cleanLitter(p.hens).ok).toBe(true);
    expect(p.hens.litter).toBe(100);
    const s = createProfile('B', 'sandbox');
    s.hens.grain = 10;
    expect(giveGrain(s, s.hens).ok).toBe(true);
  });

  it('pas de grain sans argent', () => {
    const p = farm();
    p.hens.grain = 10;
    p.money = 0;
    expect(giveGrain(p, p.hens).reason).toBe('money');
  });
});

describe('œufs : ramasser et vendre', () => {
  it('les œufs posés vont dans le stock, les œufs cassés sont perdus', () => {
    const st = { ...defaultHens(), nest: 5 };
    collectEggs(st, { placed: 3, broken: 1 });
    expect(st.nest).toBe(1);
    expect(st.stock).toBe(3);
    expect(st.broken).toBe(1);
    collectEggs(st, { placed: 9 });
    expect(st.nest).toBe(0);
    expect(st.stock).toBe(4);
  });

  it('on vend par boîte de 6, au prix du marché', () => {
    const p = farm();
    p.hens.stock = 14;
    expect(boxesInStock(p.hens)).toBe(2);
    const before = p.money;
    const r = sellBoxes(p, p.hens, 2);
    expect(r).toEqual({ ok: true, boxes: 2, earned: 2 * MARKET_BOX_PRICE });
    expect(p.hens.stock).toBe(14 - 2 * EGG_BOX);
    expect(p.money).toBe(before + 2 * MARKET_BOX_PRICE);
    expect(sellBoxes(p, p.hens, 1).reason).toBe('notEnough');
  });

  it('le client du jour paie mieux, une fois par jour', () => {
    const p = farm();
    const o = clientOrder(p.hens, 3);
    expect(o.boxes).toBeGreaterThanOrEqual(1);
    expect(o.price).toBeGreaterThan(MARKET_BOX_PRICE);
    expect(clientOrder(p.hens, 3)).toEqual(o); // (le même toute la journée)
    p.hens.stock = o.boxes * EGG_BOX - 1;
    expect(fillOrder(p, p.hens, 3).reason).toBe('notEnough');
    p.hens.stock = o.boxes * EGG_BOX;
    const before = p.money;
    expect(fillOrder(p, p.hens, 3).ok).toBe(true);
    expect(p.money).toBe(before + o.boxes * o.price);
    expect(clientOrder(p.hens, 3).done).toBe(true);
    expect(fillOrder(p, p.hens, 3).reason).toBe('done');
    expect(clientOrder(p.hens, 4).done).toBe(false);
  });
});

describe('œufs : le mini-jeu', () => {
  it('un œuf posé doucement dans le panier y reste ; trop fort, il se casse ; à côté, il retourne au nid', () => {
    expect(eggDrop({ speed: 40, overBasket: true })).toBe('placed');
    expect(eggDrop({ speed: 900, overBasket: true })).toBe('broken');
    expect(eggDrop({ speed: 900, overBasket: false })).toBe('back');
  });

  it('la note : tous posés, trois étoiles ; des œufs cassés font baisser la note', () => {
    expect(eggScore({ placed: 4, broken: 0, total: 4 })).toBe(1);
    expect(eggScore({ placed: 3, broken: 1, total: 4 })).toBeLessThan(1);
    expect(eggScore({ placed: 0, broken: 4, total: 4 })).toBeGreaterThanOrEqual(0.4);
    expect(eggScore({ placed: 0, broken: 0, total: 0 })).toBe(1);
  });
});

describe('poules : sauvegarde', () => {
  it('une ancienne partie sans poulailler reçoit un poulailler vide', () => {
    const old = createProfile('Vieux');
    delete old.hens;
    const m = migrate(old);
    expect(m.hens).toEqual(defaultHens());
  });

  it('une partie abîmée est réparée sans perdre les poules ni les œufs', () => {
    const st = normalizeHens({ flock: [{ id: 'a', kind: 'rousse', name: 'Plume' }, { kind: 'licorne' }, null], grain: 'x', water: 250, stock: 7, nest: -3 });
    expect(st.flock).toEqual([{ id: 'a', kind: 'rousse', name: 'Plume' }]);
    expect(st.grain).toBe(100);
    expect(st.water).toBe(100);
    expect(st.stock).toBe(7);
    expect(st.nest).toBe(0);
    expect(normalizeHens(null)).toEqual(defaultHens());
  });
});

describe('poules : les races et leurs œufs de couleur', () => {
  /** Les œufs au nid et au stock sont toujours comptés aussi par couleur, et les totaux sont d'accord. */
  const consistent = (st) => {
    expect(eggTotal(st.nestBy)).toBe(st.nest);
    expect(eggTotal(st.stockBy)).toBe(st.stock);
    for (const c of EGG_COLOR_IDS) {
      expect(st.nestBy[c]).toBeGreaterThanOrEqual(0);
      expect(st.stockBy[c]).toBeGreaterThanOrEqual(0);
    }
  };
  /** Un stock de ces couleurs ({ couleur: n }). */
  const stocked = (st, by) => {
    st.stockBy = { ...noEggs(), ...by };
    st.stock = eggTotal(st.stockBy);
  };

  it('on achète chaque race ; chaque poule pond sa couleur, le coq aucune', () => {
    for (const kind of HEN_KIND_IDS) {
      const p = farm([kind]);
      expect(p.hens.flock.map((h) => h.kind)).toEqual([kind]);
      expect(p.money).toBe(1000 - HEN_KINDS[kind].price);
      const def = HEN_KINDS[kind];
      if (def.rooster) continue;
      expect(def.layer).toBe(true);
      expect(EGG_COLORS[def.egg]).toBeTypeOf('number');
    }
    expect(['noire', 'bleue', 'doree'].map(eggOf)).toEqual(['chocolat', 'bleu', 'creme']);
    expect(['rousse', 'blanche'].map(eggOf)).toEqual(['brun', 'blanc']);
    // (les cinq couleurs sont pondues par au moins une race)
    expect(new Set(HEN_KIND_IDS.map((k) => HEN_KINDS[k].egg).filter(Boolean))).toEqual(new Set(EGG_COLOR_IDS));
  });

  it('les cinq couleurs d\'œufs se distinguent à l\'œil (le crème ne passe pas pour du blanc)', () => {
    const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    for (const a of EGG_COLOR_IDS) {
      for (const b of EGG_COLOR_IDS) {
        if (a >= b) continue;
        const d = Math.hypot(...rgb(EGG_COLORS[a]).map((v, i) => v - rgb(EGG_COLORS[b])[i]));
        expect(d, `${a} / ${b}`).toBeGreaterThan(60);
      }
    }
  });

  it('chaque race a son nom, et chaque couleur ses mots, en français et en anglais', () => {
    for (const kind of HEN_KIND_IDS) {
      expect(HEN_FR[`hen_kind_${kind}`]).toBeTruthy();
      expect(HEN_EN[`hen_kind_${kind}`]).toBeTruthy();
    }
    for (const c of EGG_COLOR_IDS) {
      expect(HEN_FR[`hen_egg_${c}`]).toBeTruthy();
      expect(HEN_EN[`hen_egg_${c}`]).toBeTruthy();
    }
    expect(Object.keys(HEN_FR).sort()).toEqual(Object.keys(HEN_EN).sort());
  });

  it('les œufs pondus ont la couleur des poules du poulailler', () => {
    const p = farm(['bleue', 'noire', 'bleue', 'coq']);
    tickHens(p.hens, 0);
    tickHens(p.hens, LAY_HOUR * HOUR + 1, always);
    expect(p.hens.nest).toBe(3);
    expect(p.hens.nestBy).toEqual({ ...noEggs(), bleu: 2, chocolat: 1 });
    consistent(p.hens);
  });

  it('les œufs ramassés gardent leurs couleurs (celles du mini-jeu), les cassés sont perdus', () => {
    const p = farm(['doree', 'blanche']);
    tickHens(p.hens, 0);
    tickHens(p.hens, LAY_HOUR * HOUR + 1 + DAY, always); // (deux matins : 2 crème, 2 blancs)
    expect(p.hens.nestBy).toEqual({ ...noEggs(), creme: 2, blanc: 2 });
    const r = collectEggs(p.hens, { placed: 2, broken: 1, placedBy: { creme: 2 }, brokenBy: { blanc: 1 } });
    expect(r.colors).toEqual({ ...noEggs(), creme: 2 });
    expect(p.hens.stockBy).toEqual({ ...noEggs(), creme: 2 });
    expect(p.hens.nestBy).toEqual({ ...noEggs(), blanc: 1 });
    consistent(p.hens);
    // (sans les couleurs, on prend dans le nid ; une couleur qui n'y est pas ne compte pas)
    collectEggs(p.hens, { placed: 1, placedBy: { bleu: 1 } });
    expect(p.hens.stockBy).toEqual({ ...noEggs(), creme: 2, blanc: 1 });
    consistent(p.hens);
  });

  it('prendre des œufs : d\'abord ceux qu\'on demande, puis les plus nombreux ; jamais plus qu\'il n\'y en a', () => {
    const by = { ...noEggs(), brun: 5, bleu: 1, creme: 2 };
    expect(takeEggs(by, 3, { bleu: 1 })).toEqual({ ...noEggs(), bleu: 1, brun: 2 });
    expect(by).toEqual({ ...noEggs(), brun: 3, creme: 2 });
    expect(eggTotal(takeEggs(by, 99))).toBe(5);
    expect(eggTotal(by)).toBe(0);
    // (par paliers, comme un par un : toujours dans la couleur la plus nombreuse, la première à égalité)
    const oneByOne = (from, n) => {
      const b2 = { ...from };
      for (let k = 0; k < n; k++) {
        const c = [...EGG_COLOR_IDS].sort((x, y) => b2[y] - b2[x])[0];
        b2[c]--;
      }
      return b2;
    };
    const r = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rand = r(7);
    for (let i = 0; i < 200; i++) {
      const from = Object.fromEntries(EGG_COLOR_IDS.map((c) => [c, Math.floor(rand() * 9)]));
      const n = Math.floor(rand() * (eggTotal(from) + 1));
      const b2 = { ...from };
      takeEggs(b2, n);
      expect(b2).toEqual(oneByOne(from, n));
    }
    // (une sauvegarde abîmée : des milliards d'œufs, sans y passer la nuit)
    const huge = { ...noEggs(), bleu: 1e12, brun: 3 };
    expect(takeEggs(huge, 1e12 - 1)).toEqual({ ...noEggs(), bleu: 1e12 - 2, brun: 1 });
    const fixed = normalizeHens({ stock: 2, stockBy: { bleu: 1e15, creme: 1e15 } });
    expect(fixed.stockBy).toEqual({ ...noEggs(), bleu: 1, creme: 1 });
  });

  it('une ancienne partie : ses œufs prennent les couleurs de ses poules, le total ne change pas', () => {
    const flock = [{ id: 'a', kind: 'rousse', name: 'Plume' }, { id: 'b', kind: 'blanche', name: 'Perle' }, { id: 'c', kind: 'coq', name: 'Gaston' }];
    const st = normalizeHens({ flock, stock: 7, nest: 3 });
    expect(st.stock).toBe(7);
    expect(st.nest).toBe(3);
    expect(st.stockBy).toEqual({ ...noEggs(), brun: 4, blanc: 3 });
    expect(st.nestBy).toEqual({ ...noEggs(), brun: 2, blanc: 1 });
    consistent(st);
    // (sans poule qui pond, les œufs sont bruns ; des couleurs abîmées sont remises d'accord avec le total)
    expect(splitByFlock(2, [])).toEqual({ ...noEggs(), brun: 2 });
    expect(splitByFlock(1e12, flock)).toEqual({ ...noEggs(), brun: 5e11, blanc: 5e11 });
    const bad = normalizeHens({ flock, stock: 4, stockBy: { bleu: 9, licorne: 3, blanc: -2 }, nest: 2, nestBy: { creme: 'x' } });
    consistent(bad);
    expect(bad.stockBy.bleu).toBe(4);
    expect(bad.stock).toBe(4);
    // (une sauvegarde déjà en couleurs est gardée telle quelle)
    const kept = normalizeHens({ flock, stock: 3, stockBy: { bleu: 1, chocolat: 2 } });
    expect(kept.stockBy).toEqual({ ...noEggs(), bleu: 1, chocolat: 2 });
    // (et une partie migrée par profile.js aussi)
    const old = createProfile('Vieux');
    old.hens = { flock, stock: 7, nest: 0 };
    consistent(migrate(old).hens);
  });

  it('la boîte arc-en-ciel demande un œuf de chaque couleur, et se vend plus cher', () => {
    const p = farm();
    stocked(p.hens, { brun: 4, blanc: 1, bleu: 1, chocolat: 1 });
    expect(rainbowMissing(p.hens)).toEqual(['creme']);
    expect(rainbowBox(p.hens)).toBe(null);
    expect(sellRainbowBox(p, p.hens)).toEqual({ ok: false, reason: 'missing', missing: ['creme'] });
    stocked(p.hens, { brun: 1, blanc: 1, bleu: 1, chocolat: 1, creme: 1 });
    expect(rainbowMissing(p.hens)).toEqual([]);
    expect(sellRainbowBox(p, p.hens).reason).toBe('notEnough'); // (cinq œufs : il en faut six)
    stocked(p.hens, { brun: 4, blanc: 1, bleu: 2, chocolat: 1, creme: 1 });
    const box = rainbowBox(p.hens);
    expect(box).toEqual({ brun: 2, blanc: 1, bleu: 1, chocolat: 1, creme: 1 });
    expect(eggTotal(box)).toBe(EGG_BOX);
    const before = p.money;
    const r = sellRainbowBox(p, p.hens);
    expect(r).toEqual({ ok: true, box, earned: RAINBOW_BOX_PRICE });
    expect(RAINBOW_BOX_PRICE).toBeGreaterThan(MARKET_BOX_PRICE);
    expect(p.money).toBe(before + RAINBOW_BOX_PRICE);
    expect(p.hens.stockBy).toEqual({ ...noEggs(), brun: 2, bleu: 1 });
    expect(p.hens.sold).toBe(EGG_BOX);
    consistent(p.hens);
  });

  it('vendre au marché ou au client garde le stock d\'accord avec ses couleurs, les couleurs rares en dernier', () => {
    const p = farm();
    stocked(p.hens, { brun: 9, blanc: 4, bleu: 1, chocolat: 1, creme: 1 });
    expect(sellBoxes(p, p.hens, 1).ok).toBe(true);
    consistent(p.hens);
    expect(stockColors(p.hens)).toEqual({ brun: 3, blanc: 4, bleu: 1, chocolat: 1, creme: 1 });
    expect(rainbowBox(p.hens)).not.toBe(null); // (les œufs rares sont restés pour la boîte arc-en-ciel)
    const o = clientOrder(p.hens, 5);
    stocked(p.hens, { brun: 12, bleu: 1 });
    expect(fillOrder(p, p.hens, 5).ok).toBe(true);
    consistent(p.hens);
    expect(p.hens.stock).toBe(13 - o.boxes * EGG_BOX);
    expect(p.hens.stockBy.bleu).toBe(1);
  });

  it('un stock changé sans ses couleurs (ancien code) est remis d\'accord avant de vendre', () => {
    const p = farm(['bleue']);
    p.hens.stock = 8;
    expect(stockColors(p.hens)).toEqual({ ...noEggs(), bleu: 8 });
    expect(sellBoxes(p, p.hens, 1).ok).toBe(true);
    consistent(p.hens);
    expect(p.hens.stockBy.bleu).toBe(2);
  });
});

describe('poulailler : la construction', () => {
  it('un seul poulailler : construit, il quitte le catalogue', async () => {
    const { build, canBuild, structureShown } = await import('../src/sim/construction.js');
    const p = createProfile('A', 'sandbox');
    p.xp = 10000;
    expect(structureShown(p, 'coop')).toBe(true);
    expect(canBuild(p, 'coop').ok).toBe(true);
    expect(build(p, 'coop', 'maison', 30, 30).ok).toBe(true);
    expect(structureShown(p, 'coop')).toBe(false);
    expect(canBuild(p, 'coop').ok).toBe(false);
  });
});
