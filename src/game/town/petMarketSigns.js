// Les panneaux illustrés de la grande animalerie, et les étiquettes des sacs : une seule image pour tout le magasin.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { getLang, t } from '../../i18n.js';
import { painted } from '../models/insideTextures.js';
import { SHELF_PLAN } from './petMarketPlan.js';

const [W, H] = [1024, 512];
const SIGN = { w: 512, h: 128 };
const TILE = 128;
const ORDER = Object.keys(SHELF_PLAN);
const BAGS = ['dog', 'cat', 'puppy', 'paw'];
const FONT = "800 62px 'Baloo 2', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

const dot = (c, x, y, r, sy = 1) => {
  c.beginPath();
  c.ellipse(x, y, r, r * sy, 0, 0, Math.PI * 2);
  c.fill();
};

/** Une patte : quatre coussinets et le grand. */
function paw(c, k = 1) {
  dot(c, 0, 12 * k, 17 * k, 0.86);
  for (const [x, y] of [[-24, -6], [-9, -21], [9, -21], [24, -6]]) dot(c, x * k, y * k, 8.4 * k, 1.25);
}

// Les pictogrammes, blancs, dans un carré de 100 centré sur 0.
const ICONS = {
  beds(c) {
    c.beginPath();
    c.moveTo(-44, -8);
    c.quadraticCurveTo(-40, 34, 0, 34);
    c.quadraticCurveTo(40, 34, 44, -8);
    c.quadraticCurveTo(24, 10, 0, 10);
    c.quadraticCurveTo(-24, 10, -44, -8);
    c.fill();
    dot(c, 2, -6, 25, 0.5);
    dot(c, -24, -13, 12, 0.9);
    c.beginPath();
    c.moveTo(-34, -18);
    c.lineTo(-29, -33);
    c.lineTo(-20, -23);
    c.fill();
  },
  toys(c, back) {
    dot(c, -8, 4, 34);
    c.strokeStyle = back;
    c.lineWidth = 6;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(-8 + s * 40, 4, 28, 0, Math.PI * 2);
      c.stroke();
    }
    dot(c, 36, -26, 9);
  },
  bowls(c, back) {
    c.beginPath();
    c.moveTo(-30, -6);
    c.lineTo(30, -6);
    c.lineTo(43, 30);
    c.lineTo(-43, 30);
    c.fill();
    for (const [x, y] of [[-16, -14], [0, -19], [16, -14], [-6, -12], [8, -11]]) dot(c, x, y, 9);
    c.fillStyle = back;
    c.save();
    c.translate(0, 12);
    paw(c, 0.36);
    c.restore();
  },
  wear(c) {
    c.lineWidth = 13;
    c.strokeStyle = '#fff';
    c.beginPath();
    c.ellipse(0, -8, 34, 25, 0, 0, Math.PI * 2);
    c.stroke();
    dot(c, 0, 29, 13);
  },
  treats(c) {
    c.save();
    c.rotate(-0.45);
    c.fillRect(-26, -9, 52, 18);
    for (const x of [-30, 30]) for (const y of [-11, 11]) dot(c, x, y, 14);
    c.restore();
  },
  cats(c, back) {
    dot(c, 0, 8, 33, 0.88);
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 31, 4);
      c.lineTo(s * 29, -36);
      c.lineTo(s * 5, -18);
      c.fill();
    }
    c.fillStyle = back;
    for (const s of [-1, 1]) dot(c, s * 13, 4, 4.6, 1.3);
    dot(c, 0, 16, 4, 0.75);
  },
};

/** Un panneau : fond de couleur, le dessin dans une pastille claire, le nom du rayon. */
function drawSign(c, id, x, y) {
  const back = css(SHELF_PLAN[id].accent);
  c.fillStyle = back;
  c.fillRect(x, y, SIGN.w, SIGN.h);
  c.save();
  c.translate(x + 74, y + SIGN.h / 2);
  c.fillStyle = '#ffffff';
  ICONS[id](c, back);
  c.restore();
  c.fillStyle = '#ffffff';
  c.font = FONT;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(t(`pm_shelf_${id}`), x + 142, y + SIGN.h / 2 + 4, SIGN.w - 164);
}

/** L'étiquette d'un sac : un bandeau, une tête de chien ou de chat, une patte. */
function drawBag(c, kind, x) {
  const y = H - TILE;
  c.fillStyle = { dog: '#c9573f', cat: '#4f7f9f', puppy: '#d9a03a', paw: '#6f9a58' }[kind];
  c.fillRect(x, y, TILE, TILE);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath();
  c.arc(x + 64, y + 66, 46, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.translate(x + 64, y + 66);
  c.fillStyle = '#4a3526';
  if (kind === 'cat') {
    c.scale(0.85, 0.85);
    ICONS.cats(c, '#ffffff');
  } else if (kind === 'paw') paw(c, 1);
  else {
    dot(c, 0, 2, 25, 0.98);
    dot(c, 0, 17, 15, 0.72);
    for (const s of [-1, 1]) dot(c, s * 27, 2, 9, 2.1);
    c.fillStyle = '#ffffff';
    for (const s of [-1, 1]) dot(c, s * 9, -4, 3.4);
    dot(c, 0, 11, 5, 0.7);
  }
  c.restore();
}

/** L'image des panneaux, dans la langue du moment. */
const signAtlas = () => painted(`petmarket-${getLang()}`, W, H, (c) => {
  c.fillStyle = '#f3ead9';
  c.fillRect(0, 0, W, H);
  ORDER.forEach((id, i) => drawSign(c, id, (i % 2) * SIGN.w, Math.floor(i / 2) * SIGN.h));
  BAGS.forEach((kind, i) => drawBag(c, kind, i * TILE));
});

/** Un rectangle de l'image, à sa taille dans le magasin. */
function patch([px, py, pw, ph], [w, h]) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / W, 1 - (py + (1 - uv.getY(i)) * ph) / H);
  return g;
}

/** Tout ce qui porte une image : on ajoute, puis build() rend un seul maillage. */
export class SignSet {
  constructor() {
    this.parts = [];
  }

  put(geo, at, turn, tilt = 0) {
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')).setPosition(...at));
    this.parts.push(geo);
  }

  /** Le panneau d'un rayon ; size : [largeur, hauteur]. */
  sign(id, { at, turn = 0, size }) {
    const i = ORDER.indexOf(id);
    this.put(patch([(i % 2) * SIGN.w, Math.floor(i / 2) * SIGN.h, SIGN.w, SIGN.h], size), at, turn);
  }

  bag(kind, { at, turn = 0, size, tilt = 0 }) {
    this.put(patch([Math.max(0, BAGS.indexOf(kind)) * TILE, H - TILE, TILE, TILE], [size, size]), at, turn, tilt);
  }

  build() {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.75 }));
    this.parts.forEach((g) => g.dispose());
    mesh.userData.noOccluder = true;
    return mesh;
  }
}
