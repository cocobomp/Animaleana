// 🎥 Un mur, un toit, un panneau entre la caméra et le personnage : il devient transparent en douceur et garde son
// ombre. La caméra évite d'abord les bâtiments elle-même (cameraClear.js) ; les arbres et les clôtures ont leur fondu
// (models/treeVeil.js, models/fenceVeil.js).

import * as THREE from 'three';

import { veilFencesBefore } from './models/fenceVeil.js';

const FADE_S = 0.25;
const LEFT = 0.18; // (opacité qui reste)
const LOOK_S = 0.1; // (s) : un regard sur deux vise la tête, l'autre les hanches (un toit bas laissait dépasser la tête)
const LOOK = { head: 0.8, hips: 0.5 }; // (part de la hauteur des yeux)
// (m) Rayon : plus petit, il ne cache personne ; plus grand, c'est un lot de décor de tout le lieu, jamais un seul objet.
const SIZE = { least: 0.8, most: 9 };
const BEFORE_HER = 0.3;
const ALONG = 9; // (m) : ce que la caméra peut avoir devant elle en suivant un chemin

const isBuildingPart = (o) => o.userData.noOccluder === false; // (murs et toits des bâtiments : bakeMeshes)

/** Ce qui peut cacher le personnage dans ce lieu (cherché une fois par lieu). */
function occludersOf(group) {
  const found = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noOccluder || Array.isArray(o.material) || o.geometry.type === 'PlaneGeometry') return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const size = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z);
    if (size > SIZE.least && (size < SIZE.most || isBuildingPart(o))) found.push(o);
  });
  return found;
}

/** Sa matière transparente : préparée une fois, refaite seulement si l'objet a changé de matière entre-temps. */
function fadeMaterial(o) {
  const { fadeMat, solidMat } = o.userData;
  if (fadeMat && (o.material === fadeMat || o.material === solidMat)) return fadeMat;
  fadeMat?.dispose();
  const { onBeforeCompile, customProgramCacheKey } = o.material; // (la neige et l'eau des toits : clone() les oublie)
  o.userData.solidMat = o.material;
  o.userData.fadeMat = Object.assign(o.material.clone(), { transparent: true, onBeforeCompile, customProgramCacheKey });
  return o.userData.fadeMat;
}

export class SeeThrough {
  constructor() {
    this.group = null;
    this.occluders = [];
    this.roofs = [];
    this.faded = new Set(); // (lu par inFront.js et PhotoMode.js)
    this.hits = { head: [], hips: [] };
    this.wait = 0;
    this.isHips = false;
    this.ray = new THREE.Raycaster();
  }

  /** À chaque image : camera regarde player (à la 3e personne ; isOn faux : tout redevient plein). */
  frame(dt, { camera, player, world, isOn = true }) {
    if (!isOn) return this.restore();
    veilFencesBefore(world, player);
    if (this.group !== world.group) this.enter(world.group);
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = LOOK_S;
      this.look(camera, player);
    }
    if (this.faded.size || this.hits.head.length || this.hits.hips.length) this.fade(dt);
  }

  enter(group) {
    for (const o of this.occluders) o.userData.fadeMat?.dispose();
    this.group = group;
    this.occluders = occludersOf(group);
    this.roofs = this.occluders.filter(isBuildingPart);
    this.faded.clear();
    this.hits = { head: [], hips: [] };
  }

  /** Tout redevient plein d'un coup (1re personne, photo). */
  restore() {
    veilFencesBefore(null);
    for (const o of this.faded) this.setVeil(o, 0);
    this.faded.clear();
    this.hits = { head: [], hips: [] };
  }

  look(camera, player) {
    this.isHips = !this.isHips;
    const part = this.isHips ? 'hips' : 'head';
    const to = this.ray.ray.direction.copy(player.position).setY(player.position.y + player.eyeHeight * LOOK[part]).sub(camera.position);
    this.ray.ray.origin.copy(camera.position);
    this.ray.far = Math.max(0, to.length() - BEFORE_HER);
    to.normalize();
    this.hits[part] = this.ray.intersectObjects(this.isHips ? this.roofs : this.occluders, false).map((h) => h.object);
  }

  /** Ce qui gêne ; un toit touché s'efface en entier, avec ses rives, son faîtage et sa neige. */
  inTheWay() {
    const hits = new Set([...this.hits.head, ...this.hits.hips]);
    for (const o of [...hits]) if (isBuildingPart(o)) for (const part of o.parent.children) if (isBuildingPart(part)) hits.add(part);
    return hits;
  }

  fade(dt) {
    const hits = this.inTheWay();
    for (const o of hits) this.faded.add(o);
    for (const o of this.faded) {
      const veil = THREE.MathUtils.clamp((o.userData.veil ?? 0) + (hits.has(o) ? dt : -dt) / FADE_S, 0, 1);
      this.setVeil(o, veil);
      if (veil === 0) this.faded.delete(o);
    }
  }

  /**
   * Les petits travaux qui préparent les murs au bord d'un chemin (points { x, z }), avant qu'on y passe : le premier qui
   * s'effaçait figeait l'image, le temps que la carte graphique apprenne sa matière transparente.
   */
  plan({ renderer, camera, scene, world }, points) {
    if (this.group !== world.group) this.enter(world.group);
    const at = new THREE.Vector3();
    const isAlong = (o) => {
      const { center, radius } = o.geometry.boundingSphere;
      at.copy(center).applyMatrix4(o.matrixWorld);
      return points.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < radius + ALONG);
    };
    return this.occluders.filter(isAlong).map((o) => () => {
      if (o.userData.veil) return; // (déjà en train de s'effacer)
      const plain = o.material;
      o.material = fadeMaterial(o);
      renderer.compile(o, camera, scene);
      o.material = plain;
    });
  }

  /** veil : de 0 (plein) à 1 (effacé). L'ombre, elle, reste entière. */
  setVeil(o, veil) {
    o.userData.veil = veil;
    const material = fadeMaterial(o);
    o.material = veil > 0 ? material : o.userData.solidMat;
    material.opacity = o.userData.solidMat.opacity * (1 - (1 - LEFT) * veil);
    material.depthWrite = veil < 0.5; // (plein : devant ce qui est derrière lui ; effacé : on voit au travers)
  }
}
