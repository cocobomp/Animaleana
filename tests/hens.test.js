import { describe, it, expect } from 'vitest';
import { createProfile, migrate } from '../src/sim/profile.js';
import {
  defaultHens, normalizeHens, buyHen, layers, wellBeing, layChance, henMood, tickHens, giveGrain, fillWater,
  cleanLitter, collectEggs, boxesInStock, sellBoxes, clientOrder, fillOrder, nestRoom, eggDrop, eggScore,
  HEN_KINDS, COOP_CAPACITY, EGG_BOX, MARKET_BOX_PRICE, GRAIN_PRICE, LAY_HOUR,
} from '../src/sim/hens.js';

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
