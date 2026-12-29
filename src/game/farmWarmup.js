// Préparer la ferme avant sa première image (Game.warmUp).
//
// Sans préparation, la première image de la ferme compilait d'un coup 17 à 32 programmes de shaders et envoyait
// toutes les géométries et les textures à la carte graphique : 1,7 s d'écran figé sur un Mac, plusieurs secondes sur
// un téléphone modeste. Ici, en trois temps qui laissent respirer la page (et avancer la barre de progression) :
// 1. les shaders (de ce qu'on peut voir en arrivant : openingPlan.js), demandés tous ensemble puis attendus sans bloquer (en parallèle si le navigateur sait :
//    KHR_parallel_shader_compile) ;
// 2. les textures, quelques millisecondes par image ;
// 3. des images dans un seul pixel, par paquets de maillages : la carte des ombres (et ses shaders de profondeur) et
//    les géométries partent à la carte graphique sans presque rien peindre ;
// 4. les robes de loin des bêtes, peintes d'avance (models/farBodyWarmup.js).
// La vraie première image est alors une image ordinaire. Même idée que la scène de soin (src/game/care/stage.js warm).

import * as THREE from 'three';

import { gatherHerd } from './coatHerd.js';
import { warmFarBodies } from './models/farBodyWarmup.js';
import { asObject, planOpening } from './openingPlan.js';

const SHADER_WAIT_MS = 8000; // au-delà, on n'attend plus (la première image finira le travail)
const SHADER_POLL_MS = 16;
const TEXTURE_SLICE_MS = 10; // (de travail entre deux images : la barre avance, un appareil rapide n'attend pas pour rien)
const MESH_BATCHES = 12; // (une image d'environ 0,2 s chacun sur une ferme vide : la barre avance)
// Parts de la barre : shaders, puis textures, puis géométries et ombres.
const SHADER_SHARE = 0.5;
const TEXTURE_SHARE = 0.3;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));

/** Le rendu sait-il être préparé (un vrai WebGLRenderer, pas un faux des tests) ? */
export function canWarm(renderer) {
  return !!renderer?.isWebGLRenderer && typeof renderer.compile === 'function' && typeof renderer.initTexture === 'function';
}

/** Les textures des matières des objets visibles (sans les cibles de rendu). */
export function sceneTextures(scene) {
  const textures = new Set();
  scene.traverseVisible((o) => {
    for (const m of [].concat(o.material ?? [])) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) textures.add(v);
    }
  });
  return textures;
}

/** Part des programmes prêts (1 s'il n'y en a pas, ou si le navigateur ne sait pas le dire). */
function programsReady(renderer) {
  const progs = renderer.info.programs ?? [];
  if (progs.length === 0) return 1;
  let ready = 0;
  for (const p of progs) if (!p.isReady || p.isReady()) ready++;
  return ready / progs.length;
}

/** Attend les programmes demandés ; watch() est appelé à chaque coup d'œil, avec la part déjà prête. */
async function waitForPrograms(renderer, { report, stopped }, watch = () => {}) {
  const t0 = performance.now();
  for (;;) {
    if (stopped()) return;
    const part = programsReady(renderer);
    watch(part);
    report(part * SHADER_SHARE);
    if (part >= 1 || performance.now() - t0 > SHADER_WAIT_MS) return;
    await wait(SHADER_POLL_MS);
  }
}

/**
 * La carte graphique dessine-t-elle pendant qu'elle fabrique des programmes ? On lui laisse un repère juste après les avoir
 * demandés : s'il passe avant qu'ils soient prêts, oui. Sinon, tout programme fabriqué en pleine partie fige l'image.
 */
function parallelProbe(renderer) {
  const gl = renderer.getContext();
  const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush?.();
  const probe = { isParallel: false };
  probe.watch = (part) => {
    if (probe.isParallel || part >= 1 || !fence) return;
    probe.isParallel = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
  };
  probe.end = () => fence && gl.deleteSync(fence);
  return probe;
}

/**
 * Demande les programmes de ce qui est déjà dans scene, sans les attendre : la carte graphique les fabrique pendant que
 * la page construit la suite (les animaux). opening : comme pour warmScene, sans later. Sur un téléphone qui ne sait pas
 * dire où il en est, ce qui est sur les côtés sera attendu aussi : autant le demander tout de suite.
 */
export function askShaders(renderer, scene, camera, opening) {
  camera.updateMatrixWorld();
  if (opening) {
    const { now, aside } = planOpening(scene, opening.view);
    const canTell = renderer.extensions.has('KHR_parallel_shader_compile');
    renderer.compile(asObject(canTell ? now : [...now, ...aside]), camera, scene);
  } else {
    renderer.compile(scene, camera);
  }
  renderer.getContext().flush();
}

async function warmShaders(renderer, scene, camera, { opening, ...ctx }) {
  if (!opening) {
    renderer.compile(scene, camera);
    return waitForPrograms(renderer, ctx);
  }
  const { now, aside, hidden } = planOpening(scene, opening.view);
  renderer.compile(asObject(now), camera, scene);
  const probe = parallelProbe(renderer);
  await waitForPrograms(renderer, ctx, probe.watch);
  probe.end();
  if (ctx.stopped()) return undefined;
  opening.later.hold(hidden);
  opening.later.isParallel = probe.isParallel;
  if (probe.isParallel) return void opening.later.hold(aside);
  renderer.compile(asObject(aside), camera, scene);
  return waitForPrograms(renderer, ctx);
}

async function warmTextures(renderer, scene, { report, stopped, rest }) {
  const textures = [...sceneTextures(scene)];
  let start = performance.now();
  for (const [i, texture] of textures.entries()) {
    if (stopped()) return;
    renderer.initTexture(texture);
    if (performance.now() - start < TEXTURE_SLICE_MS) continue;
    report(SHADER_SHARE + (TEXTURE_SHARE * (i + 1)) / textures.length);
    await rest();
    start = performance.now();
  }
}

/**
 * Une image dans un seul pixel, seuls les maillages de batch visibles. (Sans tri par la vue : la caméra n'est pas
 * encore à sa place de jeu, et ce qui est derrière elle doit partir aussi à la carte graphique.)
 */
export function renderPixel(renderer, scene, camera, batch) {
  const hidden = [];
  const keep = new Set(batch);
  scene.traverseVisible((o) => {
    if ((o.isMesh || o.isPoints) && !keep.has(o)) hidden.push(o);
  });
  for (const o of hidden) o.visible = false;
  const culled = batch.filter((o) => o.frustumCulled);
  for (const o of culled) o.frustumCulled = false;
  const size = renderer.getSize(new THREE.Vector2());
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, 1, 1);
  renderer.setViewport(0, 0, 1, 1);
  try {
    renderer.render(scene, camera);
  } finally {
    for (const o of hidden) o.visible = true;
    for (const o of culled) o.frustumCulled = true;
    renderer.setScissorTest(false);
    renderer.setScissor(0, 0, size.x, size.y);
    renderer.setViewport(0, 0, size.x, size.y);
  }
}

async function warmGeometries(renderer, scene, camera, { report, stopped, rest }) {
  const meshes = [];
  scene.traverseVisible((o) => {
    if (o.isMesh || o.isPoints) meshes.push(o);
  });
  const per = Math.max(1, Math.ceil(meshes.length / MESH_BATCHES));
  const base = SHADER_SHARE + TEXTURE_SHARE;
  for (let i = 0; i < meshes.length; i += per) {
    await rest();
    if (stopped()) return;
    renderPixel(renderer, scene, camera, meshes.slice(i, i + per));
    report(base + ((1 - base) * Math.min(meshes.length, i + per)) / meshes.length);
  }
}

/**
 * Prépare scene (vue par camera) pour renderer. o : { onProgress(part 0–1), isCancelled() → true pour arrêter, opening }.
 * rest() : la pause entre deux lots (d'office, jusqu'à la prochaine image).
 * opening : { later : LaterWarmup, view : { eye, yaw } }, pour laisser à plus tard ce qu'on ne voit pas en arrivant.
 * Ne lève pas : un souci (contexte perdu…) laisse simplement la première image finir le travail.
 */
export async function warmScene(renderer, scene, camera, o = {}) {
  if (!canWarm(renderer)) return;
  const report = o.onProgress ?? (() => {});
  const stopped = () => !!o.isCancelled?.() || !!renderer.getContext()?.isContextLost?.();
  const ctx = { report, stopped, opening: o.opening, rest: o.rest ?? nextFrame };
  try {
    camera.updateMatrixWorld();
    gatherHerd([scene]);
    await warmShaders(renderer, scene, camera, ctx);
    await warmTextures(renderer, scene, ctx);
    await warmGeometries(renderer, scene, camera, ctx);
    await warmFarBodies(scene, { draw: (meshes) => renderPixel(renderer, scene, camera, meshes), stopped });
    report(1);
  } catch (e) {
    console.warn('[farmWarmup] préparation de la ferme interrompue', e?.message ?? e);
  }
}
