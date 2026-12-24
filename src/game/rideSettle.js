// 🎥 En selle, la vue rejoint le dos du cheval d'un seul mouvement, parti et arrivé en douceur : quand on vient de monter,
// ou quand le doigt a lâché la vue tournée loin de lui. Le joystick tourne avec elle (CameraRig.yaw) : pousser en avant,
// c'est aller là où le cheval regarde.

const TIME = 1.4; // (s) la durée du geste de monter

const smooth = (t) => t * t * (3 - 2 * t);

export class RideSettle {
  constructor() {
    this.left = 0;
  }

  get isOn() {
    return this.left > 0;
  }

  start() {
    this.left = TIME;
  }

  stop() {
    this.left = 0;
  }

  /** La part de l'écart qui reste à parcourir pendant cette image (0 à 1) : le cheval peut tourner pendant ce temps. */
  step(dt) {
    if (!this.isOn) return 0;
    const before = smooth(1 - this.left / TIME);
    this.left = Math.max(0, this.left - dt);
    // (un reste d'arrondi, des milliardièmes de seconde : 0 / 0 perdait la vue pour toujours, l'écran restait noir)
    if (before >= 1) return 1;
    return (smooth(1 - this.left / TIME) - before) / (1 - before);
  }
}
