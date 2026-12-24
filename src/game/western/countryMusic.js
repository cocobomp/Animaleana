// 🎵 L'orchestre country, joué par le moteur sonore du jeu (src/game/audio.js) : banjo et guitare en cordes pincées
// (Karplus-Strong), basse, sifflet, balais et sabots de bois. L'air : countryTune.js. Rien ne se télécharge ; sans son, rien
// ne se passe. Les notes sont posées un peu d'avance à chaque image (update).
import { CHORDS, hertz, midi, STEPS, TEMPO, TUNE } from './countryTune.js';

const AHEAD = 0.35; // (s posées d'avance)
const LEVEL = 0.34;
const FADE = 0.7;
const SWING = 0.12; // (part de croche : le contretemps arrive un peu tard)
const STEP = 60 / TEMPO / 2;
const ROLL = [0, 1, 2, 1, 2, 0, 1, 2]; // (le banjo égrène l'accord sous le sifflet)
const STRINGS = {
  banjo: { base: 'D4', seconds: 0.8, decay: 0.988, bright: 0.62 },
  guitar: { base: 'D4', seconds: 0.55, decay: 0.984, bright: 0.42 },
  bass: { base: 'G2', seconds: 0.9, decay: 0.991, bright: 0.3 },
};

/** Une corde pincée : un bruit qui tourne dans une ligne à retard et s'adoucit à chaque tour. Renvoie { buffer, f (Hz) }. */
function pluckedString(ctx, { base, seconds, decay, bright }) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(1, length, rate);
  const out = buffer.getChannelData(0);
  const size = Math.round(rate / hertz(midi(base)));
  const line = new Float32Array(size);
  const [own, next] = [0.5 + bright * 0.3, 0.5 - bright * 0.3];
  let soft = 0;
  for (let i = 0; i < size; i++) {
    soft += (Math.random() * 2 - 1 - soft) * (0.35 + bright * 0.65);
    line[i] = soft;
  }
  for (let i = 0; i < length; i++) {
    const k = i % size;
    const v = line[k];
    line[k] = decay * (v * own + line[(k + 1) % size] * next);
    out[i] = v * Math.min(1, (length - i) / (rate * 0.05));
  }
  return { buffer, f: rate / (size - next) };
}

export class CountryMusic {
  constructor(audio) {
    this.audio = audio;
    const ctx = audio?.ready?.();
    if (!ctx?.createBuffer) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(audio.sfx);
    this.strings = Object.fromEntries(Object.entries(STRINGS).map(([k, s]) => [k, pluckedString(ctx, s)]));
  }

  start() {
    if (!this.ctx) return;
    this.next = this.ctx.currentTime + 0.12;
    this.step = 0;
    this.out.gain.setTargetAtTime(LEVEL, this.ctx.currentTime, 0.25);
  }

  update() {
    if (!this.ctx || this.next === undefined) return;
    // (onglet resté caché : on reprend maintenant, sans rattraper le retard)
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    this.schedule(this.ctx.currentTime + AHEAD);
  }

  schedule(until) {
    while (this.next < until) {
      this.playStep(this.step, this.next + (this.step % 2 ? STEP * SWING : 0));
      this.step += 1;
      this.next += STEP;
    }
  }

  playStep(step, t) {
    const bar = TUNE[Math.floor(step / STEPS) % TUNE.length];
    const s = step % STEPS;
    const chord = CHORDS[bar.chord];
    const isLead = bar.lead === 'whistle';
    if (s % 2 === 0) this.pluck('bass', midi(chord.bass[(s / 2) % 2]), t, { gain: 0.72, length: 2 });
    else chord.strum.forEach((n, i) => this.pluck('guitar', midi(n), t + i * 0.007, { gain: 0.38, length: 0.9 }));
    if (isLead) this.pluck('banjo', midi(chord.strum[ROLL[s]]) + 12, t, { gain: 0.3, length: 1 });
    for (const n of bar.notes) {
      if (n.step !== s) continue;
      if (isLead) this.whistle(n.note + 12, t, n.length * STEP);
      else this.pluck('banjo', n.note, t, { gain: 1, length: n.length + 0.6 });
    }
    this.drums(s, t);
  }

  pluck(kind, note, t, { gain, length }) {
    const { ctx } = this;
    const { buffer, f } = this.strings[kind];
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = hertz(note) / f;
    const g = ctx.createGain();
    const end = t + length * STEP + 0.12;
    g.gain.setValueAtTime(gain, t);
    g.gain.setValueAtTime(gain, end - 0.1);
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(g).connect(this.out);
    src.start(t);
    src.stop(end + 0.01);
  }

  /** Un sifflet d'enfant : une note douce qui tremble un peu. */
  whistle(note, t, dur) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const trem = ctx.createOscillator();
    const depth = ctx.createGain();
    const g = ctx.createGain();
    const f = hertz(note);
    osc.frequency.setValueAtTime(f * 0.965, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    trem.frequency.value = 5.6;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.006, t + 0.18);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.17, t + 0.045);
    g.gain.setValueAtTime(0.17, t + Math.max(0.05, dur - 0.08));
    g.gain.linearRampToValueAtTime(0, t + dur);
    trem.connect(depth).connect(osc.frequency);
    osc.connect(g).connect(this.out);
    for (const o of [osc, trem]) {
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }

  /** Grosse caisse douce, balais à contretemps, deux blocs de bois comme des sabots. */
  drums(s, t) {
    const { audio, out } = this;
    if (s % 4 === 0) audio.tone(out, { t, type: 'sine', curve: [[0, 118], [0.09, 52]], f: 118, dur: 0.16, gain: 0.5, attack: 0.003, release: 0.1 });
    if (s % 2 === 1) audio.burst(out, { t, dur: 0.09, gain: 0.16, attack: 0.002, filter: { type: 'highpass', f: 5200, q: 0.6 }, decay: 'exp' });
    const isLow = s % 4 === 2;
    if (s % 4 === 0 || isLow || s === 7) audio.tone(out, { t, type: 'sine', f: isLow ? 640 : 860, dur: 0.05, gain: 0.12, attack: 0.001, release: 0.04 });
  }

  stop() {
    if (!this.ctx) return;
    const { out, ctx } = this;
    this.next = undefined;
    this.ctx = null;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
    setTimeout(() => out.disconnect(), (FADE + AHEAD) * 1000);
  }
}
