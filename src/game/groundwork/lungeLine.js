// La longe du travail à pied : de ta main à l'anneau de son licol (ou au nœud de sa cordelette), presque tendue sur le
// cercle, molle quand il vient vers toi (tu la reprends au fur et à mesure), et les boucles qui restent dans ta main.
import * as THREE from 'three';

import { ropeTube } from '../models/rope.js';
import { ropeMat } from '../models/tackModels.js';
import { RopeLine } from './ropeLine.js';

const ROWS = 30;
const ROPE_R = 0.0095;
const TAKE_IN = 1.5; // (m/s) tu reprends la longe
const TAUT = 0.018; // (part de sa longueur) sur le cercle, une petite courbe : jamais une barre
const SLACK_MIN = 0.02; // (m)
const FLOOR = 0.22; // (m) elle ne traîne pas dans ses pieds
const COIL_R = 0.12;
const COIL_WIDE = 0.034; // (m) les brins, côte à côte dans le poing
const COIL_TURNS = 2.7;
const COIL_POINTS = 60;
const COIL_TURN = 0.3; // (rad) un peu de biais : on voit les boucles

/** Les boucles tenues dans la main : un tour un peu plus grand à chaque fois, qui pend. */
function coilGeometry() {
  const pts = [];
  for (let i = 0; i <= COIL_POINTS; i++) {
    const f = i / COIL_POINTS;
    const a = f * COIL_TURNS * Math.PI * 2;
    const r = COIL_R * (0.92 + 0.16 * f);
    pts.push(new THREE.Vector3((f - 0.5) * COIL_WIDE + 0.008 * Math.sin(a * 0.5), -r * 1.15 + Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.8));
  }
  return ropeTube(pts, { r: ROPE_R, radial: 5 });
}

export class LungeLine {
  constructor(scene, color) {
    this.line = new RopeLine(scene, { rows: ROWS, r: ROPE_R, color });
    this.scene = scene;
    this.coil = new THREE.Mesh(coilGeometry(), ropeMat(color));
    this.coil.castShadow = true;
    this.coil.frustumCulled = false;
    this.coil.userData.handheld = true;
    scene.add(this.coil);
    this.length = null;
  }

  /**
   * Une image. hand, ring : les deux bouts (monde) ; ground : hauteur du sol sous toi ; dir : de ta main vers lui (les
   * boucles pendent dans l'axe de la corde, sous ton poing). La longueur de corde dehors suit la distance : tout de suite
   * quand il s'éloigne, en la reprenant quand il vient.
   */
  update(dt, { hand, ring, ground, dir }) {
    const d = hand.distanceTo(ring);
    const want = d + Math.max(SLACK_MIN, d * TAUT);
    if (this.length === null || this.length < want) this.length = want;
    else this.length = Math.max(want, this.length - TAKE_IN * dt);
    const slack = this.length - d;
    const sag = Math.min(Math.sqrt((3 * d * slack) / 8), Math.max(0.03, Math.min(hand.y, ring.y) - ground - FLOOR));
    const pts = this.line.points;
    const last = pts.length - 1;
    for (let i = 0; i <= last; i++) {
      const f = i / last;
      pts[i].lerpVectors(hand, ring, f);
      pts[i].y -= 4 * sag * f * (1 - f);
    }
    this.line.shape();
    this.coil.position.copy(hand);
    this.coil.rotation.set(0, Math.atan2(dir.x, dir.z) + COIL_TURN, 0);
  }

  dispose() {
    this.line.dispose();
    this.scene.remove(this.coil);
    this.coil.geometry.dispose();
  }
}
