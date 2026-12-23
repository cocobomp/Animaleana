// 💕 La rencontre en 3D : les deux vrais animaux dans un joli coin de la ferme. Ils arrivent chacun de leur côté, se
// regardent ; on rassure le plus timide d'une caresse, on les laisse s'approcher (nez à nez, puis ils se tournent autour),
// on lance le jeu. La jauge de cœurs se remplit, et ça finit toujours bien. L'animal de la scène est le plus timide (celui
// qu'on touche) ; l'autre est un acteur (src/game/care/duo.js). Leurs déplacements : src/game/care/pairMoves.js.

import { Vector3 } from 'three';
import { audio } from '../../game/audio.js';
import { addActor, widen } from '../../game/care/duo.js';
import { Pair } from '../../game/care/pairMoves.js';
import { t } from '../../i18n.js';
import { pointsAt, ringPoints, shapeOf } from './castShape.js';
import { Stroke } from './stroke.js';

const VIEW = { dir: [0.34, 0.34, 1], turn: 0.8 };
/** Leurs distances, en part de leur longueur moyenne. */
const GAP = { start: 0.95, look: 0.62, nose: 0.02 };
/** Tourner l'un autour de l'autre, puis se courir après : rayon, allure (× leur pas), durée (s). */
const TURN = { r: 0.62, k: 1, time: 4.2 };
const CHASE = { r: 0.98, k: 2.5, time: 5.2 };
/** Devant les murs, la niche et les gamelles du décor : de quoi courir sans rien traverser. */
const OPEN_GROUND = CHASE.r + 0.62;
const TIME = { arrive: 7, calm: 1, sniff: 2.7, invite: 1.3, love: 1.2, longest: 14 };
/** Autant de gestes du garrot à la croupe, et il est rassuré. */
const CALM_STROKES = 3;
/** Un grand animal : on reste près de sa tête, au garrot (sinon la main est minuscule). from : sa longueur (m). */
const BIG = { from: 1.5, ends: [0.2, -0.06], back: 0.22 };
const SMALL = { ends: [0.14, -0.26], back: 0.62 };
const RELAXED = 0.35; // (à partir de là, il relève la tête et les oreilles)
const STROKE_MOST = 0.03; // (au plus par petit bout de geste : une caresse douce, pas un frottement)
/** La jauge de cœurs à la fin de chaque étape. */
const HEARTS = { come: 0.1, pet: 0.42, sniff: 0.62, turn: 0.72, playing: 1 };
const SITS = { dog: 'sit', cat: 'sit', rabbit: 'sit' };
/** Timide : la tête basse, les oreilles en arrière (le chat s'assoit : apeuré, il ferait le gros dos). */
const SHY = {
  dog: { sad: true, ears: 'back' },
  cat: { posture: 'sit', happy: 0 },
  rabbit: { posture: 'crouch' },
};

/** partner : l'autre animal ; model : son modèle, déjà construit (les tests). */
export const meet3dGame = (ctx, { partner, model = null }) => new Meeting(ctx, partner, model);

class Meeting {
  constructor(ctx, partner, model) {
    const sc = ctx.scene;
    Object.assign(this, { ctx, sc, hearts: 0, calm: 0, heartIn: 0 });
    sc.decor?.layout?.('rest');
    const actor = addActor(sc, partner, { entity: sc.game?.entities?.get?.(partner.id) ?? null, model });
    this.shy = { unit: sc, a: ctx.a, shape: shapeOf(sc) };
    this.bold = { unit: actor, a: partner, shape: shapeOf(actor) };
    const len = (this.shy.shape.len + this.bold.shape.len) / 2;
    this.pair = new Pair([this.shy, this.bold], { x: 0, z: OPEN_GROUND * len });
    this.near = this.shy.shape.len > BIG.from ? BIG : SMALL;
    this.stroke = new Stroke(ctx, { shape: this.shy.shape, ends: this.near.ends, onStroke: (part, p) => this.stroked(part, p) });
    this.stroke.enable(false);
    this.enter('come');
  }

  enter(step) {
    this.step = step;
    this.t = 0;
    this.ctx.clearButtons();
    this[`on_${step}`]();
    if (!this.ctx.done) this.ctx.button(t('bbm_skip'), { cls: 'bb-skip', onTap: () => this.skip() });
  }

  update(dt) {
    this.t += dt;
    this[`do_${this.step}`]?.(dt);
    this.pair.update(dt);
    this.stroke.update(dt);
    this.heartIn -= dt;
    widen(this.sc, this.bold.unit);
  }

  // ---------------------------------------------------------------- ils arrivent

  on_come() {
    const { pair } = this;
    this.ctx.hint(t('bbm_come'));
    const places = pair.facing(GAP.look * pair.len);
    for (const { p, x, z, face } of places) p.walk.place(x + Math.sign(x) * GAP.start * pair.len, z, face);
    pair.goTo(places);
    pair.lookAtEachOther(0.8);
    this.bold.unit.mood.happy = 0.8;
    this.framePlaces(places, { now: true });
  }

  do_come() {
    this.fill(HEARTS.come * Math.min(1, this.t / 3));
    if (this.t > TIME.arrive || this.pair.isThere) this.enter('pet');
  }

  // ---------------------------------------------------------------- le plus timide : une caresse

  on_pet() {
    const { a, unit, shape, walk } = this.shy;
    this.ctx.hint(t('bbm_pet', { name: a.name, g: a.sex }));
    this.voice(this.bold);
    Object.assign(unit.mood, SHY[a.species] ?? { ears: 'back' });
    this.bold.unit.mood.posture = SITS[this.bold.a.species] ?? null;
    this.stroke.enable(true);
    // (de plus près : sa tête et son dos, l'autre l'attend juste à côté)
    const at = (ahead, up) => new Vector3(walk.x + ahead, shape.h * up, walk.z);
    const { back } = this.near;
    this.sc.frame([at(shape.front * 1.12, 1.1), at(-shape.tail * back, 1.1), at(shape.front * 1.12, 0.12), at(-shape.tail * back, 0.12)], { dir: [0.42, 0.34, 1], pad: 1.02, half: 0.5 });
  }

  /** Une caresse : il se détend, un peu plus à chaque fois. */
  stroked(part, p) {
    if (this.step !== 'pet' || this.calm >= 1) return;
    this.calm = Math.min(1, this.calm + Math.min(part / CALM_STROKES, STROKE_MOST));
    if (this.heartIn <= 0) {
      this.heartIn = 0.45;
      this.ctx.fx.float(p.x, p.y - 14, '💗', 24);
      if (Math.random() < 0.4) this.voice(this.shy);
    }
    const { mood } = this.shy.unit;
    mood.happy = this.calm;
    if (this.calm > RELAXED) Object.assign(mood, { sad: false, ears: 'forward' });
    if (this.calm < 1) return;
    this.t = 0;
    this.stroke.enable(false);
    this.ctx.hint(t('bbm_petGood', { name: this.shy.a.name }), 'good');
    mood.nod = 0.8;
  }

  do_pet() {
    this.fill(HEARTS.come + (HEARTS.pet - HEARTS.come) * this.calm);
    if (this.calm >= 1 && this.t > TIME.calm) this.enter('near');
  }

  // ---------------------------------------------------------------- nez à nez, puis l'un autour de l'autre

  on_near() {
    this.ctx.hint(t('bbm_near'));
    this.pair.relax();
    this.pair.lookAtEachOther(1);
    this.ctx.button(t('bbm_nearBtn'), { cls: 'primary', onTap: () => this.enter('sniff') });
    this.framePlaces(this.pair.facing(GAP.look * this.pair.len));
  }

  on_sniff() {
    this.ctx.hint(t('bbm_sniff'));
    this.touched = 0;
    const places = this.pair.facing(GAP.nose * this.pair.len);
    this.pair.goTo(places, 0.75);
    this.framePlaces(places, { pad: 1 });
  }

  do_sniff(dt) {
    if (!this.pair.isThere && this.t < TIME.arrive) return;
    if (!this.touched) this.voice(this.shy);
    this.touched += dt;
    // (l'un tend le nez, puis l'autre)
    this.pair.members.forEach(({ unit, a }, i) => {
      Object.assign(unit.mood, { nuzzle: 0.5 + 0.5 * Math.sin(this.touched * 3.4 + i * Math.PI), happy: 0.7, sniff: a.species === 'rabbit' });
    });
    this.puffHearts(0.55);
    this.fill(HEARTS.pet + (HEARTS.sniff - HEARTS.pet) * Math.min(1, this.touched / TIME.sniff));
    if (this.touched > TIME.sniff) this.enter('turn');
  }

  on_turn() {
    this.ctx.hint(t('bbm_turn'));
    this.pair.relax();
    this.frameRing(TURN.r);
  }

  do_turn() {
    this.pair.orbit(TURN);
    this.fill(HEARTS.sniff + (HEARTS.turn - HEARTS.sniff) * Math.min(1, this.t / TURN.time));
    if (this.isRoundDone(TURN.time)) this.enter('play');
  }

  /** Assez tourné, et l'un est à gauche, l'autre à droite : on peut s'arrêter. */
  isRoundDone(time) {
    return this.t > time && (this.pair.isSideToSide || this.t > TIME.longest);
  }

  // ---------------------------------------------------------------- le jeu

  on_play() {
    this.ctx.hint(t('bbm_play'));
    this.pair.faceOff();
    this.pair.lookAtEachOther(0.8);
    this.ctx.button(t('bbm_playBtn'), { cls: 'primary', onTap: () => this.enter('playing') });
  }

  do_play() {
    if (this.t > 0.5) this.pair.invite(this.bold, true, this.t);
  }

  on_playing() {
    this.ctx.hint(t('bbm_playing'), 'good');
    for (const p of this.pair.members) this.voice(p);
    this.frameRing(CHASE.r);
  }

  do_playing() {
    this.pair.members.forEach((p, i) => this.pair.invite(p, this.t < TIME.invite + i * 0.25, this.t));
    if (this.t > TIME.invite) this.pair.orbit(CHASE, true);
    this.puffHearts(0.4);
    this.fill(HEARTS.turn + (HEARTS.playing - HEARTS.turn) * Math.min(1, this.t / (TIME.invite + CHASE.time)));
    if (this.isRoundDone(TIME.invite + CHASE.time)) this.enter('love');
  }

  // ---------------------------------------------------------------- ils s'adorent

  on_love() {
    this.ctx.hint(t('bbm_love'), 'good');
    this.pair.relax();
    const places = this.pair.together();
    this.pair.goTo(places, 1.2);
    this.pair.lookAtEachOther(0.35);
    this.framePlaces(places, { dir: [0.12, 0.26, 1], turn: 0, half: 0.6 });
  }

  do_love() {
    for (const { unit, walk } of this.pair.members) Object.assign(unit.mood, { happy: 1, nuzzle: walk.isThere ? 0.35 : 0 });
    this.puffHearts(0.3);
    const isReady = this.pair.isThere || this.t > TIME.arrive;
    if (this.ctx.done || !isReady || this.t < TIME.love) return;
    for (const p of this.pair.members) this.voice(p);
    this.ctx.finish(1, t('bbm_love'));
  }

  /** « Passer » : ils sont déjà l'un contre l'autre. */
  skip() {
    if (this.ctx.done || this.step === 'love') return;
    this.stroke.enable(false);
    for (const { p, x, z, face } of this.pair.together()) p.walk.place(x, z, face);
    this.fill(1);
    this.enter('love');
  }

  // ---------------------------------------------------------------- cœurs, voix, caméra

  voice(p) {
    audio.animal?.(p.a.species, 'happy', p.a.id);
  }

  puffHearts(every) {
    if (this.heartIn > 0) return;
    this.heartIn = every;
    const { unit } = this.pair.members[Math.random() < 0.5 ? 0 : 1];
    const q = this.sc.project(unit.live('head') ?? unit.holder.position);
    if (!q.behind) this.ctx.fx.float(q.x + (Math.random() - 0.5) * 26, q.y - 22, Math.random() < 0.5 ? '💗' : '💕', 24);
  }

  fill(v) {
    if (v <= this.hearts) return;
    this.hearts = v;
    this.ctx.progress(v);
  }

  framePlaces(places, o = {}) {
    this.sc.frame(places.flatMap(({ p, x, z, face }) => pointsAt(p.shape, x, z, face)), { ...VIEW, pad: 1.03, half: 0.55, ...o });
  }

  frameRing(r) {
    const { mid, len, tall } = this.pair;
    this.sc.frame(ringPoints(mid.x, mid.z, (r + 0.4) * len, tall), { dir: [0.2, 0.5, 1], pad: 0.98, half: 0.7 });
  }

  // ---------------------------------------------------------------- le doigt, le clavier

  down(p) {
    this.stroke.down(p);
  }

  move(p, isDown) {
    this.stroke.move(p, isDown);
  }

  up() {
    this.stroke.up();
  }

  key(code, pressed) {
    if (!pressed || !['Space', 'Enter'].includes(code)) return;
    if (this.step === 'pet') for (let i = 0; i < 8; i++) this.stroked(1, this.stroke.ends2d()[0]);
    if (this.step === 'near') this.enter('sniff');
    if (this.step === 'play') this.enter('playing');
  }

  draw() {}

  peek() {
    return { step: this.step, hearts: this.hearts, calm: this.calm, back: this.stroke.ends2d() };
  }

  destroy() {
    this.stroke.dispose();
    this.bold.unit.remove();
  }
}
