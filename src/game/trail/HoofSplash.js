// Les chevaux qui passent le gué : des ronds dans l'eau à chaque sabot, et des gouttes sous ceux des autres cavaliers
// (celles du cheval qu'on monte viennent déjà de rideFeel.js, avec le bruit).

import { reducedMotion } from '../../ui/dom.js';

const STRIDE = 0.55; // (m entre deux sabots qui se posent)
const DROPS = 2;
const SPRAY = { drops: 5, force: 1.7 }; // (la gerbe de celui qui passe trop vite, à chaque sabot)
const HOOF = { front: 0.62, back: -0.62, side: 0.2 }; // (place d'un sabot, pour un cheval de taille 1)

export class HoofSplash {
  /** dust : les gouttes (rideFeel.js) ; brooks : les ruisseaux (brook.js). */
  constructor(dust, brooks) {
    Object.assign(this, { dust, brooks, steps: new Map() });
  }

  /** walkers : [{ id, position, heading, speed, scale, isOurs (le cheval qu'on monte) }], à chaque image. */
  update(walkers, dt) {
    if (reducedMotion() || !this.brooks.length) return;
    for (const walker of walkers) {
      const last = this.steps.get(walker.id) ?? 0;
      const now = last + (walker.speed / STRIDE) * dt;
      this.steps.set(walker.id, now);
      if (Math.floor(now) !== Math.floor(last)) this.step(walker, Math.floor(now) % 4);
    }
  }

  /** Le sabot n° leg se pose : s'il est dans l'eau, il y fait un rond. */
  step(walker, leg) {
    const { x, z, brook } = this.hoofAt(walker, leg);
    if (!brook) return;
    brook.ripple(x, z);
    if (!walker.isOurs) this.drops(walker, { x, z, brook }, { drops: DROPS, force: 1 });
  }

  /** walker traverse au trot : une gerbe sous chacun de ses sabots. */
  spray(walker) {
    if (reducedMotion()) return;
    for (let leg = 0; leg < 4; leg++) {
      const spot = this.hoofAt(walker, leg);
      if (spot.brook) this.drops(walker, spot, SPRAY);
    }
  }

  /** Où se pose le sabot n° leg, et le ruisseau qui y coule (absent : au sec). */
  hoofAt({ position, heading, scale }, leg) {
    const along = (leg % 2 ? HOOF.back : HOOF.front) * scale;
    const side = (leg < 2 ? HOOF.side : -HOOF.side) * scale;
    const x = position.x + Math.sin(heading) * along + Math.cos(heading) * side;
    const z = position.z + Math.cos(heading) * along - Math.sin(heading) * side;
    return { x, z, brook: this.brooks.find((b) => b.waterAt(x, z) !== null) };
  }

  /** Des gouttes sous un sabot. */
  drops({ heading, speed, scale }, { x, z, brook }, { drops, force }) {
    const y = brook.waterAt(x, z);
    for (let i = 0; i < drops; i++) this.dust.splash({ x, y, z, heading, force: force * Math.max(0.6, scale), speed });
  }
}
