// L'examen vétérinaire en 3D : le vrai animal du joueur (même modèle que dans les scènes de soin : stage.js,
// petStage.js, ruminant.js) dans le cabinet du vétérinaire (clinic.js), les zones à examiner posées sur son corps
// (vetZones.js), les outils en 3D (vetProps.js) et les gestes du véto (vetGestures.js).
//
// La scène montre et mesure ; ce qui est normal ou non vient de src/sim/vetExam.js, appelé par le contrôleur
// (src/ui/vetExam.js) à travers hooks.measure(id, input). Pas de DOM ici : le cadre (src/ui/vetStage.js) pose la
// toile, dessine les repères par-dessus (overlay) et montre les boutons (hooks.buttons).
//
// hooks : { measure(id, input), hint(text, kind), sound(kind), buttons(list | null), doneOf(measure) }.

import * as THREE from 'three';
import { CareStage } from './stage.js';
import { PetStage } from './petStage.js';
import { care3dPossible } from './which.js';
import { RUMINANTS, RUMINANT_FIT } from './ruminant.js';
import { clinicSet } from './clinic.js';
import { handModel, avatarHand, aimHand } from './props.js';
import { propKit, stethoscope, thermometer, penLight, gumView, fleas, droplet, redGlow, attachAt } from './vetProps.js';
import { zoneSpots, pickZone, HEAD_ZONES, MIN_ZONE_R } from './vetZones.js';
import { GESTURES, startGesture } from './vetGestures.js';
import { TOOL_ZONES } from '../../sim/vetExam.js';
import { t, ta } from '../../i18n.js';
import { reducedMotion } from '../../ui/dom.js';

export const SMALL_SPECIES = ['dog', 'cat', 'rabbit'];
const PETS = ['dog', 'cat', 'rabbit'];
const VIEW_DIR = [0.28, 0.2, 1];
const WHOLE_PAD = 1.18;
const CAMERA_HALF = 0.45;
const CAMERA_HALF_REDUCED = 0.12;
const SNEEZE_EVERY = 5.5;
const HEADSHAKE_EVERY = 4.2;
const TEAR_DRIP = 0.6;
const HAND_REF = 0.3;
const HAND_MIN = 0.45;
const HAND_MAX = 1.2;
const HAND_LIFT = 0.014;
const GUM_SIZE = 0.42;

/** La scène de soin qui convient à cet animal (vrai modèle s'il est chargé ; sinon le modèle sculpté du jeu). */
function makeStage(o) {
  const a = o.a;
  const real = !!o.model || care3dPossible(a);
  const base = { game: o.game ?? null, a, entity: o.game?.entities?.get?.(a.id) ?? null, renderer: o.renderer ?? null, model: o.model ?? null };
  const set = (stage) => clinicSet(stage, { small: SMALL_SPECIES.includes(a.species) });
  if (real && PETS.includes(a.species)) return new PetStage({ ...base, set });
  if (real && RUMINANTS.includes(a.species)) {
    return new CareStage({ ...base, set, fit: RUMINANT_FIT, model: base.model ?? RUMINANT_FIT.model(a) });
  }
  return new CareStage({ ...base, set });
}

export class VetScene {
  /** o : { a, cs, hooks, demo (zones montrées, leçon), game, renderer (tests), model (tests) }. */
  constructor(o) {
    this.a = o.a;
    this.cs = o.cs;
    this.hooks = o.hooks ?? {};
    this.profile = o.game?.profile ?? null;
    this.demo = o.demo ?? null;
    this.tool = null;
    this.mode = 'idle';
    this.g = {};
    this.fx = [];
    this.time = 0;
    this.attempts = 0;
    this.pointer = { x: 0, y: 0, down: false };
    this.sc = makeStage(o);
    this.canvas = this.sc.canvas;
    try {
      this.build();
    } catch (e) {
      this.sc.dispose();
      throw e;
    }
  }

  build() {
    const sc = this.sc;
    // (un pivot autour de l'animal : il penche en avant ou en arrière quand il boite, voir tilt)
    this.rig = new THREE.Group();
    sc.scene.remove(sc.holder);
    this.rig.add(sc.holder);
    sc.scene.add(this.rig);
    this.rig.updateMatrixWorld(true);
    const L = { ...sc.marks, nose: sc.marks.nose ?? sc.live('nose') ?? sc.marks.muzzle };
    this.L = L;
    this.bh = Math.max(0.05, L.withers.y - L.belly.y);
    this.small = SMALL_SPECIES.includes(this.a.species);
    this.floorY = sc.decor?.floorY ?? 0;
    this.home = { x: sc.holder.position.x, y: sc.holder.position.y, z: sc.holder.position.z, scale: sc.holder.scale.clone() };
    this.spots = zoneSpots(L);
    // Chaque zone suit l'animal : celles de la tête suivent la tête, les autres le corps.
    const head = sc.model.head ?? null;
    this.anchors = {};
    for (const [id, s] of Object.entries(this.spots)) {
      const ref = head && HEAD_ZONES.includes(id) ? head : sc.holder;
      ref.updateWorldMatrix(true, false);
      this.anchors[id] = { ref, local: ref.worldToLocal(new THREE.Vector3(s.x, s.y, s.z)), r: s.r };
    }
    this.kit = propKit();
    this.buildTools();
    this.buildSigns();
    this.frameWhole(true);
  }

  buildTools() {
    const k = this.bh;
    const headLen = Math.max(0.04, this.L.nose.distanceTo(this.L.poll ?? this.L.head));
    this.props = {
      stetho: stethoscope(this.kit, k),
      thermo: thermometer(this.kit, k),
      light: penLight(this.kit, k),
      gum: gumView(this.kit, headLen * GUM_SIZE, this.cs.gums === 'pale'),
    };
    for (const p of Object.values(this.props)) this.sc.scene.add(p.group);
    this.sc.pickable(this.props.gum.gum, 'gum');
  }

  /** Ce qu'on voit sur l'animal malade : puces, nez qui coule, larme, oreille rouge. */
  buildSigns() {
    const cs = this.cs;
    const sc = this.sc;
    const head = sc.model.head ?? sc.holder;
    this.signs = {};
    const v = (s) => new THREE.Vector3(s.x, s.y, s.z);
    if (cs.coat === 'fleas') {
      const f = fleas(this.kit, [this.spots.back, this.spots.gut, this.spots.lungs], this.bh);
      attachAt(sc.holder, f.group, new THREE.Vector3());
      this.signs.fleas = f;
    }
    // (la goutte sous la narine, la larme sous l'œil : un peu devant la peau, de notre côté)
    const below = (s, down, out) => new THREE.Vector3(s.x, s.y - s.r * down, s.z + s.r * out);
    if (cs.nose === 'runny') this.signs.drip = attachAt(head, droplet(this.kit, this.spots.nose.r * 0.22), below(this.spots.nose, 0.4, 0.5));
    if (cs.eyes === 'watery') this.signs.tear = attachAt(head, droplet(this.kit, this.spots.eye.r * 0.2), below(this.spots.eye, 0.5, 0.4));
    if (cs.ears === 'red') this.signs.ear = attachAt(head, redGlow(this.kit, this.spots.ear.r * 0.55), v(this.spots.ear));
    for (const s of ['drip', 'tear']) {
      const o = this.signs[s];
      if (!o) continue;
      // (sa place, le bas du monde dans le repère de l'os, et l'échelle qui annule celle de l'animal)
      const w0 = o.parent.localToWorld(o.position.clone());
      o.userData = { base: o.position.clone(), down: o.parent.worldToLocal(w0.add(new THREE.Vector3(0, -1, 0))).sub(o.position), inv: o.scale.x };
    }
  }

  // ------------------------------------------------------------ zones

  /** Où est la zone maintenant (monde). */
  spot(id) {
    const an = this.anchors[id];
    return an.ref.localToWorld(an.local.clone());
  }

  /** Le point de la peau sous la zone et sa normale (monde), pour y poser un outil. */
  surface(id) {
    const p = this.spot(id);
    const q = this.sc.project(p);
    const hit = q.behind ? null : this.sc.pickAnimal(q.x, q.y);
    if (hit && hit.point.distanceTo(p) < this.anchors[id].r * 3) return { point: hit.point, normal: hit.normal };
    return { point: p, normal: new THREE.Vector3(0, 0.2, 1).normalize() };
  }

  /** Les zones de cet outil (ou ids) à l'écran : [{ id, x, y, r }] (espace du cadre). */
  screenZones(ids = TOOL_ZONES[this.tool] ?? []) {
    const out = [];
    for (const id of ids) {
      const p = this.spot(id);
      const q = this.sc.project(p);
      if (q.behind) continue;
      out.push({ id, x: q.x, y: q.y, r: Math.max(MIN_ZONE_R, this.sc.projectRadius(p, this.anchors[id].r)) });
    }
    return out;
  }

  zoneAt(p, tool = this.tool) {
    return pickZone(this.screenZones(TOOL_ZONES[tool] ?? []), p);
  }

  /** Notre main posée à plat sur la zone (palper). */
  showHand(id) {
    if (!this.hand) {
      this.hand = handModel(this.kit.keep, avatarHand(this.profile));
      this.hand.scale.setScalar(THREE.MathUtils.clamp(this.bh / HAND_REF, HAND_MIN, HAND_MAX));
    }
    const s = this.surface(id);
    const from = s.point.clone().add(new THREE.Vector3(-this.bh, this.bh * 1.5, this.bh));
    aimHand(this.hand, from, s.point, false, s.normal);
    this.hand.position.copy(s.point).addScaledVector(s.normal, HAND_LIFT * this.hand.scale.x);
    if (!this.hand.parent) this.sc.scene.add(this.hand);
  }

  // ------------------------------------------------------------ caméra

  cameraHalf() {
    return reducedMotion() ? CAMERA_HALF_REDUCED : CAMERA_HALF;
  }

  /** Tout l'animal (et extra : d'autres points à garder dans l'image). */
  frameWhole(now = false, extra = []) {
    const L = this.L;
    const pts = [L.nose, L.tail, L.tailTip, L.rump, L.croup, L.poll ?? L.head, L.withers, L.belly, ...(L.ears ?? []), ...(L.hooves ?? []), ...this.boxEnds(), ...extra].filter(Boolean);
    this.sc.frame(pts, { dir: VIEW_DIR, pad: WHOLE_PAD, now, half: this.cameraHalf() });
  }

  /** Les bouts de l'animal (sa boîte, au repos) : la croupe ronde du lapin, la queue du cheval dépassent des repères. */
  boxEnds() {
    // (la vraie peau, os compris, une fois : la boîte du modèle au repos oublie le poil épais du lapin, du chat)
    this.restBox ??= new THREE.Box3().setFromObject(this.sc.holder, true);
    const b = this.restBox;
    if (b.isEmpty()) return [];
    const mid = b.getCenter(new THREE.Vector3());
    return [new THREE.Vector3(b.min.x, mid.y, mid.z), new THREE.Vector3(b.max.x, mid.y, mid.z), new THREE.Vector3(mid.x, b.max.y, mid.z)];
  }

  /** Gros plan sur une zone ; span : la moitié de ce qu'on voit, en hauteurs de tronc. */
  frameZone(id, span = 1.2) {
    const c = this.spot(id);
    const d = this.bh * span;
    const pts = [c.clone().add(new THREE.Vector3(-d, -d * 0.7, 0)), c.clone().add(new THREE.Vector3(d, d * 0.7, 0))];
    this.sc.frame(pts, { dir: [0.12, 0.12, 1], pad: 1.05, half: this.cameraHalf() });
  }

  // ------------------------------------------------------------ outils et doigt

  hint(text, kind = '') {
    this.hooks.hint?.(text, kind);
  }

  measure(id, input) {
    return this.hooks.measure?.(id, input) ?? null;
  }

  sound(kind) {
    this.hooks.sound?.(kind);
  }

  buttons(list) {
    this.hooks.buttons?.(list);
  }

  /** Un petit effet accroché à un point 3D (mot, emoji, anneau), dessiné par le cadre. */
  addFx(at, o) {
    this.fx.push({ at: at.clone(), age: 0, life: 1, vy: 0, ...o });
    if (this.fx.length > 40) this.fx.shift();
  }

  /** Choisit un outil de la trousse (null : aucun). */
  setTool(tool) {
    this.cancel();
    this.tool = tool;
    const name = this.a.name;
    if (!tool) return this.hint(t('vx_h_start'));
    if (tool === 'walk') return this.hint(ta('vx_h_walk', this.a));
    if (tool === 'scale') return this.hint(t('vx_h_scale', { name }));
    if (tool === 'palpate') return this.hint(ta('vx_h_palpate', this.a));
    return this.hint(t(`vx_h_${tool}`, { name }));
  }

  /** Arrête le geste en cours : outils rangés, animal à sa place, caméra sur tout l'animal. */
  cancel() {
    GESTURES[this.mode]?.stop?.(this);
    this.mode = 'idle';
    this.g = {};
    for (const p of Object.values(this.props)) p.group.visible = false;
    this.props.light.spot.intensity = 0;
    this.hand?.removeFromParent();
    this.resetPose();
    this.buttons(null);
    this.frameWhole();
  }

  /** Le geste est fini : on revient à l'outil choisi. */
  idle() {
    this.cancel();
  }

  resetPose() {
    const sc = this.sc;
    sc.mood.drive = null;
    sc.mood.look = null;
    sc.mood.lookAmt = 0;
    sc.st.moving = false;
    sc.st.v = 0;
    sc.holder.position.x = this.home.x;
    sc.holder.position.y = this.home.y;
    sc.holder.position.z = this.home.z;
    sc.holder.scale.copy(this.home.scale);
    sc.holder.rotation.y = Math.PI / 2;
    if (this.sc.baseX !== undefined) this.sc.baseX = this.home.x;
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0);
  }

  down(p) {
    Object.assign(this.pointer, p, { down: true });
    if (this.demo) return;
    const ges = GESTURES[this.mode];
    if (ges?.down) return ges.down(this, p);
    if (this.mode !== 'idle') return;
    const tool = this.tool;
    if (!tool) return this.hint(t('vx_h_start'), 'warn');
    if (tool === 'walk' || tool === 'scale' || tool === 'palpate') return startGesture(this, tool, null, p);
    const zone = this.zoneAt(p);
    if (!zone) return this.hint(t('vx_h_zone'), 'warn');
    startGesture(this, tool, zone, p);
  }

  move(p) {
    Object.assign(this.pointer, p);
  }

  up(p) {
    Object.assign(this.pointer, p, { down: false });
    GESTURES[this.mode]?.up?.(this, p);
  }

  /** Espace : un battement pendant le comptage (ordinateur). Renvoie true si la touche a servi. */
  key(code) {
    if (this.mode !== 'count' || code !== 'Space') return false;
    GESTURES.count.down(this, this.sc.project(this.spot('heart')));
    return true;
  }

  // ------------------------------------------------------------ boucle

  update(dt) {
    this.time += dt;
    GESTURES[this.mode]?.update?.(this, dt);
    this.lifeSigns(dt);
    this.sc.update(dt);
    for (const f of this.fx) f.age += dt;
    if (this.fx.length) this.fx = this.fx.filter((f) => f.age < f.life);
  }

  /** L'animal malade le montre : il éternue, secoue la tête, a l'air fatigué ; les puces sautent, le nez coule. */
  lifeSigns(dt) {
    const cs = this.cs;
    const m = this.sc.mood;
    const tired = cs.look === 'tired' || cs.look === 'noEat';
    m.sad = tired;
    m.tired = tired;
    this.sc.st.sad = tired;
    const busy = this.mode === 'walk';
    const tick = (every) => !busy && Math.floor(this.time / every) !== Math.floor((this.time - dt) / every);
    if (cs.look === 'sneezes' && tick(SNEEZE_EVERY)) {
      m.nod = 1;
      this.addFx(this.spot('nose'), { text: t('vx_sneeze'), color: '#2f6fb0', size: 18, vy: -30, life: 1.2 });
    }
    if (cs.look === 'shakesHead' && tick(HEADSHAKE_EVERY)) m.annoyed = 0.7;
    this.signs.fleas?.update(this.time);
    this.drip(this.signs.drip, TEAR_DRIP);
    this.drip(this.signs.tear, TEAR_DRIP * 0.5);
  }

  /** Une goutte qui grossit, glisse vers le bas, et recommence. */
  drip(o, speed) {
    if (!o) return;
    const k = (this.time * speed) % 1;
    const u = o.userData;
    o.position.copy(u.base).addScaledVector(u.down, k * this.anchors.nose.r * 0.5);
    o.scale.setScalar(u.inv * (0.6 + k * 0.6));
  }

  /** L'animal penche autour d'un pivot (x au sol) : ang > 0 lève l'avant. */
  tilt(ang, pivotX) {
    this.rig.rotation.z = ang;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const py = this.floorY;
    this.rig.position.set(pivotX - (pivotX * c - py * s), py - (pivotX * s + py * c), 0);
  }

  resize(w, h, view) {
    this.sc.resize(w, h, view);
  }

  warm() {
    return this.sc.warm();
  }

  render() {
    this.sc.render();
  }

  project(p) {
    return this.sc.project(p);
  }

  dispose() {
    this.cancel();
    for (const p of Object.values(this.props)) {
      p.dispose?.();
      p.group.removeFromParent();
    }
    this.kit.dispose();
    this.sc.dispose();
  }
}
