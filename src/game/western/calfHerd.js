// 🐮 Les veaux de l'épreuve de lasso : de vrais animaux du jeu (leur modèle, leur marche, leur voix), prêtés le temps d'une
// partie. Leur conduite : src/sim/calves.js ; ici, leur place dans la carrière, leur numéro, leur cou pour la corde.
import * as THREE from 'three';

import { SHOWGROUND } from '../../sim/activities.js';
import { createAnimal } from '../../sim/animal.js';
import { besideHorse, calfGoes, freeCalf, newCalf, ropedCalf } from '../../sim/calves.js';
import { DAYS_PER_YEAR } from '../../sim/time.js';
import { AnimalEntity } from '../AnimalEntity.js';
import { gfx } from '../gfx.js';

const BREEDS = ['hereford', 'angus', 'retinta', 'charolaise', 'hereford'];
const YEARS = [0.42, 0.36, 0.48, 0.4, 0.45];
const NECK_R = 0.2;
const TAG_Y = 1.62;
const RETRY_EVERY = 1.5; // (s)
const RETRIES = 6;
const CLOSE = 7; // (m du cheval : plus loin, en qualité basse, il s'anime une image sur deux)
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** L'étiquette au-dessus du veau : son numéro, verte s'il faut le ramener. */
function numberTag(n, isCalled) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = isCalled ? '#2f9e58' : '#f6ecd6';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = isCalled ? '#ffffff' : '#7a5a34';
  ctx.stroke();
  ctx.fillStyle = isCalled ? '#ffffff' : '#4a2f1a';
  ctx.font = '900 80px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 64, 69);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  s.scale.setScalar(isCalled ? 0.62 : 0.48);
  return s;
}

export class CalfHerd {
  /** spots : [{ x, z, heading }] ; nerve ; numbers : un numéro par veau (ou null) ; called : ceux à ramener. */
  constructor(session, { spots, nerve, numbers = null, called = [] }) {
    this.session = session;
    this.frame = 0;
    const g = session.game;
    this.calves = spots.map((spot, i) => {
      const data = createAnimal({ species: 'cow', breed: BREEDS[i], sex: 'f', ageDays: YEARS[i] * DAYS_PER_YEAR, name: '', seed: 40 + i * 13 });
      const e = new AnimalEntity(data, g.world, g.scene);
      e.scripted = true;
      const sim = newCalf({ id: i, ...spot, nerve: Math.min(1, nerve * (0.85 + 0.3 * Math.random())) });
      const calf = { sim, e, number: numbers?.[i] ?? null };
      if (calf.number !== null) {
        calf.tag = numberTag(calf.number, called.includes(calf.number));
        session.group.add(calf.tag);
      }
      this.settle(calf);
      return calf;
    });
  }

  get free() {
    return this.calves.filter((c) => c.sim.mode === 'free');
  }

  /** Pose l'animal à la place calculée. */
  settle({ sim, e, tag }) {
    const x = sim.x + SHOWGROUND.x;
    const z = sim.z + SHOWGROUND.z;
    e.position.set(x, this.session.arena.root.position.y, z);
    e.heading = sim.heading;
    e.speed = sim.speed;
    e.root.rotation.y = sim.heading;
    tag?.position.set(x, e.position.y + TAG_Y, z);
  }

  /** horse : { x, z, speed } (repère de la carrière) ; o : { box, top }. */
  update(dt, horse, o) {
    const g = this.session.game;
    const herd = this.calves.map((c) => c.sim);
    const ctx = { playerPos: g.player.position, night: false, entities: [], game: g };
    this.frame += 1;
    for (const calf of this.calves) {
      const { sim } = calf;
      this.takeRealModel(calf, dt);
      if (sim.mode === 'free') freeCalf(sim, horse, dt, { herd, box: o.box, top: o.top(sim.nerve), rng: Math.random });
      else if (sim.mode === 'caught' || sim.mode === 'led') calf.tension = ropedCalf(sim, horse, dt, o.box);
      else if (sim.mode === 'going') this.goHome(calf, horse, dt);
      this.settle(calf);
      this.animate(calf, dt, { horse, ctx });
    }
  }

  animate(calf, dt, { horse, ctx }) {
    const { sim, e } = calf;
    calf.owed = (calf.owed ?? 0) + dt;
    const isFar = gfx.quality === 'low' && Math.hypot(sim.x - horse.x, sim.z - horse.z) > CLOSE;
    if (isFar && (this.frame + sim.id) % 2) return;
    e.update(calf.owed, ctx);
    calf.owed = 0;
  }

  /** Le modèle réaliste peut arriver après lui (réseau lent) : on réessaie de temps en temps, quelques fois. */
  takeRealModel(calf, dt) {
    if (calf.e.model.realCow || calf.tries >= RETRIES) return;
    calf.retry = (calf.retry ?? RETRY_EVERY) - dt;
    if (calf.retry > 0) return;
    calf.retry = RETRY_EVERY;
    calf.tries = (calf.tries ?? 0) + 1;
    calf.e.rebuildModel();
  }

  goHome(calf, horse, dt) {
    const isArrived = calfGoes(calf.sim, calf.path, dt, calf.goSpeed);
    besideHorse(calf.sim, horse, null);
    if (!isArrived) return;
    calf.sim.mode = 'penned';
    calf.sim.speed = 0;
    this.session.penned(calf);
  }

  /** Envoie un veau le long de path ([{ x, z }]), à speed m/s. */
  send(calf, path, speed) {
    calf.sim.mode = 'going';
    Object.assign(calf, { path, goSpeed: speed });
  }

  /** Son cou, dans le repère du monde : { c, axis, r }. */
  neckOf({ e }, out) {
    const { neck, head, neckBone, headBone } = e.model;
    (neckBone ?? neck).getWorldPosition(_a);
    (headBone ?? head).getWorldPosition(_b);
    out.c.lerpVectors(_a, _b, 0.35);
    out.axis.subVectors(_b, _a).normalize();
    out.r = NECK_R * e.scale;
    return out;
  }

  dispose() {
    for (const { e, tag } of this.calves) {
      e.dispose();
      tag?.material.map.dispose(); // (Session.end libère le reste de l'étiquette)
    }
  }
}
