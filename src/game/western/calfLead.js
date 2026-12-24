// Le veau au bout de la corde, de l'arrêt glissé au parc : le cheval s'arrête et recule d'un pas pour garder la corde
// tendue, on le ramène au trot ; devant le portillon, on lui enlève la corde, il contourne le cheval et rentre tout seul.
import { LEAD } from '../../sim/calves.js';
import { PEN, PEN_GATE } from './calfPen.js';

const CALM = 0.35; // (s : tout le monde est arrêté)
const STEP_BACK = { time: 0.9, speed: 0.75 }; // (s, m/s)
const GATE_STOP = 4.6; // (m entre le cheval et le portillon : il laisse la place au veau)
const CALF_NEAR = 2.6; // (m : ou bien le veau y est déjà)
const BESIDE = 1.75; // (m à côté du cheval, taille 1)
const TROT_IN = 2.7; // (m/s)
const VIEWS = {
  tight: { az: 0.5, back: 1.4, pitch: 0.2 }, // (la corde tendue, le veau au bout, au-dessus de l'encolure)
  lead: { az: 0.3, back: 3.2, pitch: 0.24 }, // (le veau suit : on le voit derrière)
  gate: { az: 0.45, back: 2.6, pitch: 0.2 },
};

const toGate = ({ x, z }) => Math.hypot(x - PEN_GATE.x, z - PEN_GATE.z);

export class CalfLead {
  constructor(session) {
    this.session = session;
    this.calf = null;
  }

  get isLeading() {
    return this.calf?.sim.mode === 'led';
  }

  take(calf) {
    calf.sim.mode = 'caught';
    this.calf = calf;
    this.calm = 0;
    this.back = 0;
    this.session.handling.look = VIEWS.tight;
  }

  /** Renvoie 'led' quand on repart, 'gate' quand le veau peut rentrer, sinon null. */
  update(dt, h) {
    const { sim } = this.calf;
    if (sim.mode === 'caught') return this.settle(dt, h, sim) ? this.start(sim) : null;
    return toGate(h) < GATE_STOP || toGate(sim) < CALF_NEAR ? 'gate' : null;
  }

  settle(dt, h, sim) {
    if (h.speed > 0.4 || sim.speed > 0.2) return false;
    const slack = LEAD.length - 0.3 - Math.hypot(h.x - sim.x, h.z - sim.z);
    if (slack > 0 && this.back < STEP_BACK.time) {
      this.back += dt;
      this.session.backUp(dt, STEP_BACK.speed);
      return false;
    }
    this.calm += dt;
    return this.calm > CALM;
  }

  start(sim) {
    const { handling } = this.session;
    sim.mode = 'led';
    handling.hold = false;
    handling.gait = 'trot';
    handling.look = VIEWS.lead;
    return 'led';
  }

  /** Le chemin du veau jusqu'au fond du parc (spot), autour du cheval s'il est derrière lui. */
  wayIn(h, [x, z]) {
    const { sim } = this.calf;
    const way = [{ x: PEN_GATE.x + 1.2, z: PEN_GATE.z }, { x: PEN_GATE.x - 1.3, z: PEN_GATE.z }, { x, z }];
    this.session.handling.look = VIEWS.gate;
    if (toGate(sim) > toGate(h)) way.unshift(this.beside(h, sim));
    return { way, speed: TROT_IN };
  }

  /** À côté du cheval, du côté où le veau est déjà, s'il y a la place. */
  beside(h, sim) {
    const right = { x: -Math.cos(h.heading), z: Math.sin(h.heading) };
    const lateral = (sim.x - h.x) * right.x + (sim.z - h.z) * right.z;
    const at = (s) => ({ x: h.x + right.x * s * BESIDE * h.scale, z: h.z + right.z * s * BESIDE * h.scale });
    const hasRoom = (p) => p.x > PEN.x1 + 0.8 && Math.abs(p.z) < -PEN.z0 - 0.9;
    const first = at(lateral >= 0 ? 1 : -1);
    return hasRoom(first) ? first : at(lateral >= 0 ? -1 : 1);
  }
}
