// 📷 « Mon vrai animal » : avec sa photo (un adulte dit oui, une seule fois ; la photo, le cadre, l'attente), ou sans photo
// (on choisit son espèce, et tout se fait sur l'appareil). Puis on le finit soi-même : src/ui/petMaker.js.
// Ce qui part et ce qui revient : src/cloud/photoPet.js. La photo reste en mémoire le temps de l'écran, jamais gardée.

import { h } from './dom.js';
import { L, t } from '../i18n.js';
import { askPhotoPet, photoPetAvailable } from '../cloud/photoPet.js';
import { thumb } from '../game/thumbScenes.js';
import { readFinding } from '../sim/photoPet.js';
import { SPECIES, isOffered } from '../sim/species.js';
import { openAddFarmKind } from './farmKindsPanel.js';
import { makePet } from './openPetMaker.js';
import { askParent } from './parentGate.js';
import { photoFrame } from './photoFrame.js';
import './photoPet.css';

const CONSENT_KEY = 'animaleana.photoPet.parentOk';
/** Au-delà, un deuxième petit mot : le modèle prend parfois son temps. */
const LONG_WAIT_MS = 6000;
/** Refus après lesquels la même photo peut repartir telle quelle ; ceux du jour, où aucune photo ne partira plus. */
const CAN_RETRY = new Set(['offline', 'busy']);
const DAY_IS_OVER = new Set(['person', 'everyone']);
/** Une photo de téléphone (12 à 48 millions de points) est tout de suite réduite : la mémoire reste au jeu. */
const MAX_SIDE = 2048;

function hasConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false; // (stockage bloqué : l'adulte répond à chaque fois)
  }
}

function saveConsent() {
  try {
    localStorage.setItem(CONSENT_KEY, '1');
  } catch {
    /* stockage bloqué ou plein : la question reviendra */
  }
}

/** La première vignette de la bande de l'animalerie, à côté d'« Un croisé » (crossStrip). */
export function photoPetCard(ui) {
  return h('button', { class: 'cross-card cross-card-own', onClick: () => openPhotoPet(ui) },
    h('span', { class: 'cross-card-pic pp-card-icon', 'aria-hidden': 'true' }, '📷'),
    h('b', {}, t('pp_card')), h('small', {}, t('pp_cardHint')));
}

/** La photo choisie, réduite, dans un canvas. */
async function loadPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = h('canvas', { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch (cause) {
    throw new Error(`Photo illisible (${file.type || 'type inconnu'})`, { cause });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Le bouton « Choisir une photo » : le vrai champ de fichier est dessous (le téléphone propose aussi l'appareil photo). */
function chooseButton(st, label, cls = '') {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'pp-file' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      st.frame = photoFrame(await loadPhoto(file));
      st.go('frame');
    } catch {
      st.sorry('photo');
    }
  });
  return h('label', { class: `pp-choose ${cls}` }, label, input);
}

const privacyNote = () => h('p', { class: 'pp-privacy' }, h('span', { 'aria-hidden': 'true' }, '🔒'), h('span', {}, t('pp_privacy')));

/** Sans photo : son espèce, puis tout le reste se choisit (src/ui/petMaker.js). */
function speciesCard(ui, id) {
  const { name, breeds } = SPECIES[id];
  const pic = thumb(ui.game, { kind: 'animal', species: id, breed: breeds[0].id, colorIndex: 0, sex: 'f', stage: 'adult' }, { w: 112, h: 84, emoji: SPECIES[id].emoji, cls: 'cross-pick-pic', alt: '' });
  const make = () => makePet(ui, { species: id, mix: [breeds[0].id], isBreedKnown: false });
  return h('button', { class: 'cross-pick pp-species', onClick: make }, pic, h('b', {}, L(name)));
}

const STEPS = {
  how: (ui, st) => [
    h('button', { class: 'pp-way', onClick: () => st.go(hasConsent() ? 'pick' : 'parent') },
      h('span', { class: 'pp-way-icon', 'aria-hidden': 'true' }, '📷'), h('b', {}, t('mk_withPhoto')), h('small', {}, t('mk_withPhotoHint'))),
    h('button', { class: 'pp-way', onClick: () => st.go('species') },
      h('span', { class: 'pp-way-icon', 'aria-hidden': 'true' }, '🐾'), h('b', {}, t('mk_noPhoto')), h('small', {}, t('mk_noPhotoHint'))),
  ],
  species: (ui) => [
    h('p', { class: 'pp-lead' }, t('mk_which')),
    h('div', { class: 'cross-grid pp-kinds' }, Object.keys(SPECIES).filter(isOffered).map((id) => speciesCard(ui, id))),
  ],
  parent: (ui, st) => [
    h('p', { class: 'pp-lead' }, t('pp_askWhy')),
    privacyNote(),
    h('button', {
      class: 'primary big',
      onClick: async () => {
        if (!(await askParent(ui))) return;
        saveConsent();
        st.go('pick');
      },
    }, `👪 ${t('pp_askParent')}`),
  ],
  pick: (ui, st) => [
    h('p', { class: 'pp-lead' }, t('pp_intro')),
    chooseButton(st, `📷 ${t('pp_choose')}`, 'is-main'),
    privacyNote(),
  ],
  frame: (ui, st) => [
    h('p', { class: 'pp-lead' }, t('pp_frame')),
    st.frame.el,
    h('button', { class: 'primary big', onClick: () => send(ui, st) }, `🔍 ${t('pp_send')}`),
    chooseButton(st, t('pp_other')),
  ],
  look: (ui, st) => [
    h('div', { class: 'pp-looking' }, st.still, h('span', { class: 'pp-beam', 'aria-hidden': 'true' })),
    h('p', { class: 'pp-lead', role: 'status' }, t(st.isLong ? 'pp_lookingLong' : 'pp_looking')),
  ],
  sorry: (ui, st) => [
    h('p', { class: 'pp-lead', role: 'status' }, st.message),
    ...afterSorry(ui, st),
  ],
};

/** Que faire maintenant ? Réessayer, ajouter l'élevage, choisir soi-même, ou une autre photo. */
function afterSorry(ui, st) {
  const main = (label, onClick) => h('button', { class: 'primary big', onClick }, label);
  if (DAY_IS_OVER.has(st.reason)) return [main(`🐾 ${t('pp_myself')}`, () => st.go('species'))];
  if (CAN_RETRY.has(st.reason)) return [main(t('pp_retry'), () => send(ui, st)), chooseButton(st, `📷 ${t('pp_other')}`)];
  if (st.reason === 'notRaised') return [main(`➕ ${t('fk_add')}`, () => openAddFarmKind(ui)), chooseButton(st, `📷 ${t('pp_other')}`)];
  return [chooseButton(st, `📷 ${t('pp_other')}`, 'is-main')];
}

/** Envoie ce qui est dans le cadre, attend, et montre l'animal (ou dit pourquoi ça n'a pas marché). */
async function send(ui, st) {
  st.still = st.frame.still();
  st.still.className = 'pp-still';
  st.isLong = false;
  st.go('look');
  const slow = setTimeout(() => { st.isLong = true; if (st.isOpen()) ui.renderPanel(); }, LONG_WAIT_MS);
  let answer;
  try {
    answer = await askPhotoPet(await st.frame.toJpeg());
  } catch {
    answer = { reason: 'photo' }; // (la photo n'a pas pu être redessinée)
  } finally {
    clearTimeout(slow);
  }
  if (!st.isOpen()) return; // (l'écran a été fermé pendant l'attente)
  const pet = answer.reason ? null : readFinding(answer.found);
  if (answer.reason) st.sorry(answer.reason);
  else if (!pet) st.sorry('none');
  else if (!isOffered(pet.species)) st.sorry('notRaised', `${SPECIES[pet.species].emoji} ${t('pp_notRaised', { species: L(SPECIES[pet.species].name) })}`);
  else makePet(ui, pet, { photo: st.still, again: () => openPhotoPet(ui, 'pick') });
}

/** step : la première étape. (Pas d'envoi de photo dans l'appli des stores ni dans la version « à emporter ».) */
export function openPhotoPet(ui, step = photoPetAvailable() ? 'how' : 'species') {
  const st = {
    step, frame: null, still: null, isLong: false, reason: null, message: '',
    go: (step) => { st.step = step; ui.renderPanel(); },
    sorry: (reason, message = t(`pp_${reason}`)) => { Object.assign(st, { reason, message }); st.go('sorry'); },
    isOpen: () => ui.panel?.photoPet === st,
  };
  ui.openPanel({ title: `📷 ${t('pp_title')}`, render: () => h('div', { class: `pp-step pp-step-${st.step}` }, STEPS[st.step](ui, st)) });
  ui.panel.photoPet = st;
}
