// 🍼 D'autres animaux dans une scène de soin (src/game/care/stage.js) : le partenaire de la rencontre, les petits de la
// naissance. Un « acteur » est un vrai double, avec les repères et la vie de son espèce (petStage.js, ruminant.js,
// stage.js), dans la même scène et sous la même lumière : il n'y a qu'un seul rendu pour tous.

import * as THREE from 'three';
import { CareStage, PickProxy, buildDouble } from './stage.js';
import { PetStage } from './petStage.js';
import { RUMINANT_FIT } from './ruminant.js';

const PETS = { dog: PetStage, cat: PetStage, rabbit: PetStage };
const FITS = { sheep: RUMINANT_FIT, goat: RUMINANT_FIT, cow: RUMINANT_FIT };

/** Lui, sans selle ni licol : on se rencontre et on naît tout nu. (Ses données restent les siennes, lues à travers.) */
export const bareOf = (a) => Object.create(a, { gear: { value: {} } });

/** Ce que l'animal de la scène a de lui-même (stage.js build), pour un acteur. */
function blank(stage, a, double) {
  return {
    game: stage.game,
    a,
    species: a.species,
    fit: FITS[a.species] ?? null,
    double,
    model: double.model,
    holder: double.holder,
    camera: stage.camera,
    time: Math.random() * 8, // (chacun respire à son rythme)
    yaw: 0,
    pitch: 0,
    st: { v: 0, moving: false, sleeping: false, sad: false, graze: 0, feeder: 0, turn: 0, fat: 1, ears: null, near: true },
    mood: { look: null, lookAmt: 0, feeder: 0, chew: 0, ears: null, nod: 0, nuzzle: 0, lift: null, liftAmt: 0, happy: 0, annoyed: 0 },
    pst: {},
    extra: { chew: 0, nuzzle: 0, flinch: 0, jaw: 0 },
  };
}

/**
 * Ajoute l'animal a à la scène. fine : on le regarde de près (sinon, un modèle plus léger) ; model : déjà construit (les
 * tests). Renvoie l'acteur : mood, st, marks, box, live(nom), pick(x, y), et remove().
 */
export function addActor(stage, a, { entity = null, fine = true, model = null } = {}) {
  const fit = FITS[a.species] ?? null;
  const double = buildDouble(bareOf(a), entity, model ?? fit?.model?.(a) ?? null, { game: stage.game });
  const actor = Object.assign(Object.create((PETS[a.species] ?? CareStage).prototype), blank(stage, a, double));
  if (!fine) double.model.setFurCloseUp?.(false);
  if (a.species === 'cat') double.model.setLod?.(0, true);
  actor.holder.rotation.y = Math.PI / 2;
  actor.holder.traverse((m) => {
    // (peut-être ses matières de la ferme : la scène n'y touche pas, stage.js unify)
    for (const x of [].concat(m.material ?? [])) stage.foreign.add(x);
    if (!m.isMesh) return;
    m.castShadow = m.castShadow !== false;
    m.receiveShadow = true;
  });
  stage.scene.add(actor.holder);
  actor.measure();
  const proxy = new PickProxy(double.model.coatMesh ? [double.model.coatMesh] : []);
  if (double.model.pickIndex) proxy.index = () => double.model.pickIndex;
  const tick = (dt) => {
    actor.time += dt;
    actor.life(dt);
    if (!actor.mood.pose) return;
    actor.holder.updateMatrixWorld(true);
    actor.mood.pose(dt);
  };
  stage.afterLife = [...(stage.afterLife ?? []), tick];
  stage.actors = [...(stage.actors ?? []), actor];
  // (arrivé en cours de scène : ses mèches sont peintes tout de suite)
  if (stage.ready) double.model.cards?.warm(stage.renderer);
  actor.proxy = proxy;
  actor.pick = (x, y) => {
    const h = proxy.hit(stage.rayAt(x, y), stage.time);
    if (h) h.region = fit?.region ? fit.region(h.boneName) : actor.boneRegion(h.boneName);
    return h;
  };
  let isOff = false;
  actor.remove = () => {
    if (isOff) return;
    isOff = true;
    stage.afterLife = stage.afterLife.filter((f) => f !== tick);
    stage.actors = stage.actors.filter((x) => x !== actor);
    stage.scene.remove(actor.holder);
    proxy.dispose();
    double.dispose();
  };
  stage.disposables.push({ dispose: actor.remove });
  return actor;
}

/** La mise au point et les ombres couvrent aussi ces acteurs : la boîte de la scène s'élargit (stage.js focusRange). */
export function widen(stage, ...units) {
  const box = new THREE.Box3().setFromObject(stage.holder);
  for (const u of units) box.union(new THREE.Box3().setFromObject(u.holder));
  stage.box = box;
  return box;
}
