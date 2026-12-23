// Les panneaux et le petit équipement de la route : délinéateurs, poteaux de téléphone et leurs fils, limitation, virage,
// passage de cavaliers, et le nom du pays où l'on va. Formes simples, dessin des panneaux sur un canvas.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { snowCap } from '../models/snowCap.js';

const SIGN = 256;
const POLE_HEIGHT = 7.2;
const WIRE_SAG = 0.7;

const colored = (geo, hex) => {
  const c = new THREE.Color(hex);
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
};
const matte = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...extra });

/** Des copies d'une forme aux spots { x, y, z, r, tilt }. */
export function copies(geo, mat, spots, castShadow = true) {
  const im = new THREE.InstancedMesh(geo, mat, spots.length);
  const d = new THREE.Object3D();
  spots.forEach((p, i) => {
    d.position.set(p.x, p.y, p.z);
    d.rotation.set(p.tilt ?? 0, p.r ?? 0, (p.tilt ?? 0) * 0.7);
    d.scale.set(1, p.sy ?? 1, p.sz ?? 1);
    d.updateMatrix();
    im.setMatrixAt(i, d.matrix);
  });
  im.castShadow = castShadow;
  im.receiveShadow = true;
  return im;
}

/** Délinéateurs : balises blanches à bandeau sombre et cataphote. */
export function delineators(spots) {
  const geo = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.05, 0.065, 0.95, 8).translate(0, 0.47, 0), 0xe4e3dc),
    colored(new THREE.CylinderGeometry(0.055, 0.056, 0.16, 8).translate(0, 0.78, 0), 0x22252a),
    colored(new THREE.BoxGeometry(0.05, 0.1, 0.13).translate(0, 0.78, 0), 0xd9a441),
  ]);
  return copies(geo, snowCap(matte({ roughness: 0.55 }), { threshold: 0.5 }), spots);
}

/** Une ligne de poteaux de bois et ses deux fils, de z0 à z1. */
export function phoneLine(x, y, zs, reach) {
  const g = new THREE.Group();
  const geo = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.09, 0.14, POLE_HEIGHT, 9).translate(0, POLE_HEIGHT / 2, 0), 0x5d5044),
    colored(new THREE.BoxGeometry(1.1, 0.09, 0.09).translate(0, POLE_HEIGHT - 0.5, 0), 0x5d5044),
    ...[-0.45, 0.45].map((dx) => colored(new THREE.CylinderGeometry(0.035, 0.045, 0.14, 7).translate(dx, POLE_HEIGHT - 0.38, 0), 0xb9c4c2)),
  ]);
  g.add(copies(geo, snowCap(matte(), { threshold: 0.4 }), zs.map((z) => ({ x, y: y - 0.2, z }))));
  const pts = [];
  const STEPS = 10;
  for (const z of zs) {
    for (const dx of [-0.45, 0.45]) {
      for (let k = 0; k < STEPS; k++) {
        for (const t of [k / STEPS, (k + 1) / STEPS]) pts.push(x + dx, y + POLE_HEIGHT - 0.5 - WIRE_SAG * 4 * t * (1 - t), z + t * reach);
      }
    }
  }
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: 0x24282c, transparent: true, opacity: 0.6 })));
  return g;
}

// ------------------------------------------------------------ les panneaux

const DRAW = {
  limit(ctx, S) {
    ctx.fillStyle = '#c3272b';
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.49, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3f2ec';
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1c1e';
    ctx.font = `bold ${S * 0.42}px "Arial Narrow", Arial, sans-serif`;
    ctx.fillText('80', S / 2, S * 0.53);
  },
  bend: (ctx, S) => triangle(ctx, S, () => {
    ctx.lineWidth = S * 0.075;
    ctx.beginPath();
    ctx.moveTo(S * 0.44, S * 0.82);
    ctx.lineTo(S * 0.44, S * 0.66);
    ctx.quadraticCurveTo(S * 0.44, S * 0.54, S * 0.58, S * 0.48);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(S * 0.52, S * 0.38);
    ctx.lineTo(S * 0.68, S * 0.42);
    ctx.lineTo(S * 0.58, S * 0.56);
    ctx.fill();
  }),
  deer: (ctx, S) => triangle(ctx, S, () => {
    // (un cerf qui bondit, en quelques traits)
    ctx.lineWidth = S * 0.035;
    ctx.beginPath();
    ctx.ellipse(S * 0.5, S * 0.64, S * 0.12, S * 0.055, -0.35, 0, Math.PI * 2);
    ctx.fill();
    for (const [a, b, c, d] of [[0.58, 0.6, 0.65, 0.49], [0.41, 0.69, 0.32, 0.8], [0.45, 0.7, 0.4, 0.82], [0.58, 0.63, 0.68, 0.7], [0.55, 0.65, 0.63, 0.75], [0.65, 0.49, 0.72, 0.52], [0.65, 0.49, 0.6, 0.39], [0.65, 0.49, 0.68, 0.38]]) {
      ctx.beginPath();
      ctx.moveTo(S * a, S * b);
      ctx.lineTo(S * c, S * d);
      ctx.stroke();
    }
  }),
};

function triangle(ctx, S, inside) {
  const path = (k) => {
    const cy = S * 0.62;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      ctx.lineTo(S / 2 + Math.cos(a) * S * 0.5 * k, cy + Math.sin(a) * S * 0.56 * k);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
  };
  ctx.fillStyle = '#c3272b';
  ctx.strokeStyle = '#c3272b';
  ctx.lineWidth = S * 0.05;
  path(0.94);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f3f2ec';
  path(0.7);
  ctx.fill();
  ctx.fillStyle = '#1b1c1e';
  ctx.strokeStyle = '#1b1c1e';
  ctx.lineCap = 'round';
  inside();
}

function town(ctx, w, h, text) {
  ctx.fillStyle = '#1f5a3c';
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, h - 4, 14);
  ctx.fill();
  ctx.strokeStyle = '#eef0ea';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(11, 11, w - 22, h - 22, 9);
  ctx.stroke();
  ctx.fillStyle = '#f3f4ee';
  const size = Math.min(62, (w - 60) / (text.length * 0.52));
  ctx.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
  ctx.fillText(text, w / 2, h / 2 + 3);
}

function board(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Un panneau face à nous (vers -z) : kind limit | bend | deer | town (text : le nom affiché). */
export function roadSign(kind, text = '') {
  const g = new THREE.Group();
  const isTown = kind === 'town';
  const [w, h] = isTown ? [2.3, 0.62] : [0.86, 0.86];
  const map = isTown ? board(512, 138, (ctx) => town(ctx, 512, 138, text)) : board(SIGN, SIGN, (ctx) => DRAW[kind](ctx, SIGN));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.45 }));
  const y = isTown ? 1.75 : 2.1;
  face.position.set(0, y, -0.045);
  const metal = new THREE.MeshStandardMaterial({ color: 0x8b9196, roughness: 0.5, metalness: 0.6 });
  g.add(face);
  const back = new THREE.Mesh(face.geometry.clone().rotateY(Math.PI), new THREE.MeshStandardMaterial({ map, color: 0x3a3d40, alphaTest: 0.5, roughness: 0.6 }));
  back.material.map = map;
  back.position.set(0, y, -0.04);
  g.add(back);
  for (const x of isTown ? [-0.8, 0.8] : [0]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, y + 0.7, 8), metal);
    post.position.set(x, (y - 0.4) / 2, 0);
    post.castShadow = true;
    g.add(post);
  }
  return g;
}
