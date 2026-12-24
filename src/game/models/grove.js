// Les bois d'un lieu : chaque arbre prend une essence du pays (essences.js) et se dessine selon sa distance à la caméra.
// Tout près : branches et grappes entières, avec leur ombre ; plus loin, les mêmes en plus simple ; à l'horizon, une
// image à plat, la même pour tous (treeFar.js). Une forme se fond dans la suivante (treeFade.js). Un appel de dessin par
// forme d'arbre en vue, et un seul pour tous les lointains. L'arbre qui cache le personnage s'efface (treeVeil.js).

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { barkMaterial } from './barkMaterial.js';
import { pickByWeight, SPECIES, woodsOf } from './essences.js';
import { fadeByInstance, fadeCode } from './treeFade.js';
import { farTreeMaterial, farTreeMesh } from './treeFar.js';
import { fill, show } from './treeFill.js';
import { treeMaterial } from './treeMaterial.js';
import { lookOf, meshesOf, plantOne } from './treeMeshes.js';
import { isInTheWay, outlineOf, veilTree } from './treeVeil.js';

// Distances (m) à la caméra où l'arbre se simplifie ; il garde sa forme jusqu'à HOLD m de part et d'autre.
const REACH = { low: { near: 25, mid: 68 }, high: { near: 46, mid: 130 } };
const HOLD = 1.2;
// Sur un téléphone qui peine, l'image à plat arrive plus tôt : à cette part de la distance, quand le décor est au plus léger.
const LEAST_REACH = 0.5;
// Les petites plantes (touffes, bruyère, agaves), sans silhouette lointaine, s'effacent plus tôt : part de ces distances.
const SMALL = 0.45;
// Les distances sont refaites quand la caméra a bougé de STEP m ; plus de JUMP d'un coup (autre lieu, photo) : sans fondu.
const STEP = 1.5;
const JUMP = 12;
// Durée (ms) du fondu d'une forme à l'autre ; une image, au plus, pour l'effacement d'un arbre qui gêne.
const FADE = 350;
const LONG_FRAME = 60;
// Les formes, de la plus proche à la plus lointaine ; NONE : trop loin pour une petite plante.
const [NEAR, MID, FAR, NONE] = [0, 1, 2, 3];

const frac = (x) => x - Math.floor(x);

/** La forme d'un arbre à cette distance ; ease : la part de sa portée gardée par ce téléphone. */
function levelAt({ away, level, reach, cell }, ease) {
  const isWithin = (limit, own) => away < limit + (level <= own ? HOLD : -HOLD);
  if (isWithin(reach.near, NEAR)) return NEAR;
  if (isWithin(reach.mid * ease, MID)) return MID;
  return cell ? FAR : NONE;
}

/** Bois d'un lieu où l'on se promène : plant() sème, grow() construit, frame(camera) range les arbres par distance. */
export class Grove {
  constructor({ season, capped }) {
    Object.assign(this, { season, capped });
    this.group = new THREE.Group();
    this.kinds = new Map();
    this.far = null;
    this.eye = new THREE.Vector3();
    this.view = new THREE.Matrix4();
    this.frustum = new THREE.Frustum();
    this.ball = new THREE.Sphere();
    this.ease = 1;
    this.isAtEase = gfx.fine.value > 0; // (tout le décor est dessiné)
    this.isFading = false;
    this.lastVeil = -Infinity;
    this.isSeen = this.isSeen.bind(this);
  }

  /**
   * Sème des arbres ou des plantes (spots { x, y, z, s, r }, et species pour une essence choisie) des bois type ; mix :
   * d'autres essences que celles du pays ; color : leur teinte, si ce n'est pas celle de l'essence (l'herbe haute prend
   * celle du pré).
   */
  plant(type, spots, mix = woodsOf(type).mix, color = null) {
    for (const p of spots) {
      const species = p.species ?? pickByWeight(mix, frac(p.r * 23.7 + (p.turn === undefined ? p.s * 3.3 : 0)));
      const { shapes } = SPECIES[species];
      const shape = shapes[Math.floor(frac(p.r * 41.3) * shapes.length)];
      const look = lookOf(species, shape, this.season);
      if (!this.kinds.has(look)) this.kinds.set(look, { species, shape, season: this.season, trees: [] });
      this.kinds.get(look).trees.push(plantOne(p, { species, shape, season: this.season, tint: color }));
    }
    return this.group;
  }

  /** Construit les maillages des arbres semés. */
  grow() {
    const { capped } = this;
    const { near, mid } = REACH[gfx.quality === 'high' ? 'high' : 'low'];
    const mats = { cards: fadeByInstance(treeMaterial({ capped })), bark: fadeByInstance(barkMaterial(capped)) };
    let total = 0;
    for (const kind of this.kinds.values()) {
      const set = { ...kind, count: kind.trees.length };
      kind.meshes = [meshesOf(set, 'near', mats), meshesOf(set, 'mid', mats)];
      for (const im of kind.meshes.flat()) {
        im.frustumCulled = false; // (frame() ne garde que les arbres en vue)
        this.group.add(im);
      }
      const shape = kind.meshes[MID][0].geometry;
      const { center, radius } = shape.boundingSphere;
      kind.outline = SPECIES[kind.species].form === 'tuft' ? null : outlineOf(shape); // (l'herbe et les fleurs ne cachent personne)
      for (const t of kind.trees) {
        const size = t.cell ? 1 : SMALL;
        const reach = { near: near * size, mid: mid * size };
        Object.assign(t, { reach, level: NONE, left: NONE, since: -Infinity, part: 1, veil: 0, outline: kind.outline, middle: t.y + center.y * t.high, radius: (radius + 1) * Math.max(t.wide, t.high) });
      }
      total += kind.trees.length;
    }
    if (!total) return this;
    this.far = farTreeMesh(total, fadeByInstance(farTreeMaterial({ capped })));
    this.far.frustumCulled = false;
    this.far.userData.noOccluder = true;
    this.group.add(this.far);
    this.shadeMid();
    this.sort(this.eye, -Infinity); // (vus du milieu de la ferme, en attendant la première image)
    this.fillAll(0);
    return this;
  }

  /**
   * Sur un téléphone à l'aise, les arbres de forme moyenne (dès 25 m) font aussi de l'ombre, sinon ils flottent sur le pré :
   * la carte du soleil, refaite de temps en temps seulement (farmShadows.js), va plus loin qu'eux. Un ordinateur dessine déjà
   * entiers tous les arbres de la sienne.
   */
  shadeMid() {
    if (gfx.quality === 'high') return;
    for (const { meshes, outline } of this.kinds.values()) {
      for (const im of meshes?.[MID] ?? []) im.castShadow = this.isAtEase && !!outline;
    }
  }

  /** La part du décor que ce téléphone dessine (0 à 1, sceneryDetail.js) ; les arbres qui changent de forme se fondent. */
  setDetail(share, now = performance.now()) {
    this.isAtEase = share >= 1;
    this.shadeMid();
    const ease = LEAST_REACH + (1 - LEAST_REACH) * share;
    if (ease === this.ease) return;
    this.ease = ease;
    if (!this.far) return;
    this.sort(this.eye, now);
    this.isFading = true; // (la prochaine image les range, même sans bouger)
  }

  /**
   * Avant chaque image : les arbres proches, moyens (ceux que voit la caméra) et lointains. subject : ce que la caméra
   * regarde ({ at, wide : sa demi-largeur en m }), pour effacer l'arbre qui le cache ; null : aucun ne s'efface.
   */
  frame(camera, now = performance.now(), subject = null) {
    if (!this.far) return;
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const step = eye.distanceTo(this.eye);
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const hasTurned = !view.equals(this.view);
    const isJump = step > JUMP;
    if (step > STEP) this.sort(eye, isJump ? -Infinity : now);
    const isVeiling = this.veil(eye, subject, isJump ? Infinity : Math.min(LONG_FRAME, now - this.lastVeil));
    this.lastVeil = now;
    if (step < STEP && !hasTurned && !this.isFading && !isVeiling) return;
    this.view.copy(view);
    this.frustum.setFromProjectionMatrix(view);
    if (step > STEP || this.isFading) this.fillAll(now, this.isSeen);
    else for (const kind of this.kinds.values()) this.fillKind(kind, this.isSeen);
  }

  /** Efface les arbres entre eye et subject, fait revenir les autres, de ms millisecondes ; vrai tant que l'un d'eux change. */
  veil(eye, subject, ms) {
    const look = subject && { eye, ...subject };
    const far = STEP + (subject ? eye.distanceTo(subject.at) : 0);
    let isChanging = false;
    for (const { trees, outline } of this.kinds.values()) {
      if (!outline) continue;
      for (const t of trees) {
        const isNear = t.away - t.radius < far;
        if ((isNear || t.veil) && veilTree(t, !!look && isNear && isInTheWay(t, look), ms)) isChanging = true;
      }
    }
    return isChanging;
  }

  /** La forme de chaque arbre vu de eye ; ceux qui en changent commencent leur fondu à since. */
  sort(eye, since) {
    this.eye.copy(eye);
    for (const { trees } of this.kinds.values()) {
      for (const t of trees) {
        t.away = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
        const level = levelAt(t, this.ease);
        if (level !== t.level) Object.assign(t, { left: t.level, level, since });
      }
      trees.sort((a, b) => a.away - b.away); // (du plus proche au plus loin : ce qui est caché n'est pas calculé)
    }
  }

  /** Remplit les maillages d'une forme, proches et moyens. */
  fillKind({ trees, meshes }, isSeen) {
    fill(meshes[NEAR], trees, NEAR, isSeen);
    fill(meshes[MID], trees, MID, isSeen);
  }

  /** Remplit tous les maillages à l'instant now ; isSeen : absent, tout est en vue. */
  fillAll(now, isSeen) {
    this.isFading = false;
    let n = 0;
    for (const kind of this.kinds.values()) {
      for (const t of kind.trees) {
        t.part = Math.min(1, (now - t.since) / FADE);
        if (t.part < 1) this.isFading = true;
        if (t.level === FAR) this.far.userData.put(n++, t, fadeCode(t.part));
        else if (t.left === FAR && t.part < 1) this.far.userData.put(n++, t, fadeCode(t.part, true));
      }
      this.fillKind(kind, isSeen);
    }
    show(this.far, n);
  }

  isSeen(t) {
    this.ball.center.set(t.x, t.middle, t.z);
    this.ball.radius = t.radius;
    return this.frustum.intersectsSphere(this.ball);
  }
}
