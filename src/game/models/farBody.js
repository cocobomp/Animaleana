// La robe de loin d'une bête (téléphone). Calculer une robe — ses taches, le sens de son poil, ses reflets — coûte bien plus
// que d'éclairer une image : à dix mètres, ses triangles sont plus petits qu'un point de l'écran et un seul cheval coûtait
// plus que toute la cour. Au-delà de quelques mètres, la bête porte donc une robe déjà peinte : ses couleurs, son relief et
// sa rugosité, calculés une fois par la carte graphique (farBodyOven.js) dans de petites images, puis seulement lus.
//
// - Mêmes sommets (os, poil gonflé, ventre rond, tonte), même lumière : seule la couleur n'est plus recalculée.
// - Un second maillage porte cette robe ; celui de la robe calculée reste en place, caché, pour tout ce qui le lit.
// - La robe change (boue, pluie, tonte, taches de « Mon vrai animal ») : elle se repeint, une bête par image au plus.
// - S'il manque quoi que ce soit, la bête garde sa robe calculée.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { coatText, readCoat, teachPainting } from './farBodyCoat.js';
import { FAR_KINDS } from './farBodyKinds.js';
import { isKnownCoat } from './farBodyShader.js';
import { CoatState } from './farBodyState.js';

/**
 * Taille d'un point de l'écran sur la bête (m, bête de taille 1) d'où sa robe de loin se met, et où elle s'enlève. La robe
 * calculée n'y montre déjà plus un poil (farCoat.js). À deux points par pixel, un téléphone y est à 7 m.
 */
const RANGE = { away: 0.0048, back: 0.0044 };
/** Même mesure : d'ici à RANGE.back, la robe calculée prend peu à peu partout son air de loin. Au passage, rien ne change. */
const SOON = 0.0036;
/** Images entre deux coups d'œil à l'état de la robe. */
const LOOK_EVERY = 16;

/** Toutes les robes de loin de la page (farBodyOven.js s'occupe de celles de sa scène). */
export const farBodies = new Set();

const _p = new THREE.Vector3();

/** Le maillage qui porte la robe lue far à la place de mesh : mêmes os, même boîte, même ordre de dessin. */
function twinOf(mesh, far, bounds) {
  const { castShadow, receiveShadow, renderOrder, customDepthMaterial } = mesh;
  const twin = new mesh.constructor(mesh.geometry, far, bounds);
  twin.bind(mesh.skeleton, mesh.bindMatrix);
  Object.assign(twin, { visible: false, castShadow, receiveShadow, renderOrder, customDepthMaterial });
  twin.raycast = () => {}; // (le doigt touche la robe calculée, toujours là)
  mesh.parent.add(twin);
  bounds?.meshes?.push(twin);
  return twin;
}

/** Ce qui porte la robe coat : le corps, et les oreilles dressées de certains chiens. */
const wornBy = (root, coat) => root.getObjectsByProperty('material', coat).filter((o) => o.isSkinnedMesh);
/** Combien d'indices de geometry sont de la peau (les mèches du contour viennent après, furLocks.js). */
const skinIndices = ({ userData, index, drawRange }) => userData.locks?.from ?? Math.min(index.count, drawRange.count);

export class FarBody {
  /** uniforms : les réglages de sa robe calculée (coatText). */
  constructor(model, species, uniforms) {
    const { coatMesh: mesh, bounds } = model;
    const coat = mesh.material;
    Object.assign(this, { model, species, mesh, coat, images: null, isBaked: false, isAsking: true, isShown: false, isBroken: false });
    this.farSoon = { value: 0 };
    this.maps = { farShade: { value: null }, farLean: { value: null }, farTint: { value: null }, farKept: { value: null } };
    this.state = new CoatState(uniforms);
    this.age = Math.floor(Math.random() * LOOK_EVERY); // (toutes les bêtes ne regardent pas leur robe à la même image)
    this.far = readCoat(coat, { species, maps: this.maps });
    teachPainting(coat, this);
    this.pieces = wornBy(model.root, coat).map((o) => ({ mesh: o, twin: twinOf(o, this.far, bounds), skin: o.geometry, count: skinIndices(o.geometry), drawn: null }));
    coat.onBeforeRender = (renderer, scene, camera, geometry, object) => {
      const piece = this.pieces.find((p) => p.mesh === object);
      if (piece) piece.drawn = geometry;
    };
    farBodies.add(this);
  }

  /** Choisit la robe vue par view : { eye, pixel : taille d'un point de l'écran à un mètre }. */
  look({ eye, pixel }) {
    const { mesh } = this;
    const isHeld = this.isBroken || this.model.lodHold || mesh.material !== this.coat;
    const size = isHeld ? 0 : (pixel * _p.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye)) / mesh.matrixWorld.getMaxScaleOnAxis();
    this.farSoon.value = THREE.MathUtils.smoothstep(size, SOON, RANGE.back);
    const isFar = size > (this.isShown ? RANGE.back : RANGE.away);
    if (isFar && !this.isAsking) this.isAsking = !this.isBaked || (++this.age % LOOK_EVERY === 0 && this.state.hasMoved());
    this.show(isFar && this.isBaked);
  }

  show(isShown) {
    this.isShown = isShown;
    for (const { mesh, twin } of this.pieces) {
      mesh.visible = !isShown;
      twin.visible = isShown;
      if (!isShown) continue;
      twin.geometry = mesh.geometry;
      twin.morphTargetInfluences = mesh.morphTargetInfluences;
      twin.layers.mask = mesh.layers.mask;
    }
  }

  /** Les sommets de sa peau (skin) sont-ils déjà dans la carte graphique (drawn : ce qui a été dessiné) ? */
  isKnown() {
    return this.pieces.every(({ drawn, skin }) => drawn?.attributes.position === skin.attributes.position);
  }

  /** Elle sort du four (farBodyOven.js). */
  served() {
    const { images, maps } = this;
    maps.farShade.value = images.shade.texture;
    maps.farLean.value = images.lean.texture;
    maps.farTint.value = images.tint.texture;
    maps.farKept.value = images.kept.texture;
    this.state.take();
    this.isBaked = true;
    this.isAsking = false;
  }

  /** Ses images sont perdues : robe calculée, le temps de les refaire. */
  spoil() {
    this.isBaked = false;
    this.isAsking = true;
    for (const piece of this.pieces) piece.drawn = null;
    this.show(false);
  }

  /** La cuisson a échoué : elle garde pour de bon sa robe calculée. */
  fail(err) {
    console.warn('[farBody] robe de loin abandonnée', this.species, err?.message ?? err);
    this.isBroken = true;
    this.isAsking = false;
    this.show(false);
  }

  dispose() {
    farBodies.delete(this);
    this.show(false);
    for (const { twin } of this.pieces) twin.removeFromParent();
    this.far.dispose();
    for (const image of Object.values(this.images ?? {})) image.dispose();
    this.images = null;
  }
}

/** Donne sa robe de loin à model (en qualité téléphone) ; à appeler une fois sa robe calculée entièrement prête. */
export function giveFarBody(model, species) {
  const coat = model.coatMesh?.material;
  if (gfx.quality !== 'low' || !coat?.isMeshStandardMaterial) return;
  const text = coatText(coat);
  if (!isKnownCoat(text)) return;
  const { place = 'uv' } = FAR_KINDS[species];
  if (wornBy(model.root, coat).some(({ geometry }) => !geometry.attributes[place])) return;
  model.far = new FarBody(model, species, text.uniforms);
  const { dispose } = model;
  model.dispose = () => {
    model.far.dispose();
    dispose?.call(model);
  };
}
