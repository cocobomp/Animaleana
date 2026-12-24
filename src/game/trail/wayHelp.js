// Quand remontrer la grosse flèche, pur (tests/wayHelp.test.js) : tant qu'on suit le chemin, les panneaux suffisent. Elle
// revient si l'on s'en écarte, ou si l'on reste arrêté longtemps sans rien à faire.

const OFF = { far: 13, back: 6, after: 2.5 }; // (m du chemin : perdu au-delà, retrouvé en deçà ; s)
const STILL = { speed: 0.4, after: 9, moving: 3 }; // (m/s ; s à l'arrêt ; s de marche pour qu'elle s'en aille)

export class WayHelp {
  constructor() {
    Object.assign(this, { off: 0, still: 0, moving: 0, isLost: false, isStuck: false });
  }

  /** Une image : { away (m du chemin), speed (m/s), isBusy (une photo, une pause, un cavalier à aider) }. Vrai : la montrer. */
  step(dt, { away, speed, isBusy }) {
    if (isBusy) {
      Object.assign(this, { off: 0, still: 0, isLost: false, isStuck: false });
      return false;
    }
    this.off = away > OFF.far ? this.off + dt : 0;
    if (this.off > OFF.after) this.isLost = true;
    else if (away < OFF.back) this.isLost = false;
    const isStill = speed < STILL.speed;
    this.still = isStill ? this.still + dt : 0;
    this.moving = isStill ? 0 : this.moving + dt;
    if (this.still > STILL.after) this.isStuck = true;
    else if (this.moving > STILL.moving) this.isStuck = false;
    return this.isLost || this.isStuck;
  }
}
