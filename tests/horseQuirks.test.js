// 🔍 Ce que tu sais de lui (src/sim/horseQuirks.js) : son coin préféré, sa friandise préférée, sa peur en balade.
import { describe, it, expect, beforeAll } from 'vitest';
import { QUIRK_SPOTS, QUIRK_TREATS, QUIRK_FEARS, quirksOf, knows, discoverQuirk, spookCause, noteFear, FEAR_CALM, calmFear, spookFactor,
  TASTE_TREATS, TREAT_ICONS, treatsOffered, tastesOf, tasteOf, learnTaste, knownTastes, tasteSheet } from '../src/sim/horseQuirks.js';
import { createAnimal } from '../src/sim/animal.js';
import { seeded, hashString } from '../src/sim/rng.js';

let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
});

const horse = (o = {}) => Object.assign(createAnimal({ species: 'horse', breed: 'selle_francais', sex: 'f', ageDays: 2000, rng: seeded('qk') }), o);

describe('ses goûts', () => {
  it('le même cheval a toujours les mêmes ; deux chevaux, pas forcément', () => {
    expect(quirksOf({ id: 'etoile' })).toEqual(quirksOf({ id: 'etoile' }));
    const all = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(quirksOf({ id: `h${i}` }))));
    expect(all.size).toBeGreaterThan(10);
  });

  it('sur 2000 chevaux : le garrot le plus souvent, carotte et pomme moitié-moitié, les quatre peurs', () => {
    const N = 2000;
    const spots = {};
    const treats = {};
    const fears = {};
    for (let i = 0; i < N; i++) {
      const q = quirksOf({ id: `cheval-${i}` });
      spots[q.spot] = (spots[q.spot] ?? 0) + 1;
      treats[q.treat] = (treats[q.treat] ?? 0) + 1;
      fears[q.fear] = (fears[q.fear] ?? 0) + 1;
    }
    const total = Object.values(QUIRK_SPOTS).reduce((s, w) => s + w, 0);
    for (const [k, w] of Object.entries(QUIRK_SPOTS)) expect(Math.abs(spots[k] / N - w / total), k).toBeLessThan(0.04);
    for (const k of QUIRK_TREATS) expect(Math.abs(treats[k] / N - 0.5), k).toBeLessThan(0.04);
    expect(Object.keys(fears).map(Number).sort()).toEqual([0, 1, 2, 3]);
    for (let f = 0; f < QUIRK_FEARS; f++) expect(fears[f] / N).toBeGreaterThan(0.18);
  });
});

describe('🍐 ses goûts pour les autres friandises', () => {
  it('ses goûts d\'avant ne changent pas : le coin, la préférée et la peur de 200 chevaux, comme avant les nouvelles friandises', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `cheval-${i}`);
    const fp = ids.map((id) => {
      const q = quirksOf({ id });
      return q.spot[0] + q.treat[0] + q.fear;
    }).join('');
    expect(fp.slice(0, 30)).toBe('wa1wc3fc0wa0fa3wc1fa2wa2na2wa1');
    expect(hashString(fp)).toBe(1032359057);
  });

  it('toujours les mêmes pour le même cheval ; chaque friandise : aimée, égale ou refusée, selon ses chances', () => {
    expect(tastesOf({ id: 'etoile' })).toEqual(tastesOf({ id: 'etoile' }));
    const N = 2000;
    const count = {};
    for (let i = 0; i < N; i++) {
      const ts = tastesOf({ id: `cheval-${i}` });
      expect(Object.keys(ts)).toEqual(Object.keys(TASTE_TREATS));
      for (const [k, v] of Object.entries(ts)) count[`${k}:${v}`] = (count[`${k}:${v}`] ?? 0) + 1;
    }
    for (const [k, w] of Object.entries(TASTE_TREATS)) {
      const total = w.like + w.neutral + w.dislike;
      for (const v of ['like', 'neutral', 'dislike']) expect(Math.abs((count[`${k}:${v}`] ?? 0) / N - w[v] / total), `${k} ${v}`).toBeLessThan(0.04);
    }
  });

  it('tasteOf : sa préférée (carotte ou pomme), l\'autre égale, les nouvelles selon ses goûts', () => {
    const a = horse();
    const fav = quirksOf(a).treat;
    expect(tasteOf(a, fav)).toBe('fav');
    expect(tasteOf(a, QUIRK_TREATS.find((k) => k !== fav))).toBe('neutral');
    for (const k of Object.keys(TASTE_TREATS)) expect(tasteOf(a, k)).toBe(tastesOf(a)[k]);
  });

  it('🍉 la pastèque seulement l\'été ; la carotte et la pomme d\'abord ; chaque friandise a son dessin', () => {
    expect(treatsOffered('summer')).toEqual(['carrot', 'apple', 'pear', 'banana', 'biscuit', 'watermelon']);
    for (const s of ['spring', 'autumn', 'winter', undefined]) expect(treatsOffered(s)).toEqual(['carrot', 'apple', 'pear', 'banana', 'biscuit']);
    for (const k of treatsOffered('summer')) expect(TREAT_ICONS[k]).toBeTruthy();
  });

  it('learnTaste : noté une fois (sauvegardé dans a.known.tastes), rien pour la carotte, la pomme ni un cheval confié', () => {
    const a = horse({ known: { treat: true } });
    expect(knownTastes(a)).toEqual({});
    const pear = tastesOf(a).pear;
    expect(learnTaste(a, 'pear')).toBe(pear);
    expect(learnTaste(a, 'pear')).toBe(null);
    expect(learnTaste(a, 'carrot')).toBe(null);
    expect(a.known).toEqual({ treat: true, tastes: { pear } });
    // (la sauvegarde : du JSON, relu tel quel)
    const back = JSON.parse(JSON.stringify(a));
    expect(knownTastes(back)).toEqual({ pear });
    expect(learnTaste(back, 'pear')).toBe(null);
    // (découvrir sa préférée ensuite garde ses goûts)
    expect(discoverQuirk(a, 'spot')).toBe(true);
    expect(a.known.tastes).toEqual({ pear });
    const c = horse({ client: true });
    expect(learnTaste(c, 'pear')).toBe(null);
    expect(c.known).toBeUndefined();
    // une vieille partie : ni a.known, ni a.known.tastes
    const old = horse();
    delete old.known;
    expect(knownTastes(old)).toEqual({});
    expect(learnTaste(old, 'banana')).toBe(tastesOf(old).banana);
  });
});

describe('🍐 sa fiche (tasteSheet, src/ui/panels.js)', () => {
  it('rangés par goût, dans l\'ordre ; ❓ tant qu\'il en reste une à goûter cette saison (la pastèque : l\'été seulement)', () => {
    const a = horse({ known: { tastes: { banana: 'dislike', pear: 'like', biscuit: 'like' } } });
    expect(tasteSheet(a, 'winter')).toEqual({ like: ['pear', 'biscuit'], neutral: [], dislike: ['banana'], more: false });
    expect(tasteSheet(a, 'summer').more).toBe(true); // (🍉 pas encore goûtée, et c'est l'été)
    a.known.tastes.watermelon = 'neutral';
    expect(tasteSheet(a, 'summer')).toEqual({ like: ['pear', 'biscuit'], neutral: ['watermelon'], dislike: ['banana'], more: false });
    // (une vieille partie, un nouveau cheval : rien de su, tout à goûter)
    expect(tasteSheet(horse(), 'spring')).toEqual({ like: [], neutral: [], dislike: [], more: true });
    const old = horse();
    delete old.known;
    expect(tasteSheet(old, undefined).more).toBe(true);
  });
});

describe('🍐 dans le jeu (src/game/Game.js tastesFound, après le mini-jeu : opts.tastes)', () => {
  it('un seul petit mot pour celles qu\'il aime ou n\'aime pas, rien si ça lui est égal ou si tu le savais déjà ; noté dans sa fiche', async () => {
    const { Game } = await import('../src/game/Game.js');
    const { t } = i18n;
    const toasts = [];
    const g = { ui: { toast: (m) => toasts.push(m) } };
    const found = Game.prototype.tastesFound.bind(g);
    // (un cheval qui en aime une et en refuse une autre : les deux dans la même bulle)
    let a;
    for (let i = 0; i < 500 && !a; i++) {
      const c = horse({ id: `gouts${i}`, name: 'Pomme', sex: 'f' });
      const ts = tastesOf(c);
      if (Object.values(ts).includes('like') && Object.values(ts).includes('dislike') && Object.values(ts).includes('neutral')) a = c;
    }
    const ts = tastesOf(a);
    const kinds = Object.keys(TASTE_TREATS);
    expect(found(a, ['carrot', ...kinds])).toEqual(ts); // (la carotte : rien à apprendre)
    expect(knownTastes(a)).toEqual(ts);
    const loud = kinds.filter((k) => ts[k] !== 'neutral');
    expect(toasts).toEqual([loud.map((k) => t(`qk_found_${ts[k]}`, { name: 'Pomme', g: 'f', what: t(`qk_${k}`) })).join(' ')]);
    // (déjà su : ni mot ni nouveauté ; rien goûté : rien)
    expect(found(a, ['pear'])).toEqual({});
    expect(found(a, [])).toEqual({});
    expect(toasts.length).toBe(1);
    // (seulement des friandises qui lui sont égales : noté, sans un mot)
    const calm = horse({ id: `calme-${a.id}` });
    Object.assign(calm, { id: a.id, known: undefined }); // (le même cheval, rien su : ses goûts sont les mêmes)
    const neutral = kinds.filter((k) => ts[k] === 'neutral');
    expect(found(calm, neutral)).toEqual(Object.fromEntries(neutral.map((k) => [k, 'neutral'])));
    expect(toasts.length).toBe(1);
  }, 60000);
});

describe('les découvrir', () => {
  it('une seule fois, et jamais pour un cheval qu\'on te confie', () => {
    const a = horse();
    expect(knows(a, 'spot')).toBe(false);
    expect(discoverQuirk(a, 'spot')).toBe(true);
    expect(discoverQuirk(a, 'spot')).toBe(false);
    expect(knows(a, 'spot')).toBe(true);
    expect(knows(a, 'treat')).toBe(false);
    const c = horse({ client: true });
    expect(discoverQuirk(c, 'treat')).toBe(false);
    expect(knows(c, 'treat')).toBe(false);
    const d = createAnimal({ species: 'dog', sex: 'm', ageDays: 400, rng: seeded('chien') });
    expect(discoverQuirk(d, 'spot')).toBe(false);
  });

  it('en balade, ton cheval a le plus souvent peur de sa peur à lui', () => {
    const a = horse();
    const rng = seeded('ecarts');
    let mine = 0;
    for (let i = 0; i < 2000; i++) if (spookCause(a, rng) === quirksOf(a).fear) mine++;
    expect(mine / 2000).toBeGreaterThanOrEqual(0.55);
    // un cheval qu'on te confie : de n'importe quoi
    const c = horse({ client: true });
    let his = 0;
    for (let i = 0; i < 2000; i++) if (spookCause(c, rng) === quirksOf(c).fear) his++;
    expect(his / 2000).toBeLessThan(0.35);
  });

  it('sa peur : la deuxième fois, tu as compris ; ensuite, « encore » ; une autre peur ne compte pas', () => {
    const a = horse();
    const fear = quirksOf(a).fear;
    const other = (fear + 1) % QUIRK_FEARS;
    expect(noteFear(a, other)).toBe(null);
    expect(noteFear(a, fear)).toBe(null);
    expect(noteFear(a, other)).toBe(null);
    expect(noteFear(a, fear)).toBe('discovered');
    expect(knows(a, 'fear')).toBe(true);
    expect(noteFear(a, fear)).toBe('again');
    expect(noteFear(a, other)).toBe(null);
    expect(noteFear(horse({ client: true }), fear)).toBe(null);
  });

  it('une vieille partie (sans a.known ni a.fearSeen) marche', () => {
    const a = horse();
    delete a.known;
    delete a.fearSeen;
    expect(knows(a, 'fear')).toBe(false);
    expect(noteFear(a, quirksOf(a).fear)).toBe(null);
    expect(a.fearSeen).toBe(1);
    expect(discoverQuirk(a, 'treat')).toBe(true);
    expect(a.known).toEqual({ treat: true });
  });
});

describe('💪 rassuré, il a moins peur (src/sim/praise.js)', () => {
  it('rien si tu ne connais pas encore sa peur, pour une autre peur, ou pour un cheval qu\'on te confie', () => {
    const a = horse();
    const fear = quirksOf(a).fear;
    expect(calmFear(a, fear)).toBe(null);
    a.known = { fear: true };
    expect(calmFear(a, (fear + 1) % QUIRK_FEARS)).toBe(null);
    expect(calmFear(horse({ client: true, known: { fear: true } }), fear)).toBe(null);
    expect(a.fearCalm).toBeUndefined();
  });

  it('quatre fois un peu moins peur, la cinquième plus du tout ; ensuite, plus rien', () => {
    const a = horse({ known: { fear: true } });
    const fear = quirksOf(a).fear;
    expect(FEAR_CALM).toBe(5);
    for (let i = 1; i < FEAR_CALM; i++) {
      expect(calmFear(a, fear)).toBe('progress');
      expect(a.fearCalm).toBe(i);
    }
    expect(a.fearGone).toBeFalsy();
    expect(calmFear(a, fear)).toBe('gone');
    expect(a.fearGone).toBe(true);
    expect(calmFear(a, fear)).toBe(null);
    expect(a.fearCalm).toBe(FEAR_CALM);
  });

  it('sa peur partie : plus jamais d\'écart à cause d\'elle, et un peu moins d\'écarts', () => {
    const a = horse({ known: { fear: true } });
    expect(spookFactor(a)).toBe(1);
    expect(spookFactor(null)).toBe(1);
    a.fearGone = true;
    expect(spookFactor(a)).toBe(1.25);
    const fear = quirksOf(a).fear;
    const rng = seeded('plus-peur');
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
      const c = spookCause(a, rng);
      expect(c).not.toBe(fear);
      seen.add(c);
    }
    expect(seen.size).toBe(QUIRK_FEARS - 1); // (les trois autres, oui)
    expect(noteFear(a, spookCause(a, rng))).toBe(null);
  });
});

describe('les textes', () => {
  it('chaque ligne de la fiche, chaque découverte et chaque peur ont leur texte (FR, au féminin aussi, et EN)', () => {
    const { t, setLang } = i18n;
    const keys = ['qk_title', 'qk_spot', 'qk_treat', 'qk_fear', 'ride_spookAgain', 'mg_pet_lip', 'mg_treat_which', 'mg_treat_fav',
      'mg_treat_like', 'mg_treat_dislike', 'mg_treat_other', 'qk_hint_tastes', 'qk_found_like', 'qk_found_dislike',
      ...['like', 'neutral', 'dislike'].map((v) => `qk_tastes_${v}`), ...Object.keys(TASTE_TREATS).map((k) => `qk_${k}`),
      ...['spot', 'treat', 'fear'].flatMap((k) => [`qk_hint_${k}`, `qk_found_${k}`]),
      ...Object.keys(QUIRK_SPOTS).map((k) => `qk_where_${k}`), ...QUIRK_TREATS.map((k) => `qk_${k}`),
      ...Array.from({ length: QUIRK_FEARS }, (_, i) => `qk_fear${i}`)];
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      for (const k of keys) for (const g of ['m', 'f']) expect(t(k, { name: 'Étoile', g, what: 'x' }), `${lang} ${k}`).not.toBe(k);
    }
    setLang('fr');
    expect(t('qk_fear', { g: 'f', what: t('qk_fear1') })).toBe('😲 Elle a peur des sacs plastique');
    expect(t('qk_title', { g: 'f' })).toBe('🔍 Ce que tu sais d\'elle');
    expect(t('qk_treat', { what: t('qk_carrot'), icon: '🥕' })).toBe('🥕 Sa friandise préférée : la carotte');
    expect(t('qk_tastes_dislike', { g: 'f', list: '🍌 la banane' })).toBe('🙅 Elle n\'aime pas : 🍌 la banane');
    expect(t('mg_treat_like', { g: 'f' })).toBe('Miam, elle aime ça !');
    expect(t('ride_spookAgain', { name: 'Étoile', g: 'f', what: t('qk_fear1') })).toBe('😲 Étoile a toujours peur des sacs plastique : parle-lui doucement.');
  });
});
