// 🎾 Le soin « Jouer » avec ses jouets à lui, achetés à la grande animalerie : son préféré d'abord, et un bouton rond
// pour en prendre un autre. Sans jouet acheté, rien ne change : la balle ou la plume de toujours.

import * as THREE from 'three';

import { petToyModel, TOY_SIZE } from '../../game/models/petToyModels.js';
import { isFavouriteToy } from '../../sim/petTastes.js';
import { PET_TOYS, ownedToys, toyPlayed } from '../../sim/petToys.js';

const CARE_TOYS = {
  dog: ['squeakyBall', 'plushDuck', 'frisbee', 'knotRope', 'chewBone'],
  cat: ['mouse', 'bellBall', 'featherWand'],
  rabbit: ['wickerBall'],
};
const BUTTON = { r: 27, x: 40, y: 78 }; // (repère du mini-jeu)

const FEATHER = 'featherWand'; // (la plume du soin du chat : toujours là, dessinée par petFeather3d.js)

/** Ses jouets pour ce soin, son préféré en premier. */
export function careToys(profile, a) {
  const mine = ownedToys(profile ?? {}).filter((x) => CARE_TOYS[a.species]?.includes(x.id));
  if (a.species === 'cat' && mine.length && !mine.some((x) => x.id === FEATHER)) mine.push({ id: FEATHER });
  return mine.sort((x, y) => isFavouriteToy(a, y.id) - isFavouriteToy(a, x.id));
}

const plain = (x) => String(x).replace(/\u00a0/g, ' '); // (le jeu dessiné met des espaces insécables avant « ! »)

/** Une consigne du jeu dessiné, dite avec le jouet qu'on tient. pairs : [début du texte du jeu, le nôtre] ; icon : son dessin. */
export function toyHint(text, pairs, { from, icon }) {
  const said = plain(text);
  const pair = pairs.find(([start]) => said.startsWith(plain(start)));
  return (pair ? pair[1] + said.slice(pair[0].length) : String(text)).replaceAll(from, icon);
}

export class CareToy {
  /** Un groupe centré sur le jouet, à la place de la balle ; hang : pendu au bout du fil (le haut du jouet en 0). */
  constructor(toys, { hang = false } = {}) {
    this.toys = toys;
    this.hang = hang;
    this.i = 0;
    this.group = new THREE.Group();
    this.put();
  }

  get id() {
    return this.toys[this.i].id;
  }

  get emoji() {
    return PET_TOYS[this.id].emoji;
  }

  get isBall() {
    return /Ball$/.test(this.id);
  }

  /** Rayon au repos sur le sol, et de combien il dépasse de la gueule. */
  get rest() {
    return TOY_SIZE[this.id].h / 2;
  }

  get out() {
    return this.id === 'frisbee' ? TOY_SIZE.frisbee.r * 0.8 : 0;
  }

  put() {
    this.drop();
    const { id, color } = this.toys[this.i];
    if (id === FEATHER) return;
    this.mesh = petToyModel(id, color);
    this.mesh.position.y = this.hang ? -TOY_SIZE[id].h : -TOY_SIZE[id].h / 2;
    this.group.add(this.mesh);
  }

  drop() {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }

  /** Le bouton rond (dessiné) : un autre de ses jouets. */
  draw(g, view) {
    if (this.toys.length < 2) return;
    const [x, y] = [view.x0 + BUTTON.x, view.y0 + BUTTON.y];
    g.save();
    g.fillStyle = 'rgba(251,246,236,0.94)';
    g.beginPath();
    g.arc(x, y, BUTTON.r, 0, Math.PI * 2);
    g.fill();
    g.font = '24px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(this.emoji, x, y + 1);
    g.fillStyle = '#2f6f69';
    g.font = '700 15px system-ui';
    g.fillText('↻', x + BUTTON.r * 0.72, y + BUTTON.r * 0.72);
    g.restore();
  }

  /** Touché ? Alors le jouet suivant. */
  press(p, view) {
    if (this.toys.length < 2 || Math.hypot(p.x - view.x0 - BUTTON.x, p.y - view.y0 - BUTTON.y) > BUTTON.r + 6) return false;
    this.i = (this.i + 1) % this.toys.length;
    this.put();
    return true;
  }

  /** Le jeu est fini : ses jouets lui font un peu plus de bien (le double pour son préféré). */
  played(a) {
    toyPlayed(a, isFavouriteToy(a, this.id));
  }
}
