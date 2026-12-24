// La place autour de toi, au travail à pied : où le cheval peut tourner (barrières, bâtiments, eau), qui est devant lui, et
// les copains qui s'écartent pour lui laisser le cercle. Trop près d'une barrière, le cercle se décale : tu vas toute seule
// te remettre au milieu (dès que tu ne marches pas au joystick).
import * as THREE from 'three';

import { CIRCLE, ahead, planCircle, wantedRadius } from '../../sim/groundworkCircle.js';
import { bodyGap } from '../../sim/herdSpace.js';

const BODY = 0.5; // (m) sa demi-largeur et un peu d'air ; en tournant, son nez et sa croupe débordent : BODY_TURN × taille
const BODY_TURN = 0.36;
const ENDS = 0.6; // (m, taille 1) son poitrail devant son milieu, sa croupe derrière
const BODY_POINTS = [0, 0.33, 0.67, 1, -0.33, -0.67, -1]; // (part de ENDS) du milieu vers la tête, puis vers la croupe
const PUSH = { steps: 1.6, least: 1.8 }; // (part de sa vitesse ; m/s)
const ENDS_R = 0.36;
const FLANK = 0.12;
const SIDE = 0.4; // (m, taille 1) son flanc, et ton épaule
const NECK = 0.25;
const WATCH = 1.3; // (m) il regarde au moins jusque-là devant lui, plus loin s'il va vite
const WATCH_TIME = 0.95; // (s)
const STOP_GAP = 0.3; // (m) plus près d'un autre, il s'arrête
const SLOW_GAP = 1.3;
const ROOM = 1.7; // (m) les copains attendent au moins à cette distance du cercle
const ROOM_EVERY = 0.8; // (s)
const BLOCKED = { below: 0.2, wait: 2, keep: 25, gap: 0.9 }; // (part de son pas ; s ; s ; m) quelqu'un reste sur le cercle : il se décale
const FREE_STATES = new Set(['idle', 'walk', 'graze', 'play', 'groom']);
const PLAN_EVERY = 0.4; // (s) pas de place : on cherche encore
const PLAN_MOVE = 0.25; // (m) tu as bougé : le cercle est revu
const CENTER_FROM = 0.55; // (m) plus loin du milieu, tu vas t'y remettre
const STAND_FOR = 0.35; // (s) sans joystick
const CENTER_EASE = 3.5;
const _gap = {};
const _probe = { x: 0, z: 0, heading: 0, half: 0, r: 0 };

/** free(x, z) autour de at, jusqu'à reach mètres : rien ne gêne ce cheval là ? */
export function freeAround(world, at, reach, scale = 1) {
  const r = BODY + BODY_TURN * scale;
  const near = world.colliders.filter((c) => Math.abs(c.x - at.x) < c.hw + reach && Math.abs(c.z - at.z) < c.hd + reach);
  return (x, z) => !near.some((c) => Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) && !world.isWater?.(x, z);
}

/**
 * Barrières, bâtiments : il n'y entre pas, du poitrail à la croupe. De son milieu vers ses bouts : il reste du côté où est
 * son milieu. isRound : sur le cercle, la place est déjà vérifiée, on garde juste ses flancs. Jamais d'un coup : il s'écarte
 * à la vitesse où il marche. Renvoie de combien il a été repoussé (m).
 */
export function keepOut(world, m, { scale, isRound, dt }) {
  let dx = 0;
  let dz = 0;
  for (const share of BODY_POINTS) {
    const along = share * ENDS * scale;
    const x = m.x + dx + Math.sin(m.heading) * along;
    const z = m.z + dz + Math.cos(m.heading) * along;
    const at = { x, z };
    world.resolveCollisions(at, (isRound ? FLANK : ENDS_R) * scale);
    dx += at.x - x;
    dz += at.z - z;
  }
  const far = Math.hypot(dx, dz);
  if (far < 1e-6) return 0;
  const k = Math.min(1, (PUSH.steps * Math.abs(m.speed) + PUSH.least) * dt / far);
  m.x += dx * k;
  m.z += dz * k;
  return far * k;
}

/** Et toi, tu ne marches pas à travers lui : tu t'arrêtes contre son flanc ou son encolure. at : ta place (elle change). */
export function keepBeside(at, m, { scale, nose }) {
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  const half = ENDS * scale;
  const t = Math.max(-half, Math.min(nose, (at.x - m.x) * s + (at.z - m.z) * c));
  const dx = at.x - m.x - s * t;
  const dz = at.z - m.z - c * t;
  const d = Math.hypot(dx, dz);
  const need = (t > half ? NECK : SIDE) * scale + 0.1;
  if (d >= need || d < 1e-4) return;
  at.x += (dx / d) * (need - d);
  at.z += (dz / d) * (need - d);
}

/** La voie devant lui, de 0 (quelqu'un est là : il s'arrête) à 1 (libre). others : les autres animaux. */
export function wayAhead(move, circle, others, scale) {
  const far = WATCH * scale + Math.abs(move.speed) * WATCH_TIME;
  let k = 1;
  for (const s of [far * 0.55, far]) {
    const p = move.mode === 'circle' ? ahead(move, circle, move.dir, move.r, s)
      : { x: move.x + Math.sin(move.heading) * s, z: move.z + Math.cos(move.heading) * s };
    Object.assign(_probe, p, { heading: move.heading, half: 0.4 * scale, r: 0.42 * scale });
    for (const o of others) k = Math.min(k, (bodyGap(_probe, o.bodyShape(), _gap).gap - STOP_GAP) / (SLOW_GAP - STOP_GAP));
  }
  return Math.max(0, k);
}

/** Les autres animaux qui comptent (pas dans un bâtiment, pas portés). */
const othersOf = (game, me) => [...game.entities.values()].filter((o) => o !== me && !o.inside && !o.carried && !o.perch);

/** Ce cheval passe-t-il là sans frôler l'un d'eux ? */
const isClearOf = (stuck, x, z, scale) => {
  Object.assign(_probe, { x, z, heading: 0, half: 0, r: 0.42 * scale });
  return stuck.every((o) => bodyGap(_probe, o.bodyShape(), _gap).gap > BLOCKED.gap);
};

/** Les copains libres trop près du cercle s'éloignent un peu, tranquillement (sa croupe compte aussi). */
export function makeRoom(others, circle) {
  for (const o of others) {
    const d = o.data;
    if (o.scripted || o.ridden || o.herdCtrl || o.posing || o.sleeping || d.following || d.stalled || !FREE_STATES.has(o.state)) continue;
    const dx = o.position.x - circle.x;
    const dz = o.position.z - circle.z;
    const dist = Math.hypot(dx, dz);
    const far = circle.r + ROOM + o.bodyShape().half;
    if (dist > far) continue;
    const a = dist < 0.1 ? Math.random() * Math.PI * 2 : Math.atan2(dx, dz);
    o.partner = null;
    o.state = 'walk';
    o.timer = 5;
    o.target.set(circle.x + Math.sin(a) * (far + 1.5), 0, circle.z + Math.cos(a) * (far + 1.5));
  }
}

/** Le cercle du moment (circle : { x, z, r, ok }) et la voie devant lui (clear). */
export class Room {
  constructor(game, e) {
    this.game = game;
    this.e = e;
    const p = game.player.position;
    this.plan = { x: p.x, z: p.z, r: CIRCLE.min, ok: true };
    this.circle = { ...this.plan };
    this.at = null;
    this.gait = null;
    this.clear = 1;
    this.t = 0;
    this.roomT = 0;
    this.stand = 0;
    this.blockedT = 0;
    this.stuck = []; // (ceux qui restent sur le cercle : contournés comme une barrière, un moment)
    this.stuckT = 0;
  }

  /** gait : l'allure demandée ; isLong : longue longe, ou liberté ; canCenter : il a besoin de tout le cercle. */
  update(dt, { move, gait, isLong, isWalking, canCenter }) {
    const p = this.game.player.position;
    this.t -= dt;
    this.stand = isWalking ? 0 : this.stand + dt;
    if (!this.isCentering(canCenter)) this.replan(p, { gait, isLong, isWalking });
    // (le milieu glisse vers sa nouvelle place : le cheval n'a jamais d'à-coup)
    const k = 1 - Math.exp(-dt * CENTER_EASE);
    this.circle.x += (this.plan.x - this.circle.x) * k;
    this.circle.z += (this.plan.z - this.circle.z) * k;
    this.circle.r = this.plan.r;
    this.circle.ok = this.plan.ok;
    const others = othersOf(this.game, this.e);
    this.clear = move.mode === 'circle' ? wayAhead(move, this.circle, others, this.e.scale) : 1;
    this.watchBlocked(dt, others);
    this.roomT -= dt;
    if (this.roomT > 0) return;
    this.roomT = ROOM_EVERY;
    makeRoom(others, this.circle);
  }

  /** Quelqu'un dort, mange ou boit sur le cercle : on n'attend pas, le cercle se décale. */
  watchBlocked(dt, others) {
    this.stuckT -= dt;
    if (this.stuckT <= 0) this.stuck = [];
    this.blockedT = this.clear < BLOCKED.below ? this.blockedT + dt : 0;
    if (this.blockedT < BLOCKED.wait) return;
    const { x, z, r } = this.circle;
    this.blockedT = 0;
    this.stuckT = BLOCKED.keep;
    this.stuck = others.filter((o) => Math.hypot(o.position.x - x, o.position.z - z) < r + CIRCLE.shift);
    this.at = null;
  }

  replan(p, { gait, isLong, isWalking }) {
    const moved = this.at ? Math.hypot(p.x - this.at.x, p.z - this.at.z) : Infinity;
    const isStopped = !isWalking && this.wasWalking;
    if (moved <= PLAN_MOVE && this.gait === gait && !isStopped && (this.plan.ok || this.t > 0)) return;
    this.t = PLAN_EVERY;
    this.at = { x: p.x, z: p.z };
    this.gait = gait;
    this.wasWalking = isWalking;
    const shift = isWalking ? CIRCLE.shiftWalking : CIRCLE.shift;
    const want = wantedRadius(gait, { long: isLong, scale: this.e.scale });
    const { scale } = this.e;
    const isFree = freeAround(this.game.world, p, want + shift, scale);
    this.plan = planCircle(p, want, this.stuck.length ? (x, z) => isFree(x, z) && isClearOf(this.stuck, x, z, scale) : isFree, shift);
  }

  /** En train d'aller te remettre au milieu ? (le cercle ne bouge plus, il t'attend) */
  isCentering(canCenter) {
    const pl = this.game.player;
    if (this.walk && pl.auto !== this.walk) this.walk = null;
    if (this.walk) return true;
    if (!canCenter || !this.plan.ok || this.stand < STAND_FOR || pl.auto) return false;
    if (Math.hypot(this.plan.x - pl.position.x, this.plan.z - pl.position.z) < CENTER_FROM) return false;
    pl.goTo(new THREE.Vector3(this.plan.x, 0, this.plan.z), 0.2, null, { slow: true });
    this.walk = pl.auto;
    return true;
  }
}
