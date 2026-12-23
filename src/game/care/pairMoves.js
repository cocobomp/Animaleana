// 💕 Deux animaux ensemble dans une scène de soin (la rencontre : src/ui/minigames/meet3d.js) : face à face, nez contre
// nez, l'un autour de l'autre, à se courir après, ou côte à côte. Leur place, leurs regards, leur façon d'inviter à jouer.

import { Walker } from './walker.js';

export const EAST = Math.PI / 2; // (le nez vers la droite de l'image)
export const WEST = -Math.PI / 2;
const LEAN = { small: 0.3, big: 0.2, from: 1.5 }; // (côte à côte, la tête penchée vers l'autre ; moins pour un grand)
const SIDE_BY_SIDE = { body: 0.62, most: 0.3 }; // (la part de sa largeur qui les sépare, au plus, m)
const AHEAD = { body: 0.55, more: 0.18, most: 0.9 }; // (le point du rond qu'il vise, devant lui)
const CATCH_UP = 0.4; // (au plus : il allonge ou retient son pas pour rester à l'opposé)
const SIDE = 0.4;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Pair {
  /** members : [{ unit, a, shape (castShape.js) }] ; mid : le milieu, au sol ({ x, z }). */
  constructor(members, mid) {
    this.mid = mid;
    this.members = members;
    for (const p of members) p.walk = new Walker(p.unit);
    this.len = members.reduce((s, p) => s + p.shape.len, 0) / members.length;
    this.tall = Math.max(...members.map((p) => p.shape.h));
    this.watch = 0;
  }

  update(dt) {
    for (const p of this.members) p.walk.update(dt);
    this.lookAtEachOther(this.watch);
  }

  other(p) {
    return this.members[p === this.members[0] ? 1 : 0];
  }

  get isThere() {
    return this.members.every((p) => p.walk.isThere);
  }

  /** Face à face, les nez à gap l'un de l'autre : la place et le cap de chacun. */
  facing(gap) {
    const [p, q] = this.members;
    const { x, z } = this.mid;
    return [
      { p, x: x - p.shape.nose - gap / 2, z, face: EAST },
      { p: q, x: x + q.shape.nose + gap / 2, z, face: WEST },
    ];
  }

  /** Côte à côte, tournés vers nous, tête contre tête. */
  together() {
    const { x, z } = this.mid;
    const byX = [...this.members].sort((a, b) => a.walk.x - b.walk.x);
    const lean = this.len > LEAN.from ? LEAN.big : LEAN.small;
    return byX.map((p, i) => {
      const side = i ? 1 : -1;
      const apart = p.shape.nose * Math.sin(lean) + Math.min(p.shape.w * SIDE_BY_SIDE.body, SIDE_BY_SIDE.most);
      return { p, x: x + side * apart, z, face: -side * lean };
    });
  }

  goTo(places, k = 1) {
    for (const { p, x, z, face } of places) p.walk.go(x, z, { k, face });
  }

  /** Se tourner l'un vers l'autre, là où ils sont. */
  faceOff() {
    for (const p of this.members) p.walk.turn(p.walk.x <= this.other(p).walk.x ? EAST : WEST);
  }

  /** Debout, oreilles en avant, plus rien de spécial. */
  relax() {
    for (const p of this.members) Object.assign(p.unit.mood, { posture: null, action: null, sniff: false, nuzzle: 0, sad: false, ears: 'forward', frolic: false });
  }

  /** Ils se regardent (k : tout à fait, ou du coin de l'œil), même en marchant. */
  lookAtEachOther(k) {
    this.watch = k;
    for (const p of this.members) Object.assign(p.unit.mood, { look: this.other(p).unit.live('head'), lookAmt: k });
  }

  // ---------------------------------------------------------------- en rond

  angleOf(p) {
    return Math.atan2(p.walk.z - this.mid.z, p.walk.x - this.mid.x);
  }

  /** Ils tournent en rond, chacun d'un côté, dans le même sens. r : le rayon (en longueurs) ; k : leur allure. */
  orbit({ r, k }, play = false) {
    const R = r * this.len;
    const [p, q] = this.members;
    const lag = wrap(this.angleOf(p) + Math.PI - this.angleOf(q));
    this.advance(p, R, k, play);
    this.advance(q, R, k * (1 + Math.max(-CATCH_UP, Math.min(CATCH_UP, lag * 0.6))), play);
    this.watch = play ? 0.25 : 0.6;
  }

  advance(p, R, k, play) {
    const a = this.angleOf(p) + Math.min(AHEAD.most, (AHEAD.body * p.shape.len) / R + AHEAD.more);
    p.walk.go(this.mid.x + Math.cos(a) * R, this.mid.z + Math.sin(a) * R, { k, through: true, play });
  }

  /** L'un à gauche, l'autre à droite : le bon moment pour s'arrêter. */
  get isSideToSide() {
    return this.members.every((p) => Math.abs(Math.sin(this.angleOf(p))) < SIDE);
  }

  // ---------------------------------------------------------------- « tu joues ? »

  /** Le chien fait la révérence, le chat se tapit, le lapin saute de joie, les autres gambadent ou hochent la tête. */
  invite(p, on, time) {
    const { mood, model } = p.unit;
    const { species } = p.a;
    if (species === 'dog') mood.action = on ? 'bow' : null;
    else if (species === 'cat') mood.posture = on ? 'crouch' : null;
    else if (species === 'rabbit') {
      if (on && model.anim && !model.anim.oneShot && time % 1.4 < 0.1) model.anim.oneShot = 'binky';
    } else if (species === 'horse') mood.nod = on ? 0.9 : mood.nod;
    else mood.frolic = on;
  }
}
