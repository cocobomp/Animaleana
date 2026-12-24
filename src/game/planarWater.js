// Un vrai miroir pour l'eau la plus proche (ordinateur seulement) : la joueuse, ses animaux et les passants s'y voient, posés
// sur la photo des alentours (waterPhotos.js). Eux seuls sont redessinés, depuis l'autre côté de l'eau, dans une petite image
// transparente recadrée sur le bassin, une image sur deux, quand l'un d'eux est au bord. Redessiner aussi le décor coûtait
// quatre fois plus, pour une eau moins belle. Au téléphone, la photo suffit.

import * as THREE from 'three';

import { gfx } from './gfx.js';
import { screenTarget } from './screenTarget.js';
import { waterWatch } from './stillWater.js';

const SIZE = { w: 256, h: 128 };
const REACH = { full: 8, none: 12 }; // (m de la caméra : reflet entier, plus de reflet)
const BESIDE = 6; // (m du bord : plus loin, on ne se reflète pas)
const EVERY = 2; // (images : entre deux, le reflet suit la caméra)
const SORTED_FOR = 90; // (dessins : des bêtes arrivent, on change de lieu)
const MARGIN = 0.05; // (autour du bassin, en part de demi-écran : les rides lisent un peu à côté)
const FAR = 60; // (m)
const EDGE = 0.003; // (un cheveu sous l'eau : pas de fente au bord)
const FLAT = new THREE.Matrix4().makeScale(1, -1, 1);
const TO_PICTURE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

const scratch = { spot: new THREE.Vector3(), corner: new THREE.Vector4(), plane: new THREE.Plane(), up: new THREE.Vector3(0, 1, 0), clip: new THREE.Vector4(), q: new THREE.Vector4(), flip: new THREE.Matrix4(), view: new THREE.Matrix4(), crop: new THREE.Matrix4() };

/** Les quatre coins d'un bassin, dans le monde. */
function cornersOf({ uAt, uTurn, uBasin }, mesh) {
  const [c, s] = [Math.cos(uTurn.value), Math.sin(uTurn.value)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => {
    const [x, z] = [i * uBasin.value.x, k * uBasin.value.y];
    const corner = new THREE.Vector3(c * x + s * z, 0, c * z - s * x).add(uAt.value);
    return corner.applyMatrix4(mesh.matrixWorld);
  });
}

/** Le rectangle de l'image que couvre l'eau (-1 à 1) : [gauche, bas, droite, haut] ; null si elle n'y est pas. */
export function screenBox(corners, viewProjection) {
  const box = [1, 1, -1, -1];
  for (const { x, y, z } of corners) {
    const p = scratch.corner.set(x, y, z, 1).applyMatrix4(viewProjection);
    if (p.w <= 0.01) return [-1, -1, 1, 1]; // (un coin derrière l'œil : on a les pieds dans l'eau)
    box[0] = Math.min(box[0], p.x / p.w);
    box[1] = Math.min(box[1], p.y / p.w);
    box[2] = Math.max(box[2], p.x / p.w);
    box[3] = Math.max(box[3], p.y / p.w);
  }
  const cut = [Math.max(-1, box[0] - MARGIN), Math.max(-1, box[1] - MARGIN), Math.min(1, box[2] + MARGIN), Math.min(1, box[3] + MARGIN)];
  return cut[2] > cut[0] && cut[3] > cut[1] ? cut : null;
}

/** Le plan proche devient le plan de l'eau : rien de ce qui est dessous ne se dessine (Lengyel, « Oblique View Frustum »). */
function clipAtWater(eye, height) {
  const { plane, up, clip, q } = scratch;
  const e = eye.projectionMatrix.elements;
  plane.set(up, -height).applyMatrix4(eye.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1 - EDGE;
  e[14] = clip.w;
}

/** Place l'œil du reflet (camera retournée sous l'eau) et recadre sa vue sur le bassin ; false si l'eau n'est pas à l'écran. */
export function aimMirror(eye, camera, { height, corners }) {
  const { flip, view, crop } = scratch;
  flip.set(1, 0, 0, 0, 0, -1, 0, 2 * height, 0, 0, 1, 0, 0, 0, 0, 1);
  eye.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(FLAT);
  eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
  const e = eye.projectionMatrix.copy(camera.projectionMatrix).elements;
  e[10] = -(FAR + camera.near) / (FAR - camera.near);
  e[14] = (-2 * FAR * camera.near) / (FAR - camera.near);
  const box = screenBox(corners, view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
  if (!box) return false;
  clipAtWater(eye, height);
  const [w, h] = [box[2] - box[0], box[3] - box[1]];
  crop.set(2 / w, 0, 0, -(box[2] + box[0]) / w, 0, 2 / h, 0, -(box[3] + box[1]) / h, 0, 0, 1, 0, 0, 0, 0, 1);
  eye.projectionMatrix.premultiply(crop);
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  return true;
}

const inScene = (scene) => ([, mesh]) => {
  let top = mesh;
  while (top.parent) top = top.parent;
  return top === scene; // (l'auge des soins est dans un autre décor)
};

const writesNoAlpha = (m) => m.blending === THREE.CustomBlending && m.blendSrcAlpha === THREE.ZeroFactor;

/**
 * La scène en deux : alive, ceux qui ont un squelette, avec ce qu'ils portent ; still, tout le reste, que la photo montre déjà.
 * hair : leurs crins et leurs cheveux, qui n'écrivent pas leur alpha dans l'image du jeu (gfx.keepFrameAlpha).
 */
export function sortScene({ scene, world }) {
  const alive = new Set();
  const still = [];
  const hair = new Set();
  scene.traverse((o) => { if (o.isSkinnedMesh) alive.add(o.parent === scene || o.parent === world.group ? o : o.parent); });
  const walk = (o) => {
    if (alive.has(o)) return;
    if (o.isMesh || o.isPoints || o.isSprite || o.isLine) still.push(o);
    o.children.forEach(walk);
  };
  walk(scene);
  for (const root of alive) root.traverse((o) => [o.material].flat().forEach((m) => m && writesNoAlpha(m) && hair.add(m)));
  return { still, alive: [...alive], hair: [...hair] };
}

export class PlanarWater {
  constructor() {
    this.target = screenTarget(SIZE.w, SIZE.h);
    this.eye = new THREE.PerspectiveCamera();
    this.eye.matrixAutoUpdate = false;
    this.eye.matrixWorldAutoUpdate = false;
    this.shown = null; // (les réglages de l'eau qui a le miroir)
    this.turn = 0;
    this.sorted = { of: null, left: 0, still: [], alive: [], hair: [] };
    waterWatch.seen = new Map();
  }

  /** Avant chaque image du jeu. */
  update(game) {
    let near = gfx.fine.value > 0 ? this.nearest(game) : null;
    if (near && !this.isSomeoneBeside(game, near.shore)) near = null;
    waterWatch.seen.clear();
    if (this.shown && this.shown !== near?.basin) this.shown.uPlanar.value = 0;
    this.shown = near?.basin ?? null;
    if (!near) return;
    this.turn = (this.turn + 1) % EVERY;
    if (this.turn === 0 || near.basin.uPlanar.value === 0) this.reflect(game, near);
  }

  /** L'eau la plus proche parmi celles de la dernière image, si elle est à portée. */
  nearest({ camera, scene }) {
    let best = null;
    for (const [water, mesh] of [...waterWatch.seen].filter(inScene(scene))) {
      const { basin } = water.userData;
      const corners = cornersOf(basin, mesh);
      const shore = new THREE.Box3().setFromPoints(corners);
      const distance = shore.distanceToPoint(camera.position);
      if (distance < REACH.none && distance < (best?.distance ?? Infinity)) best = { basin, corners, shore, distance };
    }
    return best;
  }

  isSomeoneBeside(game, shore) {
    const { sorted } = this;
    const { group } = game.world;
    sorted.left -= 1;
    if (sorted.of !== group || sorted.left < 0) Object.assign(sorted, sortScene(game), { of: group, left: SORTED_FOR });
    const around = shore.clone().expandByScalar(BESIDE);
    return sorted.alive.some((o) => around.containsPoint(scratch.spot.setFromMatrixPosition(o.matrixWorld)));
  }

  reflect(game, { basin, corners, distance }) {
    const { eye, target, sorted } = this;
    if (!aimMirror(eye, game.camera, { height: corners[0].y, corners })) return;
    drawAlive(game, { eye, target, ...sorted });
    basin.tPlane.value = target.texture;
    basin.uPlane.value.copy(TO_PICTURE).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    basin.uPlanar.value = 1 - THREE.MathUtils.smoothstep(distance, REACH.full, REACH.none);
  }
}

/** Dessine les vivants dans une image à part, sur un fond transparent, sans rien faire avancer ni recalculer dans le jeu. */
function drawAlive({ renderer, scene }, { eye, target, still, hair }) {
  const { background, onBeforeRender, matrixWorldAutoUpdate } = scene;
  const { shadowMap } = renderer;
  const { autoUpdate } = shadowMap;
  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  const hidden = still.filter((o) => o.visible);
  // (les arbres ne changent pas de forme pour cet œil-là)
  Object.assign(scene, { background: null, onBeforeRender: () => {}, matrixWorldAutoUpdate: false });
  shadowMap.autoUpdate = false;
  for (const o of hidden) o.visible = false;
  for (const m of hair) m.blendSrcAlpha = THREE.OneFactor;
  try {
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
  } finally {
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color, before.alpha);
    for (const o of hidden) o.visible = true;
    for (const m of hair) m.blendSrcAlpha = THREE.ZeroFactor;
    Object.assign(scene, { background, onBeforeRender, matrixWorldAutoUpdate });
    shadowMap.autoUpdate = autoUpdate;
  }
}

/** Donne au jeu son miroir d'eau, sur un ordinateur en belle qualité ; un téléphone garde les photos. */
export function mirrorWaters(game) {
  const isPhone = globalThis.matchMedia?.('(pointer: coarse)').matches ?? true;
  if (isPhone || game.quality !== 'high') return;
  const mirror = new PlanarWater();
  game.beforeDraw.push((g) => mirror.update(g));
}
