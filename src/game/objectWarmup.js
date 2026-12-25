// Préparer un animal avant de le montrer, en pleine partie. La carte graphique ne fabrique ses matières qu'à la première
// image où il paraît : l'écran se figeait d'une demi-seconde à une seconde et demie à chaque arrivée (adopté, né, ou son
// vrai modèle enfin chargé). Ici, ses programmes sont demandés puis attendus sans bloquer, et ses maillages passent
// ensuite un par image, dans un seul pixel. Quand tout est déjà connu, il se montre tout de suite.

import { gatherHerd } from './coatHerd.js';
import { canWarm, renderPixel } from './farmWarmup.js';

const WAIT_MS = 20000; // au-delà, on le montre quand même (plus tôt, un programme pas prêt figerait l'image)
const GATHER_MS = 1500; // les bêtes qui arrivent ensemble : on n'attend pas plus la dernière
const POLL_MS = 16;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, POLL_MS)));
const warnStopped = (err) => console.warn('[objectWarmup] préparation interrompue', err?.message ?? err);
/** (un programme libéré entre-temps ne sera jamais prêt : on ne l'attend pas) */
const isReady = (program) => !program.program || !program.isReady || program.isReady();

/** object, puis ses parents jusqu'à la scène comprise. */
function lineOf(object) {
  const line = [];
  for (let o = object; o; o = o.parent) line.push(o);
  return line;
}

export class ObjectWarmer {
  /**
   * target() : la cible où la scène est dessinée (imageFinish.js) ; null : l'écran. isMoreComing() : d'autres bêtes prennent
   * leur vrai modèle aux images suivantes ; elles se préparent ensemble, pour se partager un programme de robe.
   */
  constructor({ renderer, scene, camera, target = () => null, isMoreComing = () => false }) {
    Object.assign(this, { renderer, scene, camera, target, isMoreComing });
    this.known = new WeakSet();
    this.guests = [];
    this.together = null;
  }

  /** Les programmes de la ferme déjà préparée (farmWarmup.js) sont passés par une image : plus rien à en attendre. */
  learn() {
    for (const program of this.renderer.info?.programs ?? []) this.known.add(program);
  }

  /** object est-il (encore) dans la scène ? */
  isHere(object) {
    return lineOf(object).includes(this.scene);
  }

  /** Prépare object (déjà dans la scène). Rend une promesse qui ne lève jamais, ou null : rien à préparer. */
  warm(object) {
    if (!canWarm(this.renderer)) return null;
    if (this.isMoreComing()) this.together ??= this.warmTogether().catch(warnStopped);
    if (this.together) {
      this.guests.push(object);
      return this.together;
    }
    const jobs = this.ask(object);
    if (!jobs.size) return null;
    return this.prepare(object, jobs).catch(warnStopped);
  }

  /** Attend que la dernière soit là, puis les prépare toutes. */
  async warmTogether() {
    const until = performance.now() + GATHER_MS;
    do await nextFrame(); while (this.isMoreComing() && performance.now() < until);
    const { guests } = this;
    this.guests = [];
    this.together = null;
    gatherHerd(guests);
    for (const guest of guests) if (this.isHere(guest)) await this.prepare(guest, this.ask(guest));
  }

  /** Demande les programmes de object ; rend les inconnus, chacun avec un maillage qui s'en sert. */
  ask(object) {
    const { renderer, scene, camera, known } = this;
    renderer.compile(object, camera, scene);
    const jobs = new Map();
    object.traverse((o) => {
      if (!o.isMesh) return;
      for (const material of [].concat(o.material)) {
        const program = renderer.properties.get(material)?.currentProgram;
        if (program && !known.has(program)) jobs.set(program, o);
      }
    });
    return jobs;
  }

  async prepare(object, jobs) {
    const until = performance.now() + WAIT_MS;
    while ([...jobs.keys()].some((program) => !isReady(program)) && performance.now() < until) await wait(POLL_MS);
    for (const [program, mesh] of jobs) {
      await nextFrame();
      if (!this.isHere(object)) return; // (parti entre-temps)
      this.draw(mesh);
      this.known.add(program);
    }
  }

  /** Une image d'un pixel, ce maillage seul (même caché) ; les ombres de la ferme restent comme elles sont. */
  draw(mesh) {
    const { renderer, scene, camera } = this;
    const { shadowMap } = renderer;
    const hidden = lineOf(mesh).filter((o) => !o.visible);
    const before = { target: renderer.getRenderTarget(), auto: shadowMap.autoUpdate, needs: shadowMap.needsUpdate };
    for (const o of hidden) o.visible = true;
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    renderer.setRenderTarget(this.target());
    try {
      renderPixel(renderer, scene, camera, [mesh]);
    } finally {
      renderer.setRenderTarget(before.target);
      Object.assign(shadowMap, { autoUpdate: before.auto, needsUpdate: before.needs });
      for (const o of hidden) o.visible = false;
    }
  }
}
