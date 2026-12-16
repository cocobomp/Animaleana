// Le chien de la ferme rassemble les chevaux (src/sim/roundup.js) : il contourne le groupe, se place derrière lui et
// le pousse vers la porte de l'écurie (chacun rentre alors dans son box), ou vers le paddock. Il réutilise la
// conduite du troupeau d'AnimalEntity (herdCtrl : le chien « pusher », les chevaux poussés).
import * as THREE from 'three';

import { t } from '../i18n.js';
import { addStat } from '../sim/profile.js';
import { ROUNDUP, arrivedAt, dogSpot, groupOf, pickHerdDog } from '../sim/roundup.js';
import { enclosure, inside } from './nav.js';

const PASTURE_MARGIN = 1.5; // (m) bien entré dans le paddock
const HERD_SKILL = 2; // points de conduite gagnés par le chien
const DONE_TOAST = 5000;

export class HorseRoundup {
  constructor(game) {
    this.game = game;
    this.active = null;
  }

  /** Les chiens adultes de la ferme, ici (ni chien de client ou de passage, ni chien du refuge). */
  dogs() {
    const ours = (d) => !d.client && !d.guest && !d.foster;
    return [...this.game.entities.values()].filter((e) => e.data.species === 'dog' && ours(e.data) && e.stage !== 'baby' && !e.ridden);
  }

  /** Le chien qui peut le faire (entité), ou null. */
  dog() {
    const list = this.dogs();
    const pick = pickHerdDog(list.map((e) => e.data));
    return pick ? list.find((e) => e.data === pick) : null;
  }

  /** Les chevaux à rassembler : 'in' ceux qui sont dehors, 'out' ceux qui sont au box. */
  horses(dir) {
    return [...this.game.entities.values()].filter((e) => e.data.species === 'horse' && !e.ridden && !e.data.following
      && !e.data.client && !e.data.guest && (dir === 'out' ? !!e.data.stalled : !e.data.stalled));
  }

  /** dir : 'in' (vers l'écurie) ou 'out' (au paddock). */
  start(dir) {
    const g = this.game;
    const dog = this.dog();
    if (!dog) return g.ui.toast(t('why_noDog'));
    const flock = this.horses(dir);
    if (!flock.length) return g.ui.toast(t('dogHorses_none'));
    this.stop(false);
    g.herding?.stop(false);
    const goal = this.goalOf(dir);
    if (!goal) return g.ui.toast(t('dogHorses_none'));
    for (const e of flock) {
      if (dir === 'out') e.data.stalled = false; // (il sort de son box ; le chien l'attend devant l'écurie)
      e.sleeping = false;
      e.herdCtrl = { from: dog.position, goal: new THREE.Vector3(), center: new THREE.Vector3() };
    }
    dog.data.following = false;
    dog.herdCtrl = { pusher: true, target: dog.position.clone() };
    this.active = { dir, dog, flock, goal, time: 0, phase: Math.random() * Math.PI * 2 };
    g.ui.toast(t(dir === 'in' ? 'dogHorses_in' : 'dogHorses_out', { name: dog.data.name, g: dog.data.sex }), DONE_TOAST);
    return true;
  }

  goalOf(dir) {
    if (dir === 'out') {
      const pad = enclosure('paddock');
      return pad ? new THREE.Vector3(pad.x, 0, pad.z) : null;
    }
    return this.game.buildingSpot('stable');
  }

  arrived(e) {
    const h = this.active;
    if (h.dir === 'in') return arrivedAt(e.position, h.goal);
    const pad = enclosure('paddock');
    return !!pad && inside(pad, e.position.x, e.position.z, PASTURE_MARGIN);
  }

  update(dt) {
    const h = this.active;
    if (!h) return;
    h.time += dt;
    // Arrivés devant l'écurie : chacun rentre dans son box (le chien ne le pousse plus).
    for (const e of h.flock) if (e.herdCtrl && this.arrived(e)) this.settle(e);
    const left = h.flock.filter((e) => e.herdCtrl && this.game.entities.has(e.data.id));
    if (!left.length) {
      this.stop(true);
      return;
    }
    if (h.time > ROUNDUP.maxTime) {
      left.forEach((e) => this.settle(e));
      this.stop(true);
      return;
    }
    const group = groupOf(left.map((e) => e.position));
    for (const e of left) {
      e.herdCtrl.from = h.dog.position;
      e.herdCtrl.center.set(group.center.x, 0, group.center.z);
      e.herdCtrl.goal.copy(e.navTarget(h.goal));
    }
    const spot = dogSpot(h.dog.position, group, h.goal, h.time, h.phase);
    h.dog.herdCtrl?.target.set(spot.x, 0, spot.z);
  }

  /** Ce cheval est arrivé : au box (rentrée), ou libre au paddock (sortie). */
  settle(e) {
    e.herdCtrl = null;
    e.state = 'idle';
    e.timer = 1;
    if (this.active?.dir === 'in') this.game.interiors?.stall(e.data, null, true);
  }

  stop(success) {
    const h = this.active;
    if (!h) return;
    this.active = null;
    for (const e of h.flock) if (e.herdCtrl) e.herdCtrl = null;
    h.dog.herdCtrl = null;
    if (!success) return;
    const g = this.game;
    addStat(g.profile, 'herds');
    const dog = h.dog.data;
    dog.skills = dog.skills ?? {};
    dog.skills.herding = Math.min(100, (dog.skills.herding ?? 0) + HERD_SKILL);
    h.dog.emit?.('⭐', 2);
    g.ui.toast(t(h.dir === 'in' ? 'dogHorses_doneIn' : 'dogHorses_doneOut', { name: dog.name, g: dog.sex }), DONE_TOAST);
  }
}
