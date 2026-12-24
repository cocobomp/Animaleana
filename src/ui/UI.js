// Interface : barre du haut, bouton d'action, notifications, fenêtres.

import { h, isPhone, isDesk, safeInsets } from './dom.js';
import { iconEl } from './icons.js'; // les icônes au trait
import { watchViewport, focusField } from './viewport.js'; // clavier à l'écran
import { t, ta, L, fmtHour, getLang } from '../i18n.js';
import { formatClock } from '../sim/time.js';
import { WEATHER_EMOJI } from '../sim/places.js';
import * as panels from './panels.js';
import { openTackItem } from './tack.js'; // sellerie : fiche d'un objet
import { openCoop } from './coop.js'; // 🐔 le poulailler
import { showLevelCard } from './levelCard.js'; // ⭐ un niveau de plus
import { updateCoinChip, celebrate, resetCoins } from './piggy.js'; // 🐷 tirelire : compteur de pièces, objectif, pièces qui volent, mots de fête
import { openVet } from './vet.js';
import { openVetSchool } from './vetSchool.js'; // 🎓 école vétérinaire
import { openGalops, openFactAlbum } from './galops.js'; // 🎓 les Galops, 🃏 les cartes « Le savais-tu ? »
import { runMinigame, runChoreGame } from './minigames.js';
import { careKey } from '../sim/wellDone.js'; // ⭐ la prime du travail bien fait
import { nbsp } from './minigames/frame.js'; // typographie française des messages
import { showProfiles, showAvatarEditor } from './screens.js';
import { openBuilding, openAnimalActions } from './actions.js';
import { isLedInHand } from '../sim/leading.js'; // 🐴 « Tu mènes Tempête »
import { openHelp } from './help.js';
import { openFeedback } from './feedbackWindow.js'; // 💌 ton avis
import { feedbackShown } from '../cloud/feedback.js'; // (en veille, et seulement dans le jeu en ligne)
import { openFacility, openBox, openBed } from './facilitiesPanel.js'; // bâtiments à entretenir
import { tripChips } from './trip.js'; // voyages réalistes
import { openActivities } from './activities.js';
import { TOOLS, toolAtHome } from '../sim/tools.js';
import { isSandbox, canAfford } from '../sim/profile.js';
import { WORMER_COST } from '../sim/horseHealth.js'; // le prix du vermifuge
import { wears, freeBridle, freeSaddle, ridesInNeckRope } from '../sim/gear.js'; // brider après la selle
import { beatRing } from '../sim/posting.js'; // ⬆️ trot enlevé
import { litGait } from '../sim/gaitChoice.js'; // un seul bouton d'allure allumé
import { fmtCross } from '../sim/freeJumps.js'; // ⏱️ le chrono du cross
import { maybeShowNews } from './news.js'; // 🐴 quoi de neuf ?
import { lifeStage, isHurt } from '../sim/animal.js'; // étiquettes groupées des bébés ; 🩹 blessé
import { openHelperChat } from './helperChat.js'; // parler aux aides
import { audio } from '../game/audio.js'; // sons de l'interface (boutons, notifications)
import { openDogTrainerPanel } from './dogTrainer.js'; // métier éducateur canin
import { openCareers, careerChips } from './careers.js'; // 💼 métiers
import { openTrailCarnet } from './trailGuide.js'; // 🧭 guide de randonnée
import { BUBBLE_PX } from '../game/wishBubble.js'; // (la bulle « il te demande » pend sous le nom)
import { WISH, WISH_ACTION } from '../sim/horseWish.js'; // 🧼 toucher sa bulle fait ce qu'il demande
import { KeyStrip, keycaps, relabelKeycaps, openKeysCard, modalMenuKey, maybeKeysCard } from './controls.js'; // ⌨️ bandeau et carte des touches
import { keyLabel, controlsHelp, loadKeyLayout, onKeyLayout } from './keys.js'; // (la lettre écrite sur la touche)
import { isTextEntry } from '../game/Input.js';
import { footToasts, shortClock, isShown, quietNote, setCoinDot } from './phoneHud.js'; // 📱 haut d'écran court, messages un par un
import { applyHand } from './handedness.js'; // 🤚 joystick à droite ou à gauche
import { leaveGhost } from './ghost.js'; // 👻 sortie en douceur de la fenêtre et du panneau
import { listenSecondFinger } from './secondFinger.js'; // 👆 un pouce sur le joystick, l'autre sur un bouton
import { watchPress } from './heldPress.js'; // 👆 le bouton vert garde son texte sous le doigt

const RING_GROWS = 0.45; // ⬆️ de combien le cercle du trot enlevé dépasse, au plus loin du temps fort
const STATUS_MAX = 3; // pastilles d'état visibles en même temps (les autres derrière « ➕ N de plus »)
const RIDE_TOASTS = 1; // … et à cheval : un seul, la vue reste au cheval
const HINT_LEVEL = 3; // jusqu'à ce niveau, la ligne « Touche le sol pour y aller » au début d'une partie
// Le passage de niveau est annoncé ce temps (ms) après ce qui l'a fait gagner (UI.levelUp).
export const LEVEL_UP_DELAY = 1200;
// Ce qui peut prendre le focus au clavier (boutons, liens, champs).
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const NEED_ICON = { hunger: '🍖', thirst: '💧', hygiene: '🧼', energy: '⚡', exercise: '🏃', affection: '❤️', grooming: '🧽' };
/** L'icône d'un besoin pour cet animal : la faim d'un cheval, c'est 🌾 (le foin, comme son bouton Nourrir et sa bulle). */
export const needIcon = (n, a) => (n === 'hunger' && a?.species === 'horse' ? '🌾' : NEED_ICON[n]);
// 🧼 Le bouton vert d'un vœu de sa routine (src/sim/horseWish.js, wish.task) ; la faim et la soif gardent « a faim ».
const WISH_BTN_TASK = { feedAm: 'wish_btn_feedAm', feedPm: 'wish_btn_feedPm', water: 'wish_btn_dayWater' };

/**
 * Un nom d'animal, ou sa bulle 💬 qui pend dessous, sous les pastilles d'état (box : leur rectangle à l'écran ; ou celui
 * du suivi de quête) ? placed : les étiquettes posées par updateLabels ({ x, y, w, wish, near }), y leur point
 * d'accroche (l'étiquette va de y − 38 à y + 6 ; la bulle, s'il en a une, de y à y + BUBBLE_PX). Seulement les animaux
 * à 10 m au plus (near : plus loin, leur nom est pâli). margin : un peu de marge en plus (sans clignoter au bord).
 */
export function labelsUnder(box, placed, margin = 0) {
  if (!(box?.bottom > box?.top)) return false; // (pas là, ou caché ; tutorial.trackerBox n'a pas de height)
  return placed.some((q) => {
    if (!q.near) return false;
    const half = Math.max(q.w, q.wish ? BUBBLE_PX + 8 : 0) / 2;
    const bottom = q.y + (q.wish ? BUBBLE_PX + 6 : 6);
    return q.x + half > box.left - margin && q.x - half < box.right + margin && q.y - 38 < box.bottom + margin && bottom > box.top - margin;
  });
}

const hasMode = (c) => !!document.body.classList?.contains?.(c);
/** Une séance garde les messages pour sa fin : la voltige, une épreuve western, le trajet en ville, la ferme qui se prépare. */
const toastsHeld = () => ['vt-on', 'we-on', 'town-ride', 'warm-on'].some(hasMode);

export class UI {
  constructor(root) {
    this.root = root;
    this.game = null;
    this.panel = null; // { el, render, animalId, kind }
    this.modalOpen = false;
    this.modalQueue = []; // fenêtres arrivées pendant un mini-jeu, montrées après (showModal)

    this.hud = h('div', { id: 'hud', hidden: true });
    this.actionBtn = h('button', { id: 'action', hidden: true, onClick: () => this.game?.interact() });
    this.isActionPressed = watchPress(this.actionBtn); // 👆 (Game.updateFocus : son texte ne change pas sous le doigt)
    this.camBtn = h('button', { id: 'cam-btn', title: t('camera'), onClick: () => this.game?.toggleCamera() }, '🎥', keycaps(['KeyC'], 'kb-badge'));
    this.toasts = h('div', { id: 'toasts' });
    this.panelEl = h('aside', { id: 'panel', hidden: true });
    this.screen = h('div', { id: 'screen' });
    this.modal = h('div', { id: 'modal', hidden: true });
    this.help = h('div', { id: 'help', hidden: true });
    root.append(this.hud, this.actionBtn, this.camBtn, this.toasts, this.panelEl, this.screen, this.modal, this.help);
    this.camBtn.hidden = true;
    // ⌨️ Ordinateur : le bandeau des touches en bas de l'écran (src/ui/controls.js) ; les lettres suivent le vrai
    // clavier dès que le navigateur le dit (Z Q S D sur un clavier français).
    this.keyStrip = new KeyStrip(this);
    root.append(this.keyStrip.el);
    loadKeyLayout();
    onKeyLayout(() => { relabelKeycaps(); this.keyStrip.key = ''; this.keyStrip.update(); });
    // (le bandeau dit ce que fait [E] : le texte du bouton vert, dès qu'il change — setFocus, voyage, salon…)
    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => this.syncStripAction())
        .observe(this.actionBtn, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
    }

    // Boutons à l'écran : tourner la vue et courir (en plus du joystick).
    const hold = (el, down, up) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); down(); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
    };
    const left = h('button', { class: 'pad-btn', 'aria-label': '⟲' }, '⟲');
    const right = h('button', { class: 'pad-btn', 'aria-label': '⟳' }, '⟳');
    const runBtn = h('button', { class: 'pad-btn run' }, '🏃', keycaps(['ShiftLeft'], 'kb-badge')); // (Maj au clavier)
    hold(left, () => { this.game.input.btnLook = 1; }, () => { this.game.input.btnLook = 0; });
    hold(right, () => { this.game.input.btnLook = -1; }, () => { this.game.input.btnLook = 0; });
    hold(runBtn, () => { this.game.input.btnRun = true; }, () => { this.game.input.btnRun = false; });
    this.touchPad = h('div', { id: 'touch-pad', hidden: true }, left, runBtn, right);
    this.statusBar = h('div', { id: 'status-bar' });
    this.pauseBanner = h('div', { id: 'pause-banner', hidden: true },
      h('span', {}, `⏸ ${t('pause')}`),
      h('button', { class: 'primary', onClick: () => this.game.setTimeScale(1) }, `▶ ${t('resume')}`, keycaps(['KeyP'], 'kb-badge')));
    root.append(this.pauseBanner);
    this.taskBox = h('div', { id: 'task-list', hidden: true });
    root.append(this.taskBox);
    this.t = t;
    this.labels = h('div', { id: 'labels' });
    this.labelEls = new Map();
    this.wishEls = new Map(); // (🧼 sa bulle, qu'on touche : updateLabels)
    // À cheval, en balade libre : les allures (arrêt, pas, trot, galop). Les boutons sont créés une fois (seule leur
    // classe change : pas de bouton remplacé sous le doigt) ; leurs textes suivent la langue (updateGaitPad).
    this.gaitBtns = {};
    this.gaitPad = h('div', { id: 'gait-pad', hidden: true, role: 'group' },
      ['halt', 'walk', 'trot', 'canter'].map((g) => {
        const b = h('button', { class: `gait-btn ${g}`, onClick: () => this.game?.setRideGait(g, { isChosen: true }) },
          h('span', { class: 'gait-icon', 'aria-hidden': 'true' }, iconEl({ halt: 'halt', walk: 'gait1', trot: 'gait2', canter: 'gait3' }[g])),
          h('span', { class: 'gait-name' }), h('kbd', {}, { halt: '0', walk: '1', trot: '2', canter: '3' }[g]));
        this.gaitBtns[g] = b;
        return b;
      }));
    // ⬆️ Trot enlevé (src/sim/posting.js) : un gros bouton rond à toucher en rythme, une fois par foulée ; le cercle se
    // referme sur lui au temps fort (updatePostBtn, à chaque image). Au doigt qui se pose (pas au clic) : sans retard.
    this.postRing = h('span', { class: 'post-ring', 'aria-hidden': 'true' });
    this.postCount = h('span', { class: 'post-count' });
    this.postName = h('span', { class: 'post-name' });
    this.postBtn = h('button', { id: 'post-btn', type: 'button', hidden: true },
      this.postRing, h('span', { class: 'post-icon', 'aria-hidden': 'true' }, '⬆️'), this.postName, this.postCount, keycaps(['Space']));
    this.postBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); // (pas de focus : Espace reste au jeu)
      this.game?.postTrot();
    });
    // ⤴️ Sauter le tronc (src/game/FreeJumps.js) : au galop, un tronc droit devant ; même place que « Enlever ».
    this.jumpName = h('span', { class: 'post-name' });
    this.jumpBtn = h('button', { id: 'jump-btn', type: 'button', hidden: true },
      h('span', { class: 'post-icon', 'aria-hidden': 'true' }, '⤴️'), this.jumpName, keycaps(['Space']));
    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game?.freeJumps?.want();
    });
    // 🤚 « Bravo ! » / « Rassure-le » (src/sim/praise.js) : quelques secondes après un beau saut, le retour au calme ou un
    // écart ; même place que « Debout ».
    this.praiseName = h('span', { class: 'post-name' });
    this.praiseBtn = h('button', { id: 'praise-btn', type: 'button', hidden: true },
      h('span', { class: 'post-icon', 'aria-hidden': 'true' }, '🤚'), this.praiseName, keycaps(['Space']));
    this.praiseBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game?.praiseHorse();
    });
    root.append(this.touchPad, this.gaitPad, this.postBtn, this.jumpBtn, this.praiseBtn, this.statusBar, this.labels);

    // Un seul écouteur pour tous les boutons : petit « tic », plus chantant pour les boutons principaux,
    // descendant pour les boutons rouges. (Pas pour les boutons de direction qu'on garde appuyés.)
    root.addEventListener('click', (e) => {
      const b = e.target?.closest?.('button');
      if (!b || b.disabled || b.classList.contains('pad-btn') || b.id === 'post-btn' || b.id === 'jump-btn' || b.id === 'praise-btn') return;
      audio.ui(b.classList.contains('primary') ? 'ok' : b.classList.contains('danger') ? 'cancel' : 'tap');
    });

    // Ne pas redessiner un panneau pendant qu'on appuie dessus (sinon le clic se perd).
    this.holding = false;
    // Sur Safari iOS, le clic arrive APRÈS le relâchement du doigt : si le panneau se redessine entre les deux,
    // le clic tombe sur un bouton qui n'existe plus. On bloque donc tout redessin automatique pendant le toucher
    // et dans la demi-seconde qui suit (panelBusyUntil) ; les redessins explicites (onglets…) restent immédiats.
    this.panelBusyUntil = 0;
    this.panelEl.addEventListener('pointerdown', () => { this.holding = true; this.panelBusyUntil = performance.now() + 2000; });
    // pointercancel : le navigateur a pris la main (défilement) ; sans ça le panneau restait figé jusqu'au prochain tap.
    for (const ev of ['pointerup', 'pointercancel']) {
      window.addEventListener(ev, () => {
        if (!this.holding) return;
        this.holding = false;
        this.panelBusyUntil = performance.now() + 450;
        setTimeout(() => this.refreshPanel(), 500);
      });
    }

    listenSecondFinger(); // 👆 (un pouce sur le joystick, l'autre sur un bouton)

    window.addEventListener('keydown', (e) => {
      // Fenêtre ouverte : Tab et Maj+Tab tournent dans ses boutons (avant, ils parcouraient tout le jeu derrière).
      if (this.modalOpen && e.key === 'Tab') return this.trapModalTab(e);
      // defaultPrevented : touche déjà traitée (Échap dans la fenêtre du nom ne ferme pas aussi le panneau dessous).
      // (📱 le bouton retour d'Android passe par ici aussi : UI.back)
      if (e.code === 'Escape' && !e.defaultPrevented) return this.escape(e);
      // ⌨️ Dans le menu d'Échap, J, P et H font ce que disent leurs petites touches ; H referme la carte des touches qu'il
      // a ouverte (src/ui/controls.js). preventDefault : le jeu ne reçoit pas la touche en plus (il rouvrirait la carte).
      if (!e.repeat && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey && !isTextEntry(e.target) && modalMenuKey(this, e.code)) {
        e.preventDefault();
      }
    });
    // Une fenêtre qui se redessine elle-même (📸 photo, inscription…) : le bouton qui avait le focus disparaît,
    // le focus revient dans la fenêtre au lieu de tomber sur la page.
    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        const a = document.activeElement;
        if (this.modalOpen && (!a || a === document.body)) this.focusModal();
      }).observe(this.modal, { childList: true, subtree: true });
    }

    // 📱 Téléphone : le détail du temps, déplié par-dessus la scène, se replie dès qu'on touche ailleurs.
    // (au clic, pas au doigt qui se pose : replier déplace la bulle et le panneau, le toucher en cours tombait à côté)
    document.addEventListener('click', (e) => {
      if (this.timeOpen && isPhone() && !this.hudInfo?.contains(e.target)) this.toggleTime(false);
    });
    // Clavier à l'écran (iPhone) : fenêtres et panneaux restent dans la partie visible (src/ui/viewport.js).
    watchViewport();
    // Hauteur de la barre du haut, pour le CSS (#panel commence sous la barre d'outils en paysage et sur ordinateur).
    this.hudObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.syncHudVars()) : null;
    this.hudObserver?.observe(this.hud);
    window.addEventListener('resize', () => { this.syncHudVars(); this.keyStrip.update(); });
    // Hauteur du panneau depuis le bas de l'écran (CSS : messages juste au-dessus du panneau, sur téléphone).
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.syncPanelSpace()).observe(this.panelEl);
    window.addEventListener('resize', () => this.syncPanelSpace());
    // Messages : quand on les déplace (tutorial.layoutTop pose leur top) ou qu'on en ajoute, ils restent dans l'écran.
    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => this.fitToasts()).observe(this.toasts, { attributes: true, attributeFilter: ['style'], childList: true });
      // (les pastilles d'état changent, ou tutorial.layoutTop les déplace : leur place est relue, voir updateLabels)
      new MutationObserver(() => { this.statusBox = undefined; }).observe(this.statusBar, { attributes: true, attributeFilter: ['style'], childList: true });
    }
    // La bulle du guide s'efface pendant qu'on tape (CSS) : la fenêtre reprend alors sa place en haut.
    for (const ev of ['focusin', 'focusout']) {
      document.addEventListener(ev, () => { if (this.modalOpen) setTimeout(() => this.syncModalTop(), 0); });
    }
  }

  /**
   * Pose --hud-tools-bottom, --hud-info-right et --hud-bottom (px) : où finissent la barre d'outils, la carte
   * d'infos et toute la barre du haut (CSS : panneau, « Ma liste » et bandeau d'événement en paysage).
   */
  syncHudVars() {
    const root = document.documentElement.style;
    const tools = this.hud.hidden ? null : this.hud.querySelector('.hud-buttons')?.getBoundingClientRect();
    const info = this.hud.hidden ? null : this.hudInfo?.getBoundingClientRect();
    const hud = this.hud.hidden ? null : this.hud.getBoundingClientRect();
    const set = (k, v) => { if (root.getPropertyValue(k) !== v) root.setProperty(k, v); };
    set('--hud-tools-bottom', tools?.height ? `${Math.round(tools.bottom)}px` : '');
    set('--hud-info-right', info?.width ? `${Math.round(info.right)}px` : '');
    set('--hud-bottom', hud?.height ? `${Math.round(hud.bottom)}px` : '');
  }

  /** Pose --panel-space (px) : la place prise par le panneau depuis le bas de l'écran (vide s'il est fermé). */
  syncPanelSpace() {
    // (offsetTop, pas getBoundingClientRect : sans l'animation d'entrée, qui décale le panneau de 24 px)
    const el = this.panelEl;
    const v = !el.hidden && el.offsetHeight ? `${Math.max(0, Math.round(window.innerHeight - el.offsetTop))}px` : '';
    const root = document.documentElement.style;
    if (root.getPropertyValue('--panel-space') !== v) root.setProperty('--panel-space', v);
  }

  attach(game) {
    this.game = game;
  }

  // ------------------------------------------------------------ écrans

  showProfiles() {
    this.hud.hidden = true;
    this.actionBtn.hidden = true;
    this.camBtn.hidden = true;
    this.touchPad.hidden = true;
    this.gaitPad.hidden = true;
    document.body.classList.remove('riding');
    this.toastWait = []; // (les messages en attente de la partie quittée)
    this.statusBar.replaceChildren();
    this.statusKey = '';
    this.clearLabels();
    document.getElementById('joystick').hidden = true;
    this.keyStrip.update(); // (plus de partie : plus de bandeau)
    showProfiles(this);
  }

  showAvatarEditor(profile, onDone) {
    showAvatarEditor(this, profile, onDone);
  }

  clearScreen() {
    this.screen.replaceChildren();
    this.screen.scrollTop = 0;
    this.screen.hidden = true;
  }

  onStart(game) {
    resetCoins(this); // (une partie ouverte, ou rouverte après une synchro : rien n'a été gagné, rien ne vole)
    this.clearScreen();
    this.hud.hidden = false;
    this.camBtn.hidden = false;
    this.applyControls();
    this.buildHud();
    this.keyStrip.update();
    {
      // Ordinateur : le bandeau des touches en bas de l'écran remplace la longue ligne d'aide (et la carte ⌨️ vient
      // toute seule, une fois : maybeKeysCard) ; sans bandeau (caché, joystick choisi, fenêtre étroite), la ligne revient
      // comme avant ; au doigt, « Touche le sol pour y aller ».
      const strip = this.keyStrip.on || game.hud().level > HINT_LEVEL; // (l'aide des débuts : plus après)
      const touch = matchMedia('(pointer: coarse)').matches;
      this.help.textContent = strip ? '' : touch ? t('tapHint') : `${t('tapHint')} · ${controlsHelp()}`;
      this.help.hidden = strip;
      clearTimeout(this.helpTimer);
      if (!strip) this.helpTimer = setTimeout(() => this.hideHelp(), 15000);
    }
    this.startedAt = performance.now();
    this.refresh();
    setTimeout(() => { if (game.running) maybeShowNews(this); }, 1200); // 🐴 quoi de neuf ? (une fois)
  }

  hideHelp() {
    this.help.hidden = true;
  }

  /** ⌨️ [E] dans le bandeau des touches : le texte du bouton vert, sans sa touche (rien : « Agir »). */
  syncStripAction() {
    const b = this.actionBtn;
    const kbd = b.querySelector('kbd');
    this.keyStrip.setAction(b.hidden ? '' : b.textContent.slice(0, kbd ? -kbd.textContent.length : undefined).trim());
  }

  buildHud() {
    // Le tutoriel et l'aide retrouvent chaque bouton par son data-id (la clé de son libellé) ; sur ordinateur, son
    // info-bulle dit aussi sa touche (« Journal (J) ») et une petite touche est dessinée dans son coin.
    const desk = isDesk();
    const btn = (icon, id, fn, cls = '', code = null) => h('button', {
      class: `hud-btn ${cls}`.trim(), onClick: fn, 'data-id': id,
      title: code && desk ? `${t(id)} (${keyLabel(code)})` : t(id), 'aria-keyshortcuts': code ? keyLabel(code) : null,
    }, iconEl(icon), h('small', {}, t(id)), code ? keycaps([code], 'kb-badge') : null);
    this.camBtn.title = desk ? `${t('camera')} (${keyLabel('KeyC')})` : t('camera');
    relabelKeycaps(); // (la langue a pu changer : « Maj » / « Shift », « Espace » / « Space »)
    // Refait avec l'interface : il garde ainsi la langue choisie dans les réglages.
    this.pauseBanner.replaceChildren(h('span', {}, `⏸ ${t('pause')}`),
      h('button', { class: 'primary', onClick: () => this.game.setTimeScale(1) }, `▶ ${t('resume')}`, keycaps(['KeyP'], 'kb-badge')));
    // Carte d'infos : les nœuds sont créés une fois ici ; refresh() ne change que les textes.
    // (Recréer les boutons à chaque rafraîchissement faisait perdre le tap qu'on était en train de donner.)
    this.hudName = h('span', { class: 'hud-name' });
    // 🪙 Le compteur de pièces et sa tirelire (src/ui/piggy.js) : on le touche pour les petits boulots.
    this.hudCoin = h('span', { class: 'coin', role: 'button', tabindex: '0', onClick: () => this.openJobs(),
      onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openJobs(); } } });
    this.hudLevel = h('span', { class: 'hud-lv' });
    this.xpFill = h('span', { class: 'xp-fill' });
    // Jour, heure et météo : un bouton qui déplie les commandes du temps, le prénom et le lieu (toggleTime).
    this.hudClock = h('span', { class: 'clock-text' });
    // (téléphone : l'heure seule dans la barre, le jour avec le détail déplié — src/ui/phone.css)
    this.hudTime = h('span', { class: 'clock-time' });
    this.hudDay = h('div', { class: 'hud-line day' });
    this.hudPlace = h('div', { class: 'hud-line place' });
    this.hudWeather = h('div', { class: 'hud-line weather' });
    this.timeBar = this.timeControls();
    this.clockBtn = h('button', { class: 'hud-clock', title: t('hud2_time'), 'aria-label': t('hud2_time'), onClick: () => this.toggleTime() },
      iconEl('clock'), this.hudClock, this.hudTime, h('span', { class: 'clock-chev', 'aria-hidden': 'true' }, '›'));
    this.hudInfo = h('div', { class: 'hud-info' },
      h('div', { class: 'hud-line strong' }, this.hudCoin,
        h('span', { class: 'hud-line level' }, this.hudLevel, h('span', { class: 'xp-track' }, this.xpFill))),
      this.clockBtn,
      h('div', { class: 'hud-more' }, this.timeBar, this.hudName, this.hudDay, this.hudPlace, this.hudWeather));
    this.toggleTime(false);
    // Quatre raccourcis et le menu (openMore) : le reste y est rangé, sur téléphone comme sur ordinateur.
    this.hud.replaceChildren(
      this.hudInfo,
      h('nav', { class: 'hud-buttons' },
        btn('horse', 'animals', () => this.openAnimals()),
        btn('tractor', 'farm', () => this.openFarm()),
        btn('compass', 'travel', () => this.openTravel()),
        btn('book', 'journal', () => this.openJournal(), '', 'KeyJ'),
        btn('menu', 'kc_menu', () => this.openMore(), 'more')),
    );
    setCoinDot(this, this.coinDot); // (la pastille des annonces discrètes survit à un changement de langue)
  }

  /** Déplie ou replie les commandes du temps sous l'heure (on : l'état voulu ; sans lui, l'inverse). */
  toggleTime(on = !this.timeOpen) {
    this.timeOpen = on;
    this.hudInfo.classList.toggle('open', on);
    this.clockBtn.setAttribute('aria-expanded', String(on));
    this.syncHudVars();
    this.tutorial?.layoutTop?.();
  }

  /**
   * Le bouton d'une fonction (tutoriel, quêtes, aide « Montre-moi ») : dans la barre, parmi les commandes du temps (elles
   * se déplient), dans le menu ouvert, ou sinon le bouton du menu où elle est rangée.
   */
  hudTarget(id) {
    const inMenu = this.modalOpen ? this.modal.querySelector(`.more-sheet [data-id="${id}"]`) : null;
    if (inMenu) return inMenu;
    const time = this.hud.querySelector(`.time-btn[data-id="${id}"]`);
    if (time && !this.timeOpen) this.toggleTime(true);
    // (téléphone en portrait : Ferme et Voyager sont rangés dans le menu, leur bouton de la barre est caché)
    const inBar = this.hud.querySelector(`.hud-btn[data-id="${id}"]`);
    return time ?? (isShown(inBar) ? inBar : null) ?? this.hud.querySelector('.hud-btn.more');
  }

  /**
   * Le menu (bouton ☰, et Échap sur ordinateur) : ce qui n'est pas dans la barre, en trois groupes. Sur ordinateur, en
   * plus : les touches, le journal et la pause, avec leur touche (J, P et H les choisissent, src/ui/controls.js).
   */
  openMore() {
    const g = this.game;
    const desk = isDesk();
    const item = (icon, label, fn, { code = null, id = null } = {}) => h('button', {
      class: 'big-action', title: code && desk ? `${label} (${keyLabel(code)})` : null, 'data-key': desk ? code : null, 'data-id': id,
      onClick: () => { this.hideModal(); fn(); },
    }, h('span', { class: 'ba-icon' }, icon), h('span', { class: 'ba-text' }, h('b', {}, label)), code && desk ? keycaps([code], 'kb-badge') : null);
    const group = (title, ...items) => [h('h4', { class: 'more-title' }, t(title)), ...items];
    const barHides = (id) => {
      const inBar = this.hud?.querySelector(`.hud-btn[data-id="${id}"]`);
      return !!inBar && !isShown(inBar);
    };
    this.showModal([
      h('h3', { class: 'more-head' }, t('kc_menu')),
      h('div', { class: `action-sheet more-sheet ${desk ? 'desk' : ''}`.trim() },
        group('hud2_farm',
          // (téléphone en portrait : la barre ne garde que Animaux, Journal et Menu)
          barHides('farm') ? item('🚜', t('farm'), () => this.openFarm(), { id: 'farm' }) : null,
          barHides('travel') ? item('🧭', t('travel'), () => this.openTravel(), { id: 'travel' }) : null,
          item('🏗️', t('hud_build'), () => g.mgmt.openBuild(), { id: 'hud_build' }),
          item('🗺️', t('hud2_overview'), () => g.mgmt.toggle(), { id: 'mgmt_btn' })),
        group('hud2_rider',
          item('🏆', t('actv_hud'), () => this.openActivities(), { id: 'actv_hud' }),
          item('💼', t('careers'), () => this.openCareers(), { id: 'careers' }),
          item('👕', t('avatar'), () => this.showAvatarEditor(g.profile, () => this.clearScreen()), { id: 'avatar' }),
          item('📷', t('ph_title'), () => g.photoMode.enter(), { id: 'photo' })),
        group('hud2_game',
          item('❓', t('help'), () => openHelp(this), { id: 'help' }),
          item('⚙️', t('settings'), () => this.openSettings(), { id: 'settings' }),
          desk ? item('⌨️', t('kc_btn'), () => openKeysCard(this), { code: 'KeyH' }) : null,
          desk ? item('📖', t('journal'), () => this.openJournal(), { code: 'KeyJ' }) : null,
          desk ? item(g.paused ? '▶' : '⏸', t(g.paused ? 'resume' : 'pause'), () => g.setTimeScale(g.paused ? 1 : 0), { code: 'KeyP' }) : null,
          // (pas dans la version « à emporter » : le message n'en partirait jamais)
          feedbackShown() ? item('💌', t('fb_btn'), () => openFeedback(this)) : null)),
      // (data-escape : Échap ferme le menu, comme il l'a ouvert)
      h('div', { class: 'row end' }, h('button', { 'data-escape': true, onClick: () => this.hideModal() }, t('close'))),
    ]);
  }

  /**
   * Les boutons d'allure : visibles quand on monte en balade libre (pas pendant une activité, un voyage, la vue
   * d'ensemble ni une fenêtre qui prend l'écran) ; le bouton de l'allure choisie est allumé, et celui du galop
   * clignote quand on « court » (grand galop).
   */
  updateGaitPad() {
    const g = this.game;
    const pl = g?.player;
    const show = !!pl?.mount && g.running && !g.activities?.active && !g.tripFlow?.active && !g.mgmt?.active && !this.isBlocking();
    if (this.gaitPad.hidden === show) this.gaitPad.hidden = !show;
    // (body.riding : les messages se rangent à côté des allures, et attendent leur tour, voir toast)
    if (document.body.classList.contains('riding') !== show) {
      document.body.classList.toggle('riding', show);
      if (show) this.trimToasts();
      else this.nextToast();
    }
    if (!show) return;
    const lang = getLang();
    if (this.gaitLang !== lang) {
      this.gaitLang = lang;
      this.gaitPad.setAttribute('aria-label', t('ride_gait'));
      for (const [k, b] of Object.entries(this.gaitBtns)) {
        b.querySelector('.gait-name').textContent = t(`ride_gait_${k}`);
        b.title = `${t(`ride_gait_${k}`)} (${b.querySelector('kbd').textContent})`;
        b.setAttribute('aria-label', t(`ride_gait_${k}`)); // (paysage au doigt : le nom est caché, style.css)
      }
    }
    const lit = litGait(pl.gait, pl.gaitNow);
    for (const [k, b] of Object.entries(this.gaitBtns)) {
      const on = lit === k;
      if (b.classList.contains('on') !== on) {
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      const gal = k === 'canter' && pl.gaitNow === 'gallop';
      if (b.classList.contains('gallop') !== gal) b.classList.toggle('gallop', gal);
    }
  }

  /** ⬆️ Le bouton du trot enlevé : montré au trot en selle (Game.canPostTrot) ; le cercle suit la foulée. */
  updatePostBtn() {
    const g = this.game;
    if (!!g?.player?.mount !== this.keyStrip.ride) this.keyStrip.update(); // ⌨️ (monté, descendu : le bandeau change tout de suite)
    // ⏱️ Le chrono du cross, dans la pastille « Tu montes… » (seul le texte change)
    const rc = g?.player?.mount ? this.statusBar.querySelector('.ride-chip') : null;
    if (rc?.firstChild) {
      const c = g.freeJumps?.cross;
      const text = c ? `🏇 ⏱️ ${fmtCross(c.t)} · ${t('cross_chip', { n: c.next, total: g.freeJumps.logs.length })}` : rc.dataset.base;
      if (rc.firstChild.textContent !== text) rc.firstChild.textContent = text;
      if (rc.classList.contains('timing') !== !!c) rc.classList.toggle('timing', !!c); // (téléphone : montrée pour le chrono seulement)
    }
    // ⤴️ Le bouton « Sauter » (au galop, un tronc devant) : orange en approche, vert au bon moment
    const jump = !!g?.freeJumps?.canJump() && !this.isBlocking();
    const nowJ = jump && !!g.freeJumps.jumpNowWindow();
    if (this.jumpBtn.classList.contains('now') !== nowJ) this.jumpBtn.classList.toggle('now', nowJ);
    if (this.jumpBtn.hidden === jump) {
      this.jumpBtn.hidden = !jump;
      if (jump) {
        this.jumpName.textContent = t('fj_btn');
        this.jumpBtn.title = t('fj_btnHelp');
        this.jumpBtn.setAttribute('aria-label', t('fj_btnHelp'));
        if (!g.profile.freeJumpTip) {
          g.profile.freeJumpTip = true;
          this.toast(t(isDesk() ? 'fj_tip_desk' : 'fj_tip'), 7000, { now: true }); // (sur ordinateur : la touche Espace)
        }
      }
      this.fitToasts(); // (pas de message sur lui)
      this.keyStrip.update(); // ([Espace] Sauter dans le bandeau)
    }
    // 🤚 « Bravo ! » / « Rassure-le » (Game.canPraise) : quelques secondes à la place de ⬆️ (jamais de ⤴️)
    const praise = !jump && !!g?.canPraise?.() && !this.isBlocking();
    const why = praise ? g.player.praise.why : null;
    if (why && why !== this.praiseWhy) {
      const txt = t(why === 'spook' ? 'pr_btnCalm' : 'pr_btn', { g: g.player.mount.data.sex });
      this.praiseName.textContent = txt;
      this.praiseBtn.title = t('pr_btnHelp');
      this.praiseBtn.setAttribute('aria-label', `${txt} ${t('pr_btnHelp')}`);
    }
    this.praiseWhy = why;
    if (this.praiseBtn.hidden === praise) {
      this.praiseBtn.hidden = !praise;
      this.fitToasts(); // (pas de message sur lui)
      this.keyStrip.update();
    }
    const show = !praise && !!g?.canPostTrot?.() && !this.isBlocking();
    if (this.postBtn.hidden === show) {
      this.postBtn.hidden = !show;
      if (show) {
        this.postName.textContent = t('post_btn');
        this.postBtn.setAttribute('aria-label', t('post_btnHelp'));
        this.postBtn.title = t('post_btnHelp');
        // (la première fois : comment on fait)
        if (!g.profile.postHint) {
          g.profile.postHint = true;
          this.toast(t(isDesk() ? 'post_hint_desk' : 'post_hint'), 9000, { now: true });
        }
      }
      this.keyStrip.update();
    }
    if (!show) return;
    const pl = g.player;
    const ring = beatRing(pl.stride ?? 0);
    this.postRing.style.transform = `scale(${(1 + ring * RING_GROWS).toFixed(3)})`;
    this.postRing.style.opacity = (0.3 + 0.7 * (1 - ring)).toFixed(3);
    const n = pl.posting?.streak ?? 0;
    const txt = n ? `×${n}` : '';
    if (this.postCount.textContent !== txt) this.postCount.textContent = txt;
    const on = !!pl.postingNow;
    if (this.postBtn.classList.contains('on') !== on) this.postBtn.classList.toggle('on', on);
  }

  /** ⬆️ Bien en rythme (vert) ou pas (rouge) : un petit éclair sur le bouton. */
  postFeedback(r) {
    const b = this.postBtn;
    b.classList.remove('good', 'bad');
    void b.offsetWidth; // (relance l'animation)
    b.classList.add(r.ok ? 'good' : 'bad');
  }

  refresh() {
    const g = this.game;
    if (!g?.profile || !this.hudInfo) return;
    this.updateGaitPad();
    const s = g.hud();
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    set(this.hudName, s.name);
    updateCoinChip(this, s); // 🪙 pièces, tirelire, pièces qui volent quand on en gagne
    set(this.hudLevel, t('levelShort', { n: s.level }));
    const xp = `${Math.round(s.levelProgress * 100)}%`;
    if (this.xpFill.style.width !== xp) this.xpFill.style.width = xp;
    const weather = `${WEATHER_EMOJI[s.weather]} ${t('weatherNow', { w: t(`w_${s.weather}`), t: s.temperature })}`;
    const place = `${s.isHome ? '🏠' : s.place.flag} ${L(s.place.name)}`;
    // Une ligne : jour, heure, météo (le drapeau du pays en voyage) ; le détail se déplie dessous.
    const speed = g.timeScale === 0 ? ' · ⏸' : g.timeScale > 1 ? ' · ⏩' : '';
    set(this.hudClock, `${t('day', { n: s.day })} · ${formatClock(s.clock)} · ${s.isHome ? '' : `${s.place.flag} `}${WEATHER_EMOJI[s.weather]} ${s.temperature} °C${speed}`);
    document.body.classList.toggle('early', s.level <= HINT_LEVEL); // 📱 les débuts : moins de boutons (phone.css)
    set(this.hudTime, shortClock(s.clock, g.timeScale));
    set(this.hudDay, t('day', { n: s.day }));
    set(this.hudPlace, place);
    set(this.hudWeather, `${weather} · ${t(`season_${s.season}`)}`);
    this.updateTimeBar();
    if (this.panel?.live && !this.holding) this.refreshPanel();
    // Une nouvelle heure : les panneaux qui en dépendent (refuge, animalerie ou vétérinaire qui ouvrent, petits
    // boulots, maison où l'on peut enfin dormir…) se redessinent aussi, même s'ils ne sont pas « vivants » : au ⏩,
    // le refuge restait affiché « Fermé » après 9 h tant qu'on ne le refermait pas.
    const hourNow = Math.floor(s.clock / 60);
    if (hourNow !== this.panelHour && !this.holding && performance.now() >= this.panelBusyUntil) {
      const changed = this.panelHour !== undefined;
      this.panelHour = hourNow;
      if (changed && this.panel && !this.panel.live) this.renderPanel();
    }
    this.renderStatus();
    this.statusBox = undefined; // (relue par updateLabels : deux fois par seconde, pas à chaque image)
    this.pauseBanner.hidden = !g.paused;
    this.fitToasts();
    this.keyStrip.update();
    maybeKeysCard(this); // ⌨️ la carte des touches, la première fois sur un ordinateur
  }

  /**
   * Étiquettes des noms au-dessus des animaux proches, qu'on peut toucher.
   * Quand plusieurs animaux sont serrés, les étiquettes s'écartent pour rester lisibles.
   */
  updateLabels(entities, camera, playerPos) {
    // Plan rapproché (tour du spectacle, photo du podium : CameraRig.focus) : pas d'étiquettes, elles flotteraient
    // loin au-dessus de l'animal filmé de près. Ni pendant une épreuve western : les noms des voisins gêneraient.
    if ((this.game?.rig?.shotK ?? 0) > 0.3 || hasMode('we-on')) {
      this.clearLabels();
      return;
    }
    const W = window.innerWidth;
    const H = window.innerHeight;
    // (où sont les pastilles d'état, pour dodgeStatus : relu seulement quand elles ont changé ou bougé, avant
    // d'écrire les étiquettes)
    if (this.statusBox === undefined) this.statusBox = this.statusBar.childElementCount ? this.statusBar.getBoundingClientRect() : null;
    const seen = new Set();
    const placed = [];
    const items = [];
    for (const e of entities) {
      e.labelMoved = false; // (sa bulle « il te demande » pend sous son nom : cachée si le nom est écarté)
      if (e.ridden || e.inside || e.bagged || e.isNameless) continue; // (dans la maison des animaux : on ne le voit pas ; 🎒 dans le sac à dos : on voit sa tête ; 🚗 en ville, devant la voiture)
      const d = e.position.distanceTo(playerPos);
      if (d > 14) continue;
      const v = e.position.clone();
      v.y += e.label.position.y;
      v.project(camera);
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue;
      items.push({ e, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, d });
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) {
      const a = it.e.data;
      seen.add(a.id);
      let el = this.labelEls.get(a.id);
      if (!el) {
        el = h('button', { class: 'animal-label', onClick: (ev) => {
          ev.stopPropagation();
          const e = this.game.entities.get(a.id); // retrouvée au clic : l'entité change à chaque rechargement du lieu
          if (e) this.game.walkTo(e.position, e.radius + 1.2, () => this.openAnimalActions(e.data), true);
        } });
        this.labels.append(el);
        this.labelEls.set(a.id, el);
      }
      const m = this.game.moodOf(a);
      const text = `${isHurt(a) ? '🩹' : { happy: '😄', ok: '🙂', sad: '😢', sick: '🤒' }[m]} ${a.name}${it.e.sleeping ? ' 💤' : ''}`; // (🩹 blessé)
      // Bébés serrés (portée, chiots achetés ensemble) : une seule étiquette « 😄 Oscar +2 » pour le groupe (celle
      // du plus proche), au lieu d'une pile de bulles qui cache les petits ; et une pastille plus petite.
      const baby = lifeStage(a) === 'baby';
      el.classList.toggle('baby', baby);
      const grp = baby ? placed.find((q) => q.baby && Math.abs(q.ax - it.x) < 80 && Math.abs(q.ay - it.y) < 60) : null;
      if (grp) {
        grp.extra++;
        el.hidden = true;
        it.e.labelMoved = true;
        this.wishHit(it, false);
        continue;
      }
      el.hidden = false;
      // Écarte l'étiquette vers le haut tant qu'elle chevauche une autre. La zone qu'on touche fait 44 px de
      // haut (la pastille visible 28 px, au milieu, cf. .animal-label) : on les espace donc de 46 px.
      const w = (baby ? 12 : 14) + (text.length + (baby ? 3 : 0)) * (baby ? 7 : 8);
      let y = it.y;
      for (let k = 0; k < 6; k++) {
        const hit = placed.find((q) => Math.abs(q.x - it.x) < (q.w + w) / 2 && Math.abs(q.y - y) < 44);
        if (!hit) break;
        y = hit.y - 46;
      }
      it.e.labelMoved = y !== it.y;
      placed.push({ x: it.x, y, w, ax: it.x, ay: it.y, baby, extra: 0, el, text, wish: !!it.e.wish && !it.e.labelMoved, near: it.d <= 10 });
      el.style.transform = `translate(${it.x - w / 2}px, ${y - 38}px)`;
      el.style.opacity = it.d > 10 ? 0.6 : 1;
      this.wishHit(it, !!it.e.wish && !it.e.labelMoved && it.d <= WISH.near);
    }
    for (const q of placed) {
      const text = q.extra ? `${q.text} +${q.extra}` : q.text;
      if (q.el.textContent !== text) q.el.textContent = text;
    }
    for (const [id, el] of this.labelEls) {
      if (!seen.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    }
    for (const [id, b] of this.wishEls) {
      if (!seen.has(id)) {
        b.remove();
        this.wishEls.delete(id);
      }
    }
    this.dodgeStatus(placed);
  }

  /**
   * 🧼 Sa bulle « il te demande » se touche : un bouton transparent posé dessus (elle pend BUBBLE_PX sous le point
   * d'accroche de son nom, it.y : AnimalEntity.updateStatus). Créé la première fois qu'elle se montre. on : visible.
   */
  wishHit(it, on) {
    const a = it.e.data;
    let b = this.wishEls.get(a.id);
    if (!b && !on) return;
    if (!b) {
      b = h('button', { class: 'wish-hit', type: 'button', 'aria-label': t('wish_tap', { g: a.sex }), onClick: (ev) => {
        ev.stopPropagation();
        this.tapWish(a.id);
      } });
      this.labels.prepend(b); // (sous les noms : le nom qu'on voit gagne le toucher)
      this.wishEls.set(a.id, b);
    }
    b.hidden = !on;
    if (on) b.style.transform = `translate(${it.x - 30}px, ${it.y}px)`;
  }

  /** Sa bulle touchée : tu vas vers lui, puis tu fais ce qu'il demande (doWish). */
  tapWish(id) {
    if (this.busyForWish()) return; // (une bulle restée de la dernière seconde : elle ne gâche pas l'activité)
    const e = this.game?.entities.get(id); // (retrouvée au toucher : l'entité change à chaque rechargement du lieu)
    if (e?.wish) this.game.walkTo(e.position, e.radius + 1.2, () => this.doWish(e.data), true);
  }

  /** Pendant une activité (balade, saut, concours…) ou un voyage : sa bulle ne fait rien (src/game/AnimalEntity.js). */
  busyForWish() {
    const g = this.game;
    return !!(g?.activities?.active || g?.tripFlow?.active);
  }

  /**
   * 🧼 Ce qu'il te demande (sa bulle touchée, ou E près de lui) : le soin et son mini-jeu (🌾 💧 🧽 ❤️), monter (sellé
   * d'abord s'il le faut, comme « Seller et monter » de son menu), ou 🧰 desseller. Plus rien (il a bu seul en
   * chemin…) : son menu.
   */
  doWish(a) {
    const g = this.game;
    if (this.busyForWish()) return null; // (arrivé près de lui pendant qu'une activité commençait)
    const wish = g.entities.get(a.id)?.wish;
    if (!wish) return this.openAnimalActions(a);
    if (g.blockedByPause()) return null;
    if (wish.id === 'birth') return g.babies.go(a); // 🍼 « J'y vais »
    const act = WISH_ACTION[wish.id];
    if (act === 'ride') {
      this.closePanel();
      // (en selle sur un autre cheval : on reste dessus pendant qu'on selle ; Game.ride en fait descendre au moment de
      // monter, et ✕ dans le mini-jeu ne change rien)
      return !a.gear?.saddle && freeSaddle(g.profile, a, { home: g.isHome }) ? this.saddleWithGame(a, true) : g.ride(a);
    }
    if (act === 'unsaddle') return g.unsaddle(a);
    return this.careWithGame(a, act);
  }

  /**
   * Les pastilles d'état en transparence (CSS #status-bar.under / .ahead), sans bouger : un nom d'animal ou sa bulle 💬
   * dessous (on touche le nom à travers), ou, à cheval sur un écran en hauteur, la vue devant le cheval (elles sont
   * juste sous le suivi de quête, là où la caméra met sa tête et le chemin). Le suivi de quête aussi pâlit sur un nom
   * (CSS #quest-tracker.under ; sa place, tutorial.trackerBox, est relue quatre fois par seconde, pas ici).
   */
  dodgeStatus(placed) {
    const bar = this.statusBar;
    const box = this.statusBox;
    const under = labelsUnder(box, placed, bar.classList.contains('under') ? 12 : 0);
    const ahead = !!box?.height && (this.game?.rig?.ride ?? 0) > 0.5 && box.top < window.innerHeight / 2;
    if (bar.classList.contains('under') !== under) bar.classList.toggle('under', under);
    if (bar.classList.contains('ahead') !== ahead) bar.classList.toggle('ahead', ahead);
    const tr = this.tutorial?.tracker;
    if (tr) {
      const on = labelsUnder(this.tutorial.trackerBox, placed, tr.classList.contains('under') ? 12 : 0);
      if (tr.classList.contains('under') !== on) tr.classList.toggle('under', on);
    }
  }

  clearLabels() {
    for (const el of this.labelEls.values()) el.remove();
    this.labelEls.clear();
    for (const b of this.wishEls.values()) b.remove();
    this.wishEls.clear();
  }

  /** « Ma liste de tâches », en bas à droite. */
  renderTasks() {
    const q = this.game?.tasks;
    if (!q) return;
    this.taskBox.hidden = !q.tasks.length;
    if (!q.tasks.length) {
      this.taskBox.replaceChildren();
      return;
    }
    const cur = q.current?.task;
    const open = this.taskOpen !== false;
    const head = h('div', { class: 'task-head' },
      h('button', { class: 'task-toggle', onClick: () => { this.taskOpen = !open; this.renderTasks(); } }, `📝 ${t('myTasks')} (${q.tasks.length}) ${open ? '▾' : '▸'}`),
      q.running
        ? h('button', { class: 'small', onClick: () => q.stop() }, `⏹ ${t('tasksStop')}`)
        : h('button', { class: 'small primary', onClick: () => q.start() }, `▶ ${t('tasksGo')}`));
    const rows = open ? q.tasks.map((task, i) => h('div', { class: `task-row ${task === cur ? 'current' : ''}` },
      h('span', { class: 'task-label' }, `${task.icon} ${task.label}`),
      h('button', { class: `task-mode ${task.mode}`, onClick: () => q.toggleMode(task.id), title: t('taskModeHelp') }, task.mode === 'auto' ? `🤖 ${t('taskAuto')}` : `✋ ${t('taskManual')}`),
      i > 0 ? h('button', { class: 'task-icon', onClick: () => q.move(task.id, -1), 'aria-label': '↑' }, '↑') : h('span', { class: 'task-icon-space' }),
      h('button', { class: 'task-icon', onClick: () => q.remove(task.id), 'aria-label': '✕' }, '✕'))) : [];
    const manual = q.current?.phase === 'manual'
      ? h('div', { class: 'task-manual' }, h('span', {}, `✋ ${t('taskYourTurn')}`), h('button', { class: 'small primary', onClick: () => q.next() }, `✓ ${t('taskDone')}`))
      : null;
    this.taskBox.replaceChildren(...[head, manual, ...rows].filter(Boolean));
  }

  /** Bandeau d'état : qui me suit, sur qui je suis monté, le troupeau en route. */
  renderStatus() {
    const g = this.game;
    const chips = [];
    const chip = (text, label, fn) => h('div', { class: 'status-chip' }, h('span', {}, text), h('button', { class: 'small', onClick: fn }, label));
    if (g.player.mount) {
      const a = g.player.mount.data;
      const c = chip(`🏇 ${t('statusRiding', { name: a.name, g: a.sex })}`, t('dismount'), () => { g.dismount({ gesture: true }); this.renderStatus(); });
      c.classList.add('ride-chip'); // (⏱️ le chrono du cross s'y ajoute : updatePostBtn)
      if (g.freeJumps?.cross) c.classList.add('timing');
      c.dataset.base = c.firstChild.textContent;
      chips.push(c);
    }
    // Pendant le chargement du véhicule, les voyageurs sont déjà dans le bandeau « Chargement » (moins de bandeaux sur téléphone).
    const loadingIds = g.tripFlow?.loading?.vehicle ? g.tripFlow.loading.ids : [];
    for (const a of g.animalsHere().filter((x) => x.following && !loadingIds.includes(x.id))) {
      let label = a.leashed ? t('statusLeash', { name: a.name, g: a.sex }) : t('statusFollowing', { name: a.name, g: a.sex });
      if (isLedInHand(a)) label = t('lead_status', { name: a.name, g: a.sex }); // 🐴 au licol
      chips.push(chip(`🦮 ${label}`, t('statusStop'), () => { if (a.leashed) g.toggleLeash(a); else g.toggleFollow(a); this.renderStatus(); }));
    }
    if (g.herding.active) {
      const pd = g.herding.active.pusher.data;
      chips.push(chip(`🐕 ${t('statusHerding', { name: pd.name, g: pd.sex })}`, t('statusStop'), () => { g.herding.stop(false); this.renderStatus(); }));
    }
    chips.push(...tripChips(this)); // chargement du véhicule de voyage
    chips.push(...(g.events?.statusChips(chip) ?? [])); // événement en cours (bandeau réduit)
    chips.push(...(g.venue?.statusChips(chip) ?? [])); // concours du jour sur place (src/game/CompetitionVenue.js)
    chips.push(...(g.clients?.statusChips(chip) ?? [])); // visiteur, clients (pension, soins, beauté)
    chips.push(...(g.dogTrainer?.statusChips(chip) ?? [])); // un maître attend près de la niche (éducateur canin)
    chips.push(...(g.groomer?.statusChips(chip) ?? [])); // clients qui attendent au salon de toilettage
    chips.push(...(g.trailGuide?.statusChips(chip) ?? [])); // 🧭 visiteurs, balade à préparer, rendez-vous ailleurs
    chips.push(...careerChips(this, chip)); // la prochaine case du carnet du métier suivi (moins pressée : en dernier)
    // Avec plusieurs métiers, les pastilles s'empilent et cachent le jeu : on en montre STATUS_MAX, les autres
    // derrière « ➕ N de plus » (on peut tout déplier, puis replier).
    const all = chips;
    const extra = all.length - STATUS_MAX;
    let shown = all;
    if (extra > 0) {
      const toggle = () => { this.statusOpen = !this.statusOpen; this.statusKey = null; this.renderStatus(); };
      const more = h('div', { class: 'status-chip status-more' },
        h('button', { class: 'small', onClick: toggle, 'aria-expanded': this.statusOpen ? 'true' : 'false' },
          this.statusOpen ? t('statusLess') : t('statusMore', { n: extra + 1 })));
      shown = this.statusOpen ? [...all, more] : [...all.slice(0, STATUS_MAX - 1), more];
    } else this.statusOpen = false;
    const key = shown.map((c) => c.textContent).join('|');
    if (key === this.statusKey) return;
    this.statusKey = key;
    this.statusBar.replaceChildren(...shown);
  }

  /** Barre du temps : pause, ▶, ⏩ et 🤖 Auto. Créée une fois ; updateTimeBar() allume le bon bouton. */
  timeControls() {
    const g = this.game;
    // (data-id : le tutoriel retrouve ⏩ ; P au clavier met en pause et repart, src/ui/controls.js)
    const desk = isDesk();
    const b = (label, scale, id, code = null, badge = true) => h('button', {
      class: 'time-btn',
      'data-scale': scale,
      'data-id': id,
      title: code && desk ? `${t(id)} (${keyLabel(code)})` : t(id),
      onClick: () => g.setTimeScale(scale),
    }, label, code && badge ? keycaps([code], 'kb-badge') : null);
    this.timeBtns = [b('⏸', 0, 'pause', 'KeyP'), b('▶', 1, 'timeNormal', 'KeyP', false), b('⏩', 3, 'timeFast')]; // (P : la petite touche sur ⏸)
    // 🤖 Auto : le personnage s'occupe tout seul des tâches simples (visibles dans « Ma liste »).
    this.autoBtn = h('button', {
      class: 'time-btn auto',
      'data-id': 'autoModeHelp',
      title: t('autoModeHelp'),
      onClick: () => g.tasks.setAuto(!g.tasks.autoMode),
    }, `🤖 ${t('autoMode')}`);
    return h('div', { class: 'time-bar' }, ...this.timeBtns, this.autoBtn);
  }

  updateTimeBar() {
    const g = this.game;
    if (!this.timeBtns) return;
    for (const b of this.timeBtns) b.classList.toggle('on', g.timeScale === Number(b.dataset.scale));
    this.autoBtn.classList.toggle('on', !!g.tasks?.autoMode);
  }

  openSkipMenu() {
    const g = this.game;
    const busy = g.needsAttention();
    const go = (fn) => () => {
      this.hideModal();
      fn();
    };
    // Une heure déjà passée : c'est demain (le bouton le dit) ; plus de 12 h d'attente : on demande d'abord
    // (« Jusqu'à 21 h » choisi à 22 h 24 sautait presque une journée entière sans prévenir).
    const hour = (hh, label) => {
      const tomorrow = hh - g.hour <= 0.05;
      const wait = tomorrow ? hh - g.hour + 24 : hh - g.hour;
      const skip = () => {
        this.hideModal();
        if (wait <= 12) return g.skipTo(hh);
        return this.confirm(t('skipLongAsk', { h: Math.round(wait) })).then((ok) => ok && g.skipTo(hh));
      };
      return h('button', { class: 'big-action', onClick: skip },
        h('span', { class: 'ba-icon' }, label), h('span', { class: 'ba-text' }, h('b', {}, t(tomorrow ? 'skipToHourTomorrow' : 'skipToHour', { h: fmtHour(hh) }))));
    };
    this.showModal([
      h('h3', {}, `⏭ ${t('skipTitle')}`),
      busy.length ? h('p', { class: 'warn' }, t('skipBusy', { name: busy[0].a.name, g: busy[0].a.sex, what: t(`attn_${busy[0].what}`, { g: busy[0].a.sex }) })) : null,
      h('div', { class: 'action-sheet' },
        h('button', { class: 'big-action primary', onClick: go(() => g.skipAhead(true)) }, h('span', { class: 'ba-icon' }, '✨'), h('span', { class: 'ba-text' }, h('b', {}, t('skipNext')))),
        hour(7, '🌅'), hour(12, '☀️'), hour(18, '🌇'), hour(21, '🌙')),
      h('div', { class: 'row end' }, h('button', { onClick: () => this.hideModal() }, t('cancel'))),
    ]);
  }

  setFocus(f) {
    if (!f) {
      this.actionBtn.hidden = true;
      return;
    }
    // Coin de l'écurie ou de la maison (src/game/Interiors.js).
    if (f.kind === 'spot' || f.kind === 'coop' || f.kind === 'act') { // (🐔 la porte du poulailler : HenHouse.js ; 🏘️ la voiture, les boutiques : town/)
      this.actionBtn.replaceChildren(h('span', {}, f.icon), ` ${f.label()}`, h('kbd', {}, 'E'));
      this.actionBtn.hidden = false;
      return;
    }
    if (f.kind === 'vehicle') { // voyage : faire monter les animaux (game/TripFlow.js)
      this.actionBtn.replaceChildren(this.game.tripFlow.focusLabel(), h('kbd', {}, 'E'));
      this.actionBtn.hidden = false;
      return;
    }
    // 🧼 Ce qu'il te demande : « 🌾 Pomme a faim » ; E ou un toucher le fait (Game.interact → doWish).
    const wish = f.kind === 'animal' ? f.entity.wish : null;
    if (wish) {
      const a = f.entity.data;
      // (🧰 avec seulement son filet, après « Monter à cru » : « Débride Pomme », comme son menu ; sa routine, ses
      // barres presque pleines : « Le foin du soir de Pomme », pas « Pomme a faim »)
      const key = wish.id === 'untack' && !a.gear?.saddle ? 'wish_btn_unbridle' : WISH_BTN_TASK[wish.task] ?? `wish_btn_${wish.id}`;
      this.actionBtn.replaceChildren(h('span', {}, wish.icon), ` ${t(key, { name: a.name, g: a.sex })}`, h('kbd', {}, 'E'));
      this.actionBtn.hidden = false;
      return;
    }
    const labels = {
      animal: () => t('interact', { name: f.entity.data.name }),
      helper: () => t('talkTo', { name: f.helper.data.name }),
      refuge: () => (this.game.isHome ? t('enterRefuge') : t('enterBreeder')),
      vet: () => t('enterVet'),
      house: () => t('enterHouse'),
      lodge: () => t('enterLodge'),
      jobs: () => t('jobBoard'),
      petshop: () => t('bld_petshop'),
      tackroom: () => t('bld_tackroom'),
      pethouse: () => t('bld_pethouse'),
      stable: () => t('bld_stable'),
      paddock: () => t('bld_paddock'),
      kennel: () => t('bld_kennel'),
      hutch: () => t('bld_hutch'),
      pen: () => t('bld_pen'),
      showground: () => t('actv_enterShowground'),
      salon: () => this.game.groomer?.focusLabel() ?? t('grm_enter'), // salon de toilettage (src/game/Groomer.js)
      dismount: () => t('dismount'),
      client: () => t('cl_talk', { owner: f.name }), // visiteur (src/game/Clients.js)
      trailVisitor: () => t('tg_talk'), // 🧭 visiteurs (src/game/TrailGuide.js)
      ridingStudent: () => t('rs_title'), // 🧑‍🏫 un élève (src/game/RidingSchool.js)
    };
    const emoji = { animal: '🤲', helper: '💬', client: '💬', trailVisitor: '🧭', ridingStudent: '🧑‍🏫', refuge: '🐾', vet: '🩺', house: '🏠', lodge: '🛏️', jobs: '📋', petshop: '🛒', tackroom: '🏇', pethouse: '🐾', stable: '🐴', paddock: '🌾', kennel: '🐶', hutch: '🐰', pen: '🐑', showground: '🏆', salon: '✂️', dismount: '⬇️' }[f.kind];
    this.actionBtn.replaceChildren(h('span', {}, emoji), ` ${labels[f.kind]()}`, h('kbd', {}, 'E'));
    this.actionBtn.hidden = false;
  }

  /** Montre ce que le soin a changé : « 🍖 Faim 30 → 75 » (« 🌾 Faim » pour un cheval). */
  showDeltas(a, before) {
    const parts = [];
    for (const [n, v] of Object.entries(a.needs)) {
      const d = Math.round(v - before[n]);
      if (Math.abs(d) >= 1) parts.push(`${needIcon(n, a)} ${t(`need_${n}`)} ${Math.round(before[n])} → ${Math.round(v)}`);
    }
    if (parts.length) this.toast(t('careDeltas', { name: a.name, parts: parts.join(' · ') }), 3500);
  }

  /**
   * ⭐ Un niveau de plus : annoncé un instant après ce qui l'a fait gagner (LEVEL_UP_DELAY), pour qu'on voie d'abord
   * l'achat ou le soin (l'animal acheté qui arrive, « Tu as adopté Pompon ! ») au lieu d'une fenêtre qui le cache.
   * unlocked : [{ key, name }], ce que ce niveau débloque.
   */
  levelUp(level, unlocked = []) {
    (this.levelQueue ??= []).push({ level, unlocked });
    clearTimeout(this.levelTimer);
    this.levelTimer = setTimeout(() => this.flushLevelUps(), LEVEL_UP_DELAY);
  }

  /** Montre les passages de niveau en attente (voir levelUp) : une seule carte, même pour plusieurs niveaux d'un coup. */
  flushLevelUps() {
    clearTimeout(this.levelTimer);
    this.levelTimer = null;
    // Téléphone en portrait, une fiche ouverte sous la bulle du guide (le refuge, juste après la première adoption) :
    // pas de place entre les deux, « ⭐ Niveau 2 » passait sous la bulle ; il attend que la fiche se ferme (closePanel).
    if (this.panel && !this.modalOpen && this.tutorial?.bubble?.hidden === false && window.innerWidth <= 640) return;
    const list = (this.levelQueue ?? []).splice(0);
    if (!list.length || !this.game?.running) return;
    audio.ui('levelUp');
    const level = Math.max(...list.map((up) => up.level));
    const unlocked = list.flatMap((up) => up.unlocked);
    // Une fenêtre est ouverte (résultats d'un concours…), une activité est en cours (reprise de dressage,
    // parcours : la fenêtre cachait la carrière et mettait les résultats en attente) ou un panneau est ouvert
    // (on est retourné à l'animalerie juste après un achat : la fenêtre arrivait par-dessus) : en bulle.
    const isQuiet = this.modalOpen || !!this.panel || !!this.game.activities?.active || !!this.game.groundwork?.active;
    if (!isQuiet) return this.levelCard(level, unlocked);
    const names = unlocked.map((u) => u.name).join(', ');
    this.toast(names ? t('levelUp', { n: level, names }) : t('levelUpPlain', { n: level }), 8000); // (le texte commence par ⭐)
  }

  levelCard(level, unlocked) {
    showLevelCard(this, level, unlocked);
  }

  // ------------------------------------------------------------ notifications

  /**
   * Petit message. opts.group : les messages d'un même groupe encore affichés sont réunis dans une seule
   * bulle (une ligne chacun) au lieu de s'empiler, par ex. 'visitors' pour les arrivées des métiers.
   * opts.now : à cheval, il n'attend pas son tour (le conseil de ⤴️ Sauter : après, le tronc est passé) ; le plus
   * ancien message lui laisse sa place.
   */
  toast(msg, ms = 3200, opts = null) {
    // (typographie française : « balade / ! Lis leur demande » se coupait avant le point d'exclamation)
    if (quietNote(this, opts)) return null; // 📱 « Bon retour », défis du jour : une pastille sur les pièces
    const text = typeof msg === 'string' ? nbsp(msg) : msg;
    const group = opts?.group;
    const same = group && [...this.toasts.children].find((x) => x.dataset.group === group && !x.classList.contains('out'));
    // Deux messages au plus à pied, un à cheval : les suivants attendent leur tour (nextToast) au lieu de s'empiler sur
    // le jeu (cinq d'un coup au premier tronc) ; rien n'est perdu.
    // Pendant la voltige (body.vt-on), les messages du jeu attendent la fin de la séance : ils se posaient sur le cheval
    // au milieu du plan large (« Défi du jour », « Tu passes au niveau 2 »…) ; nextToast les montre ensuite.
    if (toastsHeld()) { // (et pendant une épreuve western : body.we-on)
      (this.toastWait ??= []).push([msg, Math.min(ms, 5000), opts]);
      if (this.toastWait.length > 4) this.toastWait.shift();
      return null;
    }
    if (!same && this.toastsFull()) {
      // (ôté tout de suite, sans fondu : le conseil prend sa place en haut, pas en dessous de lui sur le joystick)
      if (opts?.now) [...this.toasts.children].find((x) => !x.classList.contains('out')).remove();
      else {
        (this.toastWait ??= []).push([msg, Math.min(ms, 5000), opts]); // (5 s au plus : la file avance)
        if (this.toastWait.length > 4) this.toastWait.shift(); // (une avalanche : les plus anciens partent)
        return null;
      }
    }
    audio.ui('toast');
    if (same) {
      if (!same.querySelector('.toast-line')) same.replaceChildren(h('div', { class: 'toast-line' }, ...same.childNodes));
      same.classList.add('grouped');
      same.append(h('div', { class: 'toast-line' }, text));
      this.toasts.append(same); // (le plus récent en bas, comme un nouveau message)
      this.fitToasts();
      this.toastTimers(same, ms);
      return null;
    }
    const el = h('div', { class: 'toast' }, text);
    if (group) el.dataset.group = group;
    this.toasts.append(el);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    this.fitToasts();
    this.toastTimers(el, ms);
    return null;
  }

  /** Le message s'efface après ms (une bulle de groupe qui reçoit une ligne repart pour ms de plus). */
  toastTimers(el, ms) {
    clearTimeout(el._outT);
    clearTimeout(el._rmT);
    el._outT = setTimeout(() => {
      el.classList.add('out');
      // (le suivant de la file d'attente, à cheval ; ôté avant par fitToasts, sa place est déjà prise par un autre)
      if (el.parentNode) this.nextToast();
    }, ms);
    el._rmT = setTimeout(() => el.remove(), ms + 400);
  }

  /** Assez de messages à l'écran (footToasts() à pied : deux, un seul sur téléphone ; RIDE_TOASTS à cheval : body.riding, updateGaitPad) ? */
  toastsFull() {
    let n = 0;
    for (const x of this.toasts.children) if (!x.classList.contains('out')) n++;
    return n >= (document.body.classList.contains('riding') ? RIDE_TOASTS : footToasts());
  }

  /** En selle : il ne reste que le message le plus récent (RIDE_TOASTS). */
  trimToasts() {
    const shown = [...this.toasts.children].filter((x) => !x.classList.contains('out'));
    shown.slice(0, -RIDE_TOASTS).forEach((x) => x.remove());
  }

  /** Les messages qui attendaient leur tour (toast) viennent dès qu'il y a de la place. */
  nextToast() {
    if (toastsHeld()) return;
    while (this.toastWait?.length && !this.toastsFull()) {
      this.toast(...this.toastWait.shift());
      // (à cheval, un par place libérée : si deux ne tiennent pas, fitToasts ôte le précédent, et toute la file passait
      // dans la même milliseconde)
      if (document.body.classList.contains('riding')) break;
    }
  }

  /**
   * Les messages ne sortent jamais par le bas de l'écran (paysage : peu de hauteur) et ne descendent pas sur la
   * carte du bandeau d'événement posée plus bas (paysage) : les plus anciens partent.
   */
  fitToasts() {
    const box = this.toasts;
    if (box.children.length < 2) return;
    let limit = window.innerHeight - safeInsets().b - 8;
    const card = document.querySelector('#ev-banner:not([hidden]) > .ev-card');
    if (card) {
      const c = card.getBoundingClientRect();
      const r = box.getBoundingClientRect();
      // (seulement si la carte est sous le haut des messages et en face d'eux : en portrait, elle est au-dessus)
      if (c.height && c.top > r.top && c.left < r.right && c.right > r.left) limit = Math.min(limit, c.top - 6);
    }
    // À cheval : ni sur ⬆️ Enlever / ⤴️ Sauter, ni sur les allures, ni sur « ⬇️ Descendre » (en face, et pas tout entiers
    // au-dessus : un bouton à la hauteur du premier message compte aussi).
    if (document.body.classList.contains('riding')) {
      const r = box.getBoundingClientRect();
      for (const el of [this.postBtn, this.jumpBtn, this.praiseBtn, this.gaitPad, this.actionBtn]) {
        if (el.hidden) continue;
        const c = el.getBoundingClientRect();
        if (c.height && c.bottom > r.top && c.left < r.right && c.right > r.left) limit = Math.min(limit, c.top - 6);
      }
    }
    while (box.children.length > 1 && box.getBoundingClientRect().bottom > limit) box.firstChild.remove();
  }

  /** Millisecondes depuis la fermeture de la dernière fenêtre (0 si une fenêtre est ouverte ou attend). */
  sinceModal() {
    if (this.modalOpen || this.modalQueue.length) return 0;
    return this.modalClosedAt === undefined ? Infinity : performance.now() - this.modalClosedAt;
  }

  isBlocking() {
    // tripBlocking : écran du trajet ; vxOpen : examen ou leçon vétérinaire ouverts (src/ui/vetExam.js) ; petMaker : on fait
    // son vrai animal (src/ui/petMaker.js), les visiteurs et les propositions de métier attendent
    return this.modalOpen || !this.screen.hidden || !!this.tripBlocking || this.vxOpen > 0 || !!this.panel?.petMaker;
  }

  showModal(content) {
    // Pas par-dessus un mini-jeu en cours (#modal, z-index 50, couvrait .mg-overlay, 45 : « ⭐ Tu
    // passes au niveau 2 ! » en plein milieu des griffes) : la fenêtre attend la fin du mini-jeu,
    // qui appelle flushModals en se fermant. Ses boutons (et ses promesses) marchent pareil.
    // Ni à la place d'une fenêtre déjà ouverte : « ⭐ Niveau 2 » remplaçait la fenêtre du nom (le nom tapé était
    // perdu, l'adoption n'aboutissait jamais), une alerte ou l'annonce d'un orage, et la promesse de la fenêtre
    // remplacée ne se résolvait jamais. Elle attend qu'on ferme celle-ci (hideModal la ressort). Les boutons des
    // fenêtres appellent hideModal avant d'en ouvrir une autre : cette suite-là passe tout de suite.
    // Pas non plus par-dessus l'examen ou une leçon vétérinaire (vxOpen, .vx-overlay sous #modal) : la
    // fenêtre attend leur fermeture (openOverlay de src/ui/vetExam.js appelle flushModals).
    // Ni devant un rayon de la grande animalerie (PetMarket.close appelle flushModals).
    if (this.minigameOpen || this.modalOpen || this.vxOpen > 0 || this.game?.petMarket?.active) {
      this.modalQueue.push(content);
      return;
    }
    // Ce qui avait le focus avant (un bouton du panneau…) le retrouve à la fermeture (hideModal).
    const prev = document.activeElement;
    if (prev && prev !== document.body && !this.modal.contains(prev)) this.modalReturn = prev;
    this.modalOpen = true;
    this.game && (this.game.input.enabled = false);
    this.modal.replaceChildren(h('div', { class: 'modal-box', tabindex: '-1' }, content));
    this.modal.hidden = false;
    document.body.classList.add('modal-open');
    this.watchTutoBubble();
    // Champ à remplir : le focus est donné ici, tout de suite, encore dans le geste (le tap) qui a ouvert la
    // fenêtre ; sur iPhone, c'est la seule façon d'ouvrir le clavier sans que l'enfant touche le champ.
    const field = this.modal.querySelector('input[data-autofocus]');
    if (field) {
      focusField(field, true);
      // Repli (fenêtre sortie de la file d'attente, navigateur qui refuse) : un peu plus tard, hors du geste.
      if (document.activeElement !== field) setTimeout(() => { if (field.isConnected) focusField(field, true); }, 30);
    } else {
      // Sinon le bouton principal prend le focus : Entrée le choisit, Tab passe aux autres boutons de la fenêtre.
      this.focusModal();
    }
  }

  /** Boutons et champs de la fenêtre ouverte que l'on peut atteindre au clavier (dans l'ordre). */
  modalFocusables() {
    const box = this.modal.querySelector('.modal-box');
    if (!box) return [];
    return [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
  }

  /** Focus sur le bouton par défaut de la fenêtre : data-default, sinon le bouton principal, sinon le dernier. */
  focusModal() {
    const box = this.modal.querySelector('.modal-box');
    if (!box) return;
    const list = this.modalFocusables();
    const buttons = list.filter((el) => el.tagName === 'BUTTON');
    const el = list.find((x) => x.hasAttribute('data-default')) ?? buttons.find((b) => b.classList.contains('primary')) ?? buttons.at(-1) ?? list[0] ?? box;
    el.focus({ preventScroll: true });
  }

  /** Tab / Maj+Tab dans une fenêtre : on reste dans ses boutons (du dernier, on revient au premier). */
  trapModalTab(e) {
    const list = this.modalFocusables();
    e.preventDefault();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    const next = i < 0 ? (e.shiftKey ? list.at(-1) : list[0]) : list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
    next.focus();
  }

  /**
   * Échap dans une fenêtre : le bouton marqué data-escape (Annuler, OK d'une alerte) ; une fenêtre à un seul
   * bouton se ferme avec lui. Une fenêtre à plusieurs choix sans data-escape attend qu'on choisisse.
   */
  escapeModal(e) {
    const buttons = this.modalFocusables().filter((el) => el.tagName === 'BUTTON');
    const btn = buttons.find((b) => b.hasAttribute('data-escape')) ?? (buttons.length === 1 ? buttons[0] : null);
    if (!btn) return;
    e.preventDefault(); // (le jeu ne reçoit pas aussi Échap : on ne sort pas du véhicule en fermant une fenêtre)
    btn.click();
  }

  /**
   * Échap (écouteur du clavier) : la fenêtre ouverte, sinon le panneau. Le reste écoute Échap lui-même : le mini-jeu,
   * l'examen véto, la pose d'une construction, le véhicule, la bulle d'une quête, le menu ⋯ (Game.onKey).
   */
  escape(e) {
    if (this.modalOpen) return this.escapeModal(e);
    // (preventDefault : le jeu ne le reçoit pas en plus — Échap ferme le panneau, il n'ouvre pas le menu derrière)
    if (this.panel) {
      e.preventDefault();
      this.closePanel();
    }
  }

  /**
   * ⬅️ Revenir en arrière : le bouton retour d'Android (src/native/shell.js). C'est Échap : la même touche passe par tous
   * ceux qui l'écoutent (le dessus d'abord : mini-jeu, examen véto, fenêtre, panneau, construction, véhicule… ; rien
   * d'ouvert pendant une partie : le menu ⋯). Si Échap n'a rien fermé, ce qu'on toucherait au doigt : ⬅️ Retour de la vue
   * d'ensemble, le bouton data-escape d'un écran (« Annuler », « ✅ » de l'avatar : les choix sont gardés).
   * Renvoie false seulement quand il n'y a rien du tout à fermer : l'écran des profils, sans fenêtre (l'appli se range
   * alors). Pendant une partie, jamais false : on ne quitte pas le jeu par erreur.
   */
  back() {
    const before = this.backMark();
    this.pressEscape();
    const after = this.backMark();
    if (after.some((v, i) => !Object.is(v, before[i]))) return true;
    if (this.modalOpen) return true; // (une fenêtre qui attend un choix : rien d'autre derrière elle, on reste)
    const g = this.game;
    if (g?.mgmt?.active && !g.mgmt.leaving) {
      g.mgmt.exit();
      return true;
    }
    const btn = this.screen.hidden ? null : this.screen.querySelector('[data-escape]');
    if (btn) {
      btn.click();
      return true;
    }
    if (g?.running || g?.opening) return true;
    return !this.screen.querySelector('.profiles');
  }

  /** Ce qui est ouvert, du dessus au-dessous (back : Échap a-t-il fermé ou ouvert quelque chose ?). */
  backMark() {
    const g = this.game;
    const m = g?.mgmt;
    const bubble = this.tutorial?.bubble;
    return [this.modalOpen, this.modal.firstChild, this.modalQueue.length, this.panel, !!this.minigameOpen, this.vxOpen ?? 0,
      this.screen.hidden, this.screen.firstChild, !!g?.running, !!m?.active, !!m?.leaving, !!m?.build?.active,
      m?.construct?.sel ?? null, m?.construct?.pending ?? null, g?.tripFlow?.view ?? null,
      !!bubble && !bubble.hidden && bubble.classList.contains('quest-bubble')];
  }

  /** Échap, comme la touche : là où est le focus (le champ du nom d'un profil l'écoute lui-même), sinon sur la page. */
  pressEscape() {
    const Key = globalThis.KeyboardEvent;
    if (typeof Key !== 'function' || typeof document === 'undefined') return;
    const a = document.activeElement;
    const target = a && a !== document.body && a.isConnected ? a : document.body;
    const init = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };
    target.dispatchEvent(new Key('keydown', init));
    target.dispatchEvent(new Key('keyup', init)); // (le jeu ne garde pas la touche « appuyée »)
  }

  /**
   * Fenêtre ouverte pendant le tutoriel : la bulle du guide monte en haut de l'écran (CSS, body.modal-open)
   * et la fenêtre commence sous elle (--modal-top) au lieu d'être cachée par elle (z-index 55 > 50).
   */
  watchTutoBubble() {
    const bubble = document.getElementById('tuto-bubble');
    if (bubble && !this.bubbleObserver && typeof ResizeObserver === 'function') {
      this.bubbleObserver = new ResizeObserver(() => this.syncModalTop());
      this.bubbleObserver.observe(bubble);
    }
    this.syncModalTop();
  }

  syncModalTop() {
    const bubble = document.getElementById('tuto-bubble');
    let top = '';
    if (this.modalOpen && bubble && !bubble.hidden) {
      const r = bubble.getBoundingClientRect();
      if (r.height > 0) top = `${Math.round(r.bottom - this.modal.getBoundingClientRect().top + 8)}px`;
    }
    if (this.modal.style.getPropertyValue('--modal-top') !== top) this.modal.style.setProperty('--modal-top', top);
  }

  hideModal() {
    this.modalOpen = false;
    this.modalClosedAt = performance.now();
    // (elle part en douceur : une copie inerte s'efface à sa place, la vraie est cachée tout de suite)
    if (!this.modal.hidden) leaveGhost(this.modal.querySelector('.modal-box'), 'modal');
    this.modal.hidden = true;
    document.body.classList.remove('modal-open');
    this.syncModalTop();
    if (this.game) this.game.input.enabled = !this.panel || !this.panel.blocking;
    // Le focus revient où il était avant la fenêtre (sauf si une autre fenêtre, un mini-jeu… l'a pris entre-temps).
    setTimeout(() => {
      if (this.modalOpen) return; // une autre fenêtre a pris la suite : elle le rendra en se fermant
      const back = this.modalReturn;
      this.modalReturn = null;
      const a = document.activeElement;
      if (a && a !== document.body && !this.modal.contains(a)) return;
      // Le suivi de quête est rangé tant qu'une fenêtre est ouverte (renderTracker) : on le ressort d'abord,
      // sinon son bouton (‹ ranger, 🧭) choisi au clavier avant la fenêtre serait encore caché.
      this.tutorial?.renderTracker?.();
      const visible = (el) => el?.isConnected && el.getClientRects().length > 0 && !['INPUT', 'TEXTAREA'].includes(el.tagName);
      // Le bouton a été redessiné pendant que la fenêtre était ouverte (bulle du guide, panneau vivant) :
      // on reprend son remplaçant, le bouton visible qui porte le même texte.
      const same = back && !visible(back) && back.textContent
        ? [...document.querySelectorAll('button, a[href]')].find((el) => el.textContent === back.textContent && visible(el) && !this.modal.contains(el) && !el.closest('.ui-ghosts'))
        : null;
      const target = visible(back) ? back : same;
      if (target) target.focus({ preventScroll: true });
      else if (this.panel) this.focusPanel();
      else a?.blur?.();
    }, 0);
    // La suivante en attente, s'il y en a : après coup, pour laisser la suite de celle-ci
    // (une autre fenêtre qu'elle ouvre tout de suite) passer d'abord.
    if (this.modalQueue.length) setTimeout(() => this.flushModals(), 0);
  }

  /** Montre la prochaine fenêtre mise en attente pendant un mini-jeu ou un examen véto (une à la fois). */
  flushModals() {
    if (this.minigameOpen || this.modalOpen || this.vxOpen > 0 || this.game?.petMarket?.active || !this.modalQueue.length) return;
    this.showModal(this.modalQueue.shift());
  }

  alert(msg) {
    return new Promise((resolve) => {
      this.showModal([h('p', {}, msg), h('div', { class: 'row end' }, h('button', { class: 'primary', 'data-escape': true, onClick: () => { this.hideModal(); resolve(); } }, 'OK'))]);
    });
  }

  confirm(msg) {
    return new Promise((resolve) => {
      const done = (v) => { this.hideModal(); resolve(v); };
      this.showModal([
        h('p', {}, msg),
        h('div', { class: 'row end' },
          h('button', { 'data-escape': true, onClick: () => done(false) }, t('cancel')),
          h('button', { class: 'danger', 'data-default': true, onClick: () => done(true) }, 'OK')),
      ]);
    });
  }

  /**
   * Demande un texte (un nom). info : contenu affiché au-dessus du champ (ex. fiche de l'animal).
   * À appeler directement dans le gestionnaire du tap (avant tout await) : le champ reçoit alors le focus
   * dans le geste et le clavier de l'iPhone s'ouvre tout seul (voir showModal).
   */
  prompt(label, value = '', info = null) {
    return new Promise((resolve) => {
      const input = h('input', {
        type: 'text', value, maxlength: 20, id: 'prompt-input', 'data-autofocus': true,
        // Des prénoms inventés : ni correction automatique ni suggestions ; « OK » sur la touche Entrée du clavier.
        enterkeyhint: 'done', autocapitalize: 'words', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
      });
      let finished = false;
      const done = (v) => {
        if (finished) return;
        finished = true;
        this.hideModal();
        resolve(v);
      };
      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return; // Entrée qui valide un mot en cours de saisie (accents, japonais…)
        if (e.key === 'Enter' || e.key === 'Escape') {
          // La touche est traitée ici : elle ne remonte pas jusqu'au jeu (Échap fermait aussi le panneau dessous).
          e.preventDefault();
          e.stopPropagation();
          done(e.key === 'Enter' ? input.value : null);
        }
      });
      this.showModal([
        info,
        h('label', { class: 'field' }, h('span', {}, label), input),
        value ? h('p', { class: 'note' }, t('keepNameHint', { name: value })) : null,
        h('div', { class: 'row end' },
          h('button', { onClick: () => done(null) }, t('cancel')),
          h('button', { class: 'primary', onClick: () => done(input.value) }, 'OK')),
      ]);
    });
  }

  // ------------------------------------------------------------ panneaux

  /** onClose : appelée quand ce panneau se ferme, ou qu'un autre prend sa place. */
  openPanel({ title, render, live = false, animalId = null, kind = '', onClose = null }) {
    this.leavePanel();
    this.panel = { title, render, live, animalId, kind, onClose };
    // L'en-tête (titre, croix) est créé une fois par panneau : la croix reste le même bouton pendant
    // toute la vie du panneau, les redessins ne touchent que le corps.
    this.panelTitle = h('h2', {});
    this.panelBody = h('div', { class: 'panel-body' });
    this.panelEl.replaceChildren(
      h('header', { class: 'panel-head' }, this.panelTitle,
        h('button', { class: 'close', onClick: () => this.closePanel(), 'aria-label': t('close') }, '✕')),
      this.panelBody,
    );
    this.panelEl.hidden = false;
    document.body.classList.add('panel-open'); // (CSS : bulle du guide, messages et pastilles hors du panneau)
    this.renderPanel(true);
    this.tutorial?.layoutTop?.(); // téléphone : la fiche commence sous la bulle du guide
  }

  setPanelTitle(title) {
    if (this.panelTitle.textContent !== title) this.panelTitle.textContent = title;
  }

  /** Redessine le panneau tout de suite (changement d'onglet, action faite…). */
  renderPanel(first = false) {
    const p = this.panel;
    if (!p || !this.panelBody) return;
    this.panelDirty = false;
    this.setPanelTitle(typeof p.title === 'function' ? p.title() : p.title);
    const scroll = first ? 0 : this.panelBody.scrollTop;
    const fresh = h('div', {}, p.render());
    // Rien n'a changé à l'écran : on garde les boutons existants (moins de redessins = moins de taps perdus).
    if (!first && fresh.innerHTML === this.panelBody.innerHTML) return;
    // Au clavier, le bouton choisi avec Tab garde le focus après le redessin (même texte, sinon même place) :
    // sans ça, chaque mise à jour des barres renvoyait le focus tout en haut de la page.
    const active = document.activeElement;
    let keep = null;
    if (!first && active && active !== this.panelBody && this.panelBody.contains(active)) {
      const list = [...this.panelBody.querySelectorAll(FOCUSABLE)];
      keep = { i: list.indexOf(active), text: active.textContent };
    }
    this.panelBody.replaceChildren(...fresh.childNodes);
    this.panelBody.scrollTop = scroll;
    if (keep) {
      const list = [...this.panelBody.querySelectorAll(FOCUSABLE)];
      const el = list.find((x) => x.textContent === keep.text) ?? list[Math.min(Math.max(keep.i, 0), list.length - 1)];
      el?.focus({ preventScroll: true });
    }
  }

  /**
   * Donne le focus au premier bouton du panneau (panneau ouvert au clavier). like : { text, label } d'un bouton
   * disparu dans un redessin (« Caresser » après le mini-jeu) : son remplaçant (même texte, ou même intitulé
   * en gras quand l'effet affiché a changé, « Affection +28 » → « +5 ») le reprend.
   */
  focusPanel(like = null) {
    const list = this.panelBody ? [...this.panelBody.querySelectorAll(FOCUSABLE)] : [];
    const label = (el) => el.querySelector('b')?.textContent ?? null;
    const same = like ? list.find((x) => x.textContent === like.text) ?? (like.label ? list.find((x) => label(x) === like.label) : null) : null;
    const el = same ?? list[0] ?? this.panelEl.querySelector(FOCUSABLE);
    el?.focus({ preventScroll: true });
  }

  /** Redessin automatique (panneau « vivant ») : reporté tant qu'un doigt vient de toucher le panneau. */
  refreshPanel() {
    if (!this.panel?.live) return;
    if (performance.now() < this.panelBusyUntil) {
      this.panelDirty = true;
      return;
    }
    this.renderPanel();
  }

  leavePanel() {
    const { onClose } = this.panel ?? {};
    this.panel = null;
    onClose?.();
  }

  closePanel() {
    if (!this.panelEl.hidden) leaveGhost(this.panelEl, 'panel'); // (il glisse et s'efface : une copie, voir ghost.js)
    this.leavePanel();
    this.panelBody = null;
    this.panelEl.hidden = true;
    document.body.classList.remove('panel-open');
    this.panelEl.replaceChildren();
    this.panelEl.style.maxHeight = '';
    if (this.game) this.game.input.enabled = true;
    this.tutorial?.layoutTop?.();
    if (this.levelQueue?.length && !this.levelTimer) this.levelTimer = setTimeout(() => this.flushLevelUps(), 400); // (il attendait, voir flushLevelUps)
  }

  closePanelFor(animalId) {
    if (this.panel?.animalId === animalId) this.closePanel();
  }

  /**
   * Point d'entrée de chaque soin fait par le joueur : lance le mini-jeu du soin,
   * puis applique le soin avec la qualité obtenue (0 à 1).
   */
  async careWithGame(a, action) {
    const g = this.game;
    if (g.blockedByPause()) return null;
    let check = g.canCare(a, action);
    if (check.reason === 'needTool') {
      // Il manque l'outil (longe, shampoing…) : on propose de l'acheter maintenant, sans passer par la sellerie.
      const tool = check.tool;
      const label = `${TOOLS[tool].emoji} ${t(`tool_${tool}`)}`;
      // En voyage, l'outil est peut-être resté à la maison (pas dans le coffre de transport, src/sim/cargo.js).
      // (en bac à sable c'est gratuit : pas de prix dans la question, même si l'outil est resté à la maison)
      const key = `${toolAtHome(g.profile, tool) ? 'buyToolAskAway' : 'buyToolAsk'}${isSandbox(g.profile) ? 'Free' : ''}`;
      const ok = await this.confirm(t(key, { tool: label, price: TOOLS[tool].price }));
      if (!ok || !g.buyTool(tool)?.ok) return null;
      this.renderPanel(); // (la liste des activités ne dit plus « touche pour l'acheter »)
      check = g.canCare(a, action);
    }
    if (!check.ok) return this.toast(ta(check.reason === 'money' ? 'r_money' : `r_${check.reason}`, a));
    const opts = {}; // (le mini-jeu y écrit ce qu'il a vu : le pansage, les pieds curés — opts.out.hooves)
    opts.legMudTip = !g.profile.legMudTip; // 🧦 (le pansage : le conseil des chaussettes de boue, une fois)
    // ⭐ La prime du travail bien fait (src/sim/wellDone.js) : seulement tes animaux (pas un animal confié, ni celui
    // d'un client, ni un chien en éducation : a.client, a.guest) ; le cadre y écrit les étoiles de sa carte de fin.
    const wd = g.wellDoneFor?.(careKey(a, action), !a.client && !a.guest) ?? null;
    if (wd) opts.wellDone = wd;
    const quality = await runMinigame(this, a, action, opts);
    // 🧦 Ses jambes brossées : le conseil, une fois, en message après le mini-jeu (le temps de le lire ; dans le jeu,
    // la ligne d'aide le remplaçait en quelques secondes)
    const tip = !!opts.out?.legMudTip;
    if (tip) g.profile.legMudTip = true;
    const done = quality === null ? null : g.care(a, action, quality, opts.out ?? {}); // (fermé avec ✕ : rien n'est appliqué)
    if (done?.ok) g.wellDone?.(wd); // ⭐ payée seulement APRÈS le soin réussi (et seulement s'il y a eu des étoiles)
    if (tip) this.toast(`🧦 ${t('mg_pansage_legmud_tip')}`, 9000, { now: true }); // (en selle au téléphone : pas en file, coupé à 5 s)
    return done;
  }

  /**
   * Seller son cheval en jouant (tapis, selle, sangle : src/ui/minigames/seller.js), puis le brider (le mors, les
   * oreilles, la sous-gorge : src/ui/minigames/bridle.js ; comme au club, le filet en dernier), puis, si ride, monter.
   * Fermé avec ✕ : rien ne change (le filet fermé avec ✕ : il reste sellé, sans filet). La note dit comment c'était
   * (message de fin du mini-jeu). Après trois filets mis, « ⏩ Brider vite ».
   */
  async saddleWithGame(a, ride = false) {
    const g = this.game;
    if (g.blockedByPause()) return null;
    // (en selle sur un autre cheval : on y reste — fermé avec ✕, rien ne change ; Game.ride en fait descendre pour monter)
    const quality = await runMinigame(this, a, 'saddle');
    if (quality === null) return null;
    if (!g.saddle(a)) return null;
    // (avec sa cordelette, on le monte sans filet)
    if (!wears(a, 'bridle') && !ridesInNeckRope(a) && freeBridle(g.profile, a, { home: g.isHome })) {
      const q = await runMinigame(this, a, 'bridle', { quick: (g.profile.stats?.horse_bridle ?? 0) >= 3 });
      if (q === null) return null;
      g.bridle(a);
    }
    if (ride) return g.ride(a);
    return true;
  }

  /** Le vermifuge en jouant (src/ui/minigames/deworm.js), puis noté dans le carnet de santé. */
  async dewormWithGame(a) {
    const g = this.game;
    if (g.blockedByPause()) return null;
    if (!canAfford(g.profile, WORMER_COST)) return this.toast(t('r_money'));
    const opts = {}; // (le mini-jeu y dit la dose : opts.out.dose, 'low' | 'just' | 'high')
    const quality = await runMinigame(this, a, 'deworm', opts);
    if (quality === null) return null;
    return g.deworm(a, opts.out?.dose ?? 'just');
  }

  /** Tonte ou traite (mini-jeu aussi). */
  async collectWithGame(a) {
    if (this.game.blockedByPause()) return null;
    // Pas encore prêt : collect() affiche pourquoi, sans mini-jeu.
    if (!a.produceReady) return this.game.collect(a);
    const quality = await runMinigame(this, a, 'collect');
    if (quality === null) return null;
    return this.game.collect(a);
  }

  // game.emit(…) : annonce les fenêtres ouvertes (utilisé par le tutoriel guidé et « Suivre la quête »).
  openAnimal(a) { panels.openAnimal(this, a); this.game?.emit('panel', 'animal'); }
  openAnimals() { panels.openAnimals(this); this.game?.emit('panel', 'animals'); }
  openAdoption() { panels.openAdoption(this); this.game?.emit('panel', 'adoption'); }
  openAdoptionCard(a) { return panels.adoptWithName(this, a); } // (un pensionnaire touché dans son box du refuge)
  openTravel() { panels.openTravel(this); this.game?.emit('panel', 'travel'); }
  openJournal(tab) { panels.openJournal(this, tab); this.game?.emit('panel', 'journal'); }
  openCareers() { openCareers(this); } // 💼 métiers (src/ui/careers.js)
  openJobs() { setCoinDot(this, false); panels.openJobs(this); }

  /**
   * 🎉 Un moment fêté (src/ui/piggy.js celebrate) : opts { word, big, from }. Le mot part de l'endroit touché et
   * accompagne jusqu'au compteur les pièces gagnées juste avant ; sans pièces : le mot seul.
   */
  celebrate(opts) { celebrate(this, opts); }
  openSettings() { panels.openSettings(this); this.game?.emit('panel', 'settings'); }
  openFarm() { panels.openFarm(this); this.game?.emit('panel', 'farm'); }
  openTack(opts) { panels.openTack(this, opts); } // sellerie : catalogue (src/ui/tack.js)
  openTackItem(id) { openTackItem(this, id); } // fiche d'un objet de la sellerie
  openShop(choice) { panels.openShop(this, choice); }
  openCoop() { openCoop(this); } // 🐔 le poulailler (src/ui/coop.js)
  openBuilding(kind) {
    if (kind === 'salon') return this.game?.groomer?.open(); // salon de toilettage (src/ui/groomer.js)
    openBuilding(this, kind);
    this.game?.emit('building', kind);
    return null;
  }
  // Bâtiments à entretenir (src/ui/facilitiesPanel.js)
  openFacility(kind) { openFacility(this, kind); }
  openBox(i) { openBox(this, i); }
  openBed() { openBed(this); }

  /**
   * Point d'entrée de chaque corvée (curer un box, balayer, ranger…) : lance son mini-jeu
   * (src/ui/minigames/chores.js) et renvoie la qualité (0,4 à 1), ou null si on abandonne
   * (Interiors.chore n'applique alors rien). Une corvée sans mini-jeu renvoie 1. wellDone : Game.wellDoneFor (le cadre y
   * écrit les étoiles de sa carte de fin).
   */
  async choreWithGame(kind, target = null, wellDone = null) {
    const g = this.game;
    if (g?.blockedByPause()) return null;
    const o = { wellDone }; // (⭐ la prime du travail bien fait : seulement Interiors.chore la donne, src/sim/wellDone.js)
    // Dans un box : son nom en sous-titre, et le cheval qui y habite regarde faire.
    if ((kind === 'muck' || kind === 'straw') && Number.isInteger(target) && g?.interiors) {
      o.subtitle = g.interiors.boxLabel(target);
      o.a = g.interiors.boxOccupant(target);
    }
    return runChoreGame(this, kind, target, o);
  }

  openAnimalActions(a) {
    if (a.stray) return this.game.events.askStray(this.game.events.active); // petit animal perdu (événement)
    const r = openAnimalActions(this, a);
    this.game?.emit('animalActions', a);
    return r;
  }
  openActivities(opts) {
    if (this.game?.town?.refuses()) return; // (🏘️ à la ferme)
    openActivities(this, opts);
    this.game?.emit('panel', 'activities');
  }
  openHelper(h) { openHelperChat(this, h); this.game?.emit('panel', 'helper'); }
  openDogTrainer() { openDogTrainerPanel(this); this.game?.emit('panel', 'dogTrainer'); }
  openTrailGuide() { openTrailCarnet(this); this.game?.emit('panel', 'trailGuide'); } // 🧭 carnet du guide

  /** Un soin pour un groupe (foin pour tous les chevaux…) : un mini-jeu, appliqué à tout le groupe. */
  async groupCareWithGame(filter, action) {
    if (this.game.blockedByPause()) return null;
    return this.game.groupCare(filter, action, 1);
  }

  // ------------------------------------------------------------ commandes à l'écran

  /** Ce qu'a choisi l'enfant dans les Réglages : 'on', 'off', ou null (rien choisi : on devine, onScreenControls). */
  onScreenChoice() {
    try {
      return localStorage.getItem('animaleana.onscreen') || null;
    } catch {
      return null;
    }
  }

  onScreenControls() {
    const v = this.onScreenChoice();
    if (v) return v === 'on';
    return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  }

  setOnScreenControls(on) {
    try {
      localStorage.setItem('animaleana.onscreen', on ? 'on' : 'off');
    } catch {
      /* rien */
    }
    this.applyControls();
  }

  applyControls() {
    const on = this.onScreenControls();
    applyHand(); // 🤚 joystick à droite (par défaut) ou à gauche
    document.getElementById('joystick').hidden = !on;
    this.touchPad.hidden = !on;
    this.keyStrip.update(); // (le joystick à l'écran prend la place du bandeau des touches)
  }
  openVetClinic() { panels.openVetClinic(this); this.game?.emit('panel', 'vetClinic'); }
  openVet(a, atClinic) { openVet(this, a, atClinic); this.game?.emit('panel', 'vetExam'); }
  openVetSchool() { openVetSchool(this); } // 🎓 école vétérinaire (src/ui/vetSchool.js)
  openGalops() { openGalops(this); } // 🎓 les Galops (src/ui/galops.js)
  openFactAlbum() { openFactAlbum(this); } // 🃏 mes cartes « Le savais-tu ? » (src/ui/galops.js)
}
