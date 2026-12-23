// Une séance de travail à pied avec un cheval : tout ce qui vit pendant qu'il tourne autour de toi. step : avant les
// animations de l'image (où il va, comment tu te tournes) ; pose : après (tes bras, sa longe, ses oreilles, ses sabots).
import { GEAR, ownedVariant } from '../../sim/gear.js';
import { effort } from '../../sim/groundwork.js';
import { gaitOf } from '../../sim/groundworkGait.js';
import { newMove, sendBeside, stepMove } from '../../sim/groundworkMove.js';
import { LEAD, leadHold, slotPoint } from '../../sim/leading.js';
import { horseSize } from '../leadStep.js';
import { GroundworkCamera } from './camera.js';
import { Footwork } from './footwork.js';
import { Handler } from './handler.js';
import { Hop } from './hop.js';
import { Hooves } from './hooves.js';
import { HorseBody } from './horseBody.js';
import { Lesson } from './lesson.js';
import { LungeLine } from './lungeLine.js';
import { Manners } from './manners.js';
import { Orders } from './orders.js';
import { Room } from './place.js';
import { Props } from './props.js';
import { StickInHand } from './stickInHand.js';
import { say } from './voice.js';

const WALK_CAP = 0.78; // (part du pas d'un cheval mené) tu marches doucement : le cercle te suit
const BESIDE = 0.65; // (m) revenu à ton épaule
const LEAVE_MAX = 9; // (s)
const TURNING = new Set(['circle', 'change']); // (il tourne autour de toi ; sinon il est devant toi, ou il te suit)
const REDRAW = new Set(['changed', 'came', 'backed', 'yielded']);

export class Session {
  constructor(game, pad, e) {
    this.game = game;
    this.pad = pad;
    this.e = e;
    this.a = e.data;
    this.isFree = leadHold(e.data) === null;
    this.move = newMove({ x: e.position.x, z: e.position.z, heading: e.heading });
    this.body = new HorseBody(e, game.world);
    this.room = new Room(game, e);
    this.handler = new Handler(game.player);
    this.manners = new Manners(e);
    this.hooves = new Hooves(game);
    this.camera = new GroundworkCamera(game);
    this.orders = new Orders(pad, this);
    this.lesson = new Lesson(game, pad, this);
    this.props = new Props(game, this);
    this.footwork = new Footwork(e);
    this.hop = new Hop(this);
    this.line = null;
    this.stick = this.has('workStick') ? new StickInHand(game.scene, this.colourOf('workStick')) : null;
    this.leaveT = null; // (s) depuis « finir » : il revient à ton épaule
    e.scripted = true;
    e.state = 'idle';
  }

  /** Ce matériel de travail à pied : à toi, ou (le caveçon) sur lui. */
  has(id) {
    return this.a.gear?.halter?.item === id || (GEAR[id].slot === 'hand' && ownedVariant(this.game.profile, id) > 0);
  }

  /** La couleur choisie à la boutique. */
  colourOf(id) {
    return this.game.profile.tackColors?.[id] ?? GEAR[id].colors[0];
  }

  /** La longe : la longue, ou celle de son licol, ou sa cordelette. */
  get lineColour() {
    return this.has('lungeLine') ? this.colourOf('lungeLine') : (this.a.gear?.halter ?? this.a.gear?.neckRope)?.color ?? 'brownWhite';
  }

  get isTurning() {
    return TURNING.has(this.move.mode);
  }

  get isLeaving() {
    return this.leaveT !== null;
  }

  /** Côté de la longe : devant lui quand il tourne ; dans la main gauche quand il est devant toi (la droite caresse). */
  ropeSide() {
    return this.isTurning ? this.move.dir : 1;
  }

  /** Renvoie { isOver, isNew } : la séance est finie, les boutons ont changé. */
  step(dt, isWalking) {
    let isNew = !this.isLeaving && this.orders.update(dt);
    this.room.update(dt, { move: this.move, gait: this.orders.gait, isLong: this.isFree || this.has('lungeLine'), isWalking });
    const events = this.props.step(dt, { wanted: this.isLeaving ? null : this.lesson.props, isWalking });
    if (this.hop.step(dt)) {
      this.hooves.land(this.e);
      events.push({ type: 'jumped' });
    }
    events.push(...this.advance(dt));
    const gait = gaitOf(this.move.speed, this.body.stride);
    effort(this.a, gait, dt);
    if (!isWalking && this.move.mode !== 'join') this.handler.face(dt, this.e.position, this.isTurning ? this.move.dir : 0);
    this.camera.update(dt, this, isWalking);
    if (this.isLeaving) return { isOver: this.isBeside(dt), isNew: false };
    for (const ev of events) isNew = this.react(ev) || isNew;
    const follow = this.move.mode === 'join' && this.isFree ? this.move.follow : null;
    isNew = this.lesson.update(dt, { events, arc: this.move.arc, gait, free: this.isFree, follow }) || isNew;
    if (this.lesson.advise()) this.leave();
    return { isOver: false, isNew };
  }

  advance(dt) {
    const pl = this.game.player;
    const at = { x: pl.position.x, z: pl.position.z };
    const events = stepMove(this.move, {
      at, circle: this.room.circle, scale: this.e.scale ?? 1, stride: this.body.stride, nose: this.body.nose, clear: this.room.clear,
      size: horseSize(this.e), leader: { ...at, heading: pl.heading, speed: Math.abs(pl.speed ?? 0) },
      push: this.hop.push, isAir: !!this.hop.air,
    }, dt);
    this.body.place(this.move, this.hop.height);
    return events;
  }

  /** Ce qui vient d'arriver ; vrai si les boutons changent. */
  react(ev) {
    if (ev.type === 'facing') this.manners.act('face');
    if (ev.type === 'turned') this.handler.handFor(this.move.dir);
    if (ev.type === 'came') {
      this.handler.handFor(1);
      this.lesson.praise(() => this.game.groundwork.session === this && this.move.mode === 'near');
    }
    if (ev.type === 'backed' || ev.type === 'yielded') this.e.emit('✨', 2);
    return REDRAW.has(ev.type);
  }

  /** « Finir » : il revient marcher à côté de toi. */
  leave() {
    if (this.isLeaving) return;
    this.leaveT = 0;
    sendBeside(this.move);
    this.handler.gesture('join');
    say('soft');
    this.pad.close();
  }

  isBeside(dt) {
    this.leaveT += dt;
    const pl = this.game.player;
    const spot = slotPoint({ x: pl.position.x, z: pl.position.z, heading: pl.heading }, { side: 1, mounted: false, rank: 0 }, horseSize(this.e));
    const gap = Math.hypot(this.move.x - spot.x, this.move.z - spot.z);
    return gap < BESIDE || (this.leaveT > LEAVE_MAX && gap < LEAD.maxGap);
  }

  /** Après les animations : oreilles, sabots, bras, longe. */
  pose(dt) {
    const pl = this.game.player;
    // (tu marches doucement, le cercle te suit ; au join-up, à son pas)
    pl.leading = (this.e.scale ?? 1) * (this.isTurning ? WALK_CAP : 1);
    this.hop.pose();
    this.footwork.update(dt, this.move, this.props.main);
    this.manners.update(dt, this.move, pl.position);
    this.body.points();
    this.hooves.update(dt, this.e, gaitOf(this.move.speed, this.body.stride));
    this.handler.pose(dt, { ring: this.body.ring, rump: this.body.rump, isNear: !this.isTurning, holds: { rope: !this.isFree, stick: !!this.stick } });
    this.stick?.update(dt, { end: this.handler.stickEnd, dir: this.handler.stickDir, ground: pl.position.y });
    if (this.isFree) {
      this.line?.dispose();
      this.line = null;
      return;
    }
    this.line ??= new LungeLine(this.game.scene, this.lineColour);
    this.line.update(dt, { hand: this.handler.ropeEnd, ring: this.body.ring, ground: pl.position.y, dir: this.handler.ropeDir });
  }

  /** Ce que montrent les boutons (src/ui/groundworkPad.js). */
  view() {
    return {
      a: this.a, mode: this.move.mode, gait: this.orders.gait, isFree: this.isFree, hasRope: leadHold(this.a) !== null,
      goal: this.lesson.exercise, value: this.lesson.goal?.value ?? 0,
    };
  }

  dispose() {
    this.hop.dispose();
    this.props.dispose();
    this.stick?.dispose();
    this.handler.release();
    this.body.release();
    this.line?.dispose();
    this.line = null;
  }
}
