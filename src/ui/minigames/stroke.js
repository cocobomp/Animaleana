// 🤚 Caresser du doigt dans une scène (la rencontre, la naissance) : la main suit le doigt, à plat sur le poil ; tant
// qu'on n'y touche pas, elle montre le geste d'elle-même, du garrot à la croupe.

import { Ray, Vector3 } from 'three';
import { StrokeHand } from '../../game/care/strokeHand.js';

const DEMO_AFTER = 1.1; // (s sans toucher : la main montre le geste)
const DEMO_TIME = 1.7;
const DEMO_REST = 0.5;
const STEP_MIN = 0.6; // (unités du cadre : un doigt immobile ne caresse pas)
const LINE_EVERY = 0.4; // (s)
const DOWN = new Vector3(0, -1, 0);
const CLOSER = [1, 0.8, 0.6, 0.4, 0.2, 0];
const BELOW_TOP = 0.12; // (part de sa hauteur : le geste passe un peu de notre côté, pas sur l'arête du dos)

const smooth = (k) => k * k * (3 - 2 * k);

export class Stroke {
  /**
   * shape : ses mesures (castShape.js) ; ends : le geste, du garrot à la croupe (en longueurs, depuis le milieu) ;
   * onStroke(part, p) : part de ce geste caressée d'un coup, et où ; unit : un autre animal de la scène (duo.js).
   */
  constructor(ctx, { shape, ends = [0.14, -0.26], onStroke, unit = null }) {
    Object.assign(this, { ctx, shape, ends, onStroke });
    this.sc = ctx.scene;
    this.unit = unit ?? this.sc;
    this.hand = new StrokeHand(this.sc, shape.len);
    this.lineAt = -1;
    this.last = null;
    this.idle = DEMO_AFTER * 0.5;
    this.demoT = 0;
    this.on = true;
  }

  /** Le doigt compte (on) ; sinon la main s'en va. */
  enable(on) {
    this.on = on;
    this.last = null;
    this.idle = 0;
    if (!on) this.hand.show(false);
  }

  /** La ligne du dos dans l'image, quelle que soit sa pose : deux rayons tombés d'en haut, le garrot et la croupe. */
  line() {
    const { sc, unit, shape } = this;
    if (this.lineAt >= 0 && sc.time - this.lineAt < LINE_EVERY) return this.lastLine;
    this.lineAt = sc.time;
    unit.holder.updateMatrixWorld(true);
    this.lastLine = this.ends.map((k) => this.backAt(k) ?? unit.holder.localToWorld(new Vector3()).setY(shape.h * 0.7));
    return this.lastLine;
  }

  /** Le dos à k longueurs du milieu ; assis ou en boule, il est plus court : on se rapproche jusqu'à le trouver. */
  backAt(k) {
    const { sc, unit, shape } = this;
    for (const part of CLOSER) {
      const from = unit.holder.localToWorld(new Vector3(0, 0, (k * part * shape.len) / unit.double.scale)).setY(shape.h * 2 + unit.holder.position.y);
      const hit = unit.proxy.hit(new Ray(from, DOWN), sc.time);
      if (hit) return hit.point.clone();
    }
    return null;
  }

  /** Les deux bouts du geste, dans l'image. */
  ends2d() {
    return this.line().map((p) => this.sc.project(p.clone().setY(p.y - this.shape.h * BELOW_TOP)));
  }

  /** La longueur à caresser, dans l'image (pour qu'un geste compte pareil sur un chaton et sur un cheval). */
  span() {
    const [a, b] = this.ends2d();
    return Math.max(60, Math.hypot(a.x - b.x, a.y - b.y));
  }

  /** Le doigt sur cet animal ? */
  hit(p) {
    return this.unit === this.sc ? this.sc.pickAnimal(p.x, p.y) : this.unit.pick(p.x, p.y);
  }

  touch(p, dt, now = false) {
    const hit = this.hit(p);
    if (hit) this.hand.put(hit.point, hit.normal, dt, now);
    return hit;
  }

  down(p) {
    if (!this.on) return;
    this.finger = p;
    this.last = p;
    this.idle = 0;
    this.touch(p, 1, true);
  }

  move(p, isDown) {
    if (!this.on || !isDown || !this.last) return;
    this.finger = p;
    const d = Math.hypot(p.x - this.last.x, p.y - this.last.y);
    if (d < STEP_MIN) return;
    this.last = p;
    this.idle = 0;
    if (this.hit(p)) this.onStroke(d / this.span(), p);
  }

  up() {
    this.last = null;
    this.finger = null;
    this.demoT = 0;
  }

  update(dt) {
    if (!this.on) return;
    if (this.finger) {
      this.touch(this.finger, dt);
      return;
    }
    this.idle += dt;
    if (this.idle < DEMO_AFTER) {
      if (this.idle > 0.35) this.hand.show(false);
      return;
    }
    this.demo(dt);
  }

  /** Le geste montré : un aller, une petite pause, et on recommence. */
  demo(dt) {
    const first = this.demoT === 0;
    this.demoT = (this.demoT + dt) % (DEMO_TIME + DEMO_REST);
    if (this.demoT > DEMO_TIME) {
      this.hand.show(false);
      return;
    }
    const [a, b] = this.ends2d();
    const k = smooth(this.demoT / DEMO_TIME);
    this.touch({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, dt, first || !this.hand.hand.visible);
  }

  get isShowing() {
    return this.on && !this.finger && this.idle >= DEMO_AFTER;
  }

  dispose() {
    this.hand.dispose();
  }
}
