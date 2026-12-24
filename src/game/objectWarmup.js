// Préparer un animal avant de le montrer, en pleine partie. La carte graphique ne fabrique ses matières qu'à la première
// image où il paraît : l'écran se figeait d'une demi-seconde à une seconde et demie à chaque arrivée (adopté, né, ou son
// vrai modèle enfin chargé). Ici, ses programmes sont demandés puis attendus sans bloquer, et ses maillages passent
// ensuite un par image, dans un seul pixel. Quand tout est déjà connu, il se montre tout de suite.

import { canWarm, renderPixel } from './farmWarmup.js';

const WAIT_MS = 4000; // au-delà, on le montre quand même
const POLL_MS = 16;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, POLL_MS)));
/** (un programme libéré entre-temps ne sera jamais prêt : on ne l'attend pas) */
const isReady = (program) => !program.program || !program.isReady || program.isReady();

function isInside(object, scene) {
  for (let o = object; o; o = o.parent) if (o === scene) return true;
  return false;
}

export class ObjectWarmer {
  /** target() : la cible où la scène est dessinée (imageFinish.js) ; null : l'écran. */
  constructor({ renderer, scene, camera, target = () => null }) {
    Object.assign(this, { renderer, scene, camera, target });
    this.known = new WeakSet();
  }

  /** Les programmes de la ferme déjà préparée (farmWarmup.js) sont passés par une image : plus rien à en attendre. */
  learn() {
    for (const program of this.renderer.info?.programs ?? []) this.known.add(program);
  }

  /** Prépare object (déjà dans la scène). Rend une promesse qui ne lève jamais, ou null : rien à préparer. */
  warm(object) {
    if (!canWarm(this.renderer)) return null;
    const jobs = this.ask(object);
    if (!jobs.size) return null;
    return this.prepare(object, jobs).catch((err) => console.warn('[objectWarmup] préparation interrompue', err?.message ?? err));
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
      if (!isInside(object, this.scene)) return; // (parti entre-temps)
      this.draw(object, mesh);
      this.known.add(program);
    }
  }

  /** Une image d'un pixel, ce maillage seul ; les ombres de la ferme restent comme elles sont. */
  draw(object, mesh) {
    const { renderer, scene, camera } = this;
    const { shadowMap } = renderer;
    const before = { shown: [object.visible, mesh.visible], target: renderer.getRenderTarget(), auto: shadowMap.autoUpdate, needs: shadowMap.needsUpdate };
    object.visible = mesh.visible = true;
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    renderer.setRenderTarget(this.target());
    try {
      renderPixel(renderer, scene, camera, [mesh]);
    } finally {
      renderer.setRenderTarget(before.target);
      Object.assign(shadowMap, { autoUpdate: before.auto, needsUpdate: before.needs });
      [object.visible, mesh.visible] = before.shown;
    }
  }
}
