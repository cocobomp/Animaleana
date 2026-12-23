// Ses sabots et les barres au sol : il lève les pieds au-dessus, et les pose entre deux barres, jamais dessus. Écrit après
// son animation, avec les outils de ses pas (HorseSteps : la pince tenue au sol, le membre qui se plie).
import { onCircle } from '../../sim/groundworkCircle.js';
import { BARS, footHeight, footShift, pastSpot } from '../../sim/groundworkProps.js';

const SWING = 0.36; // (s) le temps en l'air d'un sabot, tant qu'on ne l'a pas mesuré
const DAMP = 12; // (1/s) HorseSteps efface ses propres écarts à cette vitesse
const EASE = 16;
const WATCH = 2.6; // (m) plus loin des barres, rien à faire
const NONE = { cx: 0, cz: 0 };

export class Footwork {
  constructor(e) {
    this.e = e;
    this.legs = Array.from({ length: 4 }, (_, i) => ({ air: 0, swing: SWING, reach: i < 2 ? 0.72 : -0.1, add: 0, want: 0, wasHeld: true }));
  }

  /** move : son mouvement ; item : les barres posées (props.js), ou null. */
  update(dt, move, item) {
    const steps = this.e.model?.steps;
    if (!steps || item?.kind !== 'poles' || move.mode !== 'circle' || dt <= 0) return;
    const scale = this.e.scale ?? 1;
    const here = onCircle(move, item, 1).phi;
    const near = item.angles.map((a) => -pastSpot(here, a, move.dir, item.r)); // (m) chaque barre, devant lui
    if (Math.min(...near.map(Math.abs)) > WATCH * scale) return;
    for (let i = 0; i < 4; i++) this.leg(i, { dt, steps, near, scale, speed: Math.max(0, move.speed) });
  }

  leg(i, { dt, steps, near, scale, speed }) {
    const L = this.legs[i];
    const s = steps.legs[i];
    const l = this.e.model.legs[i];
    const z = steps.toe(l).z * scale; // (m) la pince, devant son milieu
    if (s.held) {
      if (!L.wasHeld) Object.assign(L, { swing: Math.min(0.7, Math.max(0.15, L.air)), reach: z - L.add, want: 0 });
      L.air = 0;
      L.add = 0;
      L.wasHeld = true;
      return;
    }
    L.wasHeld = false;
    L.air += dt;
    const lands = L.reach + speed * Math.max(0, L.swing - L.air); // (m) où il va tomber, devant son milieu
    const bar = near.reduce((a, b) => (Math.abs(b - lands) < Math.abs(a - lands) ? b : a));
    L.want = footShift(lands - bar, scale);
    const add = L.add + (L.want - L.add) * (1 - Math.exp(-dt * EASE));
    s.cz += (add - L.add * Math.exp(-dt * DAMP)) / scale;
    L.add = add;
    this.raise(l, steps, { z, near, scale });
  }

  /** Au-dessus d'une barre : le sabot monte. */
  raise(l, steps, { z, near, scale }) {
    const need = Math.max(...near.map((b) => footHeight(z - b, BARS.r * 2, scale))) / scale;
    const lift = need - steps.clipY;
    if (lift <= 0.004) return;
    const { slope, drop } = steps;
    steps.slope = 0;
    steps.drop = 0;
    steps.toe(l);
    steps.shift(l, NONE, lift);
    Object.assign(steps, { slope, drop });
  }
}
