// L'avion de ligne et le ferry de la traversée (road/crossing.js), aux couleurs de la ferme. Avant vers +z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { isHigh } from '../gfx.js';

const V2 = THREE.Vector2;
const PLANE = { length: 36, radius: 1.95, span: 17 };
const SHIP = { length: 66, half: 8, deck: 6.2 };
const GREEN = '#2f6b4f';

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const merged = (list, mat) => {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  return mesh(mergeGeometries(flat), mat);
};

// ------------------------------------------------------------ l'avion

/** Le fuselage déplié : u fait le tour (0 : dessous), v va de la queue au nez. Hublots, portes et filet vert. */
const fuselageSkin = () => painted(1024, 2048, (ctx, w, h) => {
  ctx.fillStyle = '#eef0ef';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c3c8ca';
  ctx.fillRect(0, 0, w * 0.13, h);
  ctx.fillRect(w * 0.87, 0, w * 0.13, h);
  for (const side of [0.315, 0.685]) {
    ctx.fillStyle = GREEN;
    ctx.fillRect(w * (side + (side < 0.5 ? -0.05 : 0.038)), 0, w * 0.012, h);
    for (let y = h * 0.17; y < h * 0.82; y += 21) {
      ctx.fillStyle = '#9aa3a8';
      ctx.fillRect(w * side - 14, y - 2, 28, 15);
      ctx.fillStyle = '#1d2831';
      ctx.fillRect(w * side - 12, y, 24, 11);
    }
    ctx.strokeStyle = '#8c959a';
    ctx.lineWidth = 3;
    for (const y of [0.13, 0.5, 0.845]) ctx.strokeRect(w * side - 34, h * y, 70, 36);
  }
  // Le pare-brise, tout au bout du nez.
  ctx.fillStyle = '#161f27';
  for (const u of [0.4, 0.452, 0.508, 0.56]) ctx.fillRect(w * u, h * 0.115, w * 0.044, 0);
  ctx.strokeStyle = 'rgba(120,130,136,0.35)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < h; y += 96) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
});

/** Une aile (ou un empennage) : profil épais devant, fin derrière ; root et tip : [x, y, bord d'attaque z, corde, épaisseur]. */
function wing(root, tip) {
  const PROFILE = [[0, 0], [0.04, 0.6], [0.18, 1], [0.45, 0.85], [1, 0.04], [0.45, -0.45], [0.18, -0.6], [0.04, -0.4]];
  const STEPS = 8;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= STEPS; j++) {
    const t = j / STEPS;
    const [x, y, z, chord, thick] = root.map((v, i) => v + (tip[i] - v) * t);
    for (const [c, k] of PROFILE) pos.push(x, y + k * thick, z - c * chord);
  }
  const n = PROFILE.length;
  const flip = tip[0] < root[0];
  for (let j = 0; j < STEPS; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      if (flip) idx.push(a, b, a + n, b, b + n, a + n);
      else idx.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const last = STEPS * n;
  for (let i = 1; i < n - 1; i++) idx.push(last, last + (flip ? i : i + 1), last + (flip ? i + 1 : i));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function airliner() {
  const g = new THREE.Group();
  const { length: L, radius: R, span } = PLANE;
  const segs = isHigh() ? 40 : 26;
  // Profil de la queue (pointue, relevée) au nez (rond).
  const line = [[0, 0.03], [0.02, 0.2], [0.08, 0.42], [0.18, 0.76], [0.28, 0.97], [0.36, 1], [0.6, 1], [0.82, 1], [0.89, 0.95], [0.94, 0.8], [0.972, 0.58], [0.99, 0.34], [1, 0.02]];
  const body = new THREE.LatheGeometry(new THREE.SplineCurve(line.map(([v, r]) => new V2(r * R, v * L))).getPoints(60).map((p) => new V2(Math.max(0.01, p.x), p.y)), segs);
  // (debout → couché, nez vers +z ; la queue remonte)
  body.rotateX(Math.PI / 2).translate(0, 0, -L / 2);
  const at = body.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const tail = Math.max(0, 1 - (at.getZ(i) + L / 2) / (L * 0.32));
    const nose = Math.max(0, (at.getZ(i) - L * 0.36) / (L * 0.14));
    at.setY(i, at.getY(i) + tail * tail * 1.25 - nose * nose * 0.35);
  }
  body.computeVertexNormals();
  g.add(mesh(body, std(0xffffff, 0.32, 0.1, { map: fuselageSkin() })));
  // Vitres du poste : un bandeau sombre posé sur le nez.
  const glass = new THREE.SphereGeometry(R * 0.86, 24, 10, 0.55, Math.PI - 1.1, 0.95, 0.24).scale(1, 0.92, 1.25).translate(0, 0.02, L * 0.408);
  g.add(mesh(glass, std(0x141d25, 0.08, 0.4, { side: THREE.DoubleSide })));
  const metal = std(0xc9cdd0, 0.4, 0.35);
  const white = std(0xeef0ef, 0.35, 0.1);
  const green = std(0x2f6b4f, 0.35, 0.1);
  const wings = [];
  const tails = [];
  const tips = [];
  const pods = [];
  const mouths = [];
  for (const s of [-1, 1]) {
    wings.push(wing([s * 1.4, -1.05, 4.6, 7.2, 0.5], [s * 6, -0.72, 1.5, 4.3, 0.32]), wing([s * 6, -0.72, 1.5, 4.3, 0.32], [s * span, 0.35, -4.6, 1.7, 0.12]));
    tips.push(wing([s * span, 0.35, -4.6, 1.7, 0.12], [s * (span + 0.5), 2.0, -6.1, 0.8, 0.06]));
    tails.push(wing([s * 0.4, 1.0, -13.4, 3.4, 0.2], [s * 6.2, 1.5, -16.6, 1.4, 0.08]));
    const pod = [[0.72, 0], [0.92, 0.12], [1.02, 0.7], [1.0, 1.9], [0.78, 3.1], [0.55, 3.7]].map(([r, z]) => new V2(r, -z));
    pods.push(new THREE.LatheGeometry(pod, 28).rotateX(Math.PI / 2).translate(s * 5.5, -1.95, 4.9));
    pods.push(new THREE.BoxGeometry(0.18, 0.9, 3).translate(s * 5.5, -1.05, 2.4));
    mouths.push(new THREE.CircleGeometry(0.8, 24).translate(s * 5.5, -1.95, 4.72));
  }
  g.add(merged(wings, metal), merged([...tips, wing([0, 1.6, -11.6, 5.4, 0.001], [0.001, 7.6, -16.4, 2.3, 0.001])], green), merged(tails, white));
  const fin = finGeometry();
  g.add(mesh(fin, green));
  const pod = merged(pods, white);
  pod.material.side = THREE.DoubleSide;
  g.add(pod, merged(mouths, std(0x23272b, 0.6, 0.4)));
  return g;
}

/** La dérive : un profil mince, debout. */
function finGeometry() {
  const s = new THREE.Shape([[-11.2, 1.5], [-15.8, 7.9], [-18.0, 7.9], [-17.2, 1.6]].map(([z, y]) => new V2(z, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.12, bevelSegments: 3 });
  return geo.rotateY(-Math.PI / 2).translate(0.08, 0, 0);
}

// ------------------------------------------------------------ le ferry

const hullSkin = () => painted(2048, 256, (ctx, w, h) => {
  ctx.fillStyle = '#eceeea';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, h * 0.52, w, h * 0.34);
  ctx.fillStyle = '#7c2f26';
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  for (let x = 90; x < w - 260; x += 44) {
    ctx.fillStyle = '#26323a';
    ctx.beginPath();
    ctx.arc(x, h * 0.34, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // (coulures de rouille)
  for (let i = 0; i < 60; i++) {
    const x = (i * 397) % w;
    const g = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.8);
    g.addColorStop(0, 'rgba(120,70,40,0.22)');
    g.addColorStop(1, 'rgba(120,70,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, h * (0.2 + ((i * 7) % 5) * 0.08), 3, h * 0.45);
  }
});

const cabinSkin = () => painted(1024, 128, (ctx, w, h) => {
  ctx.fillStyle = '#f0f1ee';
  ctx.fillRect(0, 0, w, h);
  for (let x = 14; x < w - 20; x += 40) {
    ctx.fillStyle = '#9fa8ab';
    ctx.fillRect(x - 2, h * 0.28 - 2, 30, h * 0.4 + 4);
    ctx.fillStyle = '#22303a';
    ctx.fillRect(x, h * 0.28, 26, h * 0.4);
  }
  ctx.fillStyle = '#d3d6d3';
  ctx.fillRect(0, h - 7, w, 7);
});

/** La coque : étrave effilée et élancée, tableau arrière droit. */
function hullGeometry() {
  const { length: L, half, deck } = SHIP;
  const NZ = 40;
  const NY = 8;
  const pos = [];
  const uv = [];
  const idx = [];
  for (const s of [-1, 1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= NY; j++) {
      const v = j / NY;
      for (let i = 0; i <= NZ; i++) {
        const t = i / NZ;
        const bow = Math.max(0, (t - 0.68) / 0.32);
        const width = half * (1 - bow ** (1.7 + v * 1.1)) * (0.84 + 0.16 * v ** 0.5);
        pos.push(s * width, -1.5 + v * (deck + 1.5 + bow * bow * 1.6), -L / 2 + t * L + bow * v * 2.6);
        uv.push(t, v);
      }
    }
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NZ; i++) {
        const a = base + j * (NZ + 1) + i;
        const b = a + NZ + 1;
        if (s > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Un étage : une boîte dont les quatre côtés portent les fenêtres. */
const storey = (w, h, d, y, z) => new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, z);

/** Un bastingage le long d'un rectangle (x ± w/2, z0 à z1). */
function railing(w, z0, z1, y) {
  const out = [];
  for (const h of [0.55, 1.05]) {
    for (const s of [-1, 1]) out.push(new THREE.BoxGeometry(0.06, 0.06, z1 - z0).translate((s * w) / 2, y + h, (z0 + z1) / 2));
    out.push(new THREE.BoxGeometry(w, 0.06, 0.06).translate(0, y + h, z1));
  }
  for (let z = z0; z <= z1; z += 1.6) for (const s of [-1, 1]) out.push(new THREE.BoxGeometry(0.06, 1.05, 0.06).translate((s * w) / 2, y + 0.52, z));
  for (let x = -w / 2 + 1.5; x < w / 2; x += 1.5) out.push(new THREE.BoxGeometry(0.06, 1.05, 0.06).translate(x, y + 0.52, z1));
  return out;
}

export function ferry() {
  const g = new THREE.Group();
  const { length: L, half, deck } = SHIP;
  const white = std(0xeceeea, 0.5);
  const floor = std(0x51705f, 0.85);
  const cabins = std(0xffffff, 0.5, 0, { map: cabinSkin() });
  g.add(mesh(hullGeometry(), std(0xffffff, 0.45, 0, { map: hullSkin(), side: THREE.DoubleSide })));
  // Pont (suit l'étrave) et tableau arrière.
  const deckShape = new THREE.Shape();
  const N = 24;
  for (const s of [1, -1]) {
    for (let i = 0; i <= N; i++) {
      const t = s > 0 ? i / N : 1 - i / N;
      const bow = Math.max(0, (t - 0.68) / 0.32);
      const x = s * half * (1 - bow ** 2.8);
      const z = -L / 2 + t * L + bow * 2.6;
      if (s > 0 && i === 0) deckShape.moveTo(x, -z);
      else deckShape.lineTo(x, -z);
    }
  }
  // (le bastingage de l'étrave : ce qu'on voit devant soi depuis le pont)
  const rim = deckShape.getPoints(1).filter((p) => -p.y > 10);
  const rail = [];
  rim.forEach((p, i) => {
    rail.push(new THREE.BoxGeometry(0.07, 2.5, 0.07).translate(p.x * 0.97, deck + 1.25, -p.y));
    const q = rim[i + 1];
    if (!q) return;
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    for (const h of [1.95, 2.5]) rail.push(new THREE.BoxGeometry(0.07, 0.07, long).rotateY(Math.atan2(q.x - p.x, p.y - q.y)).translate((p.x + q.x) * 0.485, deck + h, -(p.y + q.y) / 2));
  });
  g.add(merged(rail, white), merged([
    new THREE.CylinderGeometry(0.5, 0.6, 0.9, 14).translate(-2.4, deck + 0.45, 21), new THREE.CylinderGeometry(0.5, 0.6, 0.9, 14).translate(2.4, deck + 0.45, 21),
    new THREE.BoxGeometry(3, 1.1, 2.2).translate(0, deck + 0.55, 24), new THREE.CylinderGeometry(0.75, 0.75, 1.8, 16).rotateZ(Math.PI / 2).translate(0, deck + 1.2, 24),
  ], floor));
  g.add(mesh(new THREE.ShapeGeometry(deckShape).rotateX(-Math.PI / 2).translate(0, deck, 0), floor));
  g.add(mesh(new THREE.PlaneGeometry(half * 2, deck + 1.5).rotateY(Math.PI).translate(0, (deck - 1.5) / 2, -L / 2), white));
  // Les étages, la passerelle, la cheminée.
  g.add(merged([storey(14.6, 2.9, 44, deck, -8), storey(13.4, 2.8, 38, deck + 2.9, -9), storey(12, 2.6, 12, deck + 5.7, 3.5)], cabins));
  g.add(merged([
    new THREE.BoxGeometry(15.2, 0.18, 45).translate(0, deck + 2.95, -8), new THREE.BoxGeometry(14, 0.18, 39).translate(0, deck + 5.75, -9),
    new THREE.BoxGeometry(13.2, 0.2, 13).translate(0, deck + 8.35, 3.5),
  ], floor));
  g.add(mesh(new THREE.BoxGeometry(12.1, 1.05, 0.1).translate(0, deck + 7.3, 9.52), std(0x1b2832, 0.12, 0.4)));
  g.add(merged([...railing(14.4, -30, 14, deck + 3), ...railing(13.2, -28, 10, deck + 5.8)], white));
  const funnel = new THREE.CylinderGeometry(1.7, 2.1, 5, 24).scale(1, 1, 1.5);
  g.add(mesh(funnel.translate(0, deck + 8, -14), std(0x2f6b4f, 0.45)));
  g.add(mesh(new THREE.CylinderGeometry(1.74, 1.78, 1, 24).scale(1, 1, 1.5).translate(0, deck + 10.3, -14), std(0x22262a, 0.6)));
  g.add(merged([
    new THREE.CylinderGeometry(0.09, 0.16, 7, 8).translate(0, deck + 11.8, 3), new THREE.BoxGeometry(3.2, 0.14, 0.14).translate(0, deck + 13, 3),
    new THREE.BoxGeometry(2.2, 0.3, 0.24).translate(0, deck + 11.4, 3.3), new THREE.SphereGeometry(0.75, 16, 12).translate(3, deck + 9.2, 0),
  ], white));
  // Chaloupes orange sous leurs bossoirs.
  const boats = [];
  for (const s of [-1, 1]) for (const z of [-24, -16, -8, 0]) boats.push(new THREE.CapsuleGeometry(0.85, 3.6, 5, 14).rotateX(Math.PI / 2).translate(s * 7.4, deck + 4.6, z));
  g.add(merged(boats, std(0xcf5f22, 0.45)));
  return g;
}
