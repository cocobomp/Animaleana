// Les bois d'un lieu : chaque arbre prend une essence du pays (essences.js) et se dessine selon sa distance à la caméra.
// Tout près : branches et grappes entières, avec leur ombre ; plus loin, les mêmes en plus simple ; à l'horizon, une
// image à plat, la même pour tous (treeFar.js). Les formes se fondent l'une dans l'autre (treeMaterial.js). Un appel de
// dessin par forme d'arbre en vue, et un seul pour tous les lointains.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { bareTreeGeometry, barkMaterial, FINEST_LEVEL } from './bareTree.js';
import { bambooGeometry, broadGeometry } from './broadTrees.js';
import { cypressGeometry, pineGeometry, spruceGeometry } from './conifers.js';
import { leavesOf, pickByWeight, SPECIES, tintOf, woodsOf } from './essences.js';
import { tintHSL } from './nature.js';
import { agaveGeometry, bushGeometry, heatherGeometry, pampasGeometry, tuftGeometry } from './shrubs.js';
import { neutralOf } from './treeAtlas.js';
import { farCellOf, farTreeMaterial, farTreeMesh } from './treeFar.js';
import { fadeByDistance, treeMaterial } from './treeMaterial.js';
import { dappledShade } from './treeShade.js';

// Distances (m) à la caméra où l'arbre se simplifie, et largeur du fondu.
const REACH = { low: { near: 27, mid: 74 }, high: { near: 44, mid: 125 } };
const SOFT = { near: 4, mid: 10 };
// Les petites plantes (touffes, bruyère, agaves), sans silhouette lointaine, s'effacent plus tôt : part de ces distances.
const SMALL = 0.45;
// La liste des arbres proches est refaite quand la caméra a bougé d'autant (m).
const STEP = 1.5;
// Rayon (m) d'un arbre à l'échelle 1, pour savoir s'il est dans l'image.
const TREE_RADIUS = 6.5;
// Décors immobiles (soins, route) : combien de formes différentes au plus.
const STILL_KINDS = 3;

// Clarté du feuillage pour une teinte donnée (le soleil du jeu est fort).
const LEAF_GAIN = 0.85;

const FORMS = {
  spruce: spruceGeometry, pine: pineGeometry, cypress: cypressGeometry, bamboo: bambooGeometry,
  heather: heatherGeometry, agave: agaveGeometry, pampas: pampasGeometry, tuft: tuftGeometry,
};
// La case de l'atlas qui habille ces formes (sa couleur moyenne : neutralOf).
const CELL = { spruce: 'spruceTop', pine: 'pine', cypress: 'pine', bamboo: 'hanging' };
const UP = new THREE.Vector3(0, 1, 0);
const frac = (x) => x - Math.floor(x);

/** Les pièces d'un arbre : [géométrie, matière ('cards' ou 'bark')]. */
function partsOf(species, shape, detail, season) {
  const { form, bark, full, hang } = SPECIES[species];
  const leaves = leavesOf(species, season);
  if (FORMS[form]) return [[FORMS[form](shape, detail, leaves), 'cards']];
  if (form === 'bush') return [[bushGeometry(shape, detail, leaves), 'cards']];
  const isPhoto = detail === 'near' && !bark;
  const cards = [broadGeometry(shape, detail, { leaves, bark: isPhoto ? null : bark ?? 'bark', full, hang }), 'cards'];
  if (!isPhoto) return [cards];
  // (de près, l'écorce photographiée ; nu, les rameaux fins sont aussi en volume)
  return [[bareTreeGeometry(shape, leaves && gfx.quality !== 'high' ? FINEST_LEVEL - 1 : FINEST_LEVEL), 'bark'], cards];
}

/** L'arbre planté en p : essence, forme, matrice, teinte et silhouette lointaine. */
function plantOne(p, { species, shape, season, tint = null }) {
  const { size, facing, lean = 0 } = SPECIES[species];
  const slim = 0.9 + frac(p.r * 13) * 0.2;
  const wide = p.s * size[0] * slim;
  const high = p.s * size[1] * (0.92 + frac(p.r * 5.7) * 0.16);
  const turn = facing === undefined ? p.turn ?? p.r : facing + (frac(p.r * 3.1) - 0.5) * 0.7;
  const q = new THREE.Quaternion().setFromAxisAngle(UP, turn);
  if (lean) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (frac(p.r * 7.7) - 0.5) * 2 * lean));
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - 0.05, p.z), q, new THREE.Vector3(wide, high, wide));
  const farColor = new THREE.Color(tint ?? tintOf(species, season, p.r * 31));
  const cell = CELL[SPECIES[species].form] ?? leavesOf(species, season);
  const isTrue = farColor.getHex() === 0xffffff; // (nu, ou fleuri : l'atlas a déjà la bonne couleur)
  // (chacun un peu plus jaune ou plus bleu, plus ou moins clair)
  if (!isTrue) tintHSL(farColor, (frac(p.r * 7.3) - 0.5) * 0.03, (frac(p.s * 9.1) - 0.5) * 0.1, (frac(Math.abs(p.x * 0.37 + p.z * 0.23)) - 0.5) * 0.06).multiplyScalar(LEAF_GAIN);
  const color = farColor.clone();
  if (!isTrue && cell) color.setRGB(...neutralOf(cell).map((v, i) => v * farColor.toArray()[i]));
  return { x: p.x, y: p.y, z: p.z, s: p.s, matrix, color, farColor, wide, high, cell: farCellOf(species, shape, season) };
}

/** Un maillage instancié à remplir : place pour count arbres. */
function instances(geo, mat, count, shadow) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  im.castShadow = shadow;
  im.receiveShadow = true;
  return im;
}

/** Pose les arbres de list dans les maillages meshes (le bois en photo garde sa couleur). */
function fill(meshes, list) {
  for (const im of meshes) {
    list.forEach((t, i) => {
      im.setMatrixAt(i, t.matrix);
      if (!im.userData.isBark) im.setColorAt(i, t.color);
    });
    im.count = list.length;
    im.visible = list.length > 0;
    im.boundingSphere = null; // (pour les rayons des photos : à refaire avec les arbres du moment)
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor.needsUpdate = true;
  }
}

/** Les maillages d'une essence à un détail. (L'herbe haute ne porte pas d'ombre : son pied est peint plus sombre.) */
function meshesOf({ species, shape, count, season }, detail, mats) {
  return partsOf(species, shape, detail, season).map(([geo, kind]) => {
    const isGrass = SPECIES[species].form === 'tuft';
    const im = instances(geo, mats[kind], count, detail === 'near' && !isGrass);
    im.userData.isBark = kind === 'bark';
    im.userData.noOccluder = isGrass; // (de l'herbe devant les sabots ne gâche pas une photo)
    if (kind === 'cards') im.customDepthMaterial = dappledShade(geo);
    return im;
  });
}

/** Distances (m) de fondu, à la taille size : fin de la forme proche, début de la moyenne, sa fin, début de la lointaine. */
function limitsOf(size) {
  const reach = REACH[gfx.quality === 'high' ? 'high' : 'low'];
  const [near, mid] = [reach.near * size, reach.mid * size];
  return { midIn: near, nearOut: near + SOFT.near, farIn: mid, midOut: mid + SOFT.mid };
}

const band = (...limits) => ({ value: new THREE.Vector4(...limits) });

/** Les matières proches et moyennes pour ces distances. */
function materialsFor({ midIn, nearOut, farIn, midOut }, capped) {
  const nearBand = band(-2, -1, midIn, nearOut);
  return {
    near: { cards: treeMaterial({ capped, band: nearBand }), bark: fadeByDistance(barkMaterial(capped), nearBand) },
    mid: { cards: treeMaterial({ capped, band: band(midIn, nearOut, farIn, midOut) }) },
  };
}

/** Bois d'un lieu où l'on se promène : plant() sème, grow() construit, frame(camera) range les arbres par distance. */
export class Grove {
  constructor({ season, capped }) {
    Object.assign(this, { season, capped });
    this.group = new THREE.Group();
    this.kinds = new Map();
    this.eye = new THREE.Vector3(Infinity, 0, 0);
    this.view = new THREE.Matrix4();
    this.frustum = new THREE.Frustum();
    this.ball = new THREE.Sphere();
  }

  /**
   * Sème des arbres ou des plantes (spots { x, y, z, s, r }) des bois type ; mix : d'autres essences que celles du pays ;
   * color : leur teinte, si ce n'est pas celle de l'essence (l'herbe haute prend celle du pré).
   */
  plant(type, spots, mix = woodsOf(type).mix, color = null) {
    for (const p of spots) {
      const species = pickByWeight(mix, frac(p.r * 23.7 + (p.turn === undefined ? p.s * 3.3 : 0)));
      const { shapes } = SPECIES[species];
      const shape = shapes[Math.floor(frac(p.r * 41.3) * shapes.length)];
      const key = `${species}-${shape}`;
      if (!this.kinds.has(key)) this.kinds.set(key, { species, shape, season: this.season, trees: [] });
      this.kinds.get(key).trees.push(plantOne(p, { species, shape, season: this.season, tint: color }));
    }
    return this.group;
  }

  /** Construit les maillages des arbres semés. */
  grow() {
    const { capped } = this;
    const sizes = { tree: limitsOf(1), small: limitsOf(SMALL) };
    const mats = { tree: materialsFor(sizes.tree, capped), small: materialsFor(sizes.small, capped) };
    let total = 0;
    for (const kind of this.kinds.values()) {
      const set = { ...kind, count: kind.trees.length };
      const size = kind.trees[0].cell ? 'tree' : 'small';
      kind.limits = sizes[size];
      kind.near = meshesOf(set, 'near', mats[size].near);
      kind.mid = meshesOf(set, 'mid', mats[size].mid);
      for (const im of [...kind.near, ...kind.mid]) {
        im.frustumCulled = false; // (frame() ne garde que les arbres en vue)
        im.visible = false;
        this.group.add(im);
      }
      total += kind.trees.length;
    }
    if (!total) return this;
    this.far = farTreeMesh(total, farTreeMaterial({ capped, band: band(sizes.tree.farIn, sizes.tree.midOut, 9998, 9999) }));
    this.far.frustumCulled = false;
    this.far.userData.noOccluder = true;
    this.group.add(this.far);
    this.sort(new THREE.Vector3()); // (vus du milieu de la ferme, en attendant la première image)
    return this;
  }

  /** Avant chaque image : les arbres proches, moyens (ceux que voit la caméra) et lointains. */
  frame(camera) {
    if (!this.far) return;
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const hasMoved = eye.distanceTo(this.eye) > STEP;
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!hasMoved && view.equals(this.view)) return;
    this.view.copy(view);
    this.frustum.setFromProjectionMatrix(view);
    if (hasMoved) this.sort(eye, (t) => this.isSeen(t));
    else this.fillMid((t) => this.isSeen(t));
  }

  /** Range tous les arbres selon leur distance à eye. (Les proches gardent leur ombre même hors de l'image.) */
  sort(eye, isSeen = () => true) {
    this.eye.copy(eye);
    let n = 0;
    for (const { trees, near, limits } of this.kinds.values()) {
      for (const t of trees) t.away = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
      trees.sort((a, b) => a.away - b.away); // (du plus proche au plus loin : ce qui est caché n'est pas calculé)
      for (const t of trees) if (t.cell && t.away > limits.farIn - STEP) this.far.userData.put(n++, t);
      fill(near, trees.filter((t) => t.away < limits.nearOut + STEP));
    }
    this.far.count = n;
    this.far.visible = n > 0;
    this.far.instanceMatrix.needsUpdate = true;
    if (this.far.instanceColor) this.far.instanceColor.needsUpdate = true;
    this.fillMid(isSeen);
  }

  fillMid(isSeen) {
    for (const { trees, mid, limits: { midIn, midOut } } of this.kinds.values()) {
      fill(mid, trees.filter((t) => t.away > midIn - STEP && t.away < midOut + STEP && isSeen(t)));
    }
  }

  isSeen(t) {
    this.ball.center.set(t.x, t.y + t.high * 4.5, t.z);
    this.ball.radius = TREE_RADIUS * Math.max(t.wide, t.high);
    return this.frustum.intersectsSphere(this.ball);
  }
}

/**
 * Des arbres immobiles (fond d'une scène de soin, bord de route) : entiers en deçà de lodFrom m de l'origine, simples
 * au-delà ; variants : combien de formes différentes (0 : STILL_KINDS) ; mix, color : voir Grove.plant.
 */
export function stillWoods(type, spots, season, { capped, lodFrom, variants = 0, mix = woodsOf(type).mix, color = null }) {
  const g = new THREE.Group();
  const kinds = Object.entries(mix).flatMap(([species, w]) => SPECIES[species].shapes.map((shape, i) => ({ species, shape, w: w / (i + 1) })))
    .sort((a, b) => b.w - a.w).slice(0, variants || STILL_KINDS);
  const mats = { cards: treeMaterial({ capped }), bark: null };
  const weights = Object.fromEntries(kinds.map((k, i) => [i, k.w]));
  const lists = kinds.map(() => []);
  for (const p of spots) lists[+pickByWeight(weights, frac(p.r * 23.7 + p.s * 3.3))].push(p);
  kinds.forEach((kind, i) => {
    for (const detail of ['near', 'mid']) {
      const mine = lists[i].filter((p) => (Math.hypot(p.x, p.z) < lodFrom) === (detail === 'near'));
      if (!mine.length) continue;
      if (detail === 'near') mats.bark ??= barkMaterial(capped);
      const meshes = meshesOf({ ...kind, count: mine.length, season }, detail, mats);
      fill(meshes, mine.map((p) => plantOne(p, { ...kind, season, tint: leavesOf(kind.species, season) ? color : null })));
      g.add(...meshes);
    }
  });
  return g;
}
