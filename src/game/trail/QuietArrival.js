// Le décor d'une balade arrive sans figer l'écran : la carte graphique apprend ses matières une par une, puis les formes se
// montrent une par image. Chacune est dessinée une fois, même loin d'ici : rien à apprendre en route.

const WORK_MS = 4; // (par image)
const REST_MS = 45; // (après une matière nouvelle : le temps de l'apprendre)

/** Rien à dessiner pour l'instant (des plantes lointaines, vues de plus près plus tard). */
const isEmpty = (o) => o.isInstancedMesh && !o.count;

export class QuietArrival {
  /** root : le décor, déjà posé ; points : le chemin [{ x, z }] (les murs qu'il longe pourront s'effacer : seeThrough.js). */
  constructor(game, root, points) {
    this.renderer = game.renderer;
    this.programs = game.renderer.info.programs;
    this.jobs = game.interiors.warmup.plan(root);
    this.later = game.seeThrough.plan(game, points);
    this.hidden = [];
    this.fresh = null; // (montrée à cette image)
    this.resume = 0;
    root.traverse((o) => { if (o.isMesh && !isEmpty(o)) this.hidden.push(o); });
    for (const o of this.hidden) o.layers.disable(0);
  }

  /** À chaque image. */
  update() {
    if (this.fresh) this.fresh.frustumCulled = true;
    this.fresh = null;
    const start = performance.now();
    if (start < this.resume) return;
    const known = this.programs.length;
    while (this.jobs.length && this.programs.length === known && performance.now() - start < WORK_MS) this.jobs.shift()();
    if (this.programs.length !== known) this.resume = start + REST_MS;
    else if (!this.jobs.length) this.showNext();
  }

  /** Une forme de plus (le bois des poteaux avant leurs panneaux) ; ensuite les ombres se refont, et restent les murs. */
  showNext() {
    const next = this.hidden.pop();
    if (!next) return;
    next.layers.enable(0);
    if (next.frustumCulled) {
      next.frustumCulled = false;
      this.fresh = next;
    }
    if (this.hidden.length) return;
    this.renderer.shadowMap.needsUpdate = true;
    this.jobs = this.later;
  }
}
