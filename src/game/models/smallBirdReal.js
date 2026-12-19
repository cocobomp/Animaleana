// Petits oiseaux réalistes : le moineau « Bird_Sparrow_01 » de la Microsoft Rocketbox Avatar Library (MIT,
// public/models/sparrow.glb, tools/oiseaux/), animé par le code — le GLB n'a pas de clips. Au sol ou perché, il
// sautille (accroupi, bond, ailes entrouvertes, atterrissage), picore, tourne la tête par à-coups comme les vrais
// oiseaux, penche la tête, hoche la queue, ouvre les ailes et les secoue ; en vol, ailes déployées qui battent, pattes
// repliées. Le rouge-gorge est celui de SDPM Esare (CC BY 4.0, public/models/robin.glb), avec les mêmes noms d'os ; ses
// ailes repliées sont d'une pièce : il les entrouvre à peine. S'il n'est pas chargé : le moineau repeint (robinCoat.js).
//
// Repère : regard vers +x, origine au sol sous ses pattes (comme les objets du jour, care/extras.js). Taille réelle
// (≈ 12 cm de haut) ; l'appelant l'agrandit s'il le faut. createSmallBird() rend null si le GLB n'est pas là :
// l'appelant garde l'oiseau dessiné par le code.

import * as THREE from 'three';
import { getModel, instantiate, instantiateGltf } from '../assets.js';
import { makeBirdRig, AXIS } from './birdRig.js';
import { fixBounds, ROBIN_KEY, SPARROW_KEY } from './henReal.js';
import { robinTexture } from './robinCoat.js';

/** Ailes déployées (vol) : rotations des os de l'aile gauche (l'aile droite en miroir). */
const SPREAD = { arm: 1.4, forearmPitch: -1.2, forearmRoll: 0.5 };
/** Pattes repliées sous le ventre, en vol (rad). */
const TUCK = { thigh: -1.5, calf: 1.5 };
/** Battement : amplitude autour des ailes déployées (rad, à l'épaule). */
const FLAP = 0.75;
/** Un bond : durée (s), hauteur (m), longueur (m, taille réelle). */
const HOP = { t: 0.26, h: 0.022, len: 0.035 };
/** Le bond : part du geste où il touche le sol (le reste : l'atterrissage amorti), et de combien le corps s'abaisse (m). */
const LAND = 0.8;
const SQUASH = 0.004;
/** Le rouge-gorge : ses ailes, d'une seule pièce, s'écartent du corps de cette part seulement. */
const ROBIN_WINGS = 0.3;
/** Sa texture, peinte sombre, éclaircie pour la lumière du jeu. */
const ROBIN_BRIGHT = 1.35;
/** Une becquée : descente et remontée (s). */
const PECK_T = 0.22;

/** Vrai si le GLB du moineau est chargé. */
export const hasRealSmallBird = () => !!getModel(SPARROW_KEY);

const ease = (t) => t * t * (3 - 2 * t);
/** Une bosse de 0 à 1 puis 0 sur t ∈ [0, 1]. */
const bump = (t) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t));

/** Pose du moineau à partir de ses gestes du moment (repos à 0). */
function pose(rig, p, wingPart = 1) {
  rig.reset();
  // (picorer : tout le corps bascule vers l'avant autour des hanches, les pattes restent droites)
  rig.turn('spine', AXIS.pitch, p.bow);
  for (const s of ['L', 'R']) rig.turn(`thigh${s}`, AXIS.pitch, -p.bow);
  // (le cou porte les ailes dans ce squelette : on le plie, les ailes restent au corps)
  rig.turn('neck', AXIS.pitch, p.neck);
  for (const s of ['L', 'R']) rig.turn(`clav${s}`, AXIS.pitch, -p.neck);
  rig.turn('head', AXIS.yaw, p.look);
  rig.turn('head', AXIS.roll, p.tilt);
  rig.turn('tail', AXIS.pitch, p.tail);
  for (const [s, m] of [['L', 1], ['R', -1]]) {
    const w = p.wings * wingPart;
    rig.turn(`arm${s}`, AXIS.roll, m * (SPREAD.arm * w + p.flap * wingPart));
    rig.turn(`forearm${s}`, AXIS.pitch, SPREAD.forearmPitch * w);
    rig.turn(`forearm${s}`, AXIS.roll, m * SPREAD.forearmRoll * w);
    rig.turn(`thigh${s}`, AXIS.pitch, TUCK.thigh * p.tuck);
    rig.turn(`calf${s}`, AXIS.pitch, TUCK.calf * p.tuck);
  }
}

/**
 * Un petit oiseau réaliste, ou null si le GLB manque.
 * opts : robin (rouge-gorge), mode ('ground' : sautille autour de sa place ; 'perch' : sur une lisse, sautille sur
 * place et se retourne ; 'fly' : en vol, userData.flap(phase) bat des ailes), range (m, taille réelle : jusqu'où il
 * sautille), tint (couleur multipliée : l'hirondelle sombre), rand, keep (ramasse les matières à libérer), gltf (un GLB
 * déjà chargé à la place de celui d'assets.js : tests).
 */
export function createSmallBird({ robin = false, mode = 'ground', range = 0.05, tint = null, rand = Math.random, keep = null, gltf = null } = {}) {
  // (le vrai rouge-gorge ne vole pas : ailes repliées)
  const ownRobin = robin && mode !== 'fly' && !gltf ? instantiate(ROBIN_KEY) : null;
  const inst = ownRobin ?? (gltf ? instantiateGltf(gltf) : instantiate(SPARROW_KEY));
  if (!inst) return null;
  const wingPart = ownRobin ? ROBIN_WINGS : 1;
  inst.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (robin && !ownRobin) o.material.map = robinTexture(o.material.map) ?? o.material.map;
    if (ownRobin) o.material.color.multiplyScalar(ROBIN_BRIGHT);
    if (tint != null) o.material.color.set(tint);
    o.material.needsUpdate = true;
    keep?.(o.material);
  });
  const g = new THREE.Group();
  g.name = robin ? 'rouge-gorge' : 'moineau';
  const body = new THREE.Group();
  g.add(body);
  // (le GLB regarde vers +z : tourné d'un quart de tour, il regarde vers +x)
  inst.scene.rotation.y = Math.PI / 2;
  body.add(inst.scene);
  const rig = makeBirdRig(inst.scene);
  const p = { bow: 0, neck: 0, look: 0, tilt: 0, tail: 0, wings: 0, flap: 0, tuck: 0 };
  if (mode === 'fly') {
    p.wings = 1;
    p.tuck = 1;
    body.rotation.z = -0.12; // (le corps à l'horizontale, la queue dans l'axe)
    g.userData.flap = (phase) => {
      p.flap = Math.sin(phase) * FLAP;
      p.tail = 0.25;
      pose(rig, p);
    };
    pose(rig, p);
    fixBounds(inst.scene, 0.3);
    return g;
  }
  const life = makeLife({ body, p, mode, range, rand });
  g.userData.step = (dt) => {
    life(dt);
    pose(rig, p, wingPart);
  };
  pose(rig, p, wingPart);
  fixBounds(inst.scene, 0.3);
  g.userData.real = true;
  return g;
}

/** Ce qu'il fait : un geste à la fois (bond, becquées, ailes), la tête et la queue vivent par-dessus. */
function makeLife({ body, p, mode, range, rand }) {
  let act = null;
  let wait = 0.4 + rand() * 0.8;
  let look = { from: 0, to: 0, t: 1, next: 0.3 };
  let tail = 0;
  let clock = 0;
  const start = body.position.clone();

  function choose() {
    const r = rand();
    if (r < 0.42) {
      // (un bond : vers un point autour de sa place, ou demi-tour sur la lisse)
      const yaw0 = body.rotation.y;
      let yaw1 = yaw0;
      let to = body.position.clone();
      if (mode === 'perch') {
        if (rand() < 0.35) yaw1 = yaw0 + Math.PI;
      } else {
        const back = body.position.distanceTo(start) > range * 0.6;
        const a = back ? Math.atan2(-(start.z - body.position.z), start.x - body.position.x) : yaw0 + (rand() - 0.5) * 2.4;
        yaw1 = a;
        to = body.position.clone().add(new THREE.Vector3(Math.cos(a) * HOP.len, 0, -Math.sin(a) * HOP.len));
      }
      act = { kind: 'hop', t: 0, from: body.position.clone(), to, yaw0, yaw1, d: HOP.t + 0.1 };
    } else if (r < 0.78) act = { kind: 'peck', t: 0, n: 1 + Math.floor(rand() * 3), d: 0 };
    else if (r < 0.9) act = { kind: 'wings', t: 0, d: 0.9 };
    else act = { kind: 'still', t: 0, d: 0.6 + rand() };
    if (act.kind === 'peck') act.d = act.n * PECK_T + 0.05;
  }

  function hop(a) {
    // (accroupi 0,1 s, bond, atterrissage amorti : le corps s'écrase un peu, les ailes s'entrouvrent en l'air)
    const k = a.t / a.d;
    const crouch = 0.1 / a.d;
    const air = Math.min(1, Math.max(0, (k - crouch) / (LAND - crouch)));
    body.position.lerpVectors(a.from, a.to, ease(air));
    body.position.y = bump(air) * HOP.h - SQUASH * (bump(k / crouch) + bump((k - LAND) / (1 - LAND)));
    body.rotation.y = a.yaw0 + (a.yaw1 - a.yaw0) * ease(air);
    p.wings = 0.28 * bump(air);
    p.flap = 0.25 * Math.sin(air * Math.PI * 4) * bump(air);
    p.tail = 0.25 * bump(air);
  }

  return (dt) => {
    clock += dt;
    // (la tête : un regard tenu, puis un à-coup rapide vers un autre côté)
    look.t += dt / 0.09;
    look.next -= dt;
    if (look.next <= 0) {
      look = { from: p.look, to: (rand() - 0.5) * 2.2, t: 0, next: 0.25 + rand() * 1.1 };
      p.tilt = rand() < 0.25 ? (rand() - 0.5) * 0.7 : 0;
    }
    p.look = look.from + (look.to - look.from) * ease(Math.min(1, look.t));
    // (la queue : un hochement de temps en temps)
    tail = Math.max(0, tail - dt * 4);
    if (rand() < dt * 0.4) tail = 1;
    p.tail = 0.35 * bump(1 - tail);
    p.bow = 0;
    p.neck = 0.04 * Math.sin(clock * 5);
    p.wings = 0;
    p.flap = 0;
    if (!act) {
      wait -= dt;
      if (wait <= 0) choose();
      return;
    }
    act.t += dt;
    if (act.kind === 'hop') hop(act);
    if (act.kind === 'peck') {
      const k = (act.t % PECK_T) / PECK_T;
      p.bow = 0.75 * bump(k);
      p.neck = 0.45 * bump(k);
      p.look *= 1 - bump(k);
    }
    if (act.kind === 'wings') {
      const k = act.t / act.d;
      p.wings = 0.75 * bump(k);
      p.flap = 0.35 * Math.sin(act.t * 38) * bump(k);
    }
    if (act.t >= act.d) {
      if (act.kind === 'hop') body.position.copy(act.to).setY(0);
      act = null;
      wait = 0.2 + rand() * 1.2;
    }
  };
}
