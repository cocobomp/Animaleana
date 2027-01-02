// ⛄ Le bonhomme de neige de la cour (src/sim/snowman.js) : quand la neige tient, un tas de neige attend devant la
// maison ; le bouton vert (src/game/nearFocus.js) y pose une pièce à chaque fois : la grosse boule, le ventre, la tête,
// le nez en carotte (care/objects/carrot.js) et les cailloux (care/pebble.js), puis l'écharpe à la couleur de ton pull.
// Fini, l'animal le plus proche vient le voir, une fois. Quand la neige s'en va, il rapetisse, penche et disparaît.
// Seulement à la ferme. Mis à jour avec le fer porte-bonheur (Game.frame) : le gros du travail, deux fois par seconde ;
// à chaque image, rien (ou la pièce qui vient d'être posée qui rebondit), sans rien créer.

import * as THREE from 'three';
import { t } from '../i18n.js';
import { addStat } from '../sim/profile.js';
import { keepsMemories } from '../sim/memories.js';
import { SNOWMAN, FULL, canBuild, meltLook, snowmanOf, snowmanSpots, addPart, settleSnowman } from '../sim/snowman.js';
import { audio } from './audio.js';
import { carrotTreat } from './care/objects/carrot.js';
import { pebble } from './care/pebble.js';
import { MeshBatch } from './models/shapes.js';
import { SNOW_RGB } from './groundSnow.js';
import { valueNoise } from './valueNoise.js';

// Les trois boules (m) : rayon et hauteur du centre (un peu enfoncées l'une dans l'autre).
const BALLS = [{ r: 0.42, y: 0.34 }, { r: 0.3, y: 0.92 }, { r: 0.21, y: 1.33 }];
const MOUND = { r: 0.5, squash: 0.55 }; // (le tas de neige qui attend)
const SCARF = { y: 1.13, r: 0.2, tube: 0.045 };
const ROOM = 0.9; // (m : une place libre, loin d'un mur, d'un enclos ou d'une barrière)
// (l'animal qui vient voir : d'où, jusqu'où, d'où il le voit encore (le bord de son pré), combien de temps)
const LOOK = { far: 30, near: 3.2, seen: 25, wait: 25, greet: 5 };
const POP = 3; // (la pièce posée rebondit pendant 1/POP s)
const TICK = 0.5;

/** Une boule de neige roulée à la main : une sphère un peu bosselée (le bruit ne se répète pas d'une boule à l'autre). */
function ballGeometry(r, seed) {
  const geo = new THREE.SphereGeometry(r, 28, 20);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.045 * (valueNoise(x * 9 + seed, z * 9 + y * 7) - 0.5) + 0.02 * (valueNoise(y * 21 + seed, x * 17) - 0.5);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Un caillou noir posé sur la boule (centre c, rayon r), dans la direction (yaw, pitch) : un lot de cailloux. */
function addPebble(b, mat, { c, r, yaw, pitch, size }) {
  const n = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const geo = pebble({ rx: size, rz: size * 0.85, square: 2.2, segs: 12, rings: [[0.7, -size * 0.35], [1, 0], [0.75, size * 0.45], [0.3, size * 0.6]] });
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  b.add(geo, mat, [n.x * r * 0.97, c + n.y * r * 0.97, n.z * r * 0.97], new THREE.Euler().setFromQuaternion(q));
}

// (partagés : les formes et les matières, créées à la première neige)
let kit = null;
function snowKit() {
  if (kit) return kit;
  const keep = (x) => x;
  const snow = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  snow.color.setRGB(SNOW_RGB[0] * 1.08, SNOW_RGB[1] * 1.08, SNOW_RGB[2] * 1.1); // (linéaire : un peu plus clair que le sol tassé)
  kit = {
    snow,
    stone: new THREE.MeshStandardMaterial({ color: 0x2d2b29, roughness: 0.55 }),
    balls: BALLS.map((ball, i) => ballGeometry(ball.r, i * 13.7)),
    mound: ballGeometry(MOUND.r, 41).scale(1, MOUND.squash, 1),
    knit: new THREE.TorusGeometry(SCARF.r, SCARF.tube, 8, 24).rotateX(Math.PI / 2),
    tail: new THREE.BoxGeometry(0.11, 0.36, 0.035).translate(0, -0.18, 0),
    carrot: () => carrotTreat(keep, 0.19),
  };
  return kit;
}

/** Le bonhomme (face à +z) : le tas, les trois boules, le visage et les boutons, l'écharpe ; tout caché au départ. */
function snowmanModel() {
  const k = snowKit();
  const root = new THREE.Group();
  const lean = new THREE.Group(); // (il penche et rapetisse en fondant)
  root.add(lean);
  const solid = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const mound = solid(k.mound, k.snow);
  mound.position.y = 0.02;
  root.add(mound);
  const balls = BALLS.map((ball, i) => {
    const m = solid(k.balls[i], k.snow);
    m.position.y = ball.y;
    lean.add(m);
    return m;
  });
  // Le visage (carotte, yeux, sourire) et trois boutons sur le ventre : un seul lot de cailloux.
  const face = new THREE.Group();
  const stones = new MeshBatch();
  const [, body, head] = BALLS;
  for (const s of [-1, 1]) addPebble(stones, k.stone, { c: head.y, r: head.r, yaw: s * 0.33, pitch: 0.28, size: 0.026 });
  for (let i = 0; i < 5; i++) addPebble(stones, k.stone, { c: head.y, r: head.r, yaw: (i - 2) * 0.24, pitch: -0.3 - 0.06 * (1 - Math.abs(i - 2) / 2), size: 0.016 });
  for (let i = 0; i < 3; i++) addPebble(stones, k.stone, { c: body.y, r: body.r, yaw: 0, pitch: 0.42 - i * 0.36, size: 0.028 });
  stones.build(face);
  const carrot = k.carrot();
  carrot.rotation.y = -Math.PI / 2; // (la pointe vers l'avant, +z ; les fanes dans la tête)
  carrot.position.set(0, head.y - 0.01, head.r + 0.065);
  face.add(carrot);
  face.userData.pivot = head.y; // (il rebondit autour de la tête, pas du sol)
  lean.add(face);
  // L'écharpe : un tour de tricot au cou, un pan qui retombe sur le côté.
  const knit = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.95 });
  const scarf = new THREE.Group();
  const ring = solid(k.knit, knit);
  ring.position.y = SCARF.y;
  const tail = solid(k.tail, knit);
  tail.position.set(0.12, SCARF.y + 0.01, SCARF.r * 0.75);
  tail.rotation.set(0.28, 0.35, 0.22);
  scarf.add(ring, tail);
  scarf.userData.pivot = SCARF.y;
  lean.add(scarf);
  const parts = [...balls, face, scarf];
  for (const p of parts) p.visible = false;
  return { root, lean, mound, parts, knit };
}

/** La taille d'une pièce (k) : une boule grossit autour de son centre, le visage et l'écharpe autour de leur pivot. */
function popPart(part, k) {
  part.scale.setScalar(k);
  const pivot = part.userData.pivot;
  if (pivot !== undefined) part.position.y = pivot * (1 - k);
}

export class Snowman {
  constructor(game) {
    this.game = game;
    this.model = null;
    this.spot = null; // { x, z, face } : la place du tas (ou du bonhomme)
    this.step = -1; // (pièces montrées)
    this.melt = -1;
    this.scarf = null;
    this.acc = TICK;
    this.pop = 0; // (la dernière pièce posée rebondit)
    this.visitor = null; // { e, wait } : l'animal qui vient voir
    this.prof = null;
    this.where = null;
  }

  /** La neige au sol ici (0 à 1), ou null tant qu'elle n'est pas connue (juste à l'arrivée). */
  cover() {
    const g = this.game;
    if (!g.world || g.snowPlace !== g.world.place || g.settledSnow === undefined) return null;
    return g.world.snowy ? 1 : Math.max(g.snowCover ?? 0, g.settledSnow ?? 0);
  }

  /** La première place libre devant la maison (ni mur, ni enclos, ni eau), ou null. */
  findSpot() {
    const w = this.game.world;
    const house = w.interiors?.house;
    if (!house) return null;
    const free = (x, z) => !w.isWater?.(x, z)
      && !w.colliders.some((c) => Math.abs(x - c.x) < c.hw + ROOM && Math.abs(z - c.z) < c.hd + ROOM); // (barrières comprises)
    return snowmanSpots(house).find((s) => free(s.x, s.z)) ?? null;
  }

  /** Montre le tas, le bonhomme (ses pièces, sa fonte, son écharpe) ou rien. */
  sync(dt = TICK) {
    const g = this.game;
    const p = g.profile;
    const place = g.world?.place;
    if (p !== this.prof || place !== this.where) {
      // (une autre partie, un autre lieu : le monde a été refait, la place aussi)
      this.prof = p;
      this.where = place;
      this.hide();
      this.spot = null;
      this.visitor = null;
    }
    const cover = this.cover();
    if (!p || !g.isHome || cover === null) return this.hide();
    const s = settleSnowman(p, cover, new Date(), dt);
    const canStart = !s && canBuild(cover, true) && !p.isVisit && p.tutorial?.done !== false;
    if (!s && !canStart) return this.hide();
    if (s && (this.spot?.x !== s.x || this.spot?.z !== s.z)) this.spot = { x: s.x, z: s.z, face: this.houseFace() };
    else this.spot ??= this.findSpot();
    if (!this.spot) return this.hide();
    this.show(s ? s.step : 0, s ? s.melt : 1, s?.scarf ?? null);
  }

  houseFace() {
    const h = this.game.world?.interiors?.house;
    return h ? Math.atan2(h.s, h.c) : 0;
  }

  show(step, melt, scarf) {
    const g = this.game;
    if (!this.model) this.model = snowmanModel();
    const m = this.model;
    if (!m.root.parent) g.scene.add(m.root);
    const { x, z, face } = this.spot;
    m.root.position.set(x, g.world.heightAt(x, z), z);
    m.root.rotation.y = face;
    if (step !== this.step) {
      this.step = step;
      m.mound.visible = step === 0;
      m.parts.forEach((part, i) => {
        part.visible = i < step;
        popPart(part, 1);
      });
    }
    if (melt !== this.melt) {
      this.melt = melt;
      const { scale, tilt } = meltLook(melt);
      m.lean.scale.set(scale * (1.04 - 0.04 * melt), scale, scale * (1.04 - 0.04 * melt)); // (en fondant, il s'affaisse)
      m.lean.rotation.z = tilt;
    }
    if (scarf !== null && scarf !== this.scarf) {
      this.scarf = scarf;
      m.knit.color.setHex(scarf);
    }
  }

  hide() {
    if (this.model?.root.parent) this.model.root.removeFromParent();
    this.step = -1;
    this.melt = -1;
    this.pop = 0;
  }

  update(dt) {
    this.acc += dt;
    if (this.acc >= TICK || this.game.profile !== this.prof || this.game.world?.place !== this.where) {
      const elapsed = this.acc;
      this.acc = 0;
      this.sync(elapsed);
    }
    if (this.pop > 0) {
      // (la pièce posée arrive avec un petit rebond)
      this.pop = Math.max(0, this.pop - dt * POP);
      const part = this.model?.parts[this.step - 1];
      if (part) popPart(part, 1 + Math.sin(this.pop * Math.PI) * 0.18 - this.pop * 0.25);
    }
    if (this.visitor) this.watchVisitor(dt);
    // (dans une pièce vue en coupe, il la cacherait : comme le sapin de Noël)
    if (this.model) this.model.root.visible = !this.game.world?.cutaway;
  }

  /** Pour le bouton vert (src/game/nearFocus.js) : le tas ou le bonhomme pas fini, à portée. */
  focusNear(pp) {
    const m = this.model;
    const p = this.game.profile;
    if (!m?.root.parent || this.step < 0 || this.step >= FULL || p?.isVisit || this.game.interiors?.inside) return null;
    // (un bonhomme pas fini, quand la neige ne tient plus assez : pas de bouton qui ne ferait rien)
    if (!canBuild(this.cover() ?? 0, this.game.isHome)) return null;
    const d = Math.hypot(m.root.position.x - pp.x, m.root.position.z - pp.z) - BALLS[0].r;
    if (d > SNOWMAN.reach + 2) return null;
    const step = this.step;
    return { d, focus: { kind: 'spot', id: `snowman-${step}`, icon: '⛄', label: () => t(`sm_step${step}`), run: () => this.build() } };
  }

  /** Une pièce de plus. */
  build() {
    const g = this.game;
    const p = g.profile;
    const cover = this.cover();
    if (!p || cover === null || !this.spot) return;
    const r = addPart(p, { at: this.spot, scarf: p.avatar?.top, cover, isHome: g.isHome });
    if (!r) return;
    this.show(r.step, 1, snowmanOf(p)?.scarf ?? null);
    this.pop = 1;
    audio.step('snow', true);
    if (r.step === 1) g.ui.toast(t('sm_started'), 4000);
    if (r.done) {
      addStat(p, 'snowmen');
      audio.ui('ok');
      g.ui.toast(t('sm_done'), 6000);
      this.callVisitor();
    }
    g.save?.();
  }

  /** L'animal le plus proche, libre (pas mené, ni monté, ni endormi, ni rentré), vient voir : tes chevaux d'abord. */
  callVisitor() {
    const g = this.game;
    const at = this.model.root.position;
    let best = null;
    let bestScore = Infinity;
    for (const e of g.entities.values()) {
      const d = e.data;
      if (!e.home || e.ridden || e.scripted || e.herdCtrl || e.posing || e.sleeping || e.inside || e.bagged || e.nest) continue;
      if (d.following || d.stalled || d.housed || (e.state !== 'idle' && e.state !== 'walk')) continue;
      const far = Math.hypot(e.position.x - at.x, e.position.z - at.z);
      if (far > LOOK.far) continue;
      const score = far + (keepsMemories(d) ? 0 : LOOK.far); // (un de tes chevaux, s'il y en a un assez près)
      if (score < bestScore) {
        best = e;
        bestScore = score;
      }
    }
    if (!best) return;
    const far = Math.hypot(best.position.x - at.x, best.position.z - at.z);
    if (!best.comeTo(at, far)) return;
    best.timer = LOOK.wait; // (de loin, il lui faut plus que les quelques secondes d'un « viens ici »)
    this.visitor = { e: best, wait: LOOK.wait };
  }

  /** Arrivé (ou arrêté au bord de son enclos, qui le regarde de là) : un ⛄, un souvenir pour ton cheval. */
  watchVisitor(dt) {
    const v = this.visitor;
    const e = v.e;
    v.wait -= dt;
    const at = this.model?.root.position;
    if (!at || v.wait <= 0 || e.ridden || e.data.following) {
      this.visitor = null;
      return;
    }
    const far = Math.hypot(e.position.x - at.x, e.position.z - at.z);
    if (far >= LOOK.near && e.state === 'walk') return;
    this.visitor = null;
    if (far > LOOK.seen) return; // (parti faire autre chose en chemin)
    e.lookAtPlayer?.(LOOK.greet); // (il regarde par ici, même de loin : toi et ton bonhomme)
    e.emit('⛄', 2);
    this.game.ui.toast(t('sm_visit', { name: e.data.name, g: e.data.sex }), 4000);
    this.game.remember?.(e.data, 'firstSnowman');
  }
}
