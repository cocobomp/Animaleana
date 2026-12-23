// 📷 L'animal fait d'après la photo : lui en 3D, sa photo à côté, et de quoi corriger (sa race, un croisement, sa couleur,
// son sexe, son âge). Puis on lui donne son nom, et il vient à la ferme, gratuitement. Règles : src/sim/photoPet.js.

import { h, hexColor } from './dom.js';
import { L, t } from '../i18n.js';
import { AGE_STAGES } from '../sim/adoption.js';
import { photoLook } from '../sim/photoPet.js';
import { SPECIES, getBreed } from '../sim/species.js';
import { thumb } from '../game/thumbScenes.js';
import { lookThumbSpec } from './animalPic.js';
import { crossNameOf } from './crossName.js';
import { coatLabel } from './names.js';

const SEEDS = 1e6;
const NO_CROSS = null;

const speciesOf = (st) => SPECIES[st.species];
const breedOf = (st, i = 0) => getBreed(st.species, st.mix[i]);
const isCrossed = (st) => st.mix.length === 2;
const remake = (st) => { st.look = photoLook({ ...st, fur: st.isPhotoCoat ? st.fur : null }); };

function breedPic(ui, st, breed, [w, hh], cls) {
  const spec = { kind: 'animal', species: st.species, breed: breed.id, colorIndex: 0, sex: 'f', stage: 'adult' };
  return thumb(ui.game, spec, { w, h: hh, emoji: speciesOf(st).emoji, cls, alt: '' });
}

const petName = (st) => (isCrossed(st) ? crossNameOf([breedOf(st), breedOf(st, 1)], st.sex) : L(breedOf(st).name));

/** Lui en 3D, et sa photo dans le coin. */
function stage(ui, st, still) {
  const name = petName(st);
  const pic = thumb(ui.game, lookThumbSpec(st), { w: 320, h: 240, emoji: speciesOf(st).emoji, cls: 'pp-pet', urgent: true, alt: name, hold: 'photo-pet' });
  return h('div', { class: 'pp-stage' },
    pic,
    h('div', { class: `pp-inset ${st.species === 'horse' ? 'is-left' : ''}` }, still), // (du côté de la croupe, jamais sur la tête)
    h('h3', { class: 'pp-found' }, st.isBreedKnown ? t('pp_found', { g: st.sex }) : t('pp_unsure')),
    h('b', { class: 'pp-name', 'aria-live': 'polite' }, name));
}

/** Sa race, et « croisé ? » : on touche ce qu'on veut changer. */
function breedRow(ui, st) {
  const open = (i) => { st.open = st.open === i ? null : i; ui.renderPanel(); };
  const slot = (i, breed, label) => h('button', {
    class: `cross-slot ${st.open === i ? 'is-open' : ''}`, 'aria-expanded': String(st.open === i), 'aria-label': label, onClick: () => open(i),
  }, breed ? breedPic(ui, st, breed, [72, 54], 'cross-slot-pic') : h('span', { class: 'pp-plus', 'aria-hidden': 'true' }, '＋'),
  h('b', {}, breed ? L(breed.name) : t('pp_cross')));
  const second = isCrossed(st) ? breedOf(st, 1) : null;
  return h('div', { class: 'cross-slots' },
    slot(0, breedOf(st), `${t('pp_breed')} : ${L(breedOf(st).name)}`),
    h('span', { class: 'cross-times', 'aria-hidden': 'true' }, '×'),
    slot(1, second, second ? `${t('pp_crossSay')} : ${L(second.name)}` : t('pp_crossSay')));
}

function pickBreed(ui, st, id) {
  const mix = [...st.mix];
  if (id === NO_CROSS) mix.length = 1;
  else mix[st.open] = id;
  Object.assign(st, { mix, open: null, colorIndex: 0, isBreedKnown: true });
  remake(st);
  ui.renderPanel();
  ui.panelBody.scrollTop = 0;
}

function breedGrid(ui, st) {
  const other = st.mix[1 - st.open];
  const card = (id, pic, label) => h('button', { class: `cross-pick ${st.mix[st.open] === id ? 'selected' : ''}`, onClick: () => pickBreed(ui, st, id) }, pic, h('span', {}, label));
  return h('div', { class: 'cross-grid' },
    st.open === 1 ? card(NO_CROSS, h('span', { class: 'cross-pick-pic pp-plus', 'aria-hidden': 'true' }, '✕'), t('pp_notCross')) : null,
    speciesOf(st).breeds.filter((b) => b.id !== other).map((b) => card(b.id, breedPic(ui, st, b, [112, 84], 'cross-pick-pic'), L(b.name))));
}

/** Sa couleur : celle de la photo, ou une robe de sa race. Croisé : le dé, pour une autre allure. */
function coatRow(ui, st) {
  const choose = (change) => { Object.assign(st, change); remake(st); ui.renderPanel(); };
  if (isCrossed(st)) return h('button', { class: 'cross-dice', onClick: () => choose({ seed: Math.floor(Math.random() * SEEDS) }) }, h('span', { class: 'cross-die', 'aria-hidden': 'true' }, '🎲'), t('cross_dice'));
  const swatch = (isOn, [a, b], label, change) => h('button', {
    class: `swatch-btn ${isOn ? 'selected' : ''}`, 'aria-label': label, title: label, 'aria-pressed': String(isOn),
    style: { background: `linear-gradient(135deg, ${hexColor(a)} 50%, ${hexColor(b)} 50%)` }, onClick: () => choose(change),
  }, change.isPhotoCoat ? h('span', { class: 'pp-cam', 'aria-hidden': 'true' }, '📷') : null);
  return h('div', { class: 'pp-coats', role: 'group', 'aria-label': t('pp_coat') },
    st.fur ? swatch(st.isPhotoCoat, st.fur, t('pp_coatPhoto'), { isPhotoCoat: true, colorIndex: st.photoColor }) : null,
    breedOf(st).colors.map((c, i) => swatch(!st.isPhotoCoat && st.colorIndex === i, [c.coat, c.secondary], coatLabel(c, st.sex), { isPhotoCoat: false, colorIndex: i })));
}

function optionRow(ui, st) {
  const chip = (key, value, label, say = label) => h('button', {
    class: `small ${st[key] === value ? 'primary' : ''}`, 'aria-label': say, 'aria-pressed': String(st[key] === value),
    onClick: () => { st[key] = value; ui.renderPanel(); },
  }, label);
  return h('div', { class: 'cross-options' },
    h('div', { class: 'row' }, chip('sex', 'f', '♀', t('female')), chip('sex', 'm', '♂', t('male'))),
    h('div', { class: 'row' }, AGE_STAGES.map((s) => chip('stage', s, t(`stage_${s}`)))));
}

async function bringHome(ui, st) {
  const pic = thumb(ui.game, lookThumbSpec(st), { w: 160, h: 120, emoji: speciesOf(st).emoji, cls: 'cross-confirm', urgent: true, alt: '' });
  const name = await ui.prompt(t('pp_name', { g: st.sex }), '', pic);
  if (name === null) return;
  if (ui.game.welcomePet({ species: st.species, look: st.look, sex: st.sex, stage: st.stage }, name)) ui.closePanel();
}

/** pet : readFinding (src/sim/photoPet.js) ; still : la photo cadrée (un canvas) ; again : recommencer avec une autre. */
export function openPhotoResult(ui, pet, { still, again }) {
  const st = { ...pet, photoColor: pet.colorIndex, isPhotoCoat: !!pet.fur, sex: 'm', seed: Math.floor(Math.random() * SEEDS), open: pet.isBreedKnown ? null : 0 };
  remake(st);
  const details = () => [
    coatRow(ui, st),
    optionRow(ui, st),
    h('div', { class: 'cross-foot' }, h('button', { class: 'primary big', onClick: () => bringHome(ui, st) }, `🏡 ${t('pp_adopt', { g: st.sex })}`)),
    h('button', { class: 'small pp-again', onClick: again }, `📷 ${t('pp_other')}`),
  ];
  ui.openPanel({
    title: `📷 ${t('pp_title')}`,
    render: () => h('div', { class: 'pp-result' },
      stage(ui, st, still),
      h('div', {}, breedRow(ui, st), ...(st.open === null ? details() : [breedGrid(ui, st)]))),
  });
}
