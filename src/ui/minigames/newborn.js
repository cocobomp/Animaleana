// 🐣 Un nouveau-né dans la scène de la naissance (birth3d.js) : tout mouillé et tremblant sous sa couverture, il sèche sous
// la serviette, se laisse porter contre sa maman et tète. Le poulain et le veau essaient de se lever, retombent, et y
// arrivent ; puis ils marchent jusqu'à elle.

import { addActor } from '../../game/care/duo.js';
import { Walker } from '../../game/care/walker.js';
import { realLegPose } from '../../game/models/horseReal.js';
import { setSoaked } from '../../game/models/wetCoat.js';
import { shapeOf, trueBox } from './castShape.js';
import { settle } from './nestingMother.js';

const SHIVER = { rate: 31, amount: 0.014 };
const HOP = 0.4; // (porté : de combien on le soulève, en longueurs)
const GLIDE = 0.7; // (s)
const SUCK = 6.5; // (petits coups de tête par seconde, en radians)
const STAND = { up: 1.5, down: 0.55, wobble: 0.07 };
const BODY = 0.32; // (son appui sur la paille, devant et derrière son milieu : part de sa longueur)
/** La tête d'un poulain sous sa mère : l'encolure plonge, le nez remonte. */
const FOAL_NURSE = { neck: 0.5, head: -0.5 };

const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Newborn {
  /** ground(x, z) : la hauteur du nid où il est ; model : déjà construit (les tests). */
  constructor(sc, baby, { ground, model = null }) {
    this.sc = sc;
    this.baby = baby;
    this.ground = ground;
    this.isHorse = baby.species === 'horse';
    this.unit = addActor(sc, baby, { model });
    this.unit.holder.rotation.order = 'YXZ'; // (il se tourne, puis suit la pente du nid)
    this.shape = shapeOf(this.unit, this.isHorse ? trueBox(this.unit) : this.unit.box);
    this.walk = new Walker(this.unit);
    Object.assign(this, { wet: 0, lie: 1, lieWant: 1, held: 0, heldWant: 0, nursing: 0, isNursing: false, time: 0, glide: null });
    const { mood } = this.unit;
    mood.happy = 0.6;
    if (this.isHorse) mood.square = true;
    else mood.posture = 'lie';
    settle(this.unit);
    mood.pose = (dt) => this.pose(dt);
  }

  get len() {
    return this.shape.len;
  }

  get x() {
    return this.walk.x;
  }

  get z() {
    return this.walk.z;
  }

  show(on) {
    this.unit.holder.visible = on;
  }

  place(x, z, heading) {
    this.glide = null;
    this.walk.place(x, z, heading);
  }

  /** 0 : sec ; 1 : trempé. */
  soak(k) {
    this.wet = k;
    setSoaked(this.unit, k);
  }

  /** Dans nos mains (on le soulève un peu). */
  hold(on) {
    this.heldWant = on ? 1 : 0;
  }

  /** Il glisse doucement jusque-là, en arrondi. */
  glideTo({ x, z, heading }) {
    this.glide = { from: { x: this.x, z: this.z, heading: this.walk.heading }, x, z, turn: wrap(heading - this.walk.heading), k: 0 };
    this.heldWant = 0;
  }

  get isGliding() {
    return !!this.glide;
  }

  /** Il tète (couché contre elle, ou debout sous son flanc : y, la hauteur du trayon). */
  nurse(on, y = null) {
    this.isNursing = on;
    Object.assign(this.unit.mood, { nurse: on && y !== null, nurseY: y, happy: 1 });
  }

  /** Il se met debout (on), ou retombe. */
  stand(on) {
    this.lieWant = on ? 0 : 1;
    if (!this.isHorse) this.unit.mood.posture = on ? null : 'lie';
  }

  get isUp() {
    return this.lieWant === 0 && this.lie <= 0;
  }

  update(dt) {
    this.time += dt;
    const { glide: g } = this;
    if (g) {
      g.k = Math.min(1, g.k + dt / GLIDE);
      const k = smooth(g.k);
      this.walk.place(g.from.x + (g.x - g.from.x) * k, g.from.z + (g.z - g.from.z) * k, g.from.heading + g.turn * k);
      if (g.k >= 1) this.glide = null;
    } else this.walk.update(dt);
    this.held += (this.heldWant - this.held) * Math.min(1, dt * 9);
    this.nursing += ((this.isNursing ? 1 : 0) - this.nursing) * Math.min(1, dt * 3);
    const step = dt / (this.lieWant ? STAND.down : STAND.up);
    this.lie = Math.max(0, Math.min(1, this.lie + Math.sign(this.lieWant - this.lie) * Math.min(step, Math.abs(this.lieWant - this.lie))));
    const { mood } = this.unit;
    mood.nuzzle = this.nursing * (0.5 + 0.5 * Math.sin(this.time * SUCK));
    mood.chew = this.nursing;
  }

  /** Après l'animation de son espèce : couché (le poulain), dans nos mains, il tremble tant qu'il est mouillé. */
  pose() {
    const { unit, sc } = this;
    const { holder, model } = unit;
    const lying = smooth(this.lie);
    if (this.isHorse) {
      realLegPose(model, 'down', lying, holder);
      if (lying > 0) model.steps?.release?.();
      model.neck?.rotateX(FOAL_NURSE.neck * this.nursing * (1 - lying));
      model.head?.rotateX(FOAL_NURSE.head * this.nursing * (1 - lying));
    } else holder.position.y = 0;
    const hop = this.glide ? Math.sin(this.glide.k * Math.PI) * 0.22 : 0;
    this.restOnStraw((this.isHorse ? lying : 1), lying * (1 - Math.min(1, this.held + hop)));
    holder.position.y += (this.held * HOP + hop) * this.len;
    // (sur ses pattes toutes neuves, il tangue)
    const wobble = Math.sin(this.time * 5.2) * STAND.wobble * Math.sin(Math.PI * (1 - this.lie));
    holder.rotation.z = Math.sin(sc.time * SHIVER.rate) * SHIVER.amount * this.wet + wobble;
  }

  /** Couché sur la paille (flat), il en suit la pente : ses pieds ne traversent pas le bord du nid. k : combien il y pose. */
  restOnStraw(k, flat) {
    const { position: p, rotation } = this.unit.holder;
    const reach = BODY * this.len;
    const [dx, dz] = [Math.sin(rotation.y) * reach, Math.cos(rotation.y) * reach];
    const nose = this.ground(p.x + dx, p.z + dz);
    const tail = this.ground(p.x - dx, p.z - dz);
    p.y += Math.max(this.ground(p.x, p.z), (nose + tail) / 2) * k;
    rotation.x = Math.atan2(tail - nose, reach * 2) * k * flat;
  }

  /** Où est sa tête (monde), pour sa maman et les petits cœurs. */
  head() {
    return this.unit.live('head') ?? this.unit.holder.position.clone();
  }

  /** On le regarde de moins près : un pelage plus léger. */
  relax() {
    this.unit.model.setFurCloseUp?.(false);
  }

  dispose() {
    this.unit.remove();
  }
}
