// Le vrai cheval, posé à la place calculée (src/sim/groundworkMove.js) : son sol, son cap, sa vitesse, le pas joué à
// l'envers quand il recule, et les deux points que tes mains regardent (sa tête, sa croupe).
import * as THREE from 'three';

import { ringOf } from '../Leading.js';

const MUZZLE = 1.56; // (m, taille 1) son nez quand il vient vers toi, encolure tendue (mesuré : poney, cheval, trait)
const MUZZLE_MAX = 1.7;
const RUMP = { back: -0.95, up: 0.9 }; // (m, taille 1)
const BACK_FROM = -0.02; // (m/s)
const _v = new THREE.Vector3();

export class HorseBody {
  constructor(e, world) {
    this.e = e;
    this.world = world;
    this.ring = new THREE.Vector3();
    this.rump = new THREE.Vector3();
    this.nose = MUZZLE * (e.scale ?? 1);
  }

  /** (m/s) la vitesse d'une foulée de 1, pour ce modèle à cette taille. */
  get stride() {
    return (this.e.model?.speedScale ?? 1) * (this.e.scale ?? 1);
  }

  /** up : (m) sa hauteur au-dessus du sol, en plein saut. */
  place(m, up = 0) {
    const { e } = this;
    e.position.set(m.x, this.world.heightAt(m.x, m.z) + up, m.z);
    e.heading = m.heading;
    e.speed = Math.abs(m.speed);
    this.playBackwards(m.speed < BACK_FROM);
  }

  /** Ses clips avancent toujours : en reculant, le pas se joue à l'envers. */
  playBackwards(isBack) {
    const mixer = this.e.model?.anim?.mixer;
    if (mixer && (mixer.timeScale < 0) !== isBack) mixer.timeScale = isBack ? -1 : 1;
  }

  /** De son milieu à ses naseaux (m) quand il allonge l'encolure : le plus loin vu jusqu'ici. */
  measureNose() {
    const { e } = this;
    const md = e.model;
    if (!md?.head || !md.mouth) return;
    md.head.localToWorld(_v.copy(md.mouth)).sub(e.position);
    const reach = _v.x * Math.sin(e.heading) + _v.z * Math.cos(e.heading);
    this.nose = Math.min(MUZZLE_MAX * (e.scale ?? 1), Math.max(this.nose, reach));
  }

  /** Après son animation : l'anneau du licol (ou le nœud de la cordelette) et sa croupe, dans le monde. */
  points() {
    const { e } = this;
    const s = e.scale ?? 1;
    e.root.updateWorldMatrix(true, true);
    this.measureNose();
    this.ring.copy(ringOf(e));
    this.rump.set(e.position.x + Math.sin(e.heading) * RUMP.back * s, e.position.y + RUMP.up * s, e.position.z + Math.cos(e.heading) * RUMP.back * s);
  }

  release() {
    this.playBackwards(false);
    this.e.speed = 0;
    this.e.scripted = false;
  }
}
