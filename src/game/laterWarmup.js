// Ce que la ferme n'a pas préparé avant de s'ouvrir (openingPlan.js) se prépare ensuite, un programme à la fois, quand la vue
// ne bouge pas : l'enfant regarde, lit un message ou choisit dans un menu. Un objet dont le programme n'est pas prêt n'est
// pas dessiné (le dessiner figerait l'image) ; s'il est demandé à l'écran, il passe devant et n'attend plus le calme.
// Tant qu'il reste du travail, ce qui arrive dans la ferme (une visiteuse, une poule) attend aussi son programme.

import * as THREE from 'three';

import { asObject } from './openingPlan.js';

const CALM_S = 0.7; // vue immobile depuis ce temps : on peut travailler
const STILL = { move: 0.02, turn: 0.004 }; // (m, rad par image) la respiration de la caméra ne compte pas
const WAIT_MS = 8000; // au-delà, on le dessine quand même
const BUDGET_MS = 3; // (par image, pour les matières dont le programme est déjà là)

const materialsOf = (o) => [o.material].flat().filter(Boolean);
const isReady = (program) => !program?.program || !program.isReady || program.isReady();
const isUnder = (o, root) => {
  for (let n = o; n; n = n.parent) if (n === root) return true;
  return false;
};

export class LaterWarmup {
  /**
   * warmer : ObjectWarmer (objectWarmup.js), qui sait dessiner un objet dans un seul pixel.
   * heroine() : le personnage de l'enfant, toujours dessiné.
   */
  constructor(warmer, heroine = () => null) {
    Object.assign(this, { warmer, heroine });
    this.pending = new Map(); // matière → un objet qui la porte
    this.wanted = new Set(); // celles qu'une image a demandées
    this.job = null;
    this.calm = 0;
    this.seen = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    this.plainDraw = null;
  }

  /** Garde ces objets pour plus tard : ils ne sont pas dessinés d'ici là. */
  hold(objects) {
    const { properties } = this.warmer.renderer;
    for (const o of objects) {
      for (const m of materialsOf(o)) if (!properties.get(m).currentProgram && !this.pending.has(m)) this.pending.set(m, o);
    }
    if (this.pending.size) this.guard();
  }

  /** Reste-t-il quelque chose à préparer dans root ? On l'attend : cela passe devant. */
  isWaiting(root) {
    if (!this.pending.size) return false;
    let isFound = false;
    root.traverse((o) => {
      if (o.isMesh) for (const m of materialsOf(o)) isFound = this.hurry(m) || isFound;
    });
    return isFound;
  }

  /** material attend-elle son tour ? Alors elle passe devant (on arrive près d'elle). */
  hurry(material) {
    if (!this.pending.has(material)) return false;
    this.wanted.add(material);
    return true;
  }

  guard() {
    if (this.plainDraw) return;
    const { renderer } = this.warmer;
    const draw = renderer.renderBufferDirect;
    this.plainDraw = draw;
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const isView = !renderer.getScissorTest(); // (une vraie image, pas une préparation dans un seul pixel)
      if (isView && scene === this.warmer.scene) this.holdNew(object, material);
      // (son ombre non plus : elle est dessinée avec une autre matière)
      const held = [material, object.material].find((m) => this.pending.has(m));
      if (!held) return void draw.call(renderer, camera, scene, geometry, material, object, group);
      if (isView) this.wanted.add(held);
    };
  }

  /** Arrivé depuis l'ouverture, sans programme prêt : il attend comme les autres. */
  holdNew(object, material) {
    if (this.pending.has(material) || !object.isMesh || !materialsOf(object).includes(material)) return;
    const { currentProgram } = this.warmer.renderer.properties.get(material);
    if (currentProgram && isReady(currentProgram)) return;
    if (!isUnder(object, this.heroine())) this.pending.set(material, object);
  }

  release(material) {
    this.pending.delete(material);
    this.wanted.delete(material);
    if (this.pending.size === 0) this.clear();
  }

  /** Plus rien n'attend (tout est prêt, ou l'on quitte la ferme). */
  clear() {
    this.pending.clear();
    this.wanted.clear();
    this.job = null;
    if (this.plainDraw) this.warmer.renderer.renderBufferDirect = this.plainDraw;
    this.plainDraw = null;
  }

  /** À chaque image de la partie. Renvoie vrai si elle a travaillé : cette image-là ne dit rien de l'appareil. */
  frame(dt) {
    if (!this.pending.size) return false;
    this.watch(dt);
    const before = this.pending.size;
    const until = performance.now() + BUDGET_MS;
    while (this.pending.size && this.step() && performance.now() < until);
    return !!this.job || this.pending.size !== before;
  }

  /** La vue est-elle immobile ? */
  watch(dt) {
    const { position, quaternion } = this.warmer.camera;
    const { seen } = this;
    const isStill = seen.position.distanceTo(position) < STILL.move && seen.quaternion.angleTo(quaternion) < STILL.turn;
    this.calm = isStill ? this.calm + dt : 0;
    seen.position.copy(position);
    seen.quaternion.copy(quaternion);
  }

  /** Un petit pas ; faux s'il n'y a plus rien à faire dans cette image. */
  step() {
    if (!this.job) {
      const [wanted] = this.wanted;
      if (!wanted && this.calm < CALM_S) return false;
      this.ask(wanted ?? this.pending.keys().next().value);
      if (!this.job) return true; // (sa matière n'attendait plus rien)
    }
    const { material, object, program, textures, until } = this.job;
    if (textures.length) {
      this.warmer.renderer.initTexture(textures.pop());
      return true;
    }
    if (!isReady(program) && performance.now() < until) return false;
    this.job = null;
    this.release(material);
    const { known } = this.warmer;
    if (!program || known.has(program)) return true;
    this.fromEverywhere(() => this.warmer.draw(object));
    known.add(program);
    return false; // (un seul programme neuf par image)
  }

  ask(material) {
    const object = this.pending.get(material);
    const { renderer, camera, scene } = this.warmer;
    if (!this.warmer.isHere(object) || !materialsOf(object).includes(material)) return void this.release(material);
    this.fromEverywhere(() => renderer.compile(asObject([object]), camera, scene));
    const { currentProgram: program } = renderer.properties.get(material);
    const textures = Object.values(material).filter((v) => v?.isTexture && !v.isRenderTargetTexture);
    this.job = { material, object, program, textures, until: performance.now() + WAIT_MS };
  }

  /** (dans une pièce, la caméra ne voit qu'elle : insideView.js) */
  fromEverywhere(work) {
    const { layers } = this.warmer.camera;
    const { mask } = layers;
    layers.enableAll();
    try {
      work();
    } finally {
      layers.mask = mask;
    }
  }
}
