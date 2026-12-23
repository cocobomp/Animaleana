// 🛢️ Le tonneau de barrel racing : un vrai bidon de tôle de 200 litres (deux moulures, des rebords roulés, une bonde),
// peint aux couleurs du lieu avec une étoile. Il se balance quand on l'effleure ; touché pour de bon, il bascule autour
// de son bord, rebondit et roule un peu plus loin.
import * as THREE from 'three';

import { BARRELS } from '../../sim/barrelRace.js';
import { gfx } from '../gfx.js';
import { PAINT, plain } from '../models/propKit.js';

const R = BARRELS.radius;
const H = BARRELS.height;
const TEX = [512, 256];
const FALLEN = Math.PI / 2;
const TIP = { gravity: 14, push: 2.6, bounce: 0.28, rest: 0.35 };
const ROCK = { amp: 0.13, rate: 11, damp: 2.6 };
const ROLL_DRAG = 1.3;

/** Profil du bidon : rebord, tôle, moulures à 1/3 et 2/3, rebord. */
function shell() {
  const at = (y, r) => new THREE.Vector2(r, y);
  const rib = (y) => [at(y - 0.03, R - 0.008), at(y - 0.012, R + 0.008), at(y + 0.012, R + 0.008), at(y + 0.03, R - 0.008)];
  const profile = [
    at(0, R - 0.02), at(0, R), at(0.02, R + 0.004), at(0.035, R - 0.008), ...rib(H / 3), ...rib((H * 2) / 3),
    at(H - 0.035, R - 0.008), at(H - 0.02, R + 0.004), at(H, R), at(H, R - 0.02),
  ];
  return new THREE.LatheGeometry(profile, gfx.quality === 'high' ? 40 : 24);
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.42 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/** Peinture du bidon : trois bandes, une étoile de chaque côté, quelques éraflures. */
function paintTexture(color, accent) {
  const [w, h] = TEX;
  const c = document.createElement('canvas');
  [c.width, c.height] = TEX;
  const ctx = c.getContext('2d');
  ctx.fillStyle = css(color);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(accent);
  ctx.fillRect(0, h * 0.34, w, h * 0.32);
  ctx.fillStyle = css(color);
  for (const x of [0.125, 0.375, 0.625, 0.875]) star(ctx, w * x, h * 0.505, h * 0.125);
  ctx.strokeStyle = 'rgba(60, 44, 34, 0.35)';
  for (let i = 0; i < 46; i++) {
    const [x, y] = [(i * 97) % w, (i * 61) % h];
    ctx.lineWidth = 0.6 + (i % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i * 13) % 26) - 13, y + ((i * 7) % 12) - 4);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Les trois tonneaux partagent forme et peinture. */
export function barrelKit() {
  const map = paintTexture(PAINT.oxblood, PAINT.cream);
  return {
    shell: shell(),
    lid: new THREE.CylinderGeometry(R - 0.015, R - 0.015, 0.01, 24),
    bung: new THREE.CylinderGeometry(0.032, 0.032, 0.02, 10),
    body: plain(0xffffff, 0.5, { map, metalness: 0.15, side: THREE.DoubleSide }),
    top: plain(PAINT.oxblood, 0.55, { metalness: 0.15 }),
  };
}

export class Barrel {
  constructor(kit, id, { x, z }) {
    this.id = id;
    this.x = x;
    this.z = z;
    this.root = new THREE.Group();
    this.root.position.set(x, 0, z);
    // (hinge : le bord autour duquel il bascule ; body : le bidon, debout sur lui)
    this.hinge = new THREE.Group();
    this.body = new THREE.Group();
    const add = (geo, mat, y, px = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, y, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      this.body.add(m);
    };
    add(kit.shell, kit.body, 0);
    add(kit.lid, kit.top, H - 0.022);
    add(kit.lid, kit.top, 0.022);
    add(kit.bung, kit.top, H - 0.012, R * 0.6);
    this.hinge.add(this.body);
    this.root.add(this.hinge);
    this.angle = 0;
    this.speed = 0;
    this.rock = 0;
    this.roll = 0;
    this.state = 'up';
  }

  /** away : direction (rad, repère de la carrière) dans laquelle il part ; force : 0 à 1. */
  aim(away) {
    this.root.rotation.y = away;
    this.hinge.position.z = R;
    this.body.position.z = -R;
    this.body.rotation.y = -away; // (son étoile ne tourne pas d'un coup)
  }

  brush(away) {
    if (this.state !== 'up' || this.rock > 0.25) return false;
    this.aim(away);
    this.rock = 1;
    this.rockT = 0;
    return true;
  }

  fall(away, force = 0.6) {
    if (this.state !== 'up') return;
    this.aim(away);
    this.state = 'falling';
    this.angle = Math.max(this.angle, 0.05);
    this.speed = TIP.push * (0.6 + force * 0.7);
    this.roll = 1.1 + force * 1.6;
    this.bounces = 0;
  }

  /** Renvoie 'land' quand il touche le sol. */
  update(dt) {
    let news = null;
    if (this.state === 'up' && this.rock > 0) {
      this.rockT += dt;
      this.rock = Math.exp(-ROCK.damp * this.rockT);
      this.hinge.rotation.x = Math.abs(Math.sin(this.rockT * ROCK.rate)) * ROCK.amp * this.rock;
      if (this.rock < 0.03) this.rock = this.hinge.rotation.x = 0;
    } else if (this.state === 'falling') {
      this.speed += TIP.gravity * Math.sin(this.angle) * dt;
      this.angle += this.speed * dt;
      if (this.angle >= FALLEN) {
        this.angle = FALLEN;
        this.bounces += 1;
        news = this.bounces === 1 ? 'land' : null;
        this.speed *= -TIP.bounce;
        if (Math.abs(this.speed) < TIP.rest) this.state = 'rolling';
      }
      this.hinge.rotation.x = this.angle;
    }
    if (this.state === 'rolling' && this.roll > 0.02) {
      // (couché, il roule en travers de sa chute)
      this.roll *= Math.exp(-ROLL_DRAG * dt);
      const { y } = this.root.rotation;
      this.root.position.x += Math.cos(y) * this.roll * dt;
      this.root.position.z -= Math.sin(y) * this.roll * dt;
      this.body.rotation.y -= (this.roll * dt) / R;
    }
    return news;
  }
}
