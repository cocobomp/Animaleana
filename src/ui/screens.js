// Écrans plein écran : choix du profil et création de l'avatar.

import { h } from './dom.js';
import { placeCard, placeGrid } from './placeCards.js'; // 🧭 les lieux en photos
import { iconEl } from './icons.js';
import { focusField } from './viewport.js';
import { t, getLang, setLang } from '../i18n.js';
import { listProfiles, loadProfile, createProfile, saveProfile } from '../sim/profile.js';
import { firstHour, sunOfPlace } from '../sim/daylight.js';
import { PLACES, PLACE_IDS } from '../sim/places.js';
import { L } from '../i18n.js';
import { showAvatarEditor } from './avatarEditor.js'; // l'écran du personnage
import { openExport, pickRestoreFile, openUnreadable, saveWhy } from './saveGame.js'; // 💾 sauvegarder / 📂 restaurer une partie (fichier)
import { cloudCard, syncMessage } from './cloudAccount.js'; // ☁️ compte Google (facultatif)
import { onCloudChange, cloudState, partyLink, linkToAccount, linkNewParty, deleteKind, deleteParty } from '../cloud/account.js';
import { openFeedback } from './feedbackWindow.js'; // 💌 ton avis
import { feedbackShown } from '../cloud/feedback.js'; // (en veille, et seulement dans le jeu en ligne)
import { APP } from '../native/platform.js'; // 📱 l'appli des stores : ni « à emporter », ni état du cache hors ligne
import { parentsButton } from './parentsCorner.js'; // 👪 coin des parents
import { difficultyCards } from './difficulty.js'; // 🌱 Facile / 🔥 Hardcore
import { chooseFarm } from './farmPicker.js'; // « Ta ferme » : les élevages
import { playProfile } from './playProfile.js'; // ▶️ le voile « La ferme se prépare… », puis la partie
import { startFarm } from '../sim/farmKinds.js';
import { draftFarm, quickStart } from './quickStart.js'; // ▶️ une nouvelle partie en un écran
import { playerNameField } from './playerName.js'; // ✏️ le prénom : un dé 🎲, un mot gentil s'il manque

export { showAvatarEditor };

let stopCloudWatch = null; // un seul abonnement aux changements du compte, même si l'écran est rouvert
let lastReport = null; // dernier résultat de synchro déjà annoncé (pas répété quand l'écran est rouvert)

/** 🌅 La partie qu'on va sans doute ouvrir se bâtit pendant qu'on lit l'accueil : la dernière jouée, sinon une nouvelle. */
function prepareLikely(ui) {
  const last = listProfiles().find((p) => !p.backup);
  ui.game.ahead?.prepare((last && loadProfile(last.id)) ?? draftFarm());
}

export function showProfiles(ui) {
  const render = () => {
    const profiles = listProfiles();
    const signedIn = cloudState().status === 'in';
    const list = profiles.map((p) => {
      // Compte Google : ☁️ sur les parties liées au compte connecté ; « Mettre dans mon compte » sur les autres
      // (gardées sur cet appareil). Les copies de secours restent toujours sur l'appareil.
      const link = signedIn && !p.backup ? partyLink(p.id) : null;
      return h('div', { class: 'profile' },
        h('button', {
          class: 'profile-play',
          onClick: () => {
            const prof = loadProfile(p.id);
            if (prof) playProfile(ui, ui.game.ahead?.partyLike(prof) ?? prof); // (sa ferme est peut-être déjà bâtie)
            else openUnreadable(ui, p); // partie abîmée ou disparue : le dire, et proposer de la restaurer d'un fichier
          },
        }, h('b', {}, link === 'mine' ? h('span', { class: 'cloud-mark', title: t('cloud_inAccount'), 'aria-label': t('cloud_inAccount') }, '☁️ ') : null, p.name),
        h('small', {}, `${p.mode === 'sandbox' ? t('modeSandbox') : t('modeManage')} · ${t('animalsCount', { n: p.animals })}`),
        // Copie gardée avant qu'une partie restaurée la remplace (src/sim/saveStore.js) : on peut y rejouer ou la supprimer.
        p.backup ? h('small', { class: 'sv-badge' }, t('sv_backupBadge')) : null,
        iconEl('play')),
        // Liée à un autre compte (peut-être supprimé depuis) : on peut aussi la mettre dans le sien, après confirmation.
        link === 'device' || link === 'other' ? h('button', {
          class: 'small cloud-link',
          onClick: async () => {
            if (link === 'other' && !(await ui.confirm(t('cloud_linkOther', { name: p.name })))) return;
            linkToAccount(p.id);
            render();
          },
        }, t('cloud_link')) : null,
        h('button', {
          class: 'icon danger',
          title: t('delete'),
          onClick: async () => {
            // Liée au compte connecté : effacée partout ; dans un autre compte : seulement ici (« elle reviendra »
            // seulement si elle n'a pas été jouée ici depuis la dernière synchro) ; sinon : perdue.
            const kind = deleteKind(p.id);
            const msg = { everywhere: 'cloud_deleteEverywhere', kept: 'cloud_deleteKept', keptOld: 'cloud_deleteKeptOld' }[kind] ?? 'confirmDelete';
            if (await ui.confirm(t(msg, { name: p.name }))) {
              deleteParty(p.id);
              render();
            }
          },
        }, '🗑️'));
    });

    // Jouer d'abord ; la sauvegarde, le compte et les infos sont repliés dessous (ouverts s'il y a un compte connecté).
    const more = ui.screen.querySelector?.('.home-more');
    const moreOpen = more ? more.hasAttribute('open') : signedIn;
    ui.screen.replaceChildren(h('div', { class: `menu home ${more ? '' : 'enter'}`.trim() },
      h('h1', {}, t('title')),
      h('p', { class: 'tagline' }, t('tagline')),
      profiles.length ? h('h2', {}, t('home_parties')) : null,
      h('div', { class: 'profiles' }, list),
      h('button', { class: profiles.length ? 'big' : 'primary big', onClick: () => quickStart(ui, { back: render, chooseAll: (name) => newProfile(ui, render, name) }) }, `➕ ${t('newProfile')}`),
      h('details', { class: 'home-more', open: moreOpen },
        h('summary', {}, t('home_more')),
        // Compte Google facultatif : sans compte on joue en invité (parties sur l'appareil).
        cloudCard(ui),
        // La partie dans un fichier : pour changer d'appareil ou d'adresse du jeu (src/ui/saveGame.js).
        h('div', { class: 'save-tools' },
          profiles.length ? h('button', {
            onClick: () => openExport(ui, { ids: profiles.map((p) => p.id), checked: profiles.filter((p) => !p.backup).map((p) => p.id) }),
          }, `💾 ${t(profiles.length > 1 ? 'sv_saveMany' : 'sv_save')}`) : null,
          h('button', { onClick: () => pickRestoreFile(ui) }, `📂 ${t('sv_restore')}`)),
        h('p', { class: 'note save-why' }, saveWhy()),
        // État du cache hors ligne (src/main.js) : prêt, en préparation, ou impossible en http. Pas dans l'appli des
        // stores (elle a tout le jeu en elle : rien à installer ni à préparer).
        APP.native ? null : h('p', { class: 'offline' }, window.offlineState
          ? `${{ ready: '✅', preparing: '⏳', unavailable: 'ℹ️', file: '📁' }[window.offlineState]} ${t({ ready: 'offlineReady', preparing: 'offlinePreparing', unavailable: 'offlineUnavailable', file: 'offlineFile' }[window.offlineState])}`
          : `📴 ${t('offline')}`),
        // Version du jeu (injectée au build par vite.config.js) : pratique pour savoir ce qu'on teste.
        h('p', { class: 'version' }, versionLine()),
        // Depuis le site : un fichier unique à télécharger puis à passer par AirDrop, clé USB ou mail
        // à un ordinateur sans internet (il s'ouvre en double-cliquant). Pas proposé quand on y joue déjà, ni dans
        // l'appli des stores (sur Android, elle tourne pourtant à https://localhost).
        !APP.native && location.protocol.startsWith('http') && typeof __APP_VERSION__ !== 'undefined'
          ? h('p', { class: 'portable' }, h('a', { href: './ferme-madichelle.html', download: 'La ferme à Madichelle.html' }, `📦 ${t('portableLink')}`), h('small', {}, t('portableHelp')))
          : null),
      h('div', { class: 'home-foot' },
        h('div', { class: 'lang', role: 'group', 'aria-label': t('home_langs') }, [['fr', 'Français'], ['en', 'English']].map(([l, label]) => h('button', {
          'aria-pressed': String(getLang() === l), lang: l,
          onClick: () => { setLang(l); render(); },
        }, label))),
        // 💌 Ton avis : un petit message pour le développeur (src/ui/feedbackWindow.js ; pas dans la version « à
        // emporter », comme le compte Google : le message n'en partirait jamais).
        feedbackShown() ? h('button', { class: 'fb-open', onClick: () => openFeedback(ui) }, `💌 ${t('fb_btn')}`) : null,
        // 👪 Coin des parents (src/ui/parentsCorner.js) : les données, les parties, la politique de confidentialité.
        parentsButton(ui, 'small'))));
    ui.screen.hidden = false;
  };
  render();
  ui.screen.scrollTop = 0;
  prepareLikely(ui);
  // Connexion, synchro : l'écran se redessine tant qu'il est affiché (parties récupérées comprises).
  stopCloudWatch?.();
  stopCloudWatch = onCloudChange((state) => {
    if (ui.game.running || ui.screen.hidden || !ui.screen.querySelector('.profiles')) return;
    const y = ui.screen.scrollTop;
    render();
    ui.screen.scrollTop = y;
    if (state.report && state.report !== lastReport) {
      lastReport = state.report;
      const msg = syncMessage(state.report);
      if (msg) ui.toast(msg, 6000);
    }
  });
}

function newProfile(ui, back, typed = '') {
  let mode = 'sandbox';
  const diff = { difficulty: 'easy' }; // 🌱 Facile / 🔥 Hardcore (src/ui/difficulty.js)
  // Prénom de l'enfant : majuscule au début, pas de correction ni de suggestions ; Entrée = « Créer » (go).
  const name = h('input', {
    type: 'text', maxlength: 16, value: typed, placeholder: t('profileName'),
    enterkeyhint: 'go', autocapitalize: 'words', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const modes = h('div', { class: 'modes' });
  const drawModes = () => modes.replaceChildren(...['sandbox', 'manage'].map((m) => h('button', {
    class: `mode-card ${mode === m ? 'selected' : ''}`,
    onClick: () => { mode = m; drawModes(); },
  }, h('b', {}, m === 'sandbox' ? `🏖️ ${t('modeSandbox')}` : `🪙 ${t('modeManage')}`),
  h('small', {}, t(m === 'sandbox' ? 'modeSandboxDesc' : 'modeManageDesc')))));
  drawModes();
  const diffBox = h('div', {});
  const drawDiff = () => diffBox.replaceChildren(difficultyCards(ui, diff, drawDiff) ?? '');
  drawDiff();
  const field = playerNameField(name);
  let created = false; // (Entrée deux fois de suite : un seul choix du lieu)
  const create = () => {
    if (created) return;
    const n = name.value.trim();
    if (!n) {
      field.nudge(); // (rien d'écrit : un mot gentil sous le champ)
      return;
    }
    created = true;
    const pickHome = () => chooseHome(ui, (home) => {
      // « Ta ferme » : ce qu'on veut élever (src/ui/farmPicker.js) ; Annuler revient au choix du lieu.
      chooseFarm(ui, (kinds) => {
        const p = startFarm(createProfile(n, mode, home, diff.difficulty), kinds);
        p.clock = firstHour(sunOfPlace(PLACES[home])) * 60; // (en hiver, à 8 h, on découvrait la ferme dans le noir)
        saveProfile(p);
        linkNewParty(p.id); // créée pendant qu'on est connecté : elle va dans ce compte
        showAvatarEditor(ui, p, () => playProfile(ui, p));
      }, pickHome);
    }, () => newProfile(ui, back));
    pickHome();
  };
  // Entrée = « Créer », Échap = « Annuler » (comme dans la fenêtre du nom d'un animal).
  name.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.repeat && ['Enter', 'Escape'].includes(e.key)) {
      e.preventDefault(); // (touche gardée enfoncée : elle ne compte qu'une fois)
    } else if (e.key === 'Enter') {
      e.preventDefault();
      create();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      back();
    }
  });
  ui.screen.replaceChildren(h('div', { class: 'menu' },
    h('h1', {}, t('newProfile')),
    field.el,
    modes,
    diffBox,
    h('div', { class: 'row end' },
      h('button', { 'data-escape': true, onClick: back }, t('cancel')), // (data-escape : 📱 le bouton retour, UI.back)
      h('button', { class: 'primary', onClick: create }, t('create')))));
  showScreen(ui);
  // Focus tout de suite, dans le tap sur « Nouveau profil » : sur iPhone, le clavier s'ouvre alors tout seul
  // (un focus donné plus tard, dans un setTimeout, ne l'ouvre pas). Repli si le navigateur l'a refusé.
  focusField(name);
  if (document.activeElement !== name) setTimeout(() => focusField(name), 30);
}

/** Montre l'écran plein écran, remonté en haut (sinon il gardait le défilement de l'écran précédent). */
function showScreen(ui) {
  ui.screen.hidden = false;
  ui.screen.scrollTop = 0;
}

/** Où veux-tu habiter ? Le décor, la météo et les races du refuge en dépendent. */
function chooseHome(ui, onChoose, back) {
  let selected = 'maison';
  const render = () => {
    const enter = ui.screen.querySelector('.home-picker') ? '' : 'enter'; // (pas rejouée à chaque choix)
    ui.screen.replaceChildren(h('div', { class: `menu home-picker ${enter}`.trim() },
      h('h1', {}, t('chooseHome')),
      h('p', { class: 'tagline' }, t('chooseHomeHelp')),
      placeGrid(PLACE_IDS.map((id) => placeCard(id, { isSelected: selected === id, onClick: () => { selected = id; render(); } }))),
      h('div', { class: 'place-foot' },
        h('p', { class: 'note' }, L(PLACES[selected].climate)),
        h('div', { class: 'row end' },
          h('button', { 'data-escape': true, onClick: back }, t('cancel')),
          h('button', { class: 'primary', onClick: () => onChoose(selected) }, `${t('liveHere')} ${PLACES[selected].flag}`)))));
    ui.screen.hidden = false;
  };
  render();
  ui.screen.scrollTop = 0; // (redessiné à chaque choix en gardant le défilement ; en haut seulement à l'arrivée)
}

/**
 * « v0.3.0 · 2026-10-16 11:05 UTC · cb4307f » (valeurs définies au build ; vides en développement). Dans l'appli des
 * stores, seulement « v0.3.0 » : la date et le commit ne disent rien aux familles (et au vérificateur des stores).
 */
function versionLine() {
  const v = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
  if (APP.native) return `v${v}`;
  const built = typeof __APP_BUILT__ !== 'undefined' ? __APP_BUILT__ : '';
  const commit = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
  return [`v${v}`, built && `${built} UTC`, commit].filter(Boolean).join(' · ');
}
