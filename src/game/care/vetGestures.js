// Les gestes du vétérinaire dans l'examen en 3D (src/game/care/vetScene.js) : compter le cœur et écouter au
// stéthoscope, prendre la température, éclairer avec la lampe, regarder la gencive et sa recoloration, palper,
// peser, faire marcher. Chaque geste : start(sc, zone, p), et selon le geste update(sc, dt), down(sc, p), up(sc, p),
// stop(sc). sc : la scène de l'examen ; sc.g : l'état du geste en cours.

import * as THREE from 'three';
import { measureFor, slowmoFor, COUNT_SECONDS } from '../../sim/vetExam.js';
import { t } from '../../i18n.js';
import { gumBlanch } from './vetZones.js';
import { attachAt } from './vetProps.js';
import { WALK_GESTURES } from './vetWalk.js';
import { reducedMotion } from '../../ui/dom.js';

const LISTEN_TIME = 2.6;
const LISTEN_SOUND_EVERY = 1.1;
const THERMO_TIME = 2.4;
const THERMO_SLIDE = 0.45;
const LENS_TIME = 1.9;
const LENS_FADE = 0.35;
const PALP_HOLD = 0.6;
const PRESS_TIME = 0.6;
const PRESS_FADE_IN = 0.3;
const CLOSE_AFTER = 1.1;
const RETRY_AFTER = 1.6;
const POP_TIME = 0.35;
const LOOK_AT_TOOL = 0.45;
const GUM_OUT = 0.06;
const THERMO_SIDE = 0.4;
const THERMO_TURN = 0.5;

/** Le geste de chaque outil (et de la zone touchée). */
export function startGesture(sc, tool, zone, p) {
  if (tool === 'stetho') return zone === 'heart' ? start(sc, 'count', zone, p) : start(sc, 'listen', zone, p);
  const name = { thermo: 'thermo', light: 'lens', mouth: 'mouth', palpate: 'palp', scale: 'weigh', walk: 'walk' }[tool];
  return name ? start(sc, name, zone, p) : null;
}

function start(sc, name, zone, p) {
  sc.mode = name;
  sc.g = { zone, t0: sc.time };
  GESTURES[name].start(sc, zone, p);
}

/** Courbe douce (départ et arrivée lents) : jamais un mouvement linéaire. */
const easeInOut = (k) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
/** Apparition avec un petit dépassement (« pop »). */
export const popScale = (k) => {
  const c = Math.min(1, Math.max(0, k));
  const s = 1.70158;
  return 1 + (s + 1) * (c - 1) ** 3 + s * (c - 1) ** 2;
};

/** L'animal regarde l'outil (amt : à moitié, il tourne la tête à moitié). */
function lookAt(sc, p, amt = LOOK_AT_TOOL) {
  sc.sc.mood.look = p.clone();
  sc.sc.mood.lookAmt = amt;
}

/** Hors de l'image, en haut à gauche : d'où partent le tuyau du stéthoscope, la main. */
function offscreen(sc, from) {
  const cam = sc.sc.camera.position;
  return cam.clone().lerp(from, 0.55).add(new THREE.Vector3(-sc.bh * 0.9, sc.bh * 1.2, 0));
}

function placeStetho(sc, zone) {
  const s = sc.surface(zone);
  const st = sc.props.stetho;
  st.group.visible = true;
  st.place(s.point, s.normal, offscreen(sc, s.point));
  lookAt(sc, s.point, 0.25);
  return s.point;
}

// ---------------------------------------------------------------- 🩺 compter le cœur

const count = {
  start(sc) {
    sc.frameZone('heart', 1.5);
    placeStetho(sc, 'heart');
    const slow = sc.cs.slowmo ?? slowmoFor(sc.cs.heart); // ralenti selon le rythme : jamais plus de ~2 taps par seconde
    Object.assign(sc.g, { started: null, taps: 0, beatT0: sc.time, period: 60 / (sc.cs.heart / slow), lastBeat: -1, slow, ended: false });
    sc.hint(t(slow > 1 ? 'vx_h_countReadySlow' : 'vx_h_countReady'));
  },
  down(sc) {
    const g = sc.g;
    if (g.ended) return;
    if (g.started === null) {
      g.started = sc.time;
      sc.hint(t('vx_h_countGo'));
    }
    g.taps++;
    const at = sc.spot('heart');
    sc.addFx(at, { ring: true, color: '#e0574a', life: 0.5 });
    sc.addFx(at, { text: `${g.taps}`, color: '#c8463c', size: 22, vy: -50, life: 0.7, dy: -18 });
  },
  update(sc) {
    const g = sc.g;
    if (g.retry && sc.time >= g.retryAt) recount(sc);
    if (sc.mode !== 'count') return;
    const beat = Math.floor((sc.time - g.beatT0) / g.period);
    if (beat !== g.lastBeat) {
      g.lastBeat = beat;
      sc.sound('beat');
    }
    if (g.started === null || g.ended || sc.time - g.started < COUNT_SECONDS) return;
    g.ended = true;
    const assisted = sc.attempts >= 2;
    const r = sc.measure('heart', assisted ? { assisted: true } : { count: g.taps, seconds: COUNT_SECONDS });
    if (!r?.retry) {
      sc.attempts = 0;
      sc.idle();
      return;
    }
    sc.attempts++;
    const key = sc.attempts >= 2 ? 'vx_h_countHelp' : r.reason === 'few' ? 'vx_h_countFew' : 'vx_h_countMany';
    sc.hint(t(key, { n: g.taps }), 'warn');
    g.retryAt = sc.time + RETRY_AFTER;
    g.retry = true;
  },
};
/** On recompte après un compte raté ; à la deuxième erreur, le docteur aide. */
function recount(sc) {
  const g = sc.g;
  g.retry = false;
  if (sc.attempts >= 2) {
    sc.measure('heart', { assisted: true });
    sc.attempts = 0;
    sc.idle();
    return;
  }
  Object.assign(g, { started: null, taps: 0, ended: false });
}

// ---------------------------------------------------------------- 🩺 écouter les poumons, le ventre

const listen = {
  start(sc, zone) {
    sc.frameZone(zone, 1.6);
    placeStetho(sc, zone);
    Object.assign(sc.g, { sound: zone === 'lungs' ? sc.cs.lungs : sc.cs.gut, next: 0 });
    sc.hint(t('vx_h_listening'));
  },
  update(sc) {
    const g = sc.g;
    const k = sc.time - g.t0;
    if (k >= g.next) {
      g.next += LISTEN_SOUND_EVERY;
      sc.sound(soundOf(g.zone, g.sound));
      sc.addFx(sc.spot(g.zone), { ring: true, color: '#6aa9e0', life: 0.9, grow: 2 });
    }
    if (k < LISTEN_TIME) return;
    sc.measure(g.zone === 'lungs' ? 'lungs' : 'gut');
    sc.idle();
  },
};

function soundOf(zone, sound) {
  if (zone === 'lungs') return { crackles: 'crackle', wheeze: 'wheeze' }[sound] ?? 'breath';
  return { normal: 'gurgle', loud: 'loudGut' }[sound] ?? null;
}

// ---------------------------------------------------------------- 🌡️ température

const thermo = {
  start(sc) {
    sc.frameZone('rump', 1.5);
    const p = sc.spot('rump');
    sc.g.at = p;
    sc.props.thermo.group.visible = true;
    sc.sc.mood.annoyed = 0.5; // (surpris : les oreilles en arrière un instant)
    sc.addFx(p, { emoji: '😳', size: 26, vy: -30, life: 1, dy: -sc.bh * 40 });
    sc.hint(t('vx_h_thermoWait'));
  },
  update(sc) {
    const g = sc.g;
    const k = sc.time - g.t0;
    const s = sc.props.thermo.size;
    // Il glisse sous la queue, en douceur, de notre côté (sinon la queue le cache), le corps tourné vers nous.
    const into = easeInOut(k / THERMO_SLIDE);
    const th = sc.props.thermo.group;
    th.position.copy(g.at).add(new THREE.Vector3(-s * (0.5 - into * 0.45), 0, sc.bh * THERMO_SIDE));
    th.rotation.set(0, THERMO_TURN, 0.12);
    if (g.beeped) {
      if (k >= THERMO_TIME + CLOSE_AFTER) sc.idle();
      return;
    }
    if (k < THERMO_TIME) return;
    g.beeped = true;
    sc.sound('beep');
    sc.addFx(th.position.clone().add(new THREE.Vector3(-s * 0.6, s * 0.3, 0)), { text: t('vx_beep'), color: '#2f6fb0', size: 20, vy: -24, life: 1 });
    sc.measure('temp');
  },
};

// ---------------------------------------------------------------- 🔦 la lampe

const lens = {
  start(sc, zone) {
    sc.frameZone(zone, zone === 'back' ? 0.9 : 0.55);
    sc.props.light.group.visible = true;
    sc.hint(t(`vx_h_look_${measureFor('light', zone)}`, { name: sc.a.name }));
  },
  update(sc) {
    const g = sc.g;
    const k = sc.time - g.t0;
    const at = sc.spot(g.zone);
    const from = at.clone().add(new THREE.Vector3(sc.bh * 0.35, sc.bh * 0.25, sc.bh * 0.55));
    const on = Math.min(easeInOut(k / LENS_FADE), easeInOut((LENS_TIME + 0.6 - k) / LENS_FADE));
    sc.props.light.aim(from, at, on);
    if (g.zone === 'eye') lookAt(sc, from, 0.3);
    if (!g.done && k >= LENS_TIME * 0.6) {
      g.done = true;
      sc.measure(measureFor('light', g.zone));
    }
    if (k >= LENS_TIME + 0.6) sc.idle();
  },
};

// ---------------------------------------------------------------- 🦷 la gencive et sa recoloration

const mouth = {
  start(sc) {
    sc.frameZone('mouth', 0.5);
    const gv = sc.props.gum;
    gv.group.visible = true;
    // (posée sur la tête : elle la suit quand il bouge)
    attachAt(sc.sc.model.head ?? sc.sc.holder, gv.group, sc.spot('mouth').add(new THREE.Vector3(0, 0, sc.bh * GUM_OUT)));
    sc.g.inv = gv.group.scale.x;
    gv.setBlanch(0);
    Object.assign(sc.g, { press: null, release: null, done: false });
    sc.measure('gums');
    sc.hint(t('vx_h_gums'));
    backButton(sc);
  },
  down(sc, p) {
    const g = sc.g;
    if (g.release !== null && !g.done) return; // on attend que ce soit rose
    const hit = sc.sc.pickProp(p.x, p.y);
    if (hit?.name !== 'gum') return;
    g.press = sc.time;
    g.release = null;
    g.done = false;
    sc.props.gum.setBlanch(0, hit.point);
  },
  up(sc) {
    const g = sc.g;
    if (g.press === null) return;
    const held = sc.time - g.press;
    g.press = null;
    if (held < PRESS_TIME) {
      sc.props.gum.setBlanch(0);
      sc.hint(t('vx_h_press'), 'warn');
      return;
    }
    g.release = sc.time;
    sc.hint(t('vx_h_crtWatch'));
    sc.buttons([backItem(sc), { label: t('vx_btn_pink'), cls: 'pink', onTap: () => pinkAgain(sc) }]);
  },
  update(sc) {
    const g = sc.g;
    const gv = sc.props.gum;
    const pop = reducedMotion() ? 1 : popScale((sc.time - g.t0) / POP_TIME);
    gv.group.scale.setScalar(g.inv * Math.max(0.01, pop));
    if (g.press !== null) gv.setBlanch(easeInOut((sc.time - g.press) / PRESS_FADE_IN));
    else if (g.release !== null) gv.setBlanch(gumBlanch(sc.time - g.release, sc.cs.crt));
  },
};

function backItem(sc) {
  return { label: `↩ ${t('vx_btn_backAnimal')}`, cls: 'back', onTap: () => sc.idle() };
}

function backButton(sc) {
  sc.buttons([backItem(sc)]);
}

function pinkAgain(sc) {
  const g = sc.g;
  if (sc.mode !== 'mouth' || g.release === null || g.done) return;
  const r = sc.measure('crt', { seconds: sc.time - g.release });
  if (r?.retry) {
    sc.hint(t('vx_h_crtEarly'), 'warn');
    return;
  }
  g.done = true;
  sc.addFx(sc.spot('mouth'), { emoji: '💗', size: 30, vy: -40, life: 1 });
  backButton(sc);
}

// ---------------------------------------------------------------- 👆 palper

const palp = {
  start(sc) {
    Object.assign(sc.g, { zone: null, held: 0, done: false });
  },
  up(sc) {
    sc.idle();
  },
  update(sc, dt) {
    const g = sc.g;
    if (!sc.pointer.down) return;
    const zone = sc.zoneAt(sc.pointer, 'palpate');
    if (zone !== g.zone) {
      Object.assign(g, { zone, held: 0, done: false });
      if (zone) sc.showHand(zone);
      else sc.hand?.removeFromParent();
    }
    if (!zone || g.done) return;
    g.held += dt;
    if (g.held < PALP_HOLD) return;
    g.done = true;
    react(sc, zone, sc.measure(measureFor('palpate', zone)));
  },
};

/** Ce que fait l'animal quand on le palpe : il a mal (oreilles couchées, il sursaute, crie) ou il est bien. */
function react(sc, zone, r) {
  const at = sc.spot(zone);
  const m = sc.sc.mood;
  if (r?.status === 'bad') {
    m.annoyed = 1.6;
    m.flinch = 1;
    sc.sc.shake = 0.8;
    sc.sound('ouch');
    sc.addFx(at, { ring: true, color: '#e0574a', life: 0.7, grow: 1.6 });
    sc.addFx(at, { emoji: '😣', size: 34, vy: -40, life: 1.2, dy: -30 });
    sc.addFx(at, { text: t('vx_ouch'), color: '#c8463c', size: 22, vy: -40, life: 1.2, dx: 36, dy: -24 });
    return;
  }
  m.happy = 1;
  m.nod = 1;
  sc.addFx(at, { ring: true, color: '#3fae62', life: 0.6, grow: 1.4 });
  sc.addFx(at, { emoji: '😌', size: 28, vy: -36, life: 1, dy: -28 });
}

/** Les gestes, par nom (sc.mode). */
export const GESTURES = { count, listen, thermo, lens, mouth, palp, ...WALK_GESTURES };
export { PALP_HOLD };
