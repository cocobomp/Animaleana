// 🎥 Elle vient de descendre (tests/mountMove.test.js) : la vue garde son cheval avec elle, entiers tous les deux, jusqu'à ce
// qu'elle ou lui s'en aille. Avant, il était coupé au bord d'un téléphone tenu debout.

/** (m) Elle est partie quand elle a marché de ça ; lui, quand il est à plus de ça d'elle. */
const GONE = { walked: 0.8, apart: 3 };

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class AfterRide {
  constructor() {
    this.horse = null;
    this.from = { x: 0, z: 0 };
  }

  start(horse, { x, z }) {
    this.horse = horse;
    this.from = { x, z };
  }

  /** Ce que la caméra cadre à cette image (CameraRig.focus), ou null. */
  shot({ mount, position }) {
    const { horse } = this;
    if (!horse) return null;
    const isGone = mount || horse.inside || between(position, this.from) > GONE.walked || between(position, horse.position) > GONE.apart;
    if (isGone) this.horse = null;
    return isGone ? null : { pair: horse.position, side: true, scale: horse.scale ?? 1 };
  }
}
