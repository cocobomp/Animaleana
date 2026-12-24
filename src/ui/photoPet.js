// 📷 « Mon vrai animal » : le joueur choisit une photo de son animal, la cadre, et le jeu le fabrique. Les étapes : un
// adulte dit oui (une seule fois), la photo, le cadre, l'attente, puis l'animal (src/ui/photoPetResult.js).
// Ce qui part et ce qui revient : src/cloud/photoPet.js. La photo reste en mémoire le temps de l'écran, jamais gardée.

import { h } from './dom.js';
import { L, t } from '../i18n.js';
import { askPhotoPet, photoPetAvailable } from '../cloud/photoPet.js';
import { readFinding } from '../sim/photoPet.js';
import { SPECIES, isOffered } from '../sim/species.js';
import { openAddFarmKind } from './farmKindsPanel.js';
import { askParent } from './parentGate.js';
import { photoFrame } from './photoFrame.js';
import { openPhotoResult } from './photoPetResult.js';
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

/**
 * La première vignette de la bande de l'animalerie, à côté d'« Un croisé » (crossStrip). null dans l'appli des stores et la
 * version « à emporter », qui n'envoient rien.
 */
export function photoPetCard(ui) {
  if (!photoPetAvailable()) return null;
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

const STEPS = {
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
  if (DAY_IS_OVER.has(st.reason)) return [main(`🐾 ${t('pp_myself')}`, () => ui.openShop())];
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
  else openPhotoResult(ui, pet, { still: st.still, again: () => openPhotoPet(ui) });
}

export function openPhotoPet(ui) {
  const st = {
    step: hasConsent() ? 'pick' : 'parent', frame: null, still: null, isLong: false, reason: null, message: '',
    go: (step) => { st.step = step; ui.renderPanel(); },
    sorry: (reason, message = t(`pp_${reason}`)) => { Object.assign(st, { reason, message }); st.go('sorry'); },
    isOpen: () => ui.panel?.photoPet === st,
  };
  ui.openPanel({ title: `📷 ${t('pp_title')}`, render: () => h('div', { class: `pp-step pp-step-${st.step}` }, STEPS[st.step](ui, st)) });
  ui.panel.photoPet = st;
}
