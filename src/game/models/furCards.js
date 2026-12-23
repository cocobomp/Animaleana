// Pelage en mèches des animaux vus de près : des milliers de petites touffes de poils plantées sur la peau (furSow.js),
// couchées dans le sens du poil, liées au squelette comme la peau qui les porte. Les couches de furShells.js donnent un
// duvet ; les mèches donnent un poil qui a une longueur, un sens et des pointes, et une silhouette en poils.
//
// - L'espèce dit, en chaque point de la peau, la longueur, le sens et le genre du poil (dogCards.js…).
// - Couleur : chaque mèche prend celle de la robe à sa racine. La robe, calculée par le programme de l'espèce, est
//   peinte une fois dans une toute petite image (un point par mèche) : taches et rayures finissent en poils, et une
//   mèche ne coûte plus qu'une lecture. La robe change (watch, refresh) : elle est repeinte à l'image suivante.
// - Coût mesuré (golden, soin sur téléphone) : moins que les deux couches de poil qu'elles remplacent.
import * as THREE from 'three';

import { FUR_ATLAS, loadTexture, sharedTexture } from '../textureAssets.js';
import { cardMaterial, cardPaint } from './furCardShader.js';
import { TINT_WIDTH, cardGeometry, sowCards } from './furSow.js';
import { furTier } from './furShells.js';

/** Grain des brins, clarté au fond du pelage, bande de lumière, relief. */
const LOOK = [1, 0.7, 0.5, 0.7];

/** L'appareil peut-il montrer les mèches ? (Leur découpe est faite par l'anticrénelage.) */
export const hasFurCards = () => furTier() !== 'low';

/**
 * Mèches d'une race, semées une fois et gardées avec sa forme (store : un Map ; key : sa coupe, la dernière seule est
 * gardée). sow : { geo, at, count, seed, keep } (furSow.js). Renvoie null s'il n'y a pas de poil à semer.
 */
export function cardShape(store, key, sow) {
  if (!store.has(key)) {
    freeCardShapes(store);
    const roots = sowCards(sow.geo, sow);
    store.set(key, roots?.length ? cardGeometry(roots, sow.keep) : null);
  }
  return store.get(key);
}

/** Libère les mèches gardées d'une race. */
export function freeCardShapes(store) {
  for (const shape of store?.values() ?? []) {
    shape?.geo.dispose();
    shape?.points.dispose();
  }
  store?.clear();
}

const eye = new THREE.OrthographicCamera();

export class FurCards {
  /**
   * shape : cardShape ; coat : la matière du pelage ; make(geo, mat) : un maillage lié au squelette de l'animal ; parent :
   * où le poser ; hb : ses boîtes (hb.meshes) ; look : voir LOOK ; fray : racines effilochées (0 à 1) ; gloss :
   * reflet du soleil sur le poil lustré ; plain : voir cardPaint ; watch() : l'état de la robe (mouillée, salie…), repeinte
   * quand il change.
   */
  constructor({ shape, coat, make, parent, hb = null, look = LOOK, fray = 0, gloss = 0, plain, watch = () => 0 }) {
    Object.assign(this, { shape, coat, hb, watch });
    this.tint = new THREE.WebGLRenderTarget(TINT_WIDTH, shape.rows, { depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.uniforms = {
      cardTint: { value: this.tint.texture }, cardAtlas: { value: sharedTexture(FUR_ATLAS) }, cardLook: { value: new THREE.Vector4(...look) }, cardMore: { value: new THREE.Vector2(fray, gloss) },
    };
    this.material = cardMaterial(coat, this.uniforms);
    this.paint = cardPaint(coat, plain);
    this.bench = new THREE.Scene();
    const dots = new THREE.Points(shape.points, this.paint);
    dots.frustumCulled = false;
    this.bench.add(dots);
    this.mesh = make(shape.geo, this.material);
    Object.assign(this.mesh, { castShadow: false, receiveShadow: true, visible: !!this.uniforms.cardAtlas.value });
    this.mesh.userData.shells = true; // (poil, pas la peau : comme les couches de furShells.js)
    const before = this.mesh.onBeforeRender;
    this.mesh.onBeforeRender = (renderer, ...rest) => {
      before.call(this.mesh, renderer, ...rest);
      if (this.painted !== this.stamp()) this.bake(renderer);
    };
    parent.add(this.mesh);
    hb?.meshes.push(this.mesh);
    if (!this.mesh.visible) this.awaitAtlas();
  }

  /** Cachées au loin (version réduite de l'animal). */
  setShown(isShown) {
    this.isHidden = !isShown;
    this.mesh.visible = isShown && !!this.uniforms.cardAtlas.value;
  }

  async awaitAtlas() {
    const atlas = await loadTexture(FUR_ATLAS);
    if (!atlas || this.isGone) return;
    this.uniforms.cardAtlas.value = atlas;
    this.setShown(!this.isHidden);
  }

  stamp() {
    return `${this.coat.color.getHex()}|${this.watch()}`;
  }

  /** La robe a changé (autre couleur, autre programme) : repeinte à la prochaine image. */
  refresh() {
    this.painted = null;
    this.paint.needsUpdate = true;
    this.material.needsUpdate = true;
  }

  /** Prépare le programme qui peint la robe (à l'ouverture du soin, avec les autres). */
  warm(renderer) {
    renderer.compile(this.bench, eye);
  }

  bake(renderer) {
    this.painted = this.stamp();
    this.paint.color.copy(this.coat.color);
    const target = renderer.getRenderTarget();
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    Object.assign(renderer.shadowMap, { autoUpdate: false, needsUpdate: false });
    renderer.setRenderTarget(this.tint);
    renderer.render(this.bench, eye);
    renderer.setRenderTarget(target);
    Object.assign(renderer.shadowMap, { autoUpdate, needsUpdate });
  }

  /** Retire les mèches ; leur forme reste gardée avec la race (seule sa copie sur la carte graphique est rendue). */
  dispose() {
    this.isGone = true;
    this.mesh.parent?.remove(this.mesh);
    const i = this.hb?.meshes.indexOf(this.mesh) ?? -1;
    if (i >= 0) this.hb.meshes.splice(i, 1);
    for (const x of [this.shape.geo, this.shape.points, this.tint, this.material, this.paint]) x.dispose();
  }
}
