// La scène de l'examen vétérinaire, en 3D : le vrai animal dans le cabinet du vétérinaire (src/game/care/vetScene.js),
// avec par-dessus, en 2D, ce qui aide l'enfant : les zones où poser l'outil (ronds qui clignotent, emoji, ✅ / ⚠️),
// le cœur qui bat et le chrono pendant le comptage, l'anneau qui se remplit quand on palpe, les petits mots (« Aïe ! »,
// « bip bip ! »), et les boutons du geste en cours (« C'est rose ! », « Il marche bien / Il boite »).
// Sans WebGL (très rare) : de grands boutons, un par zone, pour que l'examen reste faisable.
//
// Même forme que l'ancienne scène dessinée : new VetStage(a, cs, o) → { el, setTool, pause, destroy }.
// o : { measure(id, input), hint(text, kind), doneOf(measure), demo: [zones] (leçon), game }.

import { h, reducedMotion } from './dom.js';
import { t } from '../i18n.js';
import { audio } from '../game/audio.js';
import { fitView } from './minigames/frame.js';
import { VetScene } from '../game/care/vetScene.js';
import { drawOverlay } from './vetOverlay.js';
import { fallbackButtons } from './vetFallback.js';

export const SW = 400;
export const SH = 300;
const MAX_DT = 0.25;
const MAX_DPR = 2.5;

// ---------------------------------------------------------------- petits sons (facultatifs)

function sfx(kind, species) {
  const c = audio.ready?.();
  if (!c) return;
  const d = audio.sfx;
  const t0 = c.currentTime;
  try {
    if (kind === 'ouch') audio.animal?.(species, 'sad');
    else if (kind === 'beat') {
      audio.tone(d, { f: 64, curve: [[0.08, 40]], dur: 0.1, gain: 0.32, t: t0, attack: 0.004 });
      audio.tone(d, { f: 56, curve: [[0.07, 38]], dur: 0.08, gain: 0.22, t: t0 + 0.14, attack: 0.004 });
    } else if (kind === 'beep') {
      audio.tone(d, { type: 'square', f: 2300, dur: 0.1, gain: 0.04, t: t0, filter: { type: 'lowpass', f: 3200 } });
      audio.tone(d, { type: 'square', f: 2300, dur: 0.1, gain: 0.04, t: t0 + 0.16, filter: { type: 'lowpass', f: 3200 } });
    } else if (kind === 'breath') {
      audio.burst(d, { t: t0, dur: 1.1, gain: 0.05, attack: 0.4, filter: { type: 'bandpass', f: 650, q: 0.6 } });
    } else if (kind === 'crackle') {
      for (let i = 0; i < 7; i++) audio.burst(d, { t: t0 + i * 0.09 + Math.random() * 0.04, dur: 0.03, gain: 0.08, filter: { type: 'highpass', f: 1800 }, decay: 'exp' });
    } else if (kind === 'wheeze') {
      audio.tone(d, { f: 880, curve: [[0.7, 1040]], dur: 0.75, gain: 0.025, t: t0, attack: 0.15, vibrato: { rate: 8, depth: 25 } });
    } else if (kind === 'gurgle') {
      for (let i = 0; i < 3; i++) audio.tone(d, { f: 150 + i * 40, curve: [[0.18, 90 + i * 30]], dur: 0.2, gain: 0.07, t: t0 + i * 0.22, filter: { type: 'lowpass', f: 500 } });
    } else if (kind === 'loudGut') {
      for (let i = 0; i < 5; i++) audio.tone(d, { type: 'triangle', f: 120 + i * 25, curve: [[0.2, 70]], dur: 0.24, gain: 0.1, t: t0 + i * 0.15, filter: { type: 'lowpass', f: 600 } });
    }
  } catch {
    /* un son raté ne casse rien */
  }
}

// ---------------------------------------------------------------- la scène

export class VetStage {
  constructor(a, cs, o = {}) {
    this.a = a;
    this.cs = cs;
    this.o = o;
    this.demo = o.demo ?? null;
    this.host = h('div', { class: 'vx-3d' });
    this.canvas = h('canvas', { class: 'vx-canvas' });
    this.overlay = h('div', { class: 'vx-stage-ui' });
    this.el = h('div', { class: 'vx-stage' }, this.host, this.canvas, this.overlay);
    this.g = this.canvas.getContext('2d');
    this.view = fitView(SW, SH, SW, SH);
    this.dpr = 1;
    this.scene = this.makeScene();
    if (!this.scene) {
      this.el.classList.add('flat');
      this.fallback = fallbackButtons(this);
      return;
    }
    this.host.append(this.scene.canvas);
    // Le monde du jeu, caché derrière la fenêtre, n'est plus dessiné le temps de l'examen (Game.frame).
    this.ui = o.game?.ui ?? null;
    if (this.ui) this.ui.vxCover = (this.ui.vxCover ?? 0) + 1;
    this.scene.warm().then(() => {
      if (!this.dead) this.scene.canvas.classList.add('ready');
    }, () => {});
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);
    this.resize();
    this.bindInput();
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  /** La scène 3D, ou null (WebGL absent, modèle impossible) : on passe aux grands boutons. */
  makeScene() {
    try {
      return new VetScene({
        a: this.a,
        cs: this.cs,
        demo: this.demo,
        game: this.o.game ?? null,
        hooks: {
          measure: (id, input) => this.o.measure?.(id, input) ?? null,
          hint: (text, kind) => this.o.hint?.(text, kind),
          sound: (kind) => sfx(kind, this.a.species),
          buttons: (list) => this.setButtons(list),
        },
      });
    } catch (e) {
      console.warn('[vet3d] scène 3D impossible, examen en boutons', e?.message ?? e);
      return null;
    }
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    window.removeEventListener('keydown', this.onKey, true);
    this.scene?.dispose();
    if (this.ui) this.ui.vxCover = Math.max(0, (this.ui.vxCover ?? 1) - 1);
    this.ui = null;
  }

  hint(text, kind = '') {
    this.o.hint?.(text, kind);
  }

  // ------------------------------------------------------------ cadre

  resize() {
    // (taille de mise en page : pendant l'animation d'ouverture de la fenêtre, getBoundingClientRect est plus petit)
    const w = this.el.clientWidth;
    const hh = this.el.clientHeight;
    if (!w || !hh) return;
    this.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(hh * this.dpr));
    this.view = fitView(w, hh, SW, SH);
    this.scene.resize(w, hh, this.view);
  }

  toLocal(e) {
    const r = this.canvas.getBoundingClientRect();
    const kx = this.canvas.clientWidth ? r.width / this.canvas.clientWidth : 1;
    const ky = this.canvas.clientHeight ? r.height / this.canvas.clientHeight : 1;
    return { x: ((e.clientX - r.left) / kx - this.view.ox) / this.view.scale, y: ((e.clientY - r.top) / ky - this.view.oy) / this.view.scale };
  }

  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      c.setPointerCapture?.(e.pointerId);
      this.scene.down(this.toLocal(e));
    });
    c.addEventListener('pointermove', (e) => this.scene.move(this.toLocal(e)));
    const up = (e) => this.scene.up(this.toLocal(e));
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    // Ordinateur : Espace = un battement pendant le comptage.
    this.onKey = (e) => {
      if (e.repeat || this.paused || !this.scene.key(e.code)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', this.onKey, true);
  }

  /** Les boutons du geste en cours, sous la scène (null : aucun). */
  setButtons(list) {
    if (!list?.length) {
      this.overlay.replaceChildren();
      return;
    }
    const btns = list.map((b) => h('button', {
      class: `vx-stage-btn ${b.cls ?? ''}`, type: 'button', 'aria-label': b.aria ?? b.label, onClick: () => b.onTap(),
    }, b.label));
    this.overlay.replaceChildren(btns.length > 1 ? h('div', { class: 'vx-stage-row' }, btns) : btns[0]);
  }

  // ------------------------------------------------------------ outils

  /** Choisit un outil de la trousse (null = aucun). */
  setTool(tool) {
    this.tool = tool;
    if (this.fallback) return this.fallback.setTool(tool);
    return this.scene.setTool(tool);
  }

  /** Met la scène en pause (diagnostic, traitement : elle est cachée). */
  pause(on) {
    if (on === this.paused) return;
    this.paused = on;
    if (!on && this.scene) {
      this.last = performance.now();
      this.resize();
    }
  }

  // ------------------------------------------------------------ boucle

  loop(now) {
    if (this.dead) return;
    const dt = Math.min(MAX_DT, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused && this.view.scale > 0) {
      this.scene.update(dt);
      this.scene.render();
      this.draw();
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  draw() {
    const g = this.g;
    if (!g) return;
    const v = this.view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.dpr * v.scale, 0, 0, this.dpr * v.scale, this.dpr * v.ox, this.dpr * v.oy);
    drawOverlay(g, this.scene, { view: v, demo: this.demo, doneOf: this.o.doneOf, still: reducedMotion(), label: (id) => t(`vx_zone_${id}`) });
  }
}
