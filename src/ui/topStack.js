// 📱 Met en place le haut de l'écran : une carte et un message court à la fois (les autres attendent, cachés tout à fait :
// .waits), dans le tiers haut, sans toucher la cavalière, le joystick ni le gros bouton vert. Les règles sont dans
// src/ui/topSlots.js, les styles dans src/ui/topStack.css ; appelé quatre fois par seconde par Tutorial.layoutTop.

import { hudMoreBox } from './phoneHud.js';
import { CARDS, pickTop, stackLimit, fitsUnder } from './topSlots.js';

const GAP = 6; // px entre deux éléments
const PORTRAIT_MAX = 640; // px de large (comme le CSS)
const ROOM_MIN = 250; // px : plus étroit, une carte ne tient pas entre la carte d'infos et les boutons du haut
const CARD_MAX = 400;
const SIDE_MIN = 236; // px : un message à droite, sous les boutons du haut (la place du suivi de quête)
const HEAD_M = 0.95; // (du bassin au haut du casque)
const RIDE_HIDDEN = '.riding, .panel-open, .modal-open, .actv-running, .mgmt'; // (« Ta balade » y est déjà cachée)

const px = (n) => (n === null ? '' : `${Math.round(n)}px`);

function put(el, { top, left = null, width = null }) {
  for (const [k, v] of Object.entries({ top: px(top), left: px(left), width: px(width), right: left === null ? '' : 'auto', bottom: 'auto' })) {
    if (el.style[k] !== v) el.style[k] = v;
  }
}

/** Le bas d'un élément, sans son animation d'entrée (offsetTop ignore les transforms ; la page ne défile pas). */
const bottomOf = (el) => el.offsetTop + el.offsetHeight;

const setWaits = (el, on) => { if (el && el.classList.contains('waits') !== on) el.classList.toggle('waits', on); };

/** Une carte et un message court à la fois, sur tous les écrans. Renvoie ce qui est montré : { els, card, short }. */
function showOneEach({ ui, bubble, tracker }) {
  const els = {
    bubble, tracker, event: document.getElementById('ev-banner'), ride: document.querySelector('.ride-card:not(.out)'),
    jump: document.querySelector('.cross-hud:has(> :not([hidden]))'), toast: ui.toasts, chip: ui.statusBar, help: ui.help,
  };
  const isOn = (el) => !!el && !el.hidden;
  const { card, short } = pickTop({
    bubble: isOn(bubble), tracker: isOn(tracker), event: isOn(els.event), help: isOn(ui.help), jump: !!els.jump,
    ride: !!els.ride && !document.body.matches(RIDE_HIDDEN),
    toast: ui.toasts.childElementCount > 0, chip: ui.statusBar.childElementCount > 0,
  });
  // (un message pressé qui ne tenait pas dessous prend la place de la carte, le temps de le lire)
  const shown = card !== 'jump' && ui.toasts.querySelector('.toast.urgent') ? null : card;
  for (const [k, el] of Object.entries(els)) setWaits(el, k !== (CARDS.includes(k) ? shown : short));
  return { els, card: shown, short };
}

/** Couché : la place entre la carte d'infos et les boutons du haut ({ top, left, width }) ; null : sous la barre du haut. */
function roomBeside(ui, more) {
  if (window.innerWidth <= PORTRAIT_MAX || ui.panel || ui.modalOpen) return null;
  const [info, tools] = ['.hud-info', '.hud-buttons'].map((s) => ui.hud.querySelector(s)?.getBoundingClientRect());
  if (!info?.width || !tools?.width) return null;
  const left = Math.max(info.right, more?.right ?? 0) + GAP;
  const room = tools.left - GAP - left;
  if (room < ROOM_MIN) return null;
  const width = Math.min(room, CARD_MAX);
  return { top: info.top, left: left + (room - width) / 2, width, toolsLeft: tools.left, toolsBottom: tools.bottom };
}

/** À droite, sous les boutons du haut. */
function sideSpot({ toolsLeft, toolsBottom }) {
  const width = Math.max(window.innerWidth - GAP - toolsLeft, SIDE_MIN);
  return { top: toolsBottom + GAP, left: window.innerWidth - GAP - width, width };
}

/** Le haut de sa tête à l'écran ({ x, y }), ou null (dans ses yeux, vue d'en haut, derrière la caméra). */
function riderHead(game) {
  const bone = game?.player?.avatar?.pelvis;
  if (!bone || game.rig?.mode === 'first' || game.mgmt?.active) return null;
  const v = bone.getWorldPosition(game.camera.position.clone());
  v.y += HEAD_M;
  v.project(game.camera);
  if (v.z > 1) return null;
  return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
}

/** La bulle trop haute pour le tiers de l'écran garde l'essentiel (.tight) ; mesurée quand son texte ou l'écran change. */
function tighten({ bubble, bubbleKey, qbKey }, limit) {
  const key = `${bubbleKey}|${qbKey}|${window.innerWidth}x${window.innerHeight}|${bubble.offsetTop}`;
  if (bubble.dataset.fit === key) return;
  bubble.dataset.fit = key;
  bubble.classList.remove('tight');
  bubble.classList.toggle('tight', bottomOf(bubble) > limit);
}

/** Pose la carte montrée ; renvoie où commence ce qui vient dessous (px). */
function placeCard(tutorial, { els, card }, { room, y }) {
  if (card === 'tracker') {
    const box = tutorial.placeTracker();
    return room || !box ? y : Math.max(y, box.bottom + GAP);
  }
  tutorial.trackerBox = null;
  if (!card) return y;
  const el = els[card];
  if (card === 'jump') return room ? y : bottomOf(el) + GAP; // (à sa place : src/ui/crossHud.css)
  // (« Ta balade » est centrée sur son `left`)
  put(el, room ? { top: room.top, left: card === 'ride' ? room.left + room.width / 2 : room.left, width: room.width } : { top: y });
  if (card === 'bubble') tighten(tutorial, stackLimit({ height: window.innerHeight, top: room ? room.top : y }));
  return room ? y : bottomOf(el) + GAP;
}

/**
 * Téléphone : sous la barre du haut (debout) ou à côté d'elle (couché), la carte puis le message court. S'ils ne tiennent
 * pas ensemble dans la place permise, un message déjà là reste et la carte attend ; une pastille ou l'aide attend.
 * isTrial : un message vient d'être ajouté, on regarde seulement s'il tient. Renvoie la carte qui le gêne, ou null.
 */
export function layoutPhoneTop(tutorial, { isTrial = false } = {}) {
  const { ui } = tutorial;
  const more = hudMoreBox(ui.hud); // (le détail du temps déplié : tout passe dessous)
  const room = roomBeside(ui, more);
  const y = Math.max(ui.hud.getBoundingClientRect().bottom, room ? 0 : more?.bottom ?? 0) + GAP;
  const top = showOneEach(tutorial);
  if (!top.els[top.card]?.offsetHeight) top.card = null; // (cachée là où on est, en ville ou sur un chantier : rien à éviter)
  const under = placeCard(tutorial, top, { room, y });
  syncPanel(tutorial, under);
  if (!top.short) return null;
  const el = top.els[top.short];
  const isBeside = room && top.card && top.card !== 'tracker'; // (la carte est entre les deux : le message sous les boutons)
  const spot = isBeside ? sideSpot(room) : room ?? { top: under };
  put(el, spot);
  if (ui.panel || more) return null;
  const head = riderHead(ui.game);
  const r = el.getBoundingClientRect();
  const limit = stackLimit({ height: window.innerHeight, top: isBeside ? spot.top : room?.top ?? y, riderTop: head && head.x > r.left && head.x < r.right ? head.y : null });
  if (fitsUnder({ card: top.card, bottom: r.bottom, limit })) return null;
  if (isTrial) return top.card;
  if (top.short !== 'toast' || top.card === 'jump') setWaits(el, true);
  else {
    setWaits(top.els[top.card], true);
    put(el, room ?? { top: y });
  }
  return top.card;
}

/** La fiche ouverte commence sous la bulle (sinon elle cacherait le bouton ✕ que le guide montre). */
function syncPanel({ ui, bubble }, y) {
  const isUnder = !!ui.panel && !ui.panelEl.hidden && !bubble.hidden;
  const maxH = isUnder ? px(Math.max(window.innerHeight * 0.4, window.innerHeight - y)) : '';
  if (ui.panelEl.style.maxHeight !== maxH) ui.panelEl.style.maxHeight = maxH;
}

const WIDE_GAP = 8;
const WIDE_LEFT = 10; // (la colonne de gauche : bulle, « Ta balade », suivi de quête)

/** Ce qui est déjà posé dans la colonne de gauche ({ left, right, bottom }) gêne-t-il cet élément ? */
function isBelow(low, el) {
  const r = el.getBoundingClientRect();
  return !!low && r.width > 0 && r.left < low.right && r.right > low.left;
}

/** Sous ce qui est déjà posé (low), ou à sa place CSS (null). */
function putUnder(el, low) {
  const top = low ? `${Math.round(low.bottom + WIDE_GAP)}px` : '';
  if (el.style.top !== top) el.style.top = top;
  if (el.style.bottom) el.style.bottom = '';
}

/**
 * Ordinateur, tablette : la bulle, « Ta balade » ou le suivi de quête à gauche, sous la carte d'infos ; le reste à sa
 * place CSS. Au doigt (tablette), le bandeau d'événement et la pastille sont en haut aussi : dans la même colonne, ils
 * passent dessous, et les messages sous eux.
 */
export function layoutWideTop(tutorial) {
  const { ui, bubble, tracker } = tutorial;
  const { els, card } = showOneEach(tutorial);
  const top = `${Math.round((ui.hud.querySelector('.hud-info')?.getBoundingClientRect().bottom ?? 148) + 12)}px`;
  if (bubble.style.top !== top) bubble.style.top = top;
  if (card === 'ride') Object.assign(els.ride.style, { top, bottom: 'auto', left: `${WIDE_LEFT + els.ride.offsetWidth / 2}px` });
  if (tracker.classList.contains('waits')) tutorial.trackerBox = null;
  let low = tracker.classList.contains('waits') ? null : tutorial.placeTracker();
  putUnder(ui.help, null);
  const isTouch = matchMedia('(pointer: coarse)').matches;
  for (const el of [els.event, ui.statusBar]) {
    if (!el) continue;
    const isUnder = isTouch && !el.hidden && isBelow(low, el);
    putUnder(el, isUnder ? low : null);
    const r = isUnder ? el.getBoundingClientRect() : null;
    if (r?.height) low = { left: Math.min(low.left, r.left), right: Math.max(low.right, r.right), bottom: r.bottom };
  }
  putUnder(ui.toasts, isBelow(low, ui.toasts) ? low : null);
  if (ui.panelEl.style.maxHeight) ui.panelEl.style.maxHeight = '';
}
