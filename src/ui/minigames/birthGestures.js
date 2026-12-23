// ✋ Les gestes de la naissance (birth3d.js) : caresser la maman, soulever la couverture, sécher le petit avec la serviette,
// le porter contre elle. Tant qu'on ne touche à rien, la main montre le geste. Un tapotement suffit toujours : un
// enfant qui ne fait pas glisser son doigt y arrive aussi.

import { Plane, Vector3 } from 'three';
import { StrokeHand } from '../../game/care/strokeHand.js';
import { Towel } from '../../game/care/towel.js';
import { Stroke } from './stroke.js';

const CALM_STROKES = 4;
const DRY_STROKES = 6;
const MOST = 0.03; // (au plus par petit bout de geste : douce, pas frottée à toute vitesse)
const BIG = 1.5; // (m : une jument, une vache se caresse au garrot, tout près de sa tête)
const ENDS = { big: [0.16, -0.1], small: [0.1, -0.24], baby: [0.12, -0.28] };
const LIFT = { path: 105, tap: 0.22, open: 0.94, demo: 0.24 };
const DEMO = { after: 1.1, time: 1.8, rest: 0.6 };
/** Elle reste sur leur dos, leur petite tête dépasse : un poulain est bien plus long qu'elle ; un chaton est tout en tête. */
const TOWEL = { horse: 0.6, cow: 0.6, sheep: 0.62, goat: 0.62, dog: 0.88, cat: 0.8, rabbit: 0.8 };
const OVER = 0.98; // (le cœur de son souffle, au-dessus d'elle : part de sa hauteur debout)
const NEAR = 0.35; // (part de sa longueur : assez près de sa place, il s'y pose)
const FRONT = new Vector3(0, 0.75, 0.66);
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => k * k * (3 - 2 * k);

function drawHeart(g, p, size, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.font = `${size}px ${EMOJI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('💗', p.x, p.y);
  g.restore();
}

export class Gestures {
  /** game : la naissance (birth3d.js), qui reçoit calmed, lifted, dried, dropped. */
  constructor(ctx, game) {
    Object.assign(this, { ctx, game, sc: ctx.scene, kind: null, idle: 0, base: 0, finger: null });
    const { shape } = game.mum;
    this.stroke = new Stroke(ctx, {
      shape, ends: shape.len > BIG ? ENDS.big : ENDS.small,
      onStroke: (part, p) => game.calmed(Math.min(part / CALM_STROKES, MOST), p),
    });
    this.stroke.enable(false);
    this.grab = new StrokeHand(this.sc, game.babies[0]?.len ?? shape.len * 0.4);
    this.ground = new Plane(new Vector3(0, 1, 0), 0);
  }

  /** kind : 'stroke' | 'lift' | 'dry' | 'carry', ou null (on regarde). */
  use(kind) {
    Object.assign(this, { kind, idle: 0, base: 0, finger: null });
    this.stroke.enable(kind === 'stroke');
    this.grab.show(false);
    this.dropTowel();
    if (kind !== 'dry') return;
    const { baby } = this.game;
    this.rub = new Stroke(this.ctx, { unit: baby.unit, shape: baby.shape, ends: ENDS.baby, onStroke: (part, p) => this.game.dried(Math.min(part / DRY_STROKES, MOST), p) });
    this.towel = new Towel(this.sc, baby.len * TOWEL[baby.baby.species], { ground: (x, z) => this.game.mum.ground(x, z) });
  }

  dropTowel() {
    this.rub?.dispose();
    this.towel?.dispose();
    this.rub = null;
    this.towel = null;
  }

  update(dt) {
    if (this.kind === 'stroke') this.stroke.update(dt);
    if (this.kind === 'dry') {
      this.rub.update(dt);
      this.towel?.follow(this.rub.hand, dt, this.game.baby.unit.proxy.pos); // (tout sec : la serviette vient de s'en aller)
    }
    if (this.kind === 'lift' || this.kind === 'carry') this.guide(dt);
  }

  /** Couverture ou petit à porter : la main suit le doigt, ou montre le geste. */
  guide(dt) {
    this.idle += dt;
    const { after, time, rest } = DEMO;
    const since = this.idle - after;
    const isDemo = !this.finger && since > 0;
    const k = isDemo ? smooth(clamp01((since % (time + rest)) / time)) : 0;
    if (this.kind === 'lift') {
      if (!this.finger) this.game.lifted(isDemo ? Math.sin(k * Math.PI) * LIFT.demo : this.base * 0.5);
      if (this.finger || isDemo) this.grab.put(this.game.cover.edge(), FRONT, dt);
      else this.grab.show(false);
      return;
    }
    const { baby } = this.game;
    const goal = this.game.places[this.game.born];
    if (this.finger || !isDemo) this.grab.show(!!this.finger);
    const x = isDemo ? baby.x + (goal.x - baby.x) * k : baby.x;
    const z = isDemo ? baby.z + (goal.z - baby.z) * k : baby.z;
    if (this.finger || isDemo) this.grab.put(new Vector3(x, baby.unit.holder.position.y + baby.shape.h * 0.62, z), FRONT, dt);
  }

  // ---------------------------------------------------------------- le doigt

  down(p) {
    if (this.kind === 'stroke') this.stroke.down(p);
    if (this.kind === 'dry') this.rub.down(p);
    if (this.kind !== 'lift' && this.kind !== 'carry') return;
    this.finger = p;
    this.idle = 0;
    if (this.kind === 'lift') this.lift(p);
    else this.game.baby.hold(true);
  }

  move(p, isDown) {
    if (this.kind === 'stroke') this.stroke.move(p, isDown);
    if (this.kind === 'dry') this.rub.move(p, isDown);
    if (!isDown || !this.finger) return;
    if (this.kind === 'lift') this.lift(p);
    if (this.kind === 'carry') this.carry(p);
  }

  up() {
    if (this.kind === 'stroke') this.stroke.up();
    if (this.kind === 'dry') this.rub.up();
    if (!this.finger) return;
    this.finger = null;
    this.idle = 0;
    if (this.kind === 'lift') this.base = Math.min(0.75, this.base + LIFT.tap); // (petit à petit, elle s'ouvre)
    if (this.kind === 'carry') this.game.dropped();
  }

  lift(p) {
    const { x, y } = this.finger;
    const k = this.base + 0.12 + Math.max(y - p.y, Math.abs(p.x - x) * 0.8) / LIFT.path;
    this.game.lifted(k >= LIFT.open ? 1 : clamp01(k));
  }

  /** Il suit le doigt au-dessus du nid ; arrivé contre elle, il s'y pose tout seul. */
  carry(p) {
    const { baby, places, born } = this.game;
    const goal = places[born];
    this.ground.constant = -(baby.unit.holder.position.y);
    const at = this.sc.rayAt(p.x, p.y).intersectPlane(this.ground, new Vector3());
    if (!at) return;
    const reach = this.game.mum.shape.len * 0.6;
    const { mum } = this.game;
    const x = mum.x + Math.max(-reach, Math.min(reach, at.x - mum.x));
    const z = Math.max(goal.z, Math.min(mum.z + reach * 1.3, at.z));
    const turn = Math.atan2(Math.sin(goal.heading - baby.walk.heading), Math.cos(goal.heading - baby.walk.heading));
    baby.walk.place(baby.x + (x - baby.x) * 0.5, baby.z + (z - baby.z) * 0.5, baby.walk.heading + turn * 0.12);
    if (Math.hypot(baby.x - goal.x, baby.z - goal.z) < baby.len * NEAR) this.game.dropped();
  }

  /** Au clavier : le geste, d'un coup. */
  key() {
    const p = this.path()[0] ?? { x: 200, y: 180 };
    if (this.kind === 'stroke') for (let i = 0; i < 8; i++) this.game.calmed(MOST, p);
    else if (this.kind === 'dry') for (let i = 0; i < 8; i++) this.game.dried(MOST, p);
    else if (this.kind === 'lift') this.game.lifted(1);
    else if (this.kind === 'carry') this.game.dropped();
  }

  /** Où poser et mener le doigt, dans l'image (la démonstration, les essais). */
  path() {
    if (this.kind === 'stroke') return this.stroke.ends2d();
    if (this.kind === 'dry') return this.rub.ends2d();
    if (this.kind === 'lift') {
      const p = this.sc.project(this.game.cover.edge());
      return [p, { x: p.x, y: p.y - LIFT.path * 1.2 }];
    }
    if (this.kind !== 'carry') return [];
    return [this.sc.project(this.game.baby.unit.holder.position), this.goal2d()];
  }

  goal2d() {
    const { mum, places, born } = this.game;
    const { x, z } = places[born];
    return this.sc.project(new Vector3(x, mum.ground(x, z), z));
  }

  /** Le rythme de son souffle au-dessus d'elle ; puis la place du petit contre sa maman : un cœur qui bat. */
  draw(g) {
    const { mum } = this.game;
    if (this.kind === 'stroke') {
      const { h } = mum.shape;
      drawHeart(g, this.sc.project(new Vector3(mum.x, h * OVER, mum.z)), 24 + 20 * mum.breath, 0.55 + 0.45 * mum.breath);
    }
    if (this.kind === 'carry') drawHeart(g, this.goal2d(), 30 + 5 * Math.sin(this.ctx.time * 5), 0.9);
  }

  dispose() {
    this.dropTowel();
    this.stroke.dispose();
    this.grab.dispose();
  }
}
