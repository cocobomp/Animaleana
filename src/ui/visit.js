// 👋 Visiter la ferme de quelqu'un (src/sim/visitLink.js) : on ouvre le lien, on se promène, on fait un câlin aux
// animaux. Rien ne se change, rien n'est gardé : la partie n'est jamais écrite sur l'appareil (Game.save), et le temps ne
// passe pas. Et, de l'autre côté : faire le lien de sa propre ferme. Sur le site seulement (l'appli des stores ne
// partage rien vers l'extérieur).

import { t } from '../i18n.js';
import { APP } from '../native/platform.js';
import { createAnimal } from '../sim/animal.js';
import { canVisit, guestLook, openVisit, VISIT_HASH, visitHash } from '../sim/visitLink.js';
import { h } from './dom.js';
import { speciesName } from './names.js';
import { playProfile } from './playProfile.js';

const VISITING = 'visiting'; // (body : la barre du haut, le guide et les boutons de soin s'effacent, src/ui/visit.css)
const TOAST_MS = 5000;

/** Peut-on faire et ouvrir un lien de visite ici ? (la version « à emporter » n'a pas d'adresse à donner) */
export const visitAvailable = (loc = globalThis.location) => !APP.native && !!loc?.protocol?.startsWith('http') && canVisit();

export const isVisitLink = (loc = globalThis.location) => !!loc?.hash?.startsWith(VISIT_HASH);

/** Un animal du lien : ce qu'on ne voit pas (besoins, caractère) est inventé ; sans nom, celui de son espèce. */
export function guestAnimal(card) {
  const { species, breed, sex, ageDays, location } = card;
  const base = createAnimal({ species, breed: breed === 'mix' ? undefined : breed, sex, ageDays, location, name: '' });
  return { ...base, name: speciesName(base), ...card, look: guestLook(base.look, card.look) };
}

/** L'adresse redevient celle du jeu : recharger la page n'ouvre plus la visite. */
const forgetLink = () => history.replaceState(null, '', location.pathname + location.search);

/** On entre : la promenade commence, avec un seul bouton pour repartir. */
async function enter(ui, guest) {
  document.body.classList.add(VISITING);
  await playProfile(ui, guest);
  const bar = h('div', { class: 'visit-bar' },
    h('span', {}, `👋 ${t('vis_here')}`),
    h('button', { class: 'primary', onClick: () => leave(ui, bar) }, t('vis_leave')));
  ui.root.append(bar);
}

function leave(ui, bar) {
  bar.remove();
  document.body.classList.remove(VISITING);
  ui.game.stop();
  forgetLink();
  ui.showProfiles();
}

/** L'écran d'arrivée d'un lien de visite : sa ferme se prépare pendant qu'on le lit. */
export async function showVisit(ui) {
  const guest = await openVisit(location.hash, guestAnimal);
  if (!guest) {
    forgetLink();
    ui.showProfiles();
    ui.toast(t('vis_broken'), TOAST_MS);
    return;
  }
  ui.screen.replaceChildren(h('div', { class: 'menu enter visit-invite' },
    h('h1', {}, t('vis_title')),
    h('p', { class: 'tagline' }, t('vis_invite')),
    h('button', { class: 'primary big', onClick: () => enter(ui, guest) }, t('vis_enter')),
    h('button', { onClick: () => { forgetLink(); ui.showProfiles(); } }, t('vis_mine'))));
  ui.screen.hidden = false;
  ui.game.ahead?.prepare(guest);
}

async function send(ui, withNames) {
  const url = `${location.origin}${location.pathname}${await visitHash(ui.game.profile, { withNames })}`;
  if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: t('title'), text: t('vis_text'), url });
      return ui.hideModal();
    } catch (err) {
      if (err?.name === 'AbortError') return undefined; // (fenêtre de partage fermée : on reste ici)
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    ui.hideModal();
    ui.toast(t('vis_copied'), TOAST_MS);
  } catch {
    showLink(ui, url); // (copie refusée par le navigateur : le lien à copier soi-même)
  }
  return undefined;
}

function showLink(ui, url) {
  ui.hideModal();
  ui.showModal([
    h('label', { class: 'field' }, h('span', {}, t('vis_copyMe')), h('input', { type: 'text', readonly: true, enterkeyhint: 'done', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', value: url, onFocus: (e) => e.target.select() })),
    h('div', { class: 'row end' }, h('button', { class: 'primary', onClick: () => ui.hideModal() }, t('close'))),
  ]);
}

/** « Faire visiter ma ferme » (menu du jeu) : ce que le lien montre, le choix des noms, et le lien. */
export function openShareVisit(ui) {
  const names = h('input', { type: 'checkbox' });
  ui.showModal([
    h('h3', {}, t('vis_share')),
    h('p', {}, t('vis_shareHelp')),
    h('label', { class: 'visit-names' }, names, h('span', {}, t('vis_names'))),
    h('div', { class: 'row end' },
      h('button', { 'data-escape': true, onClick: () => ui.hideModal() }, t('cancel')),
      h('button', { class: 'primary', onClick: () => send(ui, names.checked) }, t('vis_send'))),
  ]);
}
