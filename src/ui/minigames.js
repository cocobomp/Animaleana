// Mini-jeux des soins et des corvées : chaque soin (nourrir, brosser, laver…) et chaque
// corvée (curer, balayer, ranger…) se fait en jouant. Le mini-jeu s'ouvre par-dessus le
// jeu 3D (qui continue de tourner) et renvoie une qualité de 0 à 1, ou null si l'enfant
// le ferme avec ✕.
//
// Chaque mini-jeu (dossier minigames/) est une fonction qui reçoit un `ctx` et
// renvoie { update(dt), draw(g), down(p), move(p), up(p), key(code, pressed) }.
// Le dessin se fait dans un espace virtuel de 400 × 360, agrandi pour remplir l'écran.

import { h, reducedMotion } from './dom.js';
import { fixEmoji } from './emojiFallback.js'; // 🪙 → 💰 sur les vieux Android
import { t } from '../i18n.js';
import { SPECIES } from '../sim/species.js';
import { EMOJI_FONT, TEXT_FONT, coatColors, makeRng, clamp } from './minigames/draw.js';
import { feedGame, waterGame, treatGame } from './minigames/food.js';
import { brushGame, washGame, nailsGame, shoeGame, shearGame } from './minigames/grooming.js';
import { cleanGame } from './minigames/clean.js';
import { petGame, playGame, milkGame } from './minigames/fun.js';
import { lungeGame, libertyGame } from './minigames/horse.js';
import { audio } from '../game/audio.js'; // petits sons : bien joué / raté / fini
import { CHORE_GAMES, CHORE_ICONS } from './minigames/chores.js';
import { justOutcome, starsFor, stopWaits } from './minigames/score.js'; // règle « juste ce qu'il faut »
import { fitView, toLocalPoint, nbsp } from './minigames/frame.js'; // échelle, doigt, typographie
import { braidGame, shineGame, bowGame, fluffGame } from './minigames/beauty.js'; // concours de beauté
import { pansageGame } from './minigames/pansage.js'; // le pansage complet du cheval
import { rationGame } from './minigames/ration.js'; // la ration du cheval : foin, puis un peu de granulés
import { sellerGame } from './minigames/seller.js'; // seller son cheval : tapis, selle, sangle
import { dewormGame } from './minigames/deworm.js'; // le vermifuge (carnet de santé du cheval)
import { bridleGame } from './minigames/bridle.js'; // brider son cheval : le mors, les oreilles, la sous-gorge
import { drawFact, factIcon } from '../sim/horseFacts.js'; // « 💡 Le savais-tu ? » à la fin des mini-jeux avec un cheval (🃏 cartes)
import { care3dWanted, care3dPossible, care3dSetting, chore3dWanted } from '../game/care/which.js'; // quels soins s'ouvrent en 3D
import * as care3d from './minigames/care3d.js'; // le vrai animal en 3D dans son box (soins du cheval)
import { holdEntity } from '../game/careLook.js'; // 🪞 l'animal attend à sa place pendant le soin

export const MG_W = 400;
export const MG_H = 360;
/** Deux « bien joué » plus rapprochés que ça (ms) n'en font qu'un (la consigne et le bouton qui s'ouvre). */
const GOOD_SOUND_GAP_MS = 300;

const GAMES = {
  feed: feedGame,
  water: waterGame,
  treat: treatGame,
  brush: brushGame,
  wash: washGame,
  nails: nailsGame,
  shoe: shoeGame,
  shear: shearGame,
  clean: cleanGame,
  pet: petGame,
  play: playGame,
  milk: milkGame,
  lunge: lungeGame,
  liberty: libertyGame,
  braid: braidGame, shine: shineGame, bow: bowGame, fluff: fluffGame, // concours de beauté (src/ui/beauty.js)
  saddle: sellerGame, // seller son cheval (src/ui/UI.js : saddleWithGame)
  deworm: dewormGame, // le vermifuge (src/ui/UI.js : dewormWithGame)
  bridle: bridleGame, // brider, après la selle (src/ui/UI.js : saddleWithGame)
};

const ICONS = {
  feed: '🍽️', water: '💧', brush: '🧽', wash: '🧼', clean: '🧹', nails: '✂️', shoe: '🔨', pet: '🤚',
  treat: '🍪', play: '⚽', lunge: '🌀', liberty: '💛', shear: '🧶', milk: '🥛',
  braid: '🎀', shine: '✨', bow: '🎀', fluff: '🧶', // concours de beauté
  saddle: '🏇',
  deworm: '🪱',
  bridle: '🐴',
};

/** Ajoute un mini-jeu (ex. séances d'éducation canine, src/ui/minigames/dogTraining.js). */
export function registerMinigame(id, make, icon = '⭐') {
  GAMES[id] = make;
  ICONS[id] = icon;
}

/** Ajoute plusieurs mini-jeux d'un coup (ex. le salon de toilettage, src/ui/minigames/groomer.js). */
export function registerMinigames(games, icons = {}) {
  for (const [id, make] of Object.entries(games)) registerMinigame(id, make, icons[id] ?? ICONS[id] ?? '⭐');
}

/** Texte traduit, ou null s'il n'existe pas. */
const tt = (key, params) => {
  const s = t(key, params);
  return s === key ? null : s;
};

function titleFor(a, action) {
  return tt(`mg_act_${a.species}_${action}`) ?? tt(`act_${a.species}_${action}`) ?? t(`act_${action}`);
}

/** La scène 3D se prépare (shaders) : l'emoji de l'animal qui respire doucement au milieu, sur la pénombre du box. */
function drawWaiting(g, view, time, emoji = '🐴') {
  const x = (view.x0 + view.x1) / 2;
  const y = (view.y0 + view.y1) / 2;
  const k = 1 + Math.sin(time * 4) * 0.08;
  g.globalAlpha = 0.85;
  g.font = `${Math.round(54 * k)}px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(emoji, x, y);
  g.globalAlpha = 1;
}

/** Moins d'animations (prefers-reduced-motion) : des effets lents et peu nombreux, qui s'effacent en fondu. */
const CALM_SPEED = 40; // px/s au plus
const CALM_BURST = 3; // particules au plus dans une gerbe

/** Effets : emoji qui s'envolent, petits textes, poussières… */
class Fx {
  constructor({ calm = false } = {}) {
    this.list = [];
    this.calm = calm;
  }

  add(p) {
    const fx = { vx: 0, vy: 0, grav: 0, life: 1, size: 22, spin: 0, rot: 0, fade: true, ...p, age: 0 };
    if (fx.emoji) fx.emoji = fixEmoji(fx.emoji);
    if (fx.text) fx.text = fixEmoji(fx.text);
    if (this.calm) {
      const cap = (v) => Math.max(-CALM_SPEED, Math.min(CALM_SPEED, v));
      Object.assign(fx, { vx: cap(fx.vx), vy: cap(fx.vy), grav: 0, spin: 0, fade: true });
    }
    this.list.push(fx);
    if (this.list.length > 300) this.list.shift();
  }

  /** Plusieurs emoji en éventail. */
  burst(x, y, ch, n = 6, opts = {}) {
    if (this.calm) n = Math.min(n, CALM_BURST);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * (opts.spread ?? 2.4);
      const sp = (opts.speed ?? 120) * (0.6 + Math.random() * 0.6);
      this.add({ x, y, emoji: ch, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, grav: opts.grav ?? 160, life: opts.life ?? 1, size: opts.size ?? 20, spin: (Math.random() - 0.5) * 4 });
    }
  }

  /** Un emoji qui monte doucement (cœur, note…). */
  float(x, y, ch, size = 24) {
    this.add({ x, y, emoji: ch, vx: (Math.random() - 0.5) * 30, vy: -60, life: 1.2, size });
  }

  /** Un petit mot (« Parfait ! »). */
  text(x, y, text, color = '#2f8a5f', size = 22) {
    this.add({ x, y, text, color, vy: -40, life: 1.1, size, fade: true });
    // Les mots orange / rouges (« Trop court », « Aïe ») sonnent « raté », les autres « bien joué ».
    audio.minigame(color === '#c07a10' || color === '#c8463c' ? 'bad' : 'good');
  }

  /** Une tache ronde (poussière, gouttes, bulles). */
  dot(x, y, color, r = 4, opts = {}) {
    this.add({ x, y, color, r, vx: opts.vx ?? 0, vy: opts.vy ?? 0, grav: opts.grav ?? 0, life: opts.life ?? 0.6, bubble: opts.bubble });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(g) {
    for (const p of this.list) {
      const k = p.age / p.life;
      const alpha = p.fade ? Math.min(1, (1 - k) * 2.2) : 1;
      g.save();
      g.globalAlpha = alpha;
      if (p.emoji) {
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        const pop = Math.min(1, p.age * 8);
        g.font = `${p.size * (0.6 + 0.4 * pop)}px ${EMOJI_FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000'; // opaque : un emoji prend l'alpha du fillStyle courant (voir draw.js, emoji)
        g.fillText(p.emoji, 0, 0);
      } else if (p.text) {
        g.font = `900 ${p.size}px ${TEXT_FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = 6;
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.strokeText(p.text, p.x, p.y);
        g.fillStyle = p.color;
        g.fillText(p.text, p.x, p.y);
      } else {
        g.beginPath();
        g.arc(p.x, p.y, p.r * (p.bubble ? 1 : 1 - k * 0.5), 0, Math.PI * 2);
        if (p.bubble) {
          g.strokeStyle = 'rgba(255,255,255,0.9)';
          g.lineWidth = 1.5;
          g.fillStyle = 'rgba(220,240,255,0.45)';
          g.fill();
          g.stroke();
        } else {
          g.fillStyle = p.color;
          g.fill();
        }
      }
      g.restore();
    }
  }
}

/**
 * Lance le mini-jeu d'un soin. action : un soin de CARE, ou 'collect' (tonte / traite).
 * Renvoie une promesse : la qualité (0,4 à 1) si l'enfant a fini, null s'il a fermé.
 * opts : options passées au jeu (ctx.opts) ; un jeu peut y écrire son choix dans opts.out (concours de beauté).
 */
export function runMinigame(ui, a, action, opts = {}) {
  if (action === 'collect') action = SPECIES[a.species].product?.action;
  // Brosser un cheval, c'est le pansage complet : étrille, brosse, cure-pied, peigne.
  const make = a.species === 'horse' && action === 'brush' ? pansageGame : a.species === 'horse' && action === 'feed' ? rationGame : GAMES[action];
  if (!make) return Promise.resolve(1);
  const sp = SPECIES[a.species];
  // 🃏 (une carte pas encore trouvée de ce soin, d'abord : src/sim/horseFacts.js)
  const factId = a.species === 'horse' ? drawFact(ui.game?.profile, action) : null;
  return openMinigame(ui, {
    make,
    // (le même soin en 3D, s'il existe : le vrai animal dans son décor ; sinon, ou si la 3D échoue, le jeu dessiné)
    make3d: care3dWanted(a, action),
    action,
    a,
    icon: ICONS[action] ?? '⭐',
    title: titleFor(a, action),
    subtitle: `${sp.emoji} ${a.name}`,
    seed: a.look?.seed ?? 1,
    endEmoji: sp.emoji,
    endText: (stars) => t(`mg_end${stars}`, { name: a.name }),
    factId,
    fact: factId ? t(`fact_${factId}`) : null,
    // L'animal n'est plus là (il est parti, ou mort de vieillesse) : on ferme sans rien appliquer.
    // (a.guest : l'animal d'un client du salon de toilettage, qui n'est pas au joueur : il reste là.)
    stillThere: (game) => !game?.profile || !!a.guest || game.profile.animals.some((x) => x.id === a.id),
    opts,
    wellDone: opts.wellDone ?? null, // ⭐ (seulement UI.careWithGame : src/sim/wellDone.js)
  });
}

/**
 * Lance le mini-jeu d'une corvée (curer un box, balayer, ranger…) : même cadre, sans animal.
 * kind : une corvée de CHORE_GAMES ; target : le n° du box pour 'muck' et 'straw'.
 * o.a : l'animal qui habite là (pour le décor seulement) ; o.subtitle : « Box de Pomme ».
 * o.wellDone : la prime du travail bien fait (Game.wellDoneFor ; seulement Interiors.chore la donne).
 * o.endText(stars) : le mot de la carte de fin, à la place de celui des corvées (🐔 ramasser les œufs).
 * Les corvées sans mini-jeu renvoient tout de suite 1, comme avant.
 */
export function runChoreGame(ui, kind, target = null, o = {}) {
  const make = CHORE_GAMES[kind];
  if (!make) return Promise.resolve(1);
  const icon = CHORE_ICONS[kind] ?? '🧹';
  return openMinigame(ui, {
    make,
    make3d: chore3dWanted(kind), // (le box, l'allée en 3D, sans animal : src/ui/minigames/chores3d.js)
    action: kind,
    a: o.a ?? null,
    chore: { kind, target },
    icon,
    title: t(`mg_chore_${kind}`),
    subtitle: o.subtitle ?? null,
    seed: 17 + (target ?? 0),
    endEmoji: icon,
    endText: o.endText ?? ((stars) => t(`mg_chore_end${stars}`)), // (🐔 les œufs ont leurs mots de fin)
    stillThere: (game) => !game || !!game.profile,
    wellDone: o.wellDone ?? null,
  });
}

/**
 * Une scène en 3D qui n'est pas un soin (🍼 la rencontre, la naissance : src/ui/babies*.js) dans le même cadre. o : comme
 * openMinigame, plus openScene(stage, canvas) → la scène (ou null : make, le jeu dessiné), play3d(ctx) → son jeu, et
 * endCard({ close, msg }) → sa carte de fin (ou null : fermer tout de suite).
 */
export const openSceneGame = (ui, o) => openMinigame(ui, { make3d: true, ...o });

/**
 * Cadre commun : fenêtre, consigne, barre de progression, canvas agrandi, entrées, boucle,
 * carte de fin et fermeture. o : { make, action, a, chore, icon, title, subtitle, seed,
 * endEmoji, endText(stars), stillThere(game), wellDone (⭐ : la carte de fin y écrit ses étoiles) }.
 */
function openMinigame(ui, o) {
  const { make, action, a } = o;
  if (ui.minigameOpen) return Promise.resolve(null);
  ui.minigameOpen = true;

  const game = ui.game;
  // 🪞 L'animal de la ferme attend à sa place, tourné du même côté, pendant le soin (src/game/careLook.js).
  const hold = a ? holdEntity(game?.entities?.get?.(a.id) ?? null) : null;
  const prevInput = game?.input?.enabled ?? true;
  const opened = new Promise((resolve) => {
    if (game?.input) game.input.enabled = false;
    // Le bouton du panneau garde le focus : on l'enlève pour qu'Espace / Entrée ne le reclique pas
    // (il le retrouve à la fin de la partie, voir close).
    const prevFocus = document.activeElement;
    // (le panneau peut se redessiner pendant la partie : on retrouvera le bouton à son texte)
    const prevLike = prevFocus && prevFocus !== document.body
      ? { text: prevFocus.textContent, label: prevFocus.querySelector?.('b')?.textContent ?? null } : null;
    document.activeElement?.blur?.();

    const closeBtn = h('button', { class: 'mg-close', 'aria-label': t('mg_close'), title: t('mg_close') }, '✕');
    const hintEl = h('p', { class: 'mg-hint' });
    const fillEl = h('div', { class: 'mg-progress-fill' });
    // Bande verte « juste ce qu'il faut » sur la jauge, avec son petit repère ✓ (cachée tant
    // que le jeu n'appelle pas ctx.zone).
    const zoneEl = h('div', { class: 'mg-progress-zone', hidden: true, 'aria-hidden': 'true' }, h('span', { class: 'mg-progress-zone-mark' }, '✓'));
    // L'outil du jeu (🧽, 🧼…) avance sur la jauge, au bout du remplissage : la seule jauge à regarder.
    const toolEl = h('span', { class: 'mg-progress-tool', 'aria-hidden': 'true' }, o.icon ?? '⭐');
    const progressEl = h('div', { class: 'mg-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, fillEl, zoneEl, toolEl, h('span', { class: 'mg-progress-goal' }, '🏁'));
    const canvas = h('canvas', { class: 'mg-canvas' });
    const endEl = h('div', { class: 'mg-end', hidden: true });
    const stage = h('div', { class: 'mg-stage' }, canvas, endEl);
    const controls = h('div', { class: 'mg-controls' });
    const box = h('div', { class: 'mg-box' },
      h('header', { class: 'mg-head' },
        h('div', { class: 'mg-title' }, h('span', { class: 'mg-icon' }, o.icon), h('span', {}, o.title), o.subtitle ? h('small', {}, o.subtitle) : null),
        closeBtn),
      hintEl, progressEl, stage, controls);
    const overlay = h('div', { class: 'mg-overlay', role: 'dialog', 'aria-modal': 'true' }, box);
    ui.root.append(overlay);
    // Tout ce qui flotte au-dessus du jeu (bulle et anneau du tutoriel, z-index 55 et 60) se cache
    // tant que le mini-jeu est ouvert : voir style.css, body.mg-open.
    document.body?.classList?.add('mg-open');

    const g2 = canvas.getContext('2d');
    // Scène de soin en 3D (src/game/care/stage.js) : le vrai animal dans son décor, sous la toile 2D qui garde les
    // effets et ce qui flotte par-dessus. Impossible (WebGL, modèle pas chargé, réglage) : le jeu dessiné.
    let scene3d = null;
    const want3d = !!(o.make3d && (o.chore ? true : a && care3dPossible(a, { setting: care3dSetting() })));
    if (want3d) box.classList.add('care3d');
    const view = { x0: 0, y0: 0, x1: MG_W, y1: MG_H, w: MG_W, h: MG_H, scale: 1, ox: 0, oy: 0 };
    let dpr = 1;
    const layout = { w: 0, h: 0 }; // taille de mise en page du canvas, en pixels CSS
    // Hauteur de consigne déjà atteinte pendant la partie (voir ctx.hint), oubliée si l'écran change de largeur.
    let hintMin = 0;
    let lastVW = window.innerWidth;
    const resize = () => {
      if (window.innerWidth !== lastVW) {
        lastVW = window.innerWidth;
        hintMin = 0;
        hintEl.style.minHeight = '';
      }
      // Taille de MISE EN PAGE (style calculé, sans les transformations), pas getBoundingClientRect() :
      // la première mesure tombe pendant l'animation d'ouverture « pop » de .mg-box (scale 0,9), et le
      // ResizeObserver ne la voit pas finir (un transform ne change pas la mise en page). L'échelle
      // restait alors 10 % trop petite toute la partie : canvas flou, et doigt lu 11 % trop loin.
      const cs = getComputedStyle(canvas);
      layout.w = parseFloat(cs.width) || canvas.clientWidth;
      layout.h = parseFloat(cs.height) || canvas.clientHeight;
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(layout.w * dpr));
      canvas.height = Math.max(1, Math.round(layout.h * dpr));
      Object.assign(view, fitView(layout.w, layout.h, MG_W, MG_H));
      scene3d?.resize(layout.w, layout.h, view); // (la scène 3D, sous la toile 2D, a la même taille)
      fitEnd(); // écran tourné, fenêtre redimensionnée : la carte de fin tient-elle encore ?
    };
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();
    // Par prudence, on remesure aussi à la fin de l'animation d'ouverture.
    box.addEventListener('animationend', (e) => { if (e.target === box) resize(); });

    let progress = 0;
    let progressAt = -Infinity; // dernière mise à jour de la jauge (performance.now)
    let ended = false;
    let closed = false;
    let quality = null;
    let zoneRange = null; // { lo, hi } de la bande verte affichée, ou null
    let endVerdict = null; // 'just' | 'low' | 'high' : verdict de la fin (finishJust), pour les étoiles
    const stopBtns = []; // les boutons « ✅ C'est bon » (stopButton) : grisés tant que la jauge n'est pas dans la zone
    let goodAt = -Infinity;
    /** Le petit son « bien joué », une seule fois même si la consigne et le bouton le demandent ensemble. */
    const goodSound = () => {
      const now = performance.now();
      if (now - goodAt < GOOD_SOUND_GAP_MS) return;
      goodAt = now;
      audio.minigame('good');
    };
    /** Rejoue une animation CSS (la classe est retirée puis remise). */
    const replay = (el, cls) => {
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    };
    /**
     * Le bouton « C'est bon » attend (grisé) tant que la jauge n'est pas arrivée dans la zone verte ; en y entrant, il
     * rebondit (0,9 → 1,08 → 1), l'outil de la jauge fait un petit bond et on entend « bien joué ».
     */
    const gateStops = () => {
      const waits = stopWaits(progress, zoneRange);
      for (const b of stopBtns) {
        if (b.mgLocked === waits) continue;
        if (waits && b.mgOpened) continue; // (une fois ouvert, il le reste : pas de clignotement si la jauge redescend)
        const opened = b.mgLocked === true && !waits;
        b.mgLocked = waits;
        if (!waits) b.mgOpened = true;
        b.classList.toggle('waiting', waits);
        b.setAttribute('aria-disabled', waits ? 'true' : 'false');
        if (opened && zoneRange && !ended) {
          replay(b, 'ready');
          replay(toolEl, 'hit');
          goodSound();
        }
      }
    };

    // Pour une corvée, a / sp / col sont null (ou l'animal qui habite là, pour le décor).
    const ctx = {
      a,
      sp: a ? SPECIES[a.species] : null,
      action,
      chore: o.chore ?? null,
      opts: o.opts ?? {}, // options du jeu ; un jeu y écrit son choix dans opts.out (concours de beauté)
      W: MG_W,
      H: MG_H,
      view,
      col: a ? coatColors(a) : null,
      reducedMotion: reducedMotion(), // (moins d'animations : pas de secousse ni de gerbe qui s'envole, des fondus)
      fx: new Fx({ calm: reducedMotion() }),
      rng: makeRng((o.seed ?? 1) + Date.now()),
      time: 0,
      done: false,
      pointer: { x: MG_W / 2, y: MG_H / 2, down: false, over: false, type: 'mouse' },
      t,
      name: a?.name ?? '',
      day: ui.game?.day, // (le jour et l'heure du jeu : la ration du soir d'un jour sans travail, ration.js)
      hour: ui.game?.hour,
      season: ui.game?.season, // (la saison du lieu : 🍉 la pastèque du cheval, l'été, food.js treatGame)
      /** Consigne en une ligne. kind : '' | 'good' | 'warn'. (Typographie française : nbsp.) */
      hint(text, kind = '') {
        text = nbsp(text);
        if (hintEl.textContent !== text) {
          hintEl.textContent = text;
          // La consigne ne rétrécit pas pendant la partie : après une longue consigne de départ
          // (3 lignes en 360 px), une plus courte faisait remonter la scène sous le doigt.
          // Hauteur de mise en page arrondie AU-DESSUS (offsetHeight arrondit au plus près : 72,4 px
          // donnait 72, et la consigne « C'est fait ! » faisait encore bouger la scène de 0,2 px).
          const hh = Math.ceil(parseFloat(getComputedStyle(hintEl).height) || hintEl.offsetHeight);
          if (hh > hintMin) {
            hintMin = hh;
            hintEl.style.minHeight = `${hh}px`;
          }
          hintEl.classList.remove('flash');
          void hintEl.offsetWidth;
          hintEl.classList.add('flash');
          if (kind === 'good') goodSound();
          else if (kind === 'warn') audio.minigame('bad');
        }
        hintEl.dataset.kind = kind;
      },
      /**
       * Remplit la jauge du haut (0 à 1). Jauge « en direct » (mise à jour à chaque image : ciseaux des griffes,
       * nœud, versement…) : elle suit sans retard, sans la transition CSS de 0,25 s qui la faisait traîner
       * derrière les ciseaux (« dans le vert » à l'écran, « un peu trop court » en vrai). Une jauge qui
       * avance par à-coups (un nœud défait, une tache lavée) glisse toujours en douceur. opts.live force l'un
       * ou l'autre.
       */
      progress(v, opts = {}) {
        const now = performance.now();
        const live = opts.live ?? now - progressAt < 150;
        progressAt = now;
        if (fillEl.classList.contains('live') !== live) {
          fillEl.classList.toggle('live', live);
          toolEl.classList.toggle('live', live);
        }
        progress = clamp(v);
        const pct = `${Math.round(progress * 1000) / 10}%`;
        fillEl.style.width = pct;
        toolEl.style.left = pct;
        progressEl.setAttribute('aria-valuenow', Math.round(progress * 100));
        gateStops();
      },
      /** Ajoute un gros bouton sous le jeu. hold : appelle onDown / onUp (on garde appuyé). */
      button(text, opts = {}) {
        const b = h('button', { class: `mg-btn ${opts.cls ?? ''}`, type: 'button' }, nbsp(text));
        if (opts.hold) {
          const up = () => { if (b.classList.contains('held')) { b.classList.remove('held'); opts.onUp?.(); } };
          const down = () => {
            if (ended || b.classList.contains('held')) return;
            b.classList.add('held');
            opts.onDown?.();
          };
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (ended) return;
            b.setPointerCapture?.(e.pointerId);
            down();
          });
          b.addEventListener('pointerup', up);
          b.addEventListener('pointercancel', up);
          b.addEventListener('lostpointercapture', up);
          // Au clavier (bouton choisi avec Tab) : Entrée / Espace enfoncée = doigt posé (voir onKey).
          b.mgKey = (pressed) => (pressed ? down() : up());
        } else {
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (!ended) opts.onTap?.();
          });
          b.mgKey = (pressed) => { if (pressed && !ended) opts.onTap?.(); };
        }
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        controls.append(b);
        return b;
      },
      /** Un morceau d'écran sous le jeu, à la place des boutons (le prénom d'un nouveau-né : babiesName.js). */
      panel(el) {
        controls.replaceChildren(el);
      },
      clearButtons() {
        controls.replaceChildren();
        stopBtns.length = 0;
      },
      /**
       * Fin du mini-jeu : qualité 0 à 1 (au moins 0,4 car l'enfant a réussi). why : le verdict
       * « juste ce qu'il faut » s'il y en a un ('just' | 'low' | 'high', donné par finishJust) :
       * trois étoiles seulement si c'est « juste » (et, sans verdict, si la note vaut 1).
       */
      finish(q, msg, why = null) {
        if (ended) return;
        ended = true;
        ctx.done = true;
        quality = Math.round(clamp(q, 0.4, 1) * 100) / 100;
        endVerdict = why;
        // Avec une bande verte, la jauge reste là où l'enfant s'est arrêté (pleine, elle disait
        // « trop » sous « Un peu trop peu… ») ; sans zone, elle se remplit jusqu'au 🏁.
        if (!zoneRange) ctx.progress(1);
        audio.minigame('done');
        ctx.hint(`🎉 ${t('mg_done')}`, 'good');
        controls.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        // (scène 3D : un peu plus longtemps, le temps de le voir manger, boire, se régaler)
        setTimeout(() => showEnd(msg), scene3d ? 1900 : 900);
      },
      /**
       * Montre la zone « juste ce qu'il faut » sur la jauge : bande verte entre lo et hi
       * (fractions 0–1 de la jauge) avec un repère ✓. zone(null) la cache.
       * Renvoie la zone affichée ({ lo, hi }) ou null.
       */
      zone(lo, hi) {
        if (lo === null || lo === undefined || hi === null || hi === undefined || !Number.isFinite(lo) || !Number.isFinite(hi)) {
          zoneRange = null;
          zoneEl.hidden = true;
          gateStops();
          return null;
        }
        let l = clamp(lo);
        let r = clamp(hi);
        if (l > r) [l, r] = [r, l];
        zoneRange = { lo: l, hi: r };
        zoneEl.style.left = `${l * 100}%`;
        zoneEl.style.width = `${Math.max(1.5, (r - l) * 100)}%`;
        zoneEl.hidden = false;
        gateStops();
        return zoneRange;
      },
      /**
       * Fin « juste ce qu'il faut » : la qualité suit justRight(value, lo, hi) et le message
       * dit pourquoi (« Juste ce qu'il fallait ! », « Un peu trop peu… », « Un peu trop ! »).
       * o : { who (prénom, ou animal : par défaut celui du jeu), floor, slack,
       *       msgs: { just, low, high } (textes déjà traduits, pour remplacer les messages
       *       standard) }. Sans prénom (corvée), les messages mg_chore_* sont utilisés.
       * La note et le verdict sont toujours d'accord (justOutcome) : à un cheveu de la zone, la
       * note arrondie fait 1 et c'est « juste » ; hors de la zone, moins de 1 et deux étoiles au plus.
       * Renvoie { q, verdict }.
       */
      finishJust(value, lo, hi, o = {}) {
        const { q, verdict: v } = justOutcome(value, lo, hi, { floor: o.floor, slack: o.slack });
        const name = typeof o.who === 'string' ? o.who : o.who?.name ?? ctx.name;
        const key = v === 'just' ? 'justRight' : v === 'low' ? 'tooLittle' : 'tooMuch';
        const msg = o.msgs?.[v] ?? (name ? t(`mg_${key}`, { name }) : t(`mg_chore_${key}`));
        ctx.finish(q, msg, v);
        return { q, verdict: v };
      },
      /**
       * Gros bouton « ✅ C'est bon ! » pour s'arrêter là : raccourci vers button(). Grisé tant que la jauge n'est pas
       * dans la zone verte (ctx.zone) : le toucher trop tôt ne finit pas le jeu, le bouton dit juste « pas encore ».
       */
      stopButton(onStop, label = t('mg_stopHere')) {
        const text = label.includes('✅') ? label : `✅ ${label}`;
        const b = ctx.button(text, {
          cls: 'stop primary',
          onTap: () => {
            if (b.mgLocked) replay(b, 'nope');
            else onStop?.();
          },
        });
        stopBtns.push(b);
        gateStops();
        return b;
      },
      /** Le bouton « C'est bon » attend-il encore la zone verte ? (pour les jeux qui s'arrêtent aussi au clavier) */
      stopWaits: () => stopWaits(progress, zoneRange),
    };

    ctx.scene = null; // (jeux 3D : la scène ; null pour les jeux dessinés)
    let play = null;
    /** Une seule jauge à regarder : celle de la scène, quand elle en a une (sinon la barre du haut). */
    const pickGauge = () => progressEl.classList.toggle('in-scene', !!play?.hasOwnGauge);
    /** Le jeu dessiné (pas de 3D, ou repli). */
    const start2d = () => {
      box.classList.remove('care3d');
      play = make(ctx);
      pickGauge();
      resize();
    };
    /** Le code des soins 3D est là : la scène, puis le jeu 3D de ce soin. */
    const start3d = (mod) => {
      scene3d = o.openScene ? o.openScene(stage, canvas) : o.chore ? mod.openChoreScene(ui, o.chore, stage, canvas) : mod.openCareScene(ui, a, stage, canvas, action);
      if (!scene3d) return start2d();
      ctx.scene = scene3d;
      try {
        play = (o.play3d ?? (o.chore ? mod.chore3dGameFor(o.chore.kind) : mod.care3dGameFor(a, action)))(ctx);
      } catch (e) {
        // Le jeu 3D n'a pas pu démarrer : le jeu dessiné, sur une scène propre.
        console.warn('[care3d] jeu 3D impossible, jeu dessiné', e?.message ?? e);
        closeScene3d();
        ctx.clearButtons();
        ctx.zone(null);
        ctx.progress(0);
        return start2d();
      }
      pickGauge();
      resize();
      // Shaders préparés sans bloquer ; la scène apparaît en fondu quand elle est prête (le jeu attend jusque-là).
      const sc = scene3d;
      sc.warm().then(() => {
        if (scene3d === sc) sc.canvas.classList.add('ready');
      }, (e) => {
        if (scene3d === sc) fallback2d(`préparation impossible : ${e?.message ?? e}`);
      });
    };
    if (want3d) start3d(care3d);
    else play = make(ctx);
    // État lisible par les tests automatiques (peek).
    ui.minigame = { action, chore: o.chore ?? null, ctx, get scene3d() { return scene3d; }, peek: () => play?.peek?.(), get zone() { return zoneRange; } };

    /**
     * La scène 3D ne peut plus continuer (contexte WebGL qui ne revient pas, erreur) : on la ferme et on rejoue le
     * soin avec le jeu dessiné, depuis le début (consigne, boutons, jauge remis à zéro). Partie déjà finie : la carte
     * de fin reste, seule la scène se ferme.
     */
    function fallback2d(why) {
      if (!scene3d || closed) return;
      console.warn('[care3d] retour au jeu dessiné :', why);
      const old = play;
      try {
        old?.destroy?.();
      } catch {
        /* le jeu 3D se libère comme il peut */
      }
      closeScene3d();
      if (ended) {
        play = { peek: () => old?.peek?.() };
        return;
      }
      ctx.fx.list.length = 0;
      ctx.clearButtons();
      ctx.zone(null);
      ctx.progress(0);
      ctx.time = 0;
      play = make(ctx);
      pickGauge();
      resize();
    }

    /** Ferme la scène 3D (fin du jeu, ou repli sur le jeu dessiné) et rend la main au rendu du jeu. */
    function closeScene3d() {
      if (!scene3d) return;
      const sc = scene3d;
      scene3d = null;
      ctx.scene = null;
      box.classList.remove('care3d');
      try {
        sc.dispose();
      } finally {
        sc.release?.();
      }
    }

    /**
     * Carte de fin trop haute pour la scène (360 px de large, message de 3 lignes, long prénom) :
     * version compacte (.mg-end.tight ; encore trop haute : .tighter, sans la tête de l'animal), plutôt qu'une
     * carte coupée en bas qui défile.
     */
    function fitEnd() {
      if (endEl.hidden) return;
      const card = endEl.firstElementChild;
      if (!card) return;
      endEl.classList.remove('tight', 'tighter');
      // (la place se remesure : la version compacte a moins de marge autour de la carte)
      const tooTall = () => {
        const cs = getComputedStyle(endEl);
        const room = endEl.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
        // offsetHeight : taille de mise en page, sans l'animation d'apparition (scale) de la carte.
        return card.offsetHeight > room + 0.5;
      };
      if (tooTall()) {
        endEl.classList.add('tight');
        // Encore trop haute (360 × 640, le plus long « Le savais-tu ? » et sa carte 🃏) : la tête de l'animal
        // s'efface, pas la note ni le message.
        if (tooTall()) endEl.classList.add('tighter');
      }
      // Scène 3D : elle se recadre au-dessus de la carte (on le voit manger, boire, croquer sa friandise).
      if (scene3d) scene3d.setFocus(0, card.offsetTop - 6);
    }

    /** 🃏 Une nouvelle carte se retourne (icône, fait, « ✨ Nouvelle carte ! 9/27 ») ; déjà trouvée : la ligne 💡. */
    function factCard(card) {
      if (!card?.isNew) return h('p', { class: 'mg-fact' }, nbsp(`💡 ${t('factTitle')} ${o.fact}`));
      const badge = card.all ? t('card_all') : `${t('card_new', { n: card.n, total: card.total })}${card.coins ? ` +${card.coins} 🪙` : ''}`;
      return h('div', { class: 'mg-fact mg-card new' },
        h('span', { class: 'mg-card-icon' }, factIcon(o.factId)),
        h('span', { class: 'mg-card-text' }, nbsp(o.fact)),
        h('b', { class: 'mg-card-badge' }, nbsp(badge)));
    }

    function showEnd(msg) {
      if (closed) return;
      if (o.endCard) return showOwnEnd(o.endCard({ close: () => close(quality), msg, scene: scene3d }));
      const stars = starsFor(quality, endVerdict); // ★★★ = « juste ce qu'il fallait », et rien d'autre
      const cont = h('button', { class: 'primary mg-continue' }, `${t('mg_continue')} ➜`);
      cont.addEventListener('click', () => close(quality));
      // 🃏 La carte est gagnée ici seulement (fermé avec ✕ : rien, et la même carte revient la fois suivante).
      const card = o.factId ? ui.game?.collectFact?.(o.factId) : null;
      // ⭐ La prime du travail bien fait (src/sim/wellDone.js) : les étoiles de CETTE carte (jamais recalculées), notées
      // pour Game.wellDone, qui paie après le soin réussi ; la pastille « +5 🪙 » est dans la ligne des étoiles (la carte
      // ne grandit pas), et rien si elle vaut 0 (★, plafond du jour, déjà eue, bac à sable).
      const wd = o.wellDone ?? null;
      if (wd) wd.stars = stars;
      const prime = wd ? wd.preview?.(stars)?.coins ?? 0 : 0;
      endEl.replaceChildren(h('div', { class: 'mg-end-card' },
        h('div', { class: 'mg-end-emoji' }, o.endEmoji),
        h('h2', {}, nbsp(t(stars === 3 ? 'mg_bravo' : stars === 2 ? 'mg_wellDone' : 'mg_done'))),
        h('div', { class: prime > 0 ? 'mg-stars has-prime' : 'mg-stars', 'aria-label': prime > 0 ? `${stars}/3 · +${prime} 🪙` : `${stars}/3` },
          [1, 2, 3].map((i) => h('span', { class: i <= stars ? 'on' : 'off', style: { animationDelay: `${0.15 + i * 0.18}s` } }, '★')),
          prime > 0 ? h('b', { class: 'mg-prime', 'aria-hidden': 'true' }, `+${prime} 🪙`) : null),
        h('p', {}, nbsp(msg ?? o.endText(stars))),
        o.fact ? factCard(card) : null,
        cont));
      endEl.hidden = false;
      // Le ✕ disparaît (fermer ici perdrait le soin) mais garde sa place (style.css,
      // .mg-close[hidden]) : l'en-tête ne rapetisse plus et la fenêtre ne saute plus.
      closeBtn.hidden = true;
      fitEnd();
      setTimeout(() => cont.focus({ preventScroll: true }), 50);
    }

    /** La carte de fin d'une scène (openSceneGame) ; sans carte, on ferme. */
    function showOwnEnd(card) {
      if (!card) return close(quality);
      endEl.replaceChildren(card);
      endEl.hidden = false;
      closeBtn.hidden = true;
      fitEnd();
    }

    // ---------------------------------------------------------- entrées
    // Écran → jeu : ce qu'on voit (getBoundingClientRect, qui suit l'animation d'ouverture) ramené
    // à la mise en page, puis à la vue. Le point touché tombe exactement sous le doigt.
    const toLocal = (e) => {
      const p = toLocalPoint(e.clientX, e.clientY, canvas.getBoundingClientRect(), layout.w, layout.h, view);
      return { x: p.x, y: p.y, id: e.pointerId, type: e.pointerType };
    };
    let activeId = null;
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ended) return;
      // La mise en page a changé et le ResizeObserver n'est pas encore passé : on remesure.
      if (Math.abs(canvas.clientWidth - layout.w) > 1 || Math.abs(canvas.clientHeight - layout.h) > 1) resize();
      const p = toLocal(e);
      // Un deuxième doigt pendant que le premier est posé : les jeux n'en suivent qu'un, donc le
      // premier est lâché là où il était, et le nouveau prend la main. Avant, le « up » du premier
      // n'arrivait jamais au jeu (objet tenu pour toujours au nettoyage, pouce posé qui bloquait).
      if (activeId !== null && activeId !== e.pointerId) {
        const old = activeId;
        activeId = null;
        try { canvas.releasePointerCapture?.(old); } catch { /* déjà relâché */ }
        play?.up?.({ x: ctx.pointer.x, y: ctx.pointer.y, id: old, type: ctx.pointer.type });
      }
      ctx.pointer = { ...ctx.pointer, ...p, down: true, over: true };
      if (activeId === null) {
        activeId = e.pointerId;
        try { canvas.setPointerCapture?.(e.pointerId); } catch { /* doigt déjà levé */ }
      }
      play?.down?.(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (ended) return;
      const p = toLocal(e);
      if (activeId !== null && e.pointerId !== activeId) return;
      ctx.pointer = { ...ctx.pointer, ...p, over: true };
      play?.move?.(p, ctx.pointer.down);
    });
    const up = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      const p = toLocal(e);
      ctx.pointer = { ...ctx.pointer, ...p, down: false, over: e.pointerType === 'mouse' };
      if (!ended) play?.up?.(p);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && activeId === null) ctx.pointer.over = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Clavier (facultatif) : Espace / Entrée, flèches. Les touches ne vont pas au jeu 3D.
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;
      e.stopPropagation();
      if (e.target?.matches?.('.mg-overlay input')) return; // (on écrit un prénom : les touches sont à lui)
      const down = e.type === 'keydown';
      // Un bouton du cadre choisi avec Tab : Entrée / Espace l'active, au lieu d'aller au jeu (au
      // ferrage, Entrée tapait au marteau et « ✅ C'est bon ! » restait inatteignable au clavier).
      const focused = e.target?.closest?.('.mg-overlay button');
      if (focused && ['Space', 'Enter', 'NumpadEnter'].includes(e.code)) {
        if (focused.mgKey) {
          e.preventDefault();
          if (!focused.disabled && (!down || !e.repeat)) focused.mgKey(down);
        }
        return; // ✕, « Continuer » : le clic natif du bouton
      }
      if (['Space', 'Enter', 'NumpadEnter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (down && e.code === 'Escape') return close(ended ? quality : null);
      if (ended) {
        if (down && !e.repeat && ['Space', 'Enter', 'NumpadEnter'].includes(e.code) && !endEl.hidden) close(quality);
        return;
      }
      if (!down || !e.repeat) play?.key?.(e.code, down);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    closeBtn.addEventListener('click', () => close(null));

    // ---------------------------------------------------------- boucle
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      if (closed) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ctx.time += dt;
      // L'animal n'est plus là, ou la partie est finie : on ferme sans rien appliquer.
      if (!o.stillThere(game)) return close(null);
      // (scène 3D pas encore prête, ou son contexte WebGL perdu : le jeu attend, le temps ne compte pas ; contexte
      // toujours perdu après 4 s de jeu : le jeu dessiné)
      if (scene3d?.lost) {
        scene3d.lostFor += dt;
        if (scene3d.lostFor > 4) fallback2d('contexte WebGL perdu');
      }
      // (préparation qui n'en finit pas, 25 s de jeu : le jeu dessiné)
      if (scene3d && !scene3d.ready && !scene3d.lost && (scene3d.waitedFor = (scene3d.waitedFor ?? 0) + dt) > 25) fallback2d('préparation trop longue');
      const waiting = !play || (scene3d && (!scene3d.ready || scene3d.lost));
      // Une erreur de la scène 3D ou du jeu 3D pendant la partie : le jeu dessiné, plutôt qu'une partie figée.
      const step = () => {
        if (waiting) ctx.time -= dt;
        else {
          play.update?.(dt);
          ctx.fx.update(dt);
        }
        if (scene3d && !waiting) {
          scene3d.update(dt);
          scene3d.render();
        }
        g2.setTransform(1, 0, 0, 1, 0, 0);
        g2.clearRect(0, 0, canvas.width, canvas.height);
        g2.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
        g2.save();
        try {
          if (waiting) drawWaiting(g2, view, ctx.time + now / 1000, o.endEmoji);
          else play.draw?.(g2);
        } finally {
          g2.restore();
        }
        ctx.fx.draw(g2);
      };
      if (!scene3d) step();
      else {
        try {
          step();
        } catch (e) {
          fallback2d(`erreur : ${e?.message ?? e}`);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    function close(result) {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      play?.destroy?.();
      closeScene3d();
      overlay.remove();
      document.body?.classList?.remove('mg-open');
      ui.minigameOpen = false;
      ui.minigame = null;
      if (game?.input) game.input.enabled = prevInput;
      hold?.release();
      resolve(result);
      // Les fenêtres arrivées pendant la partie (« ⭐ niveau supérieur »…) attendaient la fin :
      // juste après (le temps que le soin s'applique), une par une (UI.flushModals).
      setTimeout(() => {
        // Au clavier, le focus revient au bouton qui a lancé la partie (ou à son remplaçant, si le panneau a
        // été redessiné entre-temps ; sinon au premier bouton du panneau) au lieu de tomber sur la page.
        const a = document.activeElement;
        if (!ui.modalOpen && (!a || a === document.body)) {
          if (prevFocus?.isConnected && prevFocus !== document.body && prevFocus.getClientRects().length) prevFocus.focus({ preventScroll: true });
          else if (ui.panel) ui.focusPanel?.(prevLike);
        }
        ui.flushModals?.();
      }, 0);
    }
  });
  // Le jeu n'a pas pu s'ouvrir (erreur) : l'animal n'est pas figé pour la partie, la ferme reprend la main.
  return opened.catch((err) => {
    ui.root.querySelector?.('.mg-overlay')?.remove();
    document.body?.classList?.remove('mg-open');
    ui.minigameOpen = false;
    ui.minigame = null;
    if (game?.input) game.input.enabled = prevInput;
    throw err;
  }).finally(() => hold?.release());
}
