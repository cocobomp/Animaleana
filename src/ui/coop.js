// 🐔 La fiche du poulailler : ramasser les œufs (le mini-jeu, la grosse action du haut), ce qu'il faut aux poules
// (grain, eau, litière), le stock d'œufs et leur vente (au marché, ou au client du jour), les poules et le coq, et
// l'achat de nouvelles poules. La logique est dans src/sim/hens.js ; les poules en 3D dans src/game/HenHouse.js.
// Au téléphone, le haut ressemble au menu d'un animal (src/ui/animalMenu.js) : l'humeur, une barre, trois tuiles.

import { h, bar, isPhone, hexColor } from './dom.js';
import { FACE, LOW, gauge, moodBar, tile } from './animalMenu.js';
import { t } from '../i18n.js';
import { isSandbox, canAfford, addStat } from '../sim/profile.js';
import {
  HEN_KINDS, HEN_KIND_IDS, COOP_CAPACITY, GRAIN_PRICE, MARKET_BOX_PRICE, RAINBOW_BOX_PRICE, EGG_COLORS, EGG_COLOR_IDS,
  buyHen, giveGrain, fillWater, cleanLitter, collectEggs, sellBoxes, sellRainbowBox, rainbowBox, stockColors, nestColors,
  clientOrder, fillOrder, boxesInStock, wellBeing, henMood, layers, tickHens, isFull,
} from '../sim/hens.js';
import { runChoreGame } from './minigames.js';
import { startEggSession, eggSession } from './minigames/eggRound.js';
import { audio } from '../game/audio.js';
import { cluck } from '../game/henVoice.js';
import './minigames/eggs.js'; // (le mini-jeu s'inscrit : jeu dessiné et scène 3D)
import './coop.css';

/** Ouvre la fiche du poulailler. */
export function openCoop(ui) {
  const g = ui.game;
  tickHens(g.profile.hens, g.profile.clock ?? 0); // (les œufs du matin, si on arrive juste après)
  g.emit?.('building', 'coop');
  ui.openPanel({ title: `🐔 ${t('hen_title')}`, kind: 'coop', render: () => renderCoop(ui) });
}

/** Un gros bouton d'action (icône, texte, petite ligne). */
function bigAction({ icon, text, small = null, primary = false, off = false, onClick }) {
  return h('button', { class: `big-action ${primary ? 'primary' : ''} ${off ? 'off' : ''}`, onClick },
    h('span', { class: 'ba-icon' }, icon),
    h('span', { class: 'ba-text' }, h('b', {}, text), small ? h('small', {}, small) : null));
}

const price = (p, n) => (isSandbox(p) ? t('hen_free') : `${n} 🪙`);
/** Un petit œuf de cette couleur (EGG_COLORS). */
const eggDot = (c) => h('span', { class: 'egg-dot', style: { background: hexColor(EGG_COLORS[c]) }, 'aria-hidden': 'true' });
const flockChip = (st) => h('span', { class: 'chip' }, t('hen_flockChip', { n: st.flock.length, max: COOP_CAPACITY }));

function renderCoop(ui) {
  const g = ui.game;
  const p = g.profile;
  const st = p.hens;
  if (!g.henHouse?.hasCoop()) return [h('p', { class: 'note' }, t('hen_noCoop'))];
  const phone = isPhone(); // (📱 les œufs du nid sont sur la barre, le stock avec la vente, les places avec les poules)
  const out = phone ? [] : [h('div', { class: 'chips' },
    flockChip(st),
    h('span', { class: 'chip' }, t('hen_nestChip', { n: st.nest })),
    h('span', { class: 'chip' }, t('hen_stockChip', { n: st.stock })))];
  if (!st.flock.length) out.push(h('p', { class: 'note' }, t('hen_none')));
  else if (phone) out.push(phoneCare(ui));
  else out.push(...careBlock(ui));
  out.push(...salesBlock(ui), ...flockBlock(ui));
  return out;
}

/** Ramasser les œufs, et les trois soins (grisé, un bouton touché dit pourquoi). */
function careItems(ui) {
  const p = ui.game.profile;
  const st = p.hens;
  const eggs = st.nest;
  const care = (need, icon, [label, short], cost, fn) => ({
    need, icon, label: t(label), short: t(short), cost, enabled: !isFull(st, need), run: () => doCare(ui, need, fn),
  });
  return {
    collect: {
      icon: '🥚',
      label: t('hen_collect'),
      small: eggs ? t('hen_collectN', { n: eggs }) : t('hen_collectNone'),
      primary: eggs > 0,
      enabled: eggs > 0,
      run: () => (eggs ? collectWithGame(ui) : ui.toast(t('hen_collectNone'))),
    },
    // (short : au téléphone, les mots des autres animaux)
    care: [
      care('grain', '🌾', ['hen_feed', 'act_feed'], GRAIN_PRICE, () => giveGrain(p, st)),
      care('water', '💧', ['hen_water', 'act_water'], 0, () => fillWater(st)),
      care('litter', '🧹', ['hen_litter', 'act_cat_clean'], 0, () => cleanLitter(st)),
    ],
  };
}

/** Ramasser les œufs (la grosse action), puis les besoins et les soins. */
function careBlock(ui) {
  const p = ui.game.profile;
  const st = p.hens;
  const { collect, care } = careItems(ui);
  const action = (it, small) => bigAction({ icon: it.icon, text: it.label, small, primary: it.primary, off: !it.enabled, onClick: it.run });
  return [
    h('div', { class: 'action-sheet' }, action(collect, collect.small)),
    h('h3', {}, t('hen_needs')),
    bar(t('hen_need_grain'), st.grain),
    bar(t('hen_need_water'), st.water),
    bar(t('hen_need_litter'), st.litter),
    h('p', { class: 'note' }, t(`hen_mood_${henMood(wellBeing(st))}`)),
    h('div', { class: 'action-sheet' }, care.map((it) => action(it, it.cost ? price(p, it.cost) : t('hen_free')))),
  ];
}

/** 📱 La même chose sans rien à lire : leur humeur, la barre des œufs, trois tuiles (une jauge si c'est bas). */
function phoneCare(ui) {
  const p = ui.game.profile;
  const st = p.hens;
  const { collect, care } = careItems(ui);
  const press = (it) => it.run();
  const w = wellBeing(st);
  const m = henMood(w);
  return h('div', { class: 'am am-coop' },
    moodBar(FACE[m], t(`hen_word_${m}`), w),
    h('div', { class: 'am-main' }, tile(collect, { cls: 'am-bar am-top', press, extra: collect.enabled ? h('small', {}, collect.small) : null })),
    h('div', { class: 'am-care n3' }, care.map((it) => tile({ ...it, label: it.short }, {
      press,
      extra: [
        it.cost && it.enabled && !isSandbox(p) ? h('small', {}, price(p, it.cost)) : null,
        st[it.need] < LOW ? gauge(`hen_need_${it.need}`, st[it.need]) : null,
      ],
    }))));
}

/** Un soin du poulailler : le message, un petit « cot cot », la fiche redessinée. */
function doCare(ui, key, fn) {
  const r = fn();
  if (!r.ok) return ui.toast(t(r.reason === 'money' ? 'r_money' : 'hen_already'));
  ui.toast(t({ grain: 'hen_fed', water: 'hen_watered', litter: 'hen_littered' }[key]));
  audio.ui('ok');
  cluck('calm');
  addStat(ui.game.profile, `hen_${key}`);
  ui.game.save?.();
  ui.renderPanel();
  return null;
}

/** Le mini-jeu « Ramasser les œufs », puis les œufs posés vont au stock. */
async function collectWithGame(ui) {
  const g = ui.game;
  const st = g.profile.hens;
  const eggs = st.nest;
  const by = nestColors(st);
  const colors = EGG_COLOR_IDS.flatMap((c) => Array(by[c]).fill(c)); // (la couleur de chaque œuf du nid)
  startEggSession({ eggs, hens: layers(st), colors });
  const q = await runChoreGame(ui, 'eggs', null, { endText: (stars) => t(`eggs_end${stars}`) });
  const res = eggSession()?.result;
  if (q === null || q === undefined || !res) return;
  const got = collectEggs(st, res);
  addStat(g.profile, 'eggs', got.placed);
  g.xp?.('collect');
  if (got.placed) ui.toast(t('eggs_collected', { n: got.placed }));
  g.emit?.('eggsCollected', got);
  g.save?.();
  ui.renderPanel();
}

/** Le stock, la vente au marché et le client du jour. */
function salesBlock(ui) {
  const g = ui.game;
  const p = g.profile;
  const st = p.hens;
  const boxes = boxesInStock(st);
  const phone = isPhone(); // (📱 sous chaque vente, seulement ce qu'elle rapporte)
  const out = [h('h3', {}, t('hen_eggs')), h('p', { class: 'note' }, t('hen_stock', { n: st.stock, boxes }))];
  const by = stockColors(st);
  if (st.stock > 0) {
    out.push(h('div', { class: 'chips egg-colors' }, EGG_COLOR_IDS.filter((c) => by[c] > 0).map((c) => h('span', {
      class: 'chip', title: t(`hen_egg_${c}`), 'aria-label': `${by[c]} ${t(`hen_egg_${c}`)}`,
    }, eggDot(c), ` ${by[c]}`))));
  }
  const sell = bigAction({
    icon: '🧺',
    text: t('hen_sell'),
    small: phone ? `${MARKET_BOX_PRICE} 🪙` : t('hen_sellPrice', { price: MARKET_BOX_PRICE }),
    off: boxes < 1,
    onClick: () => {
      const r = sellBoxes(p, st, 1);
      if (!r.ok) return ui.toast(t('hen_notEnough'));
      audio.ui('coin');
      ui.toast(isSandbox(p) ? t('hen_soldSandbox') : t('hen_sold', { n: r.earned }));
      g.save?.();
      ui.renderPanel();
      return null;
    },
  });
  const o = clientOrder(st, g.day ?? 1);
  const who = t(`hen_client_${o.who}`);
  const order = o.done
    ? h('p', { class: 'note' }, t('hen_orderDone', { who }))
    : bigAction({
      icon: '📦',
      text: t('hen_order', { who, n: o.boxes }),
      small: phone ? `${o.boxes * o.price} 🪙` : `${t('hen_orderGive')} · ${t('hen_orderPrice', { price: o.price })}`,
      off: boxes < o.boxes,
      onClick: () => {
        const r = fillOrder(p, st, g.day ?? 1);
        if (!r.ok) return ui.toast(t(r.reason === 'done' ? 'hen_orderDone' : 'hen_notEnough', { who }));
        audio.ui('coin');
        ui.toast(isSandbox(p) ? t('hen_orderThanksSandbox', { who }) : t('hen_orderThanks', { who, n: r.earned }));
        g.save?.();
        ui.renderPanel();
        return null;
      },
    });
  const rainbow = bigAction({
    icon: '🌈',
    text: t('hen_rainbow'),
    small: phone ? `${RAINBOW_BOX_PRICE} 🪙` : t('hen_rainbowPrice', { price: RAINBOW_BOX_PRICE }),
    off: !rainbowBox(st),
    onClick: () => {
      const r = sellRainbowBox(p, st);
      if (!r.ok) {
        if (r.reason === 'notEnough') return ui.toast(t('hen_notEnough'));
        return ui.toast(t('hen_rainbowMissing', { list: r.missing.map((c) => t(`hen_egg_${c}`)).join(', ') }));
      }
      audio.ui('coin');
      ui.toast(isSandbox(p) ? t('hen_rainbowSoldSandbox') : t('hen_rainbowSold', { n: r.earned }));
      g.save?.();
      ui.renderPanel();
      return null;
    },
  });
  out.push(h('div', { class: 'action-sheet' }, sell, rainbow, o.done ? null : order));
  if (o.done) out.push(order);
  return out;
}

/** Les poules du poulailler, puis celles qu'on peut acheter. */
function flockBlock(ui) {
  const g = ui.game;
  const p = g.profile;
  const st = p.hens;
  const out = [];
  if (st.flock.length) {
    out.push(h('h3', {}, t('hen_flock')));
    // (chaque poule montre la couleur de ses œufs : cinq races qui ont le même emoji, on les reconnaît quand même)
    out.push(h('div', { class: 'chips' }, isPhone() ? flockChip(st) : null, st.flock.map((hen) => {
      const def = HEN_KINDS[hen.kind];
      return h('span', { class: 'chip hen-chip', title: t(`hen_kind_${hen.kind}`) },
        `${def.emoji} ${hen.name}`, def.egg ? [' ', eggDot(def.egg)] : null);
    })));
  }
  out.push(h('h3', {}, t('hen_buyTitle')), h('p', { class: 'note' }, t('hen_buyHelp')));
  out.push(h('div', { class: 'cards' }, HEN_KIND_IDS.map((kind) => buyCard(ui, kind))));
  return out;
}

function buyCard(ui, kind) {
  const g = ui.game;
  const p = g.profile;
  const def = HEN_KINDS[kind];
  const afford = canAfford(p, def.price);
  return h('div', { class: 'card' },
    h('span', { class: 'hen-pic', 'aria-hidden': 'true' }, def.emoji),
    h('span', { class: 'card-main' }, h('b', {}, t(`hen_kind_${kind}`)), h('small', {}, price(p, def.price)),
      def.egg ? h('small', { class: 'hen-egg' }, eggDot(def.egg), ` ${t(`hen_egg_${def.egg}`)}`) : null),
    h('button', {
      class: `primary ${afford ? '' : 'off'}`,
      onClick: () => {
        const r = buyHen(p, p.hens, kind, { hasCoop: g.henHouse?.hasCoop() });
        if (!r.ok) return ui.toast(t(r.reason === 'money' ? 'r_money' : `hen_r_${r.reason}`));
        audio.ui('coin');
        cluck(def.rooster ? 'crow' : 'proud');
        ui.toast(t('hen_bought', { name: r.hen.name }));
        g.henHouse?.syncFlock();
        g.emit?.('henBought', r.hen);
        g.save?.();
        ui.renderPanel();
        return null;
      },
    }, t('hen_buy')));
}

/** Pour l'animalerie : une carte « Des poules ? » qui mène au poulailler (ou dit de le construire). */
export function coopShopCard(ui) {
  const g = ui.game;
  const has = g.henHouse?.hasCoop();
  return h('div', { class: 'card' },
    h('span', { class: 'hen-pic', 'aria-hidden': 'true' }, '🐔'),
    h('span', { class: 'card-main' }, h('b', {}, t('hen_shopCard')), h('small', {}, has ? t('hen_shopCardHelp') : t('hen_shopBuild'))),
    has ? h('button', { class: 'primary', onClick: () => openCoop(ui) }, t('hen_shopGo')) : null);
}

