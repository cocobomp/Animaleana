// 🎥 En selle, la vue rejoint le dos du cheval d'un seul mouvement, parti et arrivé en douceur : quand on vient de monter,
// ou quand le doigt a lâché la vue tournée loin de lui. Le joystick tourne avec elle (CameraRig.yaw) : pousser en avant,
// c'est aller là où le cheval regarde.

// (s) Un quart de tour dure à peu près le geste de monter ; un demi-tour prend son temps.
const TIME = { least: 0.9, perRadian: 0.45 };

const smooth = (t) => t * t * (3 - 2 * t);

export class RideSettle {
  constructor() {
    this.isStarting = false;
    this.time = 0;
    this.left = 0;
  }

  get isOn() {
    return this.isStarting || this.left > 0;
  }

  start() {
    this.isStarting = true;
  }

  stop() {
    this.isStarting = false;
    this.left = 0;
  }

  /** gap : l'écart (rad). La part de cet écart à parcourir pendant cette image (0 à 1) : le cheval peut tourner entre-temps. */
  step(dt, gap) {
    if (!this.isOn) return 0;
    if (this.isStarting) this.left = this.time = TIME.least + TIME.perRadian * Math.abs(gap);
    this.isStarting = false;
    const before = smooth(1 - this.left / this.time);
    this.left = Math.max(0, this.left - dt);
    // (un reste d'arrondi, des milliardièmes de seconde : 0 / 0 perdait la vue pour toujours, l'écran restait noir)
    if (before >= 1) return 1;
    return (smooth(1 - this.left / this.time) - before) / (1 - before);
  }
}
