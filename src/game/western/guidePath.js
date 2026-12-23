// Le chemin à suivre, dessiné sur le sable : des chevrons dorés qui avancent, du cheval jusqu'à la figure, puis à travers
// elle. Un seul à la fois : celui de maintenant.
import * as THREE from 'three';

import { reducedMotion } from '../../ui/dom.js';
import { ribbon } from './ground.js';

const GOLD = 0xffc53d;
const WIDTH = 0.62;
const STEP = 0.3; // (m entre deux points)
const FLOW = 1.5; // (m/s)
const EVERY = 1.15; // (m entre deux chevrons)
const TEX = 64;
const OPACITY = 0.9;
const FADE = 0.3; // (s)

function chevronMap() {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, TEX, TEX);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(12, 40);
  ctx.lineTo(32, 20);
  ctx.lineTo(52, 40);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.y = 1 / EVERY;
  return tex;
}

/** Une ligne souple par ces points, tous les STEP mètres. */
function smoothLine(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal');
  return curve.getSpacedPoints(Math.max(4, Math.round(curve.getLength() / STEP)));
}

export class GuidePath {
  constructor(parent) {
    this.mat = new THREE.MeshBasicMaterial({
      color: GOLD, alphaMap: chevronMap(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.time = 0;
  }

  /** points : [{ x, z }] (null : plus rien). */
  show(points) {
    this.mesh.visible = !!points;
    if (!points) return;
    this.mesh.geometry.dispose();
    this.mesh.geometry = ribbon(smoothLine(points), WIDTH);
    this.time = 0;
  }

  update(dt) {
    if (!this.mesh.visible) return;
    this.time += dt;
    this.mat.opacity = OPACITY * Math.min(1, this.time / FADE);
    if (!reducedMotion()) this.mat.alphaMap.offset.y = (this.mat.alphaMap.offset.y - (FLOW / EVERY) * dt) % 1;
  }
}
