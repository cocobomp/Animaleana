// Le matériel du travail à pied, posé autour de toi quand l'exercice en a besoin : les barres au sol, le petit obstacle, et
// tes plots si tu en as. Il se pose de l'autre côté du cercle, là où il y a la place ; tu t'éloignes : il se repose autour
// de toi. Dit quand le cheval a passé les barres (poles) ou sauté (jumped). Règles : src/sim/groundworkProps.js.
import * as THREE from 'three';

import { ownedVariant } from '../../sim/gear.js';
import { onCircle } from '../../sim/groundworkCircle.js';
import {
  BARS, CONES, HOP, SET, barAngles, barLength, coneAngles, hasPassed, pastSpot, spotFor,
} from '../../sim/groundworkProps.js';
import { audio } from '../audio.js';
import { coneParts, groundPole, poleMaterial, smallJump } from '../models/groundworkProps.js';
import { freeAround } from './place.js';
import { PropSet } from './propSet.js';

const WOOD = 0xb78d5c;
const TOC = { poles: 190, jump: 170, cones: 320 }; // (Hz) le petit bruit en touchant le sol

/** Un « toc » mat de bois (ou de plastique) posé dans l'herbe. */
function knock(f) {
  if (!audio.ready() || !audio.gate('groundworkKnock', 0.05)) return;
  audio.tone(audio.sfx, { type: 'triangle', f, curve: [[0.05, f * 0.6]], dur: 0.07, gain: 0.16, attack: 0.002, release: 0.05 });
}

export class Props {
  constructor(game, S) {
    this.game = game;
    this.S = S;
    this.main = null; // { kind, set, x, z, r, phi, angles, half } : les barres ou l'obstacle
    this.cones = null;
    this.leaving = [];
    this.still = 0;
    this.passing = {};
    this.s = null; // (m) son avance sur les barres ou l'obstacle, le long du cercle
  }

  /** La couleur de ce qu'elle a acheté, ou null : les barres en bois de la ferme, pas de plots. */
  colourOf(id) {
    const p = this.game.profile;
    if (!ownedVariant(p, id)) return null;
    return p.tackColors?.[id] ?? null;
  }

  /** Une image, avant qu'il avance. wanted : 'poles', 'jump' ou null. Renvoie les événements pour l'exercice. */
  step(dt, { wanted, isWalking }) {
    this.still = isWalking ? 0 : this.still + dt;
    const onDown = (kind) => () => knock(TOC[kind]);
    this.main?.set.update(dt, onDown(this.main.kind));
    this.cones?.set.update(dt, onDown('cones'));
    for (const set of this.leaving) set.update(dt);
    for (const set of this.leaving.filter((x) => x.isGone)) set.dispose();
    this.leaving = this.leaving.filter((x) => !x.isGone);
    if (this.main && (this.main.kind !== wanted || this.isAway(this.main))) this.main = this.away(this.main);
    if (this.cones && this.isAway(this.cones)) this.cones = this.away(this.cones);
    if (this.canPlace(isWalking)) this.place(wanted);
    return this.watch();
  }

  away(item) {
    item.set.leave();
    this.leaving.push(item.set);
    return null;
  }

  /** Tu t'es éloignée, ou le cercle a changé de taille : c'est à reposer. */
  isAway(item) {
    const { circle } = this.S.room;
    return Math.hypot(circle.x - item.x, circle.z - item.z) > SET.moved || Math.abs(circle.r - item.r) > SET.grown;
  }

  canPlace(isWalking) {
    const { room, isLeaving } = this.S;
    return !isWalking && !isLeaving && this.still > SET.still && room.circle.ok && !room.walk && !this.leaving.length;
  }

  place(wanted) {
    const { circle } = this.S.room;
    const base = { x: circle.x, z: circle.z, r: circle.r };
    if (wanted && !this.main) this.main = this.placeMain(wanted, base);
    if (!this.cones && ownedVariant(this.game.profile, 'groundCones')) this.cones = this.placeCones(base);
  }

  placeMain(kind, base) {
    const { move, e, body } = this.S;
    const scale = e.scale ?? 1;
    const length = barLength(kind === 'poles' ? BARS.length : HOP.length, scale);
    const outer = base.r + length / 2;
    const free = freeAround(this.game.world, base, outer + 1, 0);
    const phi = spotFor(base, onCircle(move, base, 1).phi, outer, free);
    const colour = this.colourOf('groundPoles');
    const material = poleMaterial(colour);
    const wood = new THREE.MeshStandardMaterial({ color: colour ? 0xf1ede2 : WOOD, roughness: 0.75 });
    const angles = kind === 'poles' ? barAngles(phi, base.r, body.stride) : [phi];
    const set = new PropSet(this.game.scene, this.game.world);
    for (const a of angles) {
      const mesh = kind === 'poles' ? groundPole(material, wood, { length, r: BARS.r })
        : smallJump(material, wood, { length, r: BARS.r, height: HOP.height * scale });
      set.put(mesh, { x: base.x + Math.sin(a) * base.r, z: base.z + Math.cos(a) * base.r, yaw: a - Math.PI / 2 });
    }
    this.passing = {};
    return { ...base, kind, set, phi, angles, half: ((angles.at(-1) - angles[0]) * base.r) / 2 };
  }

  placeCones(base) {
    const { geometry, material } = coneParts(this.colourOf('groundCones') ?? 'orange');
    const set = new PropSet(this.game.scene, this.game.world);
    const phi = this.main?.phi ?? onCircle(this.S.move, base, 1).phi;
    const r = base.r - CONES.inside;
    for (const a of coneAngles(phi)) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      set.put(mesh, { x: base.x + Math.sin(a) * r, z: base.z + Math.cos(a) * r, yaw: a });
    }
    return { ...base, set };
  }

  /** Où il en est de ce qui est posé ; ce qu'il vient de passer. */
  watch() {
    const { move, e } = this.S;
    this.s = null;
    const m = this.main;
    if (!m || move.mode !== 'circle') return [];
    this.s = pastSpot(onCircle(move, m, 1).phi, m.phi, move.dir, m.r);
    if (m.kind !== 'poles') return [];
    return hasPassed(this.passing, this.s, m.half, e.scale ?? 1) ? [{ type: 'poles' }] : [];
  }

  /** En plein dessus : il finit de passer avant de tourner ou de s'arrêter. */
  get isBusy() {
    return this.s !== null && Math.abs(this.s) < this.main.half + SET.busy * (this.S.e.scale ?? 1);
  }

  dispose() {
    for (const set of [this.main?.set, this.cones?.set, ...this.leaving]) set?.dispose();
    this.leaving = [];
  }
}
