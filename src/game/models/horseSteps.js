// Les sabots du cheval réaliste tenus au sol, après ses clips d'allures (horseReal.js) : en appui, la pince reste où elle
// s'est posée dans le monde — les clips, calés pour la ligne droite, laissaient glisser les quatre sabots dans un virage,
// au départ et à l'arrêt — ; tourné sur place, il se replace d'un petit pas, un sabot après l'autre. Et il se couche dans
// le virage, l'encolure tournée vers où il va. Mesures : tests/horseSteps.test.js.

import * as THREE from 'three';

export const STEPS = {
  ground: 0.014, // (m, cheval de taille 1 : sole plus basse, le sabot est posé)
  air: 0.1, // (sole plus haute, il est libre)
  reach: 0.34, // (m : écart le plus grand rattrapé ; au-delà, il est ramené sous lui)
  late: 0.27, // (m : resté trop loin derrière au départ, il se lève au lieu d'être traîné)
  hop: 0.22, // (s : ce pas de rattrapage)
  lost: 0.8, // (m : écart d'un cheval qu'on vient de déplacer)
  far: 0.06, // (à l'arrêt, écart qui demande un pas)
  time: 0.36, // (s : un pas de replacement)
  lift: 0.075, // (m : hauteur du sabot pendant ce pas)
  lead: 0.3, // (s : il pose le sabot en avance sur la rotation)
  twist: 0.4, // (rad : le membre tourne sur lui-même, le sabot posé garde son cap)
};
export const BEND = { gain: 0.24, max: 0.34, head: 0.45, lean: 0.55, leanMax: 0.16 };
const GRAVITY = 9.8;
const HOOF_X = 0.13; // (m : écart d'un sabot à l'axe du cheval)
const LEAD_MAX = 0.27;
const SEEN_FROM = 26; // (m : plus loin, les pieds ne se voient pas)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (k) => k * k * (3 - 2 * k);

const _leg = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _j = new THREE.Vector3();
const _w = new THREE.Vector3();
const _r = new THREE.Vector3();
const _joints = new Float64Array(8); // (y, z) : épaule ou hanche, coude ou grasset, genou ou jarret, boulet
const _ang = new Float64Array(3);
const _step = new Float64Array(3);
const _q = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const makeLeg = () => ({ held: false, x: 0, z: 0, yaw: 0, cx: 0, cz: 0, cyaw: 0, step: -1, fx: 0, fz: 0, fyaw: 0, down: false, on: 0, stance: 0.2 });

/** Inclinaison dans un virage (rad, rotation z de la racine) : vers l'intérieur, plus il va vite, plus il se couche. */
export const leanInTurn = (v, turn) => clamp((-v * turn * BEND.lean) / GRAVITY, -BEND.leanMax, BEND.leanMax);

/** Matrice du membre (repère du cheval), et la place de ses articulations dans _joints (y, z). */
function legMatrix(md, l) {
  l.top.updateMatrix();
  l.pivot.updateMatrix();
  l.knee.updateMatrix();
  l.fetlock.updateMatrix();
  _j.copy(l.top.position).applyMatrix4(md.body.matrix);
  _joints[0] = _j.y;
  _joints[1] = _j.z;
  _leg.multiplyMatrices(md.body.matrix, l.top.matrix);
  _j.copy(l.pivot.position).applyMatrix4(_leg);
  _joints[2] = _j.y;
  _joints[3] = _j.z;
  _leg.multiply(l.pivot.matrix);
  _j.copy(l.knee.position).applyMatrix4(_leg);
  _joints[4] = _j.y;
  _joints[5] = _j.z;
  _leg.multiply(l.knee.matrix);
  _j.copy(l.fetlock.position).applyMatrix4(_leg);
  _joints[6] = _j.y;
  _joints[7] = _j.z;
  return _leg.multiply(l.fetlock.matrix);
}

const IK_WEIGHT = [0.3, 1, 1]; // (l'épaule ou la hanche bouge peu : surtout coude et genou, grasset et jarret)
const IK_DAMP = 0.0012;
const IK_STEPS = 6;
/**
 * Amène la pince de (y, z) à (ty, tz) dans le plan du membre, en pliant ses trois articulations le moins possible (moindres
 * carrés amortis, sur des nombres : aucune matrice refaite en chemin) ; le sabot garde son assiette, plus tip.
 */
function reachPlane(l, y, z, ty, tz, tip = 0) {
  const P = _joints;
  // On vise avec le boulet : le sabot, qui garde son assiette (plus tip), suit sans tourner.
  const ry = y - P[6];
  const rz = z - P[7];
  ty -= ry * Math.cos(tip) - rz * Math.sin(tip);
  tz -= ry * Math.sin(tip) + rz * Math.cos(tip);
  y = P[6];
  z = P[7];
  const turnFrom = (k, a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const oy = P[k * 2];
    const oz = P[k * 2 + 1];
    const spin = (py, pz) => [oy + (py - oy) * c - (pz - oz) * s, oz + (py - oy) * s + (pz - oz) * c];
    for (let j = k + 1; j < 3; j++) [P[j * 2], P[j * 2 + 1]] = spin(P[j * 2], P[j * 2 + 1]);
    [y, z] = spin(y, z);
    _ang[k] += a;
  };
  _ang.fill(0);
  // (membre presque droit : on amorce le pli dans le bon sens, genou vers l'arrière, jarret vers l'avant)
  const up = ty - y;
  if (up > 0.002) {
    const a = Math.min(0.9, Math.sqrt((8 * up) / Math.max(0.3, P[0] - y))) * (l.front ? 1 : -0.5);
    turnFrom(1, -a * 0.5);
    turnFrom(2, a);
  }
  for (let it = 0; it < IK_STEPS; it++) {
    const ey = ty - y;
    const ez = tz - z;
    if (ey * ey + ez * ez < 1e-7) break;
    let a = IK_DAMP;
    let b = 0;
    let d = IK_DAMP;
    for (let k = 0; k < 3; k++) {
      const jy = -(z - P[k * 2 + 1]);
      const jz = y - P[k * 2];
      a += IK_WEIGHT[k] * jy * jy;
      b += IK_WEIGHT[k] * jy * jz;
      d += IK_WEIGHT[k] * jz * jz;
    }
    const det = a * d - b * b;
    const uy = (d * ey - b * ez) / det;
    const uz = (a * ez - b * ey) / det;
    for (let k = 0; k < 3; k++) _step[k] = IK_WEIGHT[k] * (-(z - P[k * 2 + 1]) * uy + (y - P[k * 2]) * uz);
    for (let k = 0; k < 3; k++) turnFrom(k, clamp(_step[k], -0.35, 0.35));
  }
  l.top.rotateX(_ang[0]);
  l.pivot.rotateX(_ang[1]);
  l.knee.rotateX(_ang[2]);
  l.fetlock.rotateX(tip - _ang[0] - _ang[1] - _ang[2]);
}

/** Tourne tout le membre sur lui-même (axe vertical du cheval). */
function twistLeg(md, l, yaw) {
  if (Math.abs(yaw) < 1e-3) return;
  l.top.quaternion.premultiply(_q.setFromAxisAngle(_up, yaw));
}

/** Amène la pince p à (x, z) exactement : tout le membre tourne à l'épaule ou à la hanche (repère du cheval). */
function swingLeg(md, l, p, x, z) {
  _j.copy(l.top.position).applyMatrix4(md.body.matrix);
  _r.subVectors(p, _j);
  const R = _r.length();
  const dx = x - _j.x;
  const dz = z - _j.z;
  const flat = dx * dx + dz * dz;
  if (flat >= R * R * 0.8) return;
  _w.set(dx, -Math.sqrt(R * R - flat), dz).divideScalar(R);
  _q.setFromUnitVectors(_r.divideScalar(R), _w);
  _qb.copy(md.body.quaternion);
  l.top.quaternion.premultiply(_qb).premultiply(_q).premultiply(_qb.invert());
}

export class HorseSteps {
  constructor(model) {
    this.model = model;
    this.legs = model.legs.map(makeLeg);
    this.bend = 0;
    this.turn = 0;
    this.lastStep = 0;
    /** Sabots posés à cette image (numéros des membres) : traces et poussière, src/game/groundTracks.js. */
    this.landed = [];
  }

  /** L'encolure regarde vers où il va (avant les membres : elle ne les bouge pas). */
  bendNeck(dt, st) {
    this.turn += ((st.turn ?? 0) - this.turn) * (1 - Math.exp(-dt * 7));
    const want = clamp(this.turn * BEND.gain, -BEND.max, BEND.max);
    this.bend += (want - this.bend) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.bend) < 1e-3) return;
    const md = this.model;
    md.neck.quaternion.premultiply(_q.setFromAxisAngle(_up, this.bend));
    md.head.quaternion.premultiply(_q.setFromAxisAngle(_up, this.bend * BEND.head));
  }

  release() {
    for (const s of this.legs) {
      s.held = false;
      s.step = -1;
      s.cx = s.cz = s.cyaw = 0;
    }
  }

  /** Une image, la racine du cheval déjà à sa place. st : { v, moving, turn } comme RealHorseAnim.update ; lean : inclinaison dans le virage. */
  update(dt, st, dist = 0, lean = 0) {
    const md = this.model;
    this.landed.length = 0;
    this.bendNeck(dt, st);
    if (dist > SEEN_FROM) {
      this.release();
      return;
    }
    md.root.updateWorldMatrix(true, false);
    _inv.copy(md.root.matrixWorld).invert();
    // (couché dans le virage : le tronc descend un peu, le membre intérieur se plie, l'extérieur se tend)
    this.slope = Math.tan(lean);
    this.drop = HOOF_X * Math.abs(this.slope);
    md.body.position.y -= this.drop;
    md.body.updateMatrix();
    const m = md.root.matrixWorld.elements;
    this.yaw = Math.atan2(m[8], m[10]);
    const still = !st.moving;
    if (still) this.askStep();
    for (let i = 0; i < 4; i++) {
      const l = md.legs[i];
      const s = this.legs[i];
      if (still) this.standLeg(l, s, i, dt);
      else this.moveLeg(l, s, i, dt);
    }
  }

  /** Où est la pince de la pose du moment (repère du cheval : _p). */
  toe(l) {
    _p.copy(l.solePts[0]).applyMatrix4(legMatrix(this.model, l));
    this.clipY = _p.y + this.drop; // (sa hauteur dans le clip)
    return _p;
  }

  /** La pince (_p) déplacée de l'écart rattrapé et levée de lift : le membre se plie ou se tend, puis pivote. */
  shift(l, s, lift = 0) {
    const md = this.model;
    const x = _p.x + s.cx;
    const z = _p.z + s.cz;
    // (couché dans le virage, le sol monte d'un côté et descend de l'autre dans son repère ; et un membre écarté de côté
    // doit s'allonger pour toucher encore le sol)
    const hipX = _j.copy(l.top.position).applyMatrix4(md.body.matrix).x;
    const side = x - hipX;
    const was = _p.x - hipX;
    const H = Math.max(0.4, _joints[0] - _p.y);
    const spread = (side * side - was * was) / (2 * H);
    reachPlane(l, _p.y, _p.z, this.clipY + lift - x * this.slope - spread, z, lift * 4);
    _p.copy(l.solePts[0]).applyMatrix4(legMatrix(md, l));
    swingLeg(md, l, _p, x, z);
  }

  hold(s, x, z) {
    _w.set(x, 0, z).applyMatrix4(this.model.root.matrixWorld);
    s.x = _w.x;
    s.z = _w.z;
    s.yaw = this.yaw + s.cyaw;
    s.held = true;
  }

  /** Tourne le membre posé pour que son sabot garde son cap (avant de mesurer où est la pince). */
  twist(l, s, dt) {
    if (s.held) {
      const d = s.yaw - this.yaw;
      s.cyaw = clamp(Math.atan2(Math.sin(d), Math.cos(d)), -STEPS.twist, STEPS.twist);
    } else s.cyaw *= Math.exp(-dt * 12);
    twistLeg(this.model, l, s.cyaw);
  }

  /**
   * Écart entre la place tenue et la pince (_p). Hors de portée, le sabot est ramené sous lui peu à peu ; très loin (le
   * cheval vient d'être déplacé), d'un coup.
   */
  follow(s) {
    _w.set(s.x, this.model.root.matrixWorld.elements[13], s.z).applyMatrix4(_inv);
    s.cx = _w.x - _p.x;
    s.cz = _w.z - _p.z;
    const d = Math.hypot(s.cx, s.cz);
    if (d < STEPS.reach) return;
    const k = d > STEPS.lost ? 0 : (STEPS.reach * 0.92) / d;
    s.cx *= k;
    s.cz *= k;
    this.hold(s, _p.x + s.cx, _p.z + s.cz);
  }

  /** Vrai si le sabot posé est resté trop loin de sa place (départ), ou s'il est déjà en train de la rattraper. */
  isLate(s) {
    if (s.step >= 0) return true;
    if (!s.held) return false;
    _w.set(s.x, this.model.root.matrixWorld.elements[13], s.z).applyMatrix4(_inv);
    const d = Math.hypot(_w.x - _p.x, _w.z - _p.z);
    return d > STEPS.late && d < STEPS.lost;
  }

  /** Le petit pas de rattrapage : le sabot se lève et revient à sa place dans l'allure. */
  catchUp(l, s, i, dt) {
    if (s.step < 0) {
      this.follow(s);
      s.step = 0;
      s.fx = s.cx;
      s.fz = s.cz;
    }
    s.step = Math.min(1, s.step + dt / STEPS.hop);
    const k = 1 - smooth(s.step);
    s.cx = s.fx * k;
    s.cz = s.fz * k;
    this.hold(s, _p.x + s.cx, _p.z + s.cz);
    this.shift(l, s, STEPS.lift * Math.sin(Math.PI * s.step));
    if (s.step < 1) return;
    s.step = -1;
    s.on = 0;
    s.down = true;
    this.landed.push(i);
  }

  moveLeg(l, s, i, dt) {
    this.twist(l, s, dt);
    this.toe(l);
    if (this.clipY < STEPS.ground && this.isLate(s)) {
      this.catchUp(l, s, i, dt);
      return;
    }
    s.step = -1;
    if (this.clipY < STEPS.ground) {
      s.on = s.held ? s.on + dt : 0;
      if (!s.held) {
        this.hold(s, _p.x + s.cx, _p.z + s.cz);
        if (!s.down) this.landed.push(i);
      }
      s.down = true;
      this.follow(s);
      this.shift(l, s);
      return;
    }
    if (s.held) s.stance = clamp(s.on, 0.06, 0.8); // (combien de temps il est resté posé : la prochaine fois, à peu près autant)
    s.held = false;
    if (this.clipY > STEPS.air * 0.3) s.down = false;
    // En l'air : l'écart s'efface, et le sabot se prépare à se poser en avance sur le virage, de la moitié du chemin que
    // le corps fera en tournant pendant l'appui.
    const k = 1 - Math.exp(-dt * 12);
    const lead = s.stance * 0.5;
    s.cx += (clamp(this.turn * _p.z * lead, -LEAD_MAX, LEAD_MAX) - s.cx) * k;
    s.cz += (clamp(-this.turn * _p.x * lead, -LEAD_MAX, LEAD_MAX) - s.cz) * k;
    if (Math.abs(s.cx) + Math.abs(s.cz) + Math.abs(this.slope) > 1e-3) this.shift(l, s);
  }

  /** À l'arrêt, le sabot le plus loin de sa place demande un pas (un à la fois, deux quand il tourne vite). */
  askStep() {
    const fast = Math.abs(this.turn) > 0.7;
    let busy = 0;
    for (const s of this.legs) if (s.step >= 0) busy += s.step < (fast ? 0.5 : 0.85) ? 1 : 0;
    if (busy) return;
    let best = null;
    let need = STEPS.far;
    for (const s of this.legs) {
      const n = Math.max(Math.hypot(s.cx, s.cz), Math.abs(s.cyaw) * 0.25);
      if (s.step < 0 && s.held && n > need) {
        need = n;
        best = s;
      }
    }
    if (!best) return;
    best.step = 0;
    best.fx = best.cx;
    best.fz = best.cz;
    best.fyaw = best.cyaw;
  }

  standLeg(l, s, i, dt) {
    let lift = 0;
    if (s.step >= 0) {
      s.step = Math.min(1, s.step + (dt / STEPS.time) * (Math.abs(this.turn) > 0.7 ? 1.35 : 1));
      lift = STEPS.lift * Math.sin(Math.PI * s.step);
      const k = smooth(s.step);
      s.cyaw = s.fyaw + (clamp(this.turn * STEPS.lead * 0.6, -0.25, 0.25) - s.fyaw) * k;
      twistLeg(this.model, l, s.cyaw);
      this.toe(l);
      const tx = clamp(this.turn * _p.z * STEPS.lead, -0.16, 0.16);
      const tz = clamp(-this.turn * _p.x * STEPS.lead, -0.16, 0.16);
      s.cx = s.fx + (tx - s.fx) * k;
      s.cz = s.fz + (tz - s.fz) * k;
      this.hold(s, _p.x + s.cx, _p.z + s.cz);
      if (s.step >= 1) {
        s.step = -1;
        this.landed.push(i);
      }
    } else {
      this.twist(l, s, dt);
      this.toe(l);
      if (!s.held) this.hold(s, _p.x + s.cx, _p.z + s.cz);
      this.follow(s);
    }
    if (lift || Math.abs(s.cx) + Math.abs(s.cz) > 1e-4) this.shift(l, s, lift);
  }
}
