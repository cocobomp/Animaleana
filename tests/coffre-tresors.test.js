// 🎁 Le coffre surprise des défis du jour a vraiment un trésor dedans (src/sim/chestLoot.js) : 8 tapis et couvertures
// qui ne s'achètent pas (reward: 'chest'), tirés au hasard mais toujours les mêmes pour cette partie et ce jour, jamais
// deux fois le même tant qu'il en reste, les 2 dorés seulement dans le coffre doré ; tout trouvé : un câlin ou de
// l'expérience. Aussi en bac à sable. Et 🪙 « Jouer avec un budget » : une partie en bac à sable passe en gestion, dans
// un seul sens (src/sim/profile.js toManage, Réglages : src/ui/difficulty.js).
import { describe, it, expect, beforeAll } from 'vitest';
import { installFakeDom } from './helpers/fakeDom.js';

let C; // src/sim/chestLoot.js
let D; // src/sim/dailyChallenges.js
let G; // src/game/Game.js
let gear;
let profile;
let createAnimal;
let panels;
let diffUi;
let shelves;
let piggy;
let i18n;

beforeAll(async () => {
  installFakeDom();
  C = await import('../src/sim/chestLoot.js');
  D = await import('../src/sim/dailyChallenges.js');
  G = await import('../src/game/Game.js');
  gear = await import('../src/sim/gear.js');
  profile = await import('../src/sim/profile.js');
  ({ createAnimal } = await import('../src/sim/animal.js'));
  panels = await import('../src/ui/panels.js');
  diffUi = await import('../src/ui/difficulty.js');
  shelves = await import('../src/sim/tackShelves.js');
  piggy = await import('../src/sim/piggyBank.js');
  i18n = await import('../src/i18n.js');
  i18n.setLang('fr');
}, 120000);

const newGame = (mode = 'manage', name = 'Lina') => {
  const p = profile.createProfile(name, mode);
  p.stats = { water: 1, feed: 1, brush: 1, pet: 1, chores: 1, jobs: 1, wellDone3: 1 };
  p.tutorial.done = true;
  return p;
};
const golden = (day) => D.chestGolden(D.chestCoins(day));
const ids = () => C.CHEST_ITEMS.map((x) => x.id);

describe('🎁 les trésors du coffre (catalogue)', () => {
  it('8 trésors, tous des tapis ou des couvertures du catalogue qui ne s\'achètent pas, dont 2 dorés', () => {
    expect(C.CHEST_ITEMS).toHaveLength(8);
    expect(new Set(ids()).size).toBe(8);
    for (const { id, weight } of C.CHEST_ITEMS) {
      const d = gear.GEAR[id];
      expect(d, id).toBeTruthy();
      expect(d.reward, id).toBe('chest');
      expect(['pad', 'blanket'], id).toContain(d.type);
      expect(d.trim, id).toBeTypeOf('number');
      expect(weight, id).toBeGreaterThan(0);
    }
    expect(C.CHEST_ITEMS.filter((x) => x.goldenOnly).map((x) => x.id)).toEqual(['padStars', 'blanketRoyal']);
    // (et seuls ceux-là sont des trésors du coffre)
    expect(Object.keys(gear.GEAR).filter((id) => gear.GEAR[id].reward === 'chest').sort()).toEqual(ids().sort());
  });
  it('à la sellerie : montrés « À gagner », jamais achetés, jamais mis en avant ni en objectif de la tirelire', () => {
    const p = newGame('sandbox');
    for (const id of ids()) {
      expect(gear.TACK_CATEGORIES.some((c) => c.items.includes(id)), id).toBe(true);
      expect(gear.buyGear(p, id)).toEqual({ ok: false, reason: 'reward' });
      expect(piggy.goalPrice({ kind: 'gear', id })).toBe(null);
    }
    expect(ids().some((id) => gear.ownedVariant(p, id) > 0)).toBe(false);
    for (const s of shelves.TACK_SHELVES) expect(ids()).not.toContain(shelves.featured(s.id, () => false));
  });
});

describe('🎲 rollChest', () => {
  it('toujours le même pour cette partie et ce jour ; ne change rien', () => {
    const p = newGame();
    const before = JSON.stringify(p);
    for (let day = 1; day <= 14; day++) expect(C.rollChest(p, day, golden(day))).toEqual(C.rollChest(p, day, golden(day)));
    expect(JSON.stringify(p)).toBe(before);
    // (un autre jour, une autre partie : pas toujours le même)
    const days = new Set(Array.from({ length: 30 }, (_, d) => C.rollChest(p, d + 1, false).item));
    expect(days.size).toBeGreaterThan(1);
    const games = new Set(Array.from({ length: 30 }, (_, i) => C.rollChest(newGame('manage', `n${i}`), 3, false).item));
    expect(games.size).toBeGreaterThan(1);
  });
  it('les trésors dorés : seulement dans le coffre doré (et lui les donne d\'abord)', () => {
    for (let i = 0; i < 60; i++) {
      const p = newGame('manage', `g${i}`);
      const r = C.rollChest(p, i, false);
      expect(C.goldenTreasure(r.item), r.item).toBe(false);
      expect(C.goldenTreasure(C.rollChest(p, i, true).item)).toBe(true);
    }
  });
  it('jamais deux fois le même tant qu\'il en reste ; puis un câlin ou de l\'expérience', () => {
    const p = newGame();
    const got = [];
    for (let day = 1; day <= 6; day++) got.push(C.openChest(p, day, false).item);
    expect(new Set(got).size).toBe(6);
    expect(got.some((id) => C.goldenTreasure(id))).toBe(false);
    expect(C.treasureCount(p)).toEqual({ n: 6, total: 8 });
    // (tout ce que le coffre ordinaire peut donner est à toi : le doré a encore ses 2 trésors)
    const dup = C.rollChest(p, 7, false);
    expect(dup.item).toBeUndefined();
    expect(['bond', 'xp']).toContain(dup.dup);
    got.push(C.openChest(p, 8, true).item, C.openChest(p, 9, true).item);
    expect(new Set(got).size).toBe(8);
    expect(C.treasureCount(p)).toEqual({ n: 8, total: 8 });
    const dups = new Set();
    for (let day = 10; day < 40; day++) {
      const r = C.openChest(p, day, golden(day));
      expect(r.item).toBeUndefined();
      dups.add(r.dup);
    }
    expect([...dups].sort()).toEqual(['bond', 'xp']);
    expect(p.chestLoot).toHaveLength(8);
  });
  it('openChest : le trésor va à la sellerie, à la taille demandée', () => {
    const p = newGame('sandbox');
    const r = C.openChest(p, 2, false, () => 'pony');
    expect(gear.ownedStock(p, r.item, 'pony')).toBe(1);
    expect(p.chestLoot).toEqual([r.item]);
    const q = newGame('sandbox', 'Zoé');
    const s = C.openChest(q, 2, false);
    expect(gear.ownedStock(q, s.item, gear.defaultSize(s.item))).toBe(1);
  });
  it('un trésor déjà dans ta sellerie (ancienne partie, copie) compte comme trouvé', () => {
    const p = newGame();
    p.items.padCherry = 1;
    p.items['padMint@pony'] = 1;
    expect(C.treasureCount(p).n).toBe(2);
    for (let day = 1; day <= 20; day++) expect(['padCherry', 'padMint']).not.toContain(C.rollChest(p, day, false).item);
  });
});

describe('💾 anciennes parties', () => {
  it('sans chestLoot (ou abîmé) : elles se chargent et le coffre marche', () => {
    const old = JSON.parse(JSON.stringify(newGame()));
    delete old.chestLoot;
    const p = profile.migrate(old);
    expect(C.treasureCount(p)).toEqual({ n: 0, total: 8 });
    expect(C.rollChest(p, 3, false).item).toBeTruthy();
    p.chestLoot = 'x';
    expect(C.treasureCount(p).n).toBe(0);
    expect(C.openChest(p, 3, false).item).toBeTruthy();
    expect(p.chestLoot).toHaveLength(1);
    // (le trésor reste après une sauvegarde et un chargement)
    const back = profile.migrate(JSON.parse(JSON.stringify(p)));
    expect(back.chestLoot).toEqual(p.chestLoot);
    expect(C.treasureCount(back).n).toBe(1);
  });
});

/** Un faux jeu pour Game.prototype.dailyTick (comme tests/defis-du-jour.test.js) ; ui note tout dans log. */
function fakeGame({ mode = 'manage', day = 5, horse = false, p = null } = {}) {
  const prof = p ?? newGame(mode);
  const here = (sp, breed) => Object.assign(createAnimal({ species: sp, breed, sex: 'f', ageDays: 2000, name: sp }), { location: prof.place });
  if (!p) prof.animals.push(here('dog', 'labrador'), here('cat'));
  if (horse && !p) prof.animals.push(here('horse', 'shetland'));
  const log = [];
  const g = {
    profile: prof, day, hour: 9, isHome: true, entities: new Map(), player: null, lastHorseId: null,
    bondNews: () => log.push(['bond']),
    xp: (kind) => log.push(['xp', kind]),
    save: () => log.push(['save']),
    ui: { toast: (m) => log.push(['toast', m]), celebrate: (o) => log.push(['celebrate', o]), refresh() {} },
  };
  for (const m of ['dailyCtx', 'dailyTick', 'chestTreasure', 'mainHorse']) g[m] = (...a) => G.Game.prototype[m].apply(g, a);
  return { g, p: prof, log };
}
const said = (log) => log.filter(([k]) => k === 'toast').map(([, m]) => m);
const doAll = (g, p) => {
  g.dailyTick();
  for (const id of p.daily.ids) { const c = D.dailyDef(id); p.stats[c.stat] = (p.stats[c.stat] ?? 0) + c.n; }
  g.dailyTick();
};

describe('🎮 Game.dailyTick : le trésor du coffre', () => {
  it('gestion : le trésor (dans la bulle) et les pièces ; c\'est sauvegardé', () => {
    const { g, p, log } = fakeGame({ horse: true });
    doAll(g, p);
    const [item] = p.chestLoot;
    expect(C.goldenTreasure(item)).toBe(false);
    expect(gear.ownedStock(p, item, 'pony')).toBe(1); // (à la taille du poney)
    const last = said(log).at(-1);
    expect(last).toContain(i18n.t(`gear_${item}`));
    expect(last).toContain(`+${D.chestCoins(5)} 🪙`);
    expect(log.at(-1)).toEqual(['save']);
  });
  it('bac à sable : le trésor aussi (sans pièces)', () => {
    const { g, p, log } = fakeGame({ mode: 'sandbox' });
    doAll(g, p);
    expect(p.chestLoot).toHaveLength(1);
    expect(gear.ownedVariant(p, p.chestLoot[0])).toBe(1);
    const last = said(log).at(-1);
    expect(last).toContain(i18n.t(`gear_${p.chestLoot[0]}`));
    expect(last).not.toContain('🪙');
  });
  it('le coffre doré : un trésor doré', () => {
    const { g, p } = fakeGame({ day: 6 });
    doAll(g, p);
    expect(C.goldenTreasure(p.chestLoot[0])).toBe(true);
  });
  it('tout trouvé : un câlin pour ton cheval (+lien) ou de l\'expérience ; sans cheval, l\'expérience', () => {
    const seen = new Set();
    for (let day = 1; day <= 20; day++) {
      const { g, p, log } = fakeGame({ day, horse: true });
      p.chestLoot = ids();
      const horse = p.animals.find((a) => a.species === 'horse');
      const bond0 = horse.bond ?? 0;
      doAll(g, p);
      const r = C.rollChest(p, day, golden(day));
      seen.add(r.dup);
      if (r.dup === 'bond') {
        expect(horse.bond).toBe(Math.min(100, bond0 + C.CHEST_DUP.bond));
        expect(said(log).at(-1)).toContain(i18n.t('dc_chestBond', { name: horse.name, g: horse.sex }));
      } else {
        expect(log).toContainEqual(['xp', C.CHEST_DUP.xp]);
        expect(said(log).at(-1)).toContain(i18n.t('dc_chestXp'));
      }
    }
    expect([...seen].sort()).toEqual(['bond', 'xp']);
    for (let day = 1; day <= 10; day++) {
      const { g, p, log } = fakeGame({ day });
      p.chestLoot = ids();
      doAll(g, p);
      expect(log).toContainEqual(['xp', C.CHEST_DUP.xp]);
    }
  });
  it('la carte des défis : « 🎁 Trésors du coffre : n/8 »', () => {
    const { g, p } = fakeGame({ mode: 'sandbox' });
    let render = null;
    const ui = { game: g, openPanel: (o) => { render = o.render; }, closePanel() {}, openTack() {}, refreshPanel() {}, toast() {} };
    panels.openJobs(ui);
    g.dailyTick();
    const card = () => render().filter(Boolean).find((n) => n.classList?.contains('daily'));
    expect(card().textContent).toContain(i18n.t('dc_treasures', { n: 0, total: 8 }));
    doAll(g, p);
    expect(card().textContent).toContain(i18n.t('dc_treasures', { n: 1, total: 8 }));
  });
});

describe('🪙 Jouer avec un budget (toManage)', () => {
  it('bac à sable → gestion, avec l\'argent du début ; tout le reste est gardé', () => {
    const p = newGame('sandbox');
    p.animals.push(createAnimal({ species: 'dog', breed: 'labrador', name: 'Rex' }));
    p.money = 123;
    p.xp = 900;
    const animals = JSON.stringify(p.animals);
    expect(profile.toManage(p)).toBe(true);
    expect(p.mode).toBe('manage');
    expect(profile.isSandbox(p)).toBe(false);
    expect(p.money).toBe(profile.START_MONEY);
    expect(JSON.stringify(p.animals)).toBe(animals);
    expect(p.xp).toBe(900);
    // (dans un seul sens : rien ne ramène au bac à sable, l'argent n'est pas remis)
    p.money = 42;
    expect(profile.toManage(p)).toBe(false);
    expect(p.mode).toBe('manage');
    expect(p.money).toBe(42);
    expect(profile.migrate(JSON.parse(JSON.stringify(p))).mode).toBe('manage');
  });
  it('une partie en gestion : rien ne change', () => {
    const p = newGame('manage');
    p.money = 7;
    expect(profile.toManage(p)).toBe(false);
    expect(p).toMatchObject({ mode: 'manage', money: 7 });
    expect(profile.toManage(null)).toBe(false);
  });
  it('les nouvelles parties en gestion commencent avec START_MONEY', () => {
    expect(profile.createProfile('A', 'manage').money).toBe(profile.START_MONEY);
  });
});

describe('⚙️ Réglages : le bouton « Jouer avec un budget »', () => {
  const fakeUi = (p, answer) => {
    const log = [];
    const ui = {
      game: { profile: p, save: () => log.push('save') },
      confirm: async (m) => { log.push(['confirm', m]); return answer; },
      toast: (m) => log.push(['toast', m]),
      renderPanel: () => log.push('render'),
    };
    return { ui, log };
  };
  const button = (nodes) => [nodes].flat(3).filter(Boolean).find((n) => n.classList?.contains('diff-to-budget')) ?? null;
  const click = (b) => b.listeners.click.forEach((fn) => fn());
  it('seulement en bac à sable', () => {
    expect(button(diffUi.difficultySettings(fakeUi(newGame('sandbox'), true).ui))).toBeTruthy();
    expect(button(diffUi.difficultySettings(fakeUi(newGame('manage'), true).ui))).toBe(null);
    expect(diffUi.budgetSettings(fakeUi(newGame('manage'), true).ui)).toBe(null);
  });
  it('on demande d\'abord ; « non » : rien ne change ; « oui » : gestion, sauvegardé, le bouton disparaît', async () => {
    const p = newGame('sandbox');
    const no = fakeUi(p, false);
    click(button(diffUi.budgetSettings(no.ui)));
    await new Promise((r) => setTimeout(r, 0));
    expect(no.log[0]).toEqual(['confirm', i18n.t('diff_toBudgetConfirm', { n: profile.START_MONEY })]);
    expect(p.mode).toBe('sandbox');
    const yes = fakeUi(p, true);
    click(button(diffUi.budgetSettings(yes.ui)));
    await new Promise((r) => setTimeout(r, 0));
    expect(p.mode).toBe('manage');
    expect(p.money).toBe(profile.START_MONEY);
    expect(yes.log).toContain('save');
    expect(yes.log).toContainEqual(['toast', i18n.t('diff_nowBudget', { n: profile.START_MONEY })]);
    expect(diffUi.budgetSettings(yes.ui)).toBe(null);
  });
});

describe('🗣️ textes FR et EN', () => {
  const KEYS = [
    'dc_chestItem', 'dc_chestBond', 'dc_chestXp', 'dc_treasures', 'tk_rewardChest', 'tk_rewardChestGolden',
    'diff_isSandbox', 'diff_toBudget', 'diff_toBudgetConfirm', 'diff_nowBudget', 'col_coral', 'col_mint', 'col_lemon',
  ];
  const all = () => [...KEYS, ...ids().flatMap((id) => [`gear_${id}`, `tk_d_${id}`, `geard_${id}`])];
  const params = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  it('chaque texte existe dans les deux langues, avec les mêmes {…}', () => {
    const fr = {};
    for (const k of all()) fr[k] = i18n.t(k);
    i18n.setLang('en');
    try {
      for (const k of all()) {
        const en = i18n.t(k);
        expect(fr[k], k).not.toBe(k);
        expect(en, k).not.toBe(k);
        expect(en, k).not.toBe(fr[k]);
        expect(params(en), k).toBe(params(fr[k]));
      }
    } finally {
      i18n.setLang('fr');
    }
  });
  it('en français, les phrases du trésor vont aussi bien à un tapis (il) qu\'à une couverture (elle)', () => {
    // (« rangé à la sellerie », « Il ne s'achète pas » : faux pour « Couverture royale »)
    for (const k of ['dc_chestItem', 'tk_rewardChest', 'tk_rewardChestGolden']) {
      expect(i18n.t(k), k).not.toMatch(/rangée?|\b(il|elle)\b/i);
    }
  });
});
