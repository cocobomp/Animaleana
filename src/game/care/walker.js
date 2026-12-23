// 🐾 Mener un animal sur le sol d'une scène de soin : il va d'un point à l'autre à son allure, en courbe, ralentit pour
// s'arrêter, et se tourne en piétinant. Le même meneur pour toutes les espèces : chien, chat, lapin (petStage.js) et
// moutons, chèvres, vaches (ruminant.js) par mood.drive ; le cheval (stage.js) par sa vitesse (st.v).

const WALK = 0.78; // (m/s pour un animal de 1 m de long ; × √longueur : un cheval marche plus vite qu'un chat)
const ACCEL = 3.2;
const ARRIVED = 0.03;
const TURN = { small: 3.6, big: 1.7 }; // (rad/s au plus : un cheval se tourne moins vite qu'un lapin)
const BIG = 1.4; // (m)
const TURN_STEP = 0.22; // (il piétine pour se tourner sur place : part de son pas)
const FACING = 0.05;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Walker {
  /** unit : la scène (son animal) ou un acteur (duo.js). */
  constructor(unit) {
    const h = unit.holder;
    this.unit = unit;
    this.x = h.position.x;
    this.z = h.position.z;
    this.heading = h.rotation.y;
    this.v = 0;
    this.goal = null;
    const { min, max } = unit.box;
    this.len = Math.max(0.12, max.x - min.x, max.z - min.z);
    this.pace = WALK * Math.sqrt(this.len);
    this.turnMax = this.len > BIG ? TURN.big : TURN.small;
  }

  /** Posé là, sans marcher. */
  place(x, z, heading = this.heading) {
    Object.assign(this, { x, z, heading, v: 0, goal: null });
    this.apply(0);
  }

  /** Aller à (x, z), k fois son pas ; face : le cap une fois arrivé ; through : il ne s'arrête pas (un point de passage). */
  go(x, z, { k = 1, face = null, through = false, play = false } = {}) {
    this.goal = { x, z, k, face, through, play };
    return this;
  }

  /** Se tourner sur place. */
  turn(face) {
    return this.go(this.x, this.z, { face });
  }

  get isThere() {
    return !this.goal;
  }

  update(dt) {
    const g = this.goal;
    let want = 0;
    let turning = 0;
    if (g) {
      const dx = g.x - this.x;
      const dz = g.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d > ARRIVED * Math.max(1, this.len) && !g.arrived) {
        const diff = wrap(Math.atan2(dx, dz) - this.heading);
        turning = this.steer(diff, dt);
        // (il ralentit pour tourner, et en arrivant)
        const ahead = Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(diff))));
        const brake = g.through ? 1 : Math.min(1, d / (this.len * 0.45) + 0.18);
        want = this.pace * g.k * ahead * brake;
        if (g.through && d < this.len * 0.4) this.goal = null;
      } else {
        g.arrived = true;
        const diff = g.face === null ? 0 : wrap(g.face - this.heading);
        if (Math.abs(diff) < FACING) this.goal = null;
        else turning = this.steer(diff, dt);
      }
    }
    this.v += Math.max(-ACCEL * dt * this.pace * 2, Math.min(ACCEL * dt * this.pace, want - this.v));
    this.x += Math.sin(this.heading) * this.v * dt;
    this.z += Math.cos(this.heading) * this.v * dt;
    this.apply(turning, g?.play);
  }

  steer(diff, dt) {
    const max = this.turnMax * (this.v > this.pace * 1.3 ? 1.35 : 1);
    const step = Math.sign(diff) * Math.min(Math.abs(diff), Math.min(max, Math.abs(diff) * 3 + 0.25) * dt);
    this.heading = wrap(this.heading + step);
    return dt > 0 ? step / dt : 0;
  }

  /** L'écrit pour l'animation de son espèce. */
  apply(turning = 0, play = false) {
    const { unit } = this;
    const scale = Math.max(0.15, unit.double.scale);
    const speed = Math.max(this.v, Math.abs(turning) > 0.3 ? this.pace * TURN_STEP : 0);
    unit.holder.position.set(this.x, unit.holder.position.y, this.z);
    unit.holder.rotation.y = this.heading;
    if (unit.a.species === 'horse') {
      unit.st.v = speed / scale;
      unit.st.moving = speed > 0.08;
      unit.st.turn = turning;
      return;
    }
    unit.mood.drive = { x: this.x, z: this.z, speed, heading: this.heading, play };
  }
}
