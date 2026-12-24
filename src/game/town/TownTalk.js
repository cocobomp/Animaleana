// 💬 Un passant t'aborde de temps en temps, gentiment : une bulle, une réponse, et ton animal est tout content. Jamais deux
// à la fois ; si tu t'éloignes, il continue son chemin. Règles : TALK et pickTalk (src/sim/town.js).

import * as THREE from 'three';

import { pickTalk, pleasePet, TALK } from '../../sim/town.js';
import { sayBubble } from '../../ui/townTalk.js';
import { isCovered } from './inFront.js';

const HEAD = { adult: 1.95, child: 1.62 }; // (m) : au-dessus de la tête
const BYE_S = 2.4; // (s)
const HAPPY_S = 5;
const CALL_S = 9; // (s) : touché du doigt de loin, il l'attend
const FINGER = 0.35; // (m) : autour de lui, le toucher compte aussi (un passant est plus mince qu'un doigt)
const IN_VIEW = 0.82; // (part de l'écran, du milieu au bord) : on ne parle qu'à quelqu'un qu'on voit

export class TownTalk {
  constructor(game, people) {
    this.game = game;
    this.people = people;
    this.wait = TALK.first;
    this.last = null;
    this.hasShownWay = false; // (« l'animalerie, c'est là-bas » : une seule fois)
    this.now = null; // { who, id, pet, left, bubble, isBye }
    this.called = null; // touché du doigt, il l'attend : { who, left }
    this.at = new THREE.Vector3();
  }

  update(dt) {
    if (this.now) this.follow(dt);
    else if (this.called) this.standBy(dt);
    else if ((this.wait -= dt) <= 0) this.seek();
  }

  /** Quelqu'un tout près, debout, et elle ne court pas : il lui parle. */
  seek() {
    const g = this.game;
    if (g.ui.isBlocking() || g.ui.panel || g.interiors.inside) return;
    const p = g.player.position;
    const near = this.people.filter((w) => !w.seat && !w.isHeld && w.position.distanceTo(p) < TALK.near && this.isSeen(w));
    if (near.length) this.open(near.sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]);
  }

  isSeen(who) {
    const { x, y, z } = this.mouthOf(who);
    return z < 1 && Math.abs(x) < IN_VIEW && Math.abs(y) < IN_VIEW;
  }

  /** Au-dessus de sa tête, sur l'écran (de -1 à 1). */
  mouthOf(who) {
    this.at.copy(who.position);
    this.at.y += who.isAdult ? HEAD.adult : HEAD.child;
    return this.at.project(this.game.camera);
  }

  open(who) {
    const g = this.game;
    const { id, pet } = pickTalk({ pets: g.animalsHere(), last: this.last, isLost: g.town.isFirstVisit && !this.hasShownWay });
    this.last = id;
    this.hasShownWay = true;
    who.isHeld = true;
    who.wave(1.6);
    this.now = { who, id, pet, left: TALK.shown, bubble: sayBubble({ id, pet, onAnswer: () => this.answer() }) };
  }

  /** Elle a répondu : son animal frétille, le passant dit au revoir. */
  answer() {
    const { pet, bubble, id } = this.now;
    this.now.left = BYE_S;
    bubble.bye(id, pet);
    if (!pet) return;
    pleasePet(pet);
    const e = this.game.entities.get(pet.id);
    if (!e) return;
    e.happyFor = HAPPY_S;
    e.emit('💕', 3);
    e.speak('happy', 2);
  }

  follow(dt) {
    const { who, bubble } = this.now;
    const g = this.game;
    this.now.left -= dt;
    who.isHeld = true; // (son chien, qui a fini de dire bonjour, ne l'emmène pas)
    who.face(g.player.position, dt);
    const isFar = who.position.distanceTo(g.player.position) > TALK.leave;
    if (this.now.left <= 0 || isFar || g.interiors.inside) {
      this.close();
      return;
    }
    const { x, y, z } = this.mouthOf(who);
    bubble.place(((x + 1) / 2) * window.innerWidth, ((1 - y) / 2) * window.innerHeight, z < 1 && !g.ui.isBlocking() && !g.ui.panel);
  }

  close() {
    this.now.who.isHeld = false;
    this.now.bubble.close();
    this.now = null;
    this.wait = TALK.every;
  }

  /** Il l'attend, tourné vers elle : il parle dès qu'elle est près ; si elle ne vient pas, il continue son chemin. */
  standBy(dt) {
    const g = this.game;
    const { who } = this.called;
    this.called.left -= dt;
    who.isHeld = true;
    who.face(g.player.position, dt);
    const isOver = this.called.left <= 0 || !!g.interiors.inside;
    const isNear = who.position.distanceTo(g.player.position) < TALK.near;
    if (!isOver && !isNear) return;
    this.release();
    if (!isOver) this.open(who);
  }

  release() {
    if (this.called) this.called.who.isHeld = false;
    this.called = null;
  }

  /** Le passant sous le doigt, ou juste à côté. */
  under({ ray }) {
    let best = null;
    let bestD = FINGER ** 2;
    for (const w of this.people) {
      this.at.copy(w.position);
      this.at.y += w.isAdult ? HEAD.adult : HEAD.child;
      const d = ray.distanceSqToSegment(w.position, this.at);
      if (d < bestD) [best, bestD] = [w, d];
    }
    return best;
  }

  /** Touché du doigt : il s'arrête et lui répond ; elle s'approche. */
  onTap(raycaster) {
    if (this.now) return false;
    const who = this.under(raycaster);
    if (!who || isCovered(this.game, raycaster, raycaster.ray.origin.distanceTo(who.position))) return false;
    if (who.seat) {
      who.wave(2);
      return true;
    }
    this.release();
    this.called = { who, left: CALL_S };
    this.game.walkTo(who.position, TALK.beside, null, true);
    return true;
  }

  dispose() {
    this.now?.bubble.close();
    this.now = null;
    this.called = null;
  }
}
