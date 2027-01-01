// ▶️ Commencer une partie en un seul écran : son prénom, et on joue. La ferme est à la maison, avec des chevaux, en facile ;
// trois chevaux attendent dans la cour (src/game/StarterHorses.js). Le personnage, les autres élevages et le reste se
// changent en jouant ; qui veut tout choisir avant de commencer touche « Tout choisir » (newProfile, src/ui/screens.js).
// La partie est prête avant qu'on l'ouvre : draftFarm() la crée, src/game/farmAhead.js bâtit sa ferme pendant ce temps.

import { linkNewParty } from '../cloud/account.js';
import { t } from '../i18n.js';
import { firstHour, sunOfPlace } from '../sim/daylight.js';
import { DEFAULT_FARM_KINDS, startFarm } from '../sim/farmKinds.js';
import { PLACES } from '../sim/places.js';
import { createProfile, saveProfile } from '../sim/profile.js';
import { h } from './dom.js';
import { playProfile } from './playProfile.js';
import { playerNameField } from './playerName.js';
import { focusField } from './viewport.js';

const HOME = 'maison';
const NAME_MAX = 16;
const MINUTES = 60;

let draft = null; // la partie qui attend son prénom
let starting = false; // une partie part (deux touchers de suite, Entrée gardée : une seule partie, pas deux)

/** La prochaine partie, toujours la même tant qu'elle n'a pas commencé. */
export function draftFarm() {
  if (draft) return draft;
  draft = startFarm(createProfile('', 'sandbox', HOME), DEFAULT_FARM_KINDS);
  draft.clock = firstHour(sunOfPlace(PLACES[HOME])) * MINUTES; // (en hiver, à 8 h, on découvrait la ferme dans le noir)
  return draft;
}

function begin(ui, name) {
  if (starting) return Promise.resolve();
  starting = true;
  try {
    const profile = draftFarm();
    draft = null;
    const now = Date.now();
    Object.assign(profile, { name, createdAt: now, updatedAt: now });
    saveProfile(profile);
    linkNewParty(profile.id); // créée pendant qu'on est connecté : elle va dans ce compte
    // (le verrou de playProfile vient trop tard : la partie était déjà enregistrée, une de plus à chaque fois)
    return playProfile(ui, profile).finally(() => { starting = false; });
  } catch (err) {
    starting = false;
    throw err;
  }
}

/** o : { back() : retour à l'accueil, chooseAll(prénom) : tout choisir soi-même }. */
export function quickStart(ui, { back, chooseAll }) {
  ui.game.ahead?.prepare(draftFarm());
  // Majuscule au début, ni correction ni suggestions ; Entrée = « C'est parti », Échap = « Annuler ».
  const name = h('input', {
    type: 'text', maxlength: NAME_MAX, placeholder: t('profileName'),
    enterkeyhint: 'go', autocapitalize: 'words', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const field = playerNameField(name);
  const go = () => {
    const typed = name.value.trim();
    if (typed) begin(ui, typed);
    else field.nudge(); // (rien d'écrit : un mot gentil, et non plus un bouton qui ne fait rien)
  };
  name.addEventListener('keydown', (e) => {
    if (e.isComposing || !['Enter', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.repeat) return; // (touche gardée enfoncée : elle ne compte qu'une fois)
    if (e.key === 'Enter') go();
    else back();
  });
  ui.screen.replaceChildren(h('div', { class: 'menu quick-start enter' },
    h('h1', {}, t('newProfile')),
    h('p', { class: 'tagline' }, t('qs_help')),
    field.el,
    h('div', { class: 'row end' },
      h('button', { 'data-escape': true, onClick: back }, t('cancel')),
      h('button', { class: 'primary', onClick: go }, t('qs_go'))),
    h('div', { class: 'row end' }, h('button', { class: 'small', onClick: () => chooseAll(name.value.trim()) }, t('qs_all')))));
  ui.screen.hidden = false;
  ui.screen.scrollTop = 0;
  // (tout de suite, dans le toucher : sur iPhone, le clavier ne s'ouvre pas autrement)
  focusField(name);
}
