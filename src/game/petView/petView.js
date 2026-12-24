// L'animal de « Mon vrai animal », vivant : on le tourne du doigt, on s'en approche, on touche l'endroit d'une tache, et ce
// qu'on change se voit tout de suite. C'est la scène de soin du jeu (src/game/care/stage.js : un seul rendu gardé pour la
// session, une image qui s'allège si le téléphone peine) dans un studio clair, avec une caméra qui tourne autour de lui.

import * as THREE from 'three';

import { lifeStage } from '../../sim/animal.js';
import { stageFor, stageModel } from '../care/stageFor.js';
import { touchedMark, touchedZone } from '../models/markTouch.js';
import { markShape, skinUnder } from '../models/markZones.js';
import { listenFingers } from './petFingers.js';
import { FOV, PetOrbit } from './petOrbit.js';
import { restSide, sightOf } from './petSights.js';
import { petStudio } from './petStudio.js';

const REST_YAW = { left: 0.85, right: -0.85 }; // de trois quarts, ce côté-là vers nous
const MAX_STEP = 0.05; // s : après une image très longue, l'animal ne saute pas
/** Un petit a une grosse tête : on s'en approche moins. */
const BABY_SIGHT = 0.75;
const STAY = 2.4; // s : le temps de voir une tache de près, puis on revoit tout l'animal
const HAPPY = 0.4;
const SAME_PINCH = 0.3; // s
/** Un nouvel animal arrive : il s'étire un rien, puis se pose. */
const POP = { time: 0.34, stretch: 0.045 };

const _p = new THREE.Vector3();

export class PetView {
  /**
   * animal : un animal du jeu (createAnimal) ; isStill : moins d'animations ; onTouch({ zone, side, at, index }) : un doigt posé
   * sur sa peau, sans glisser (index : la tache qui est là, -1 s'il n'y en a pas). renderer, model : pour les tests. Lève une
   * erreur si WebGL manque.
   */
  constructor({ game, animal, isStill = false, onTouch = () => {}, renderer = null, model = null }) {
    this.stage = stageFor({ game, a: animal, set: petStudio, renderer, model });
    this.stage.isAllSharp = true;
    this.canvas = this.stage.canvas;
    this.orbit = new PetOrbit({ restYaw: REST_YAW[restSide(animal.look.marks)], isStill });
    this.isStill = isStill;
    this.onTouch = onTouch;
    this.isDisposed = false;
    this.leaveAt = Infinity;
    this.pinched = { at: -Infinity, focus: null };
    this.bornAt = -Infinity;
    this.settle();
    this.unlisten = listenFingers(this.canvas, {
      turn: (dx, dy) => { this.stay(); this.orbit.drag(dx, dy); },
      release: (speed) => this.orbit.release(speed),
      pinch: (k, at) => { this.stay(); this.orbit.pinch(k, this.pinchPoint(at)); },
      tap: (at) => this.touch(at),
    });
  }

  /** Prépare l'image (programmes, textures) sans bloquer le jeu, puis la montre. */
  async open() {
    this.opening = this.stage.warm();
    await this.opening;
    if (this.isDisposed) return;
    this.reveal();
    this.play();
  }

  /** (contexte WebGL perdu entre-temps : la scène montre sa toile elle-même quand il revient) */
  reveal() {
    if (this.stage.ready && !this.stage.lost) this.canvas.classList.add('ready');
  }

  /** L'animal qui vient de s'asseoir là : ses bords, la lumière à sa taille, son humeur. */
  settle() {
    const { stage } = this;
    stage.camera.fov = FOV;
    stage.camera.updateProjectionMatrix();
    stage.mood.happy = HAPPY;
    stage.holder.rotation.y = 0;
    stage.holder.updateMatrixWorld(true);
    const outline = stage.outline({ tail: true });
    stage.decor.fit(outline);
    this.orbit.setOutline(outline.map((p) => p.toArray()));
    this.aim();
  }

  /** La caméra de cette image : elle reste devant, c'est l'animal qui tourne (la lumière vient toujours de nous). */
  aim() {
    const { stage, orbit } = this;
    for (const holder of [stage.holder, this.leaving]) if (holder) holder.rotation.y = -orbit.yaw;
    const { position, target } = orbit.camera(stage.size.w / stage.size.h);
    stage.camPos.set(...position);
    stage.camTarget.set(...target);
  }

  resize(width, height) {
    this.stage.resize(width, height, { scale: 1, ox: 0, oy: 0 });
  }

  play() {
    let last = performance.now();
    const loop = (now) => {
      if (this.isDisposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(MAX_STEP, Math.max(0, (now - last) / 1000));
      last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  frame(dt) {
    const { stage, orbit } = this;
    if (stage.lost) return;
    if (stage.time > this.leaveAt) {
      orbit.backOff();
      this.stay();
    }
    orbit.step(dt);
    this.aim();
    this.pop();
    stage.update(dt);
    if (stage.ready) stage.render();
  }

  pop() {
    const { holder, double, time } = this.stage;
    const t = this.isStill ? 1 : Math.min(1, (time - this.bornAt) / POP.time);
    const tall = 1 + POP.stretch * Math.sin(t * Math.PI * 2) * (1 - t);
    holder.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall)).multiplyScalar(double.scale);
  }

  /** On ne recule plus tout seul : le doigt a pris la main. */
  stay() {
    this.leaveAt = Infinity;
  }

  /** Ses taches ont changé : la peau est repeinte à l'image suivante. */
  setMarks(look) {
    this.stage.a.look = look;
    this.stage.model.setMarks?.(look);
  }

  /** Va voir cet endroit ({ zone, side, size, at }), puis revient à tout l'animal. */
  visit(mark) {
    const { orbit, stage } = this;
    const sight = sightOf(mark, orbit.seenSide);
    const side = mark.side === 'both' && sight.yaw !== null ? orbit.seenSide : mark.side;
    const focus = stage.model.markSkin ? this.centreOf({ size: 'm', ...mark, side }) : null;
    const nearness = lifeStage(stage.a) === 'baby' ? BABY_SIGHT : 1;
    orbit.visit({ ...sight, focus, zoom: this.isStill ? 1 : sight.zoom * nearness });
    this.leaveAt = stage.time + STAY;
  }

  /** Le milieu d'une marque dans la pose du moment, dans le repère de l'animal. */
  centreOf(mark) {
    const { model } = this.stage;
    const skin = model.markSkin();
    const shape = markShape(skin, mark);
    if (!shape) return null;
    const mesh = model.coatMesh;
    mesh.updateWorldMatrix(true, false);
    const sum = new THREE.Vector3();
    const under = skinUnder(skin, shape);
    for (const v of under) sum.add(mesh.getVertexPosition(v, _p).applyMatrix4(mesh.matrixWorld));
    return this.toAnimal(sum.divideScalar(under.length));
  }

  /** Un point du monde → le repère de l'animal (à l'échelle du monde). */
  toAnimal(point) {
    const { holder } = this.stage;
    return point.clone().sub(holder.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -holder.rotation.y).toArray();
  }

  /** Le point de sa peau sous ce point de la toile (x, y : 0 à 1), dans sa pose du moment ; null à côté de lui. */
  hitAt({ x, y }) {
    const { stage } = this;
    stage.proxy.at = -Infinity;
    return stage.pickAnimal(x * stage.size.w, y * stage.size.h);
  }

  /** Ce que les doigts veulent voir de près : cherché une fois par geste. */
  pinchPoint(at) {
    const now = performance.now() / 1000;
    if (now - this.pinched.at > SAME_PINCH) {
      const hit = this.hitAt(at);
      this.pinched.focus = hit && this.toAnimal(hit.point);
    }
    this.pinched.at = now;
    return this.pinched.focus;
  }

  /** Un doigt posé sur lui : l'endroit, au repos, où une tache doit aller. */
  touch(at) {
    const hit = this.hitAt(at);
    const skin = this.stage.model.markSkin?.();
    if (!hit || !skin) return;
    const [{ list }] = this.stage.proxy.parts;
    const corners = [hit.face.a, hit.face.b, hit.face.c].map((k) => list[k]);
    const weights = hit.barycoord.toArray();
    const rest = corners.reduce((sum, v, k) => sum.addScaledVector(_p.fromBufferAttribute(skin.rest, v), weights[k]), new THREE.Vector3());
    const vertex = corners[weights.indexOf(Math.max(...weights))];
    const place = touchedZone(skin, rest, vertex);
    if (place) this.onTouch({ ...place, index: touchedMark(skin, this.stage.a.look.marks ?? [], rest, vertex) });
  }

  /**
   * Le même, refait (sa race, sa couleur, son âge) : l'ancien reste à l'écran jusqu'à ce que le nouveau soit prêt. Plusieurs
   * demandes de suite : seule la dernière arrive.
   */
  async show(animal) {
    this.wanted = animal;
    if (this.isSwapping) return;
    this.isSwapping = true;
    try {
      await this.opening;
      while (this.wanted && !this.isDisposed) {
        const next = this.wanted;
        this.wanted = null;
        await this.swap(next);
      }
    } finally {
      this.isSwapping = false;
    }
    if (!this.isDisposed) this.reveal();
  }

  async swap(animal) {
    const { stage } = this;
    const drop = stage.unseat();
    this.leaving = stage.holder;
    stage.a = animal;
    stage.seat({ a: animal, game: stage.game, model: stageModel(animal) });
    stage.makeProxy();
    stage.holder.visible = false;
    this.settle();
    await stage.warmAnimal();
    this.leaving = null;
    drop();
    stage.holder.visible = true;
    this.bornAt = stage.time;
  }

  /** Une photo de lui, comme on le voit en ce moment (un canvas), ou null s'il n'est pas encore là. */
  portrait(width, height) {
    const { stage } = this;
    if (!stage.ready || stage.lost) return null;
    stage.render(); // (la toile WebGL ne garde pas son image : on la copie tout de suite)
    const picture = document.createElement('canvas');
    Object.assign(picture, { width, height });
    const { width: w, height: h } = this.canvas;
    const scale = Math.max(width / w, height / h);
    picture.getContext('2d').drawImage(this.canvas, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale);
    return picture;
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    cancelAnimationFrame(this.raf);
    this.unlisten();
    this.stage.dispose();
  }
}
