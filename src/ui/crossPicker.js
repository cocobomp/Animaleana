// 🐾 Un croisé (animalerie et élevage) : deux races au choix, l'animal qu'elles donnent, un dé pour une autre allure, et on
// l'adopte. crossStrip : la bande « Un croisé » de l'animalerie, avec des mélanges célèbres (src/sim/crossIdeas.js).
// Les règles du mélange : src/sim/crossBreed.js et crossLook.js ; les noms : crossName.js.
import { h } from './dom.js';
import { L, t } from '../i18n.js';
import { freeName, namesInUse } from '../sim/animal.js';
import { AGE_STAGES, animalPrice } from '../sim/adoption.js';
import { CROSS_IDEAS, ideaLook } from '../sim/crossIdeas.js';
import { newCrossLook } from '../sim/crossLook.js';
import { canAfford, isSandbox } from '../sim/profile.js';
import { SPECIES, getBreed } from '../sim/species.js';
import { thumb } from '../game/thumbScenes.js';
import { lookThumbSpec } from './animalPic.js';
import { breedInText, crossNameOf } from './crossName.js';
import './crossPicker.css';

const SLOTS = [0, 1];
const pairOf = (species, mix) => mix.map((id) => getBreed(species, id));

/** « Border collie × berger australien » : le nom court d'un mélange (cartes de la bande). */
function pairLabel(species, mix) {
  const [a, b] = pairOf(species, mix);
  return `${L(a.name)} × ${breedInText(b)}`;
}

function breedPic(g, species, breed, [w, hh], cls) {
  const spec = { kind: 'animal', species, breed, colorIndex: 0, sex: 'f', stage: 'adult' };
  return thumb(g, spec, { w, h: hh, emoji: SPECIES[species].emoji, cls, alt: '' });
}

/** La bande de l'animalerie : own (« Mon vrai animal », ou null), « Un croisé » (deux races au choix), des mélanges célèbres. */
export function crossStrip(ui, species, own = null) {
  const g = ui.game;
  const ideas = CROSS_IDEAS[species] ?? [];
  if (!ideas.length) return own && h('div', { class: 'cross-strip' }, own);
  const card = (label, pic, onClick, hint = null) => h('button', { class: `cross-card ${hint ? 'cross-card-own' : ''}`, onClick },
    pic, h('b', {}, label), hint ? h('small', {}, hint) : null);
  const picOf = (idea) => thumb(g, lookThumbSpec({ species, look: ideaLook(species, idea), sex: 'f', stage: 'adult' }),
    { w: 132, h: 99, emoji: SPECIES[species].emoji, cls: 'cross-card-pic', alt: '' });
  return h('div', { class: 'cross-strip' }, own,
    card(t('cross_card'), h('span', { class: 'cross-card-pic cross-card-dice', 'aria-hidden': 'true' }, '🎲'), () => openCrossPicker(ui, { species, asked: true }), t('cross_cardHint')),
    ideas.map((idea) => card(pairLabel(species, idea.mix), picOf(idea), () => openCrossPicker(ui, { species, idea }))));
}

/** Les deux races : on touche celle qu'on veut changer. */
function slotRow(ui, st) {
  const slot = (i) => {
    const breed = getBreed(st.species, st.mix[i]);
    return h('button', {
      class: `cross-slot ${st.open === i ? 'is-open' : ''}`,
      'aria-expanded': String(st.open === i),
      'aria-label': `${t(i ? 'cross_second' : 'cross_first')} : ${L(breed.name)}`,
      onClick: () => { st.open = st.open === i ? null : i; ui.renderPanel(); },
    }, breedPic(ui.game, st.species, breed.id, [72, 54], 'cross-slot-pic'), h('b', {}, L(breed.name)));
  };
  return h('div', { class: 'cross-slots' }, slot(0), h('span', { class: 'cross-times', 'aria-hidden': 'true' }, '×'), slot(1));
}

/** Toutes les races de l'espèce, pour la place ouverte (pas celle de l'autre place : il en faut deux différentes). */
function breedGrid(ui, st) {
  const other = st.mix[1 - st.open];
  return h('div', { class: 'cross-grid' }, SPECIES[st.species].breeds.filter((b) => b.id !== other).map((b) => h('button', {
    class: `cross-pick ${b.id === st.mix[st.open] ? 'selected' : ''}`,
    onClick: () => {
      st.mix[st.open] = b.id;
      st.open = null;
      reroll(st);
      ui.renderPanel();
      ui.panelBody.scrollTop = 0;
    },
  }, breedPic(ui.game, st.species, b.id, [112, 84], 'cross-pick-pic'), h('span', {}, L(b.name)))));
}

const reroll = (st) => { st.look = newCrossLook(st.species, st.mix); };

/** L'animal que ça donne, son nom et le dé. */
function resultStage(ui, st) {
  const name = crossNameOf(pairOf(st.species, st.mix), st.sex);
  const pic = thumb(ui.game, lookThumbSpec(st), {
    w: 320, h: 240, emoji: SPECIES[st.species].emoji, cls: 'cross-pic', urgent: true, alt: name, hold: `cross:${st.species}:${st.mix.join('+')}`,
  });
  const dice = h('button', {
    class: 'cross-dice',
    onClick: () => { reroll(st); st.rolls += 1; ui.renderPanel(); },
  }, h('span', { class: `cross-die ${st.rolls ? `is-rolled-${st.rolls % 2}` : ''}`, 'aria-hidden': 'true' }, '🎲'), h('span', { class: 'cross-dice-text' }, t('cross_dice')));
  return h('div', { class: 'cross-stage' }, pic, h('b', { class: 'cross-name', 'aria-live': 'polite' }, name), dice);
}

function optionRow(ui, st) {
  const chip = (key, value, label, say = label) => h('button', {
    class: `small ${st[key] === value ? 'primary' : ''}`,
    'aria-label': say,
    'aria-pressed': String(st[key] === value),
    onClick: () => { st[key] = value; ui.renderPanel(); },
  }, label);
  return h('div', { class: 'cross-options' },
    h('div', { class: 'row' }, chip('sex', 'f', '♀', t('female')), chip('sex', 'm', '♂', t('male'))),
    h('div', { class: 'row' }, AGE_STAGES.map((s) => chip('stage', s, t(`stage_${s}`)))));
}

function adoptButton(ui, st) {
  const g = ui.game;
  const price = animalPrice(st, st.stage);
  const canPay = canAfford(g.profile, price);
  const adopt = async () => {
    const pic = thumb(g, lookThumbSpec(st), { w: 160, h: 120, emoji: SPECIES[st.species].emoji, cls: 'cross-confirm', urgent: true, alt: '' });
    const name = await ui.prompt(t('chooseName'), freeName(namesInUse(g.profile)), pic);
    if (name === null) return;
    if (g.buyAnimal({ species: st.species, cross: st.look, sex: st.sex, stage: st.stage }, name)) ui.closePanel();
  };
  return h('div', { class: 'cross-foot' },
    canPay ? null : h('p', { class: 'note goal-short' }, t('tk_missing', { n: price - (g.profile.money ?? 0) })),
    h('button', { class: 'primary big', disabled: !canPay, onClick: adopt }, isSandbox(g.profile) ? `🐾 ${t('cross_adopt')}` : `🐾 ${t('cross_adopt')} · ${price} 🪙`));
}

/**
 * L'écran « Un croisé ». idea : un mélange célèbre, montré tel quel ; asked : on vient choisir deux races soi-même (la
 * première place s'ouvre tout de suite).
 */
export function openCrossPicker(ui, { species, idea = CROSS_IDEAS[species][0], asked = false }) {
  const st = { species, mix: [...idea.mix], look: ideaLook(species, idea), sex: 'f', stage: 'young', open: asked ? SLOTS[0] : null, rolls: 0 };
  const back = h('button', { class: 'small cross-back', onClick: () => ui.openShop({ species }) }, `← ${t('cross_back')}`);
  const render = () => [
    slotRow(ui, st),
    ...(st.open === null ? [h('div', { class: 'cross-result' }, resultStage(ui, st), optionRow(ui, st), adoptButton(ui, st)), back] : [breedGrid(ui, st)]),
  ];
  ui.openPanel({ title: `🐾 ${t('cross_title')}`, render });
}
