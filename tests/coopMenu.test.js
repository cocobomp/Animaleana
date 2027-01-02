// 🐔 Le haut de la fiche du poulailler (src/ui/coop.js) : au téléphone, une barre et trois tuiles sans rien à lire ; tout
// reste faisable et chaque refus s'explique. L'ordinateur garde ses barres et ses cartes.
import { describe, it, expect, beforeEach } from 'vitest';
import { installFakeDom } from './helpers/fakeDom.js';

installFakeDom({ width: 390, height: 844 });
const { openCoop } = await import('../src/ui/coop.js');
const { createProfile } = await import('../src/sim/profile.js');
const { setLang, t } = await import('../src/i18n.js');

/** Un poulailler de deux poules, et sa fiche ouverte ; over : le grain, l'eau, la litière, les œufs au nid. */
function open(over = {}) {
  const profile = createProfile('Essai', 'manage');
  Object.assign(profile, { money: 100 });
  Object.assign(profile.hens, { grain: 90, water: 90, litter: 90, nest: 0, stock: 0, flock: [{ id: 'a', kind: 'rousse', name: 'Plume' }, { id: 'b', kind: 'blanche', name: 'Neige' }] }, over);
  const toasts = [];
  const ui = {
    game: { profile, day: 1, henHouse: { hasCoop: () => true } },
    toast: (m) => { toasts.push(m); },
    openPanel(p) { ui.panel = p; ui.renderPanel(); },
    renderPanel() { ui.body = document.createElement('div'); ui.body.append(...[ui.panel.render()].flat(Infinity).filter(Boolean)); },
  };
  openCoop(ui);
  return { ui, toasts, hens: profile.hens, profile };
}
const label = (b) => b.findAll('ba-text')[0]?.children[0].textContent ?? b.children.find((c) => c.tagName === 'B').textContent;
const button = (ui, text) => ui.body.findAll('big-action').find((b) => label(b) === text);
const press = (b) => b.listeners.click[0]({});

beforeEach(() => { setLang('fr'); globalThis.innerWidth = window.innerWidth = 390; globalThis.innerHeight = window.innerHeight = 844; });

describe('📱 le poulailler au téléphone', () => {
  it('trois tuiles avec les mots des autres animaux, sans chiffre ni phrase', () => {
    const { ui } = open();
    expect(ui.body.findAll('am-tile').map(label)).toEqual([t('act_feed'), t('act_water'), t('act_cat_clean')]);
    expect(ui.body.findAll('am-gauge')).toHaveLength(0);
    const top = ui.body.findAll('am')[0].textContent;
    expect(top).toContain(t('hen_word_happy'));
    expect(top.replace('5 🪙', '')).not.toMatch(/\d/); // (le prix du grain, lui, reste)
    expect(ui.body.textContent).not.toContain(t('hen_needs'));
  });
  it('une jauge seulement sur ce qui est bas', () => {
    const { ui } = open({ grain: 20 });
    const [feed, water] = ui.body.findAll('am-tile');
    expect(feed.findAll('am-gauge')).toHaveLength(1);
    expect(water.findAll('am-gauge')).toHaveLength(0);
  });
  it('nourrir, donner à boire, changer la litière : un toucher, et la fiche se redessine', () => {
    const { ui, hens, profile } = open({ grain: 20, water: 30, litter: 40 });
    for (const word of ['act_feed', 'act_water', 'act_cat_clean']) press(button(ui, t(word)));
    expect([hens.grain, hens.water, hens.litter]).toEqual([100, 100, 100]);
    expect(profile.money).toBe(95);
    expect(ui.body.findAll('am-gauge')).toHaveLength(0);
  });
  it('des œufs au nid : la barre verte dit combien ; sans œuf, elle est grisée et dit pourquoi', () => {
    const bar = button(open({ nest: 3 }).ui, t('hen_collect'));
    expect(bar.classes.has('primary')).toBe(true);
    expect(bar.textContent).toContain(t('hen_collectN', { n: 3 }));
    const { ui, toasts } = open();
    const off = button(ui, t('hen_collect'));
    expect(off.attrs['aria-disabled']).toBe('true');
    press(off);
    expect(toasts).toEqual([t('hen_collectNone')]);
  });
  it('déjà plein : la tuile grisée le dit, sans rien dépenser', () => {
    const { ui, toasts, profile } = open({ grain: 100 });
    press(button(ui, t('act_feed')));
    expect(toasts).toEqual([t('hen_already')]);
    expect(profile.money).toBe(100);
  });
  it('acheter des poules et voir les places : toujours là', () => {
    const text = open().ui.body.textContent;
    for (const x of [t('hen_buyTitle'), t('hen_flockChip', { n: 2, max: 6 })]) expect(text).toContain(x);
  });
  it('une vente dit seulement ce qu\'elle rapporte, et le rapporte', () => {
    const { ui, profile } = open({ stock: 30 });
    expect(ui.body.textContent).not.toContain(t('hen_orderGive'));
    // (le marché, et le client du jour : la dernière vente ; la boîte arc-en-ciel est entre les deux)
    const sales = () => ui.body.findAll('big-action').filter((b) => b.findAll('ba-text').length && label(b) !== t('hen_rainbow'));
    for (const i of [0, 1]) {
      const sale = sales()[i];
      const gain = parseInt(sale.findAll('ba-text')[0].children[1].textContent, 10);
      const before = profile.money;
      press(sale);
      expect(profile.money).toBe(before + gain);
    }
  });
});

describe('sur ordinateur, rien ne change', () => {
  it('les pastilles, les trois barres, la phrase et les boutons aux mots longs', () => {
    globalThis.innerWidth = window.innerWidth = 1280;
    const { ui } = open({ nest: 3 });
    expect(ui.body.findAll('am')).toHaveLength(0);
    const text = ui.body.textContent;
    for (const x of [t('hen_nestChip', { n: 3 }), t('hen_stockChip', { n: 0 }), t('hen_needs'), t('hen_need_litter'), t('hen_mood_happy'), t('hen_free')]) expect(text).toContain(x);
    for (const x of ['hen_collect', 'hen_feed', 'hen_water', 'hen_litter']) expect(button(ui, t(x)), x).toBeDefined();
  });
});

describe('les œufs de couleur et la boîte arc-en-ciel', () => {
  const rainbow = { stock: 7, stockBy: { brun: 2, blanc: 1, bleu: 2, chocolat: 1, creme: 1 } };
  it('le stock se montre par couleur, et chaque poule à acheter dit la couleur de ses œufs', () => {
    globalThis.innerWidth = window.innerWidth = 1280;
    const { ui } = open(rainbow);
    const chips = ui.body.findAll('egg-colors')[0].findAll('chip');
    expect(chips.map((c) => c.textContent.trim())).toEqual(['2', '1', '2', '1', '1']);
    expect(chips.map((c) => c.attrs.title)).toEqual(['brun', 'blanc', 'bleu', 'chocolat', 'creme'].map((c) => t(`hen_egg_${c}`)));
    const text = ui.body.textContent;
    for (const k of ['noire', 'bleue', 'doree']) expect(text).toContain(t(`hen_kind_${k}`));
    for (const c of ['bleu', 'chocolat', 'creme']) expect(text).toContain(t(`hen_egg_${c}`));
  });
  it('une de chaque couleur : la boîte arc-en-ciel se vend plus cher', async () => {
    const { RAINBOW_BOX_PRICE } = await import('../src/sim/hens.js');
    const { ui, profile, hens } = open(rainbow);
    const box = button(ui, t('hen_rainbow'));
    expect(box.classes.has('off')).toBe(false);
    const before = profile.money;
    press(box);
    expect(profile.money).toBe(before + RAINBOW_BOX_PRICE);
    expect(hens.stock).toBe(1);
  });
  it('chaque poule du poulailler dit sa race et montre la couleur de ses œufs (le coq, aucune)', () => {
    const flock = [{ id: 'a', kind: 'bleue', name: 'Azur' }, { id: 'b', kind: 'noire', name: 'Réglisse' }, { id: 'c', kind: 'coq', name: 'Gaston' }];
    const { ui } = open({ flock });
    const chips = ui.body.findAll('hen-chip');
    expect(chips.map((c) => c.attrs.title)).toEqual(['hen_kind_bleue', 'hen_kind_noire', 'hen_kind_coq'].map((k) => t(k)));
    expect(chips.map((c) => c.findAll('egg-dot').length)).toEqual([1, 1, 0]);
    expect(chips[0].findAll('egg-dot')[0].style.background).not.toBe(chips[1].findAll('egg-dot')[0].style.background);
  });
  it('une couleur manque : la boîte est grisée et dit laquelle', () => {
    const { ui, toasts, profile } = open({ stock: 14, stockBy: { brun: 10, blanc: 4 } });
    const box = button(ui, t('hen_rainbow'));
    expect(box.classes.has('off')).toBe(true); // (grisée : touchée, elle dit pourquoi)
    press(box);
    expect(profile.money).toBe(100);
    expect(toasts).toEqual([t('hen_rainbowMissing', { list: ['bleu', 'chocolat', 'creme'].map((c) => t(`hen_egg_${c}`)).join(', ') })]);
  });
});
