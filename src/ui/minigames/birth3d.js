// 🍼 La naissance en 3D, le grand moment : la maman est couchée dans son nid et respire fort ; on la caresse, son souffle se
// calme. Ça bouge sous la couverture (la paille) : on la soulève, un petit est là, tout mouillé ; on le sèche avec une
// serviette, on le pose contre elle, il tète, on lui donne son prénom. Les suivants vont plus vite. Le poulain et le veau
// se lèvent : on les encourage. À la fin, toute la famille, et une photo. Tendre, jamais médical.
// La maman : nestingMother.js ; les petits : newborn.js ; leurs places : birthPlaces.js ; les gestes : birthGestures.js ;
// sécher, poser, téter : birthCare.js ; le poulain et le veau debout : birthRise.js ; la famille : birthFamily.js.

import { Vector3 } from 'three';
import { audio } from '../../game/audio.js';
import { buildCover } from '../../game/care/cover.js';
import { t } from '../../i18n.js';
import { namePanel } from '../babiesName.js';
import { CARE_STEPS } from './birthCare.js';
import { FAMILY_STEPS } from './birthFamily.js';
import { Gestures } from './birthGestures.js';
import { around, arrival, nursePlaces } from './birthPlaces.js';
import { RISE_STEPS } from './birthRise.js';
import { NestingMother } from './nestingMother.js';
import { Newborn } from './newborn.js';

const BIG = new Set(['horse', 'cow']);
const COVER = { dog: 'blanket', cat: 'blanket' };
/** Les vues : d'un peu plus haut que les soins, pour voir dans le nid. */
const VIEW = { mum: [0.22, 0.62, 1], baby: [0.28, 0.62, 1], nurse: [0.42, 0.72, 1] };
const TIME = { calmed: 1, here: 1.7, rustle: 0.8 };
/** La part de la jauge pour chaque moment d'un petit. */
const PART = { moves: 0.08, here: 0.2, name: 0.9 };
const FIRST = 0.12; // (la jauge après les caresses)
const PEEK = 0.3; // (la couverture assez levée pour le voir dessous)

/**
 * mother : elle attend (pregnant.litter, born) ; onBaby() : un petit de plus est né et nommé (à garder dans la partie) ;
 * taken() : les prénoms pris ; onPhoto(toile) : la photo de famille ; models(petit) : modèles déjà construits (tests).
 */
export const birth3dGame = (ctx, o) => new Birth(ctx, o);

class Birth {
  constructor(ctx, { mother, onBaby, taken = () => [], onPhoto = () => {}, models = () => null }) {
    const sc = ctx.scene;
    Object.assign(this, { ctx, sc, mother, onBaby, taken, onPhoto, models, heartIn: 0, babies: [] });
    this.litter = mother.pregnant.litter;
    this.isBig = BIG.has(mother.species);
    sc.decor?.layout?.('rest');
    this.mum = new NestingMother(sc);
    this.born = Math.min(mother.pregnant.born ?? 0, this.litter.length);
    for (let i = 0; i < this.born; i++) this.settleIn(i);
    if (this.born < this.litter.length) this.prepare();
    this.mum.setRound(this.left);
    this.mum.belly = this.left;
    this.gestures = new Gestures(ctx, this);
    if (mother.pregnant.isDry) this.skipDrying();
    this.enter(this.firstStep());
  }

  firstStep() {
    if (this.born >= this.litter.length) return 'family';
    if (this.mother.pregnant.isDry) return 'stand';
    return this.born ? 'moves' : 'breathe';
  }

  /** La part de la portée encore à naître. */
  get left() {
    return (this.litter.length - this.born) / this.litter.length;
  }

  /** Celui dont c'est le tour. */
  get baby() {
    return this.babies[this.born] ?? null;
  }

  enter(step) {
    this.step = step;
    this.t = 0;
    this.ctx.clearButtons();
    this[`on_${step}`]();
  }

  update(dt) {
    this.t += dt;
    this.heartIn -= dt;
    this[`do_${this.step}`]?.(dt);
    this.cover?.update(dt);
    for (const b of this.babies) b.update(dt);
    this.gestures.update(dt);
  }

  // ---------------------------------------------------------------- les petits

  makeBaby(i) {
    const baby = new Newborn(this.sc, this.litter[i], { ground: (x, z) => this.mum.ground(x, z), model: this.models(this.litter[i]) });
    this.babies[i] = baby;
    this.places ??= nursePlaces(this.mum, this.litter.length, baby.len, baby.shape.nose);
    return baby;
  }

  /** Déjà né (on revient au milieu de la naissance) : il tète. */
  settleIn(i) {
    const baby = this.makeBaby(i);
    const { x, z, heading } = this.places[i];
    baby.place(x, z, heading);
    baby.relax();
    baby.nurse(true);
  }

  /** Le poulain, le veau : déjà séché et nommé (on revient), il ne lui reste qu'à se lever. */
  skipDrying() {
    this.mum.calm = 1;
    this.mum.setRound(0);
    this.baby.soak(0);
    this.cover.away();
  }

  /** Le suivant attend sous sa couverture, tout mouillé. */
  prepare() {
    const baby = this.babies[this.born] ?? this.makeBaby(this.born);
    const at = arrival(this.mum, baby.len, this.isBig);
    baby.place(at.x, at.z, at.heading);
    baby.soak(1);
    const kind = COVER[this.mother.species] ?? 'straw';
    this.cover ??= buildCover(this.sc, kind, { r: baby.len * 0.74, h: Math.max(baby.shape.h * 0.62, baby.len * 0.36), seed: 5 });
    this.cover.place(at.x, this.mum.ground(at.x, at.z), at.z);
    this.cover.reset();
    this.at = at;
  }

  frameBaby(o = {}) {
    const { x, z, len } = this.baby;
    this.sc.frame(around([{ x, z, len, y: this.mum.ground(x, z) }], { side: 0.38, top: 0.5, ...o }), { dir: VIEW.baby, pad: 1.02, half: 0.5, ...o });
  }

  frameNurse(o = {}) {
    const y = this.mum.nest.floor;
    const babies = this.babies.filter(Boolean).map((b) => ({ x: b.x, z: b.z, len: b.len, y }));
    this.sc.frame([...this.mum.points(0.35), ...around(babies, { side: 0.45, top: 0.5 })], { dir: VIEW.nurse, pad: 1.02, half: 0.6, ...o });
  }

  // ---------------------------------------------------------------- elle respire fort : on la caresse

  on_breathe() {
    this.ctx.hint(t('bbb_breathe'));
    this.sc.mood.pant = true;
    this.baby.show(false);
    this.sc.frame(this.mum.points(), { dir: VIEW.mum, pad: 1.02, now: true });
    this.gestures.use('stroke');
  }

  calmed(part, p) {
    if (this.mum.calm >= 1) return;
    this.mum.calm = Math.min(1, this.mum.calm + part * (this.mum.isExhaling ? 1.35 : 0.75));
    this.ctx.progress(this.mum.calm * FIRST);
    this.sc.mood.happy = this.mum.calm;
    this.heart(p, 0.5);
    if (this.mum.calm < 1) return;
    this.t = 0;
    this.gestures.use(null);
    this.sc.mood.pant = false;
    this.ctx.hint(t('bbb_calm'), 'good');
    audio.animal?.(this.mother.species, 'happy', this.mother.id, { gain: 0.5 });
  }

  do_breathe() {
    if (this.mum.calm >= 1 && this.t > TIME.calmed) this.enter('moves');
  }

  // ---------------------------------------------------------------- ça bouge sous la couverture : on la soulève

  on_moves() {
    const kind = COVER[this.mother.species] ? 'bbb_moves' : 'bbb_moves_straw';
    this.ctx.hint(`${this.born ? `${t('bbb_next')} ` : ''}${t(kind)}`);
    this.baby.show(false);
    this.cover.stir = 1;
    this.mum.look(new Vector3(this.at.x, 0, this.at.z), { amount: 0.8 });
    this.frameBaby({ side: 0.72, top: 0.7 });
    this.gestures.use('lift');
    this.fill(PART.moves);
  }

  do_moves(dt) {
    this.rustleIn = (this.rustleIn ?? 0) - dt;
    if (this.rustleIn > 0) return;
    this.rustleIn = TIME.rustle;
    audio.chore('brush');
  }

  /** La couverture se soulève sous le doigt (0 à 1). */
  lifted(k) {
    this.cover.lift = k;
    this.baby.show(k > PEEK);
    if (k < 1) return;
    this.cover.away();
    this.gestures.use(null);
    this.enter('here');
  }

  on_here() {
    const { baby } = this.baby;
    this.ctx.hint(t('bbb_here', { g: baby.sex }), 'good');
    this.voice();
    this.mum.setRound((this.litter.length - this.born - 1) / this.litter.length);
    this.lookAtBaby();
    const p = this.sc.project(this.baby.head());
    this.ctx.fx.burst(p.x, p.y - 18, '💛', 7);
    this.frameBaby();
    this.fill(PART.here);
  }

  do_here() {
    if (this.t > TIME.here * this.pace) this.enter('dry');
  }

  /** Les suivants vont plus vite. */
  get pace() {
    return this.born ? 0.6 : 1;
  }

  // ---------------------------------------------------------------- son prénom

  on_name() {
    const { baby } = this.baby;
    this.ctx.hint(t('bbb_name', { g: baby.sex }));
    this.ctx.panel(namePanel({ baby, taken: () => [...this.taken(), ...this.litter.map((x) => x.name)], onDone: (name) => this.named(name) }));
    this.fill(PART.name);
  }

  /** Pendant qu'on choisit, le suivant se construit : pas d'à-coup au moment de l'accueillir. */
  do_name() {
    const next = this.born + 1;
    if (this.t > 0.4 && next < this.litter.length && !this.babies[next]) this.makeBaby(next).show(false);
  }

  named(name) {
    this.baby.baby.name = name;
    audio.minigame('good');
    const p = this.sc.project(this.baby.head());
    this.ctx.fx.add({ x: p.x, y: p.y - 26, text: name, color: '#2f8a5f', vy: -34, life: 1.6, size: 26 });
    if (this.isBig) {
      this.mother.pregnant.isDry = true;
      this.onBaby();
      return this.enter('stand');
    }
    this.countBorn();
    return this.enter(this.baby ? 'moves' : 'family');
  }

  /** Il est né, séché et nommé : gardé dans la partie. Le suivant se prépare. */
  countBorn() {
    this.baby.relax();
    this.born += 1;
    this.mother.pregnant.born = this.born;
    this.onBaby();
    if (this.born < this.litter.length) this.prepare();
  }

  /** La jauge : la part de ce petit déjà faite. */
  fill(part) {
    const n = this.litter.length;
    this.ctx.progress(Math.min(1, FIRST + (1 - FIRST) * ((this.born + (this.born < n ? part : 0)) / n)));
  }

  // ---------------------------------------------------------------- le doigt, le clavier

  down(p) {
    this.gestures.down(p);
  }

  move(p, isDown) {
    this.gestures.move(p, isDown);
  }

  up(p) {
    this.gestures.up(p);
  }

  key(code, pressed) {
    if (!pressed || !['Space', 'Enter'].includes(code)) return;
    if (this.step === 'stand') this.cheer();
    else this.gestures.key();
  }

  draw(g) {
    this.gestures.draw(g);
  }

  peek() {
    return { step: this.step, born: this.born, n: this.litter.length, wet: this.baby?.wet ?? 0, calm: this.mum.calm, path: this.gestures.path() };
  }

  destroy() {
    this.gestures.dispose();
    this.cover?.dispose();
    for (const b of this.babies) b?.dispose();
    this.mum.dispose();
  }
}

Object.assign(Birth.prototype, CARE_STEPS, RISE_STEPS, FAMILY_STEPS);
