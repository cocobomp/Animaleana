// Fabriquer les programmes de dessin pendant l'accueil, quelques-uns à la fois : sur bien des téléphones, la carte graphique ne
// fait rien d'autre pendant ce temps, et l'accueil se figerait s'ils étaient demandés tous ensemble. Un repère (fenceSync)
// dit, sans rien bloquer, quand l'un d'eux est fini. Dès qu'on touche « Jouer », on demande tout le reste d'un coup : la
// carte graphique avance pendant que la page finit de bâtir (farmAhead.js).

import { asObject, planOpening } from './openingPlan.js';

const IN_FLIGHT = 6; // (un quart de seconde chacun : de quoi l'occuper pendant que la page bâtit un gros morceau)
const LOST_MS = 4000; // (un repère qui ne passe jamais : on continue quand même)

const materialsOf = (o) => [o.material].flat().filter(Boolean);

/** Les objets de scene qui se dessinent ; opening : { view }, sans ce qu'on ne voit pas en arrivant (openingPlan.js). */
function drawnObjects(scene, opening) {
  if (opening) {
    const { now, aside } = planOpening(scene, opening.view);
    return [...now, ...aside];
  }
  const all = [];
  scene.traverseVisible((o) => { if (o.material) all.push(o); });
  return all;
}

export class ProgramQueue {
  /** target : { renderer, scene, camera, opening }. */
  constructor(target) {
    this.target = target;
    this.seen = new WeakSet(); // (matières déjà rangées)
    this.waiting = [];
    this.marks = []; // { fence, until } : ce que la carte graphique n'a pas fini
  }

  /** Range ce qui est arrivé dans la scène depuis la dernière fois. */
  gather() {
    const { scene, camera, opening } = this.target;
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    for (const o of drawnObjects(scene, opening)) {
      const fresh = materialsOf(o).filter((m) => !this.seen.has(m));
      for (const m of fresh) this.seen.add(m);
      if (fresh.length) this.waiting.push(o);
    }
  }

  get isBusy() {
    const gl = this.target.renderer.getContext();
    while (this.marks.length) {
      const [{ fence, until }] = this.marks;
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < until) break;
      gl.deleteSync(fence);
      this.marks.shift();
    }
    return this.marks.length >= IN_FLIGHT;
  }

  get isEmpty() {
    return !this.waiting.length && !this.isBusy && !this.marks.length;
  }

  /** Demande les suivants, si la carte graphique a de la place. */
  pump() {
    while (this.waiting.length && !this.isBusy) {
      const { renderer, scene, camera } = this.target;
      const before = renderer.info.programs.length;
      renderer.compile(asObject([this.waiting.shift()]), camera, scene);
      if (renderer.info.programs.length === before) continue; // (un programme déjà connu)
      const gl = renderer.getContext();
      this.marks.push({ fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), until: performance.now() + LOST_MS });
      gl.flush();
    }
  }

  /** On n'attend plus : tout ce qui reste est demandé. */
  flush() {
    const { renderer, scene, camera } = this.target;
    if (this.waiting.length) renderer.compile(asObject(this.waiting.splice(0)), camera, scene);
    renderer.getContext().flush();
  }
}
