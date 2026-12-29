// Entrer dans un bâtiment sans à-coup : les programmes de ses matières, ses images et ses formes partaient d'un coup à la
// carte graphique à la première image de la pièce (0,1 à 0,2 s d'écran figé chez le vétérinaire). Ici, quand le joueur
// arrive près d'une porte, on les prépare quelques-uns par image, pendant qu'il marche.

import * as THREE from 'three';

import { isFurnitureHere } from './models/furnitureKit.js';

const BUDGET_MS = 3; // (par image)

export class InteriorWarmup {
  constructor(game) {
    this.game = game;
    this.room = null; // le bâtiment en cours
    this.jobs = [];
    this.bench = null;
  }

  /** Une image : avance la préparation du bâtiment tout proche. rooms : les bâtiments ; inside : celui où l'on est. */
  update(rooms, inside) {
    const { game } = this;
    if (game.isVeiled || typeof game.renderer?.initTexture !== 'function') return;
    if (this.jobs.length === 0) {
      if (inside || !isFurnitureHere()) return;
      const next = rooms.find((b) => !b.isWarm && game.interiors.isClose(b));
      if (!next) return;
      next.isWarm = true; // (gpuTidy.js l'enlève quand il rend la pièce)
      game.interiors.view.prepare(next);
      this.jobs = this.plan(next.model.group);
      return;
    }
    const start = performance.now();
    while (this.jobs.length && performance.now() - start < BUDGET_MS) this.jobs.shift()();
    if (this.jobs.length === 0) game.gpuTidy?.ask(); // (si l'on passe son chemin, la pièce rendra sa place)
  }

  /** Les petits travaux : programmes d'abord (la carte graphique les finit pendant ce temps), puis images et formes. */
  plan(root) {
    const { renderer, scene, camera } = this.game;
    const programs = new Map();
    const textures = new Set();
    const geometries = new Set();
    root.traverse((o) => {
      if (!o.isMesh) return;
      geometries.add(o.geometry);
      for (const m of [o.material].flat()) {
        // (celles que la ferme garde pour plus tard passent devant, une à la fois : laterWarmup.js)
        if (!this.game.later?.hurry(m) && !renderer.properties.get(m).currentProgram) programs.set(m, o);
        for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) textures.add(v);
      }
    });
    return [
      ...[...programs.values()].map((o) => () => renderer.compile(o, camera, scene)),
      ...[...textures].map((t) => () => renderer.initTexture(t)),
      ...[...geometries].map((g) => () => this.send(g)),
    ];
  }

  /** Envoie une forme : la dessiner dans un seul point, avec une matière toute simple, suffit. */
  send(geometry) {
    const { renderer } = this.game;
    if (!this.bench) {
      const dot = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
      dot.frustumCulled = false;
      this.bench = { scene: new THREE.Scene().add(dot), dot, eye: new THREE.OrthographicCamera(), target: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) };
    }
    const { scene, dot, eye, target } = this.bench;
    dot.geometry = geometry;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
  }
}
