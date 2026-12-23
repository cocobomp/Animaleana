// 🎒 Le sac à dos à chat : une coque arrondie, un grand hublot bombé derrière, un bord rembourré en haut, deux bretelles.

import * as THREE from 'three';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** y : milieu du sac sur le torse ; back : du milieu du dos au sac ; h, d : hauteur, profondeur ; porthole : le hublot. */
export const PACK = { y: 0.3, back: 0.115, h: 0.44, d: 0.27, porthole: { y: -0.055, r: 0.135 } };
const WIDTH = { one: 0.36, more: 0.43 };
const CORNER = 0.1;
const WALL = 0.014;
const SHELL = 0x5f8f8a;
const TRIM = 0xf1e6d2;
const DARK = 0x2a2522;

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

function extrude(shape, depth, bevel = 0) {
  return new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 8, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
}

/** La coque : un tube arrondi, son dos, et la façade percée du hublot (tout en -z : derrière elle). */
function shellForms(w) {
  const { h, d, porthole } = PACK;
  const ring = roundedRect(w, h, CORNER);
  ring.holes.push(roundedRect(w - WALL * 2, h - WALL * 2, CORNER - WALL));
  const front = roundedRect(w, h, CORNER);
  front.holes.push(new THREE.Path().absarc(0, porthole.y, porthole.r, 0, Math.PI * 2, true));
  return [
    extrude(ring, d).translate(0, 0, -d),
    extrude(front, 0.012, 0.01).translate(0, 0, -d - 0.012),
    extrude(roundedRect(w, h, CORNER), 0.012, 0.008).translate(0, 0, -0.012),
  ];
}

function strap(side, w) {
  const x = side * Math.min(0.125, w * 0.32);
  const path = new THREE.CatmullRomCurve3([[x, 0.17, -0.03], [x, 0.235, 0.05], [x * 1.04, 0.225, 0.14], [x * 1.12, 0.1, 0.215], [x * 1.25, -0.06, 0.2], [x * 1.42, -0.16, 0.1], [x * 1.2, -0.18, -0.02]].map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(path, 26, 0.017, 7);
}

function trimForms(w) {
  const { h, d, porthole } = PACK;
  const rim = new THREE.TorusGeometry(porthole.r + 0.004, 0.013, 8, 36).translate(0, porthole.y, -d - 0.022);
  // (le bord rembourré autour de l'ouverture du haut, d'où sortent les têtes)
  const lip = new THREE.TorusGeometry(1, 0.13, 8, 30).rotateX(Math.PI / 2).scale(w * 0.4, 0.13, d * 0.4).translate(0, h / 2 + 0.004, -d / 2);
  return [rim, lip, strap(-1, w), strap(1, w)];
}

/** Une petite patte sous le hublot. */
function pawForms() {
  const pad = (x, y, r) => new THREE.CylinderGeometry(r, r, 0.008, 12).rotateX(Math.PI / 2).translate(x, y - 0.198, -PACK.d - 0.024);
  return [pad(0, -0.006, 0.0105), ...[[-0.0145, 0.004], [-0.0055, 0.0125], [0.0055, 0.0125], [0.0145, 0.004]].map(([x, y]) => pad(x, y, 0.0048))];
}

const plain = (list) => {
  const geo = mergeGeometries(list.map((g) => {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(flat.attributes)) if (!['position', 'normal'].includes(k)) flat.deleteAttribute(k);
    return flat;
  }));
  list.forEach((g) => g.dispose());
  return geo;
};

const mesh = (geometry, color, more = {}) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...more }));

/** count : combien de chats (plus large à partir de deux). */
export function catBackpack(count) {
  const w = count > 1 ? WIDTH.more : WIDTH.one;
  const { h, d, porthole } = PACK;
  const g = new THREE.Group();
  const shell = mesh(plain(shellForms(w)), SHELL, { side: THREE.DoubleSide });
  const trim = mesh(plain([...trimForms(w), ...pawForms()]), TRIM);
  const inside = mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(w * 0.38, 1, d * 0.38).translate(0, h / 2 - 0.006, -d / 2), DARK);
  const cap = new THREE.SphereGeometry(porthole.r * 1.12, 24, 10, 0, Math.PI * 2, 0, 1.1).rotateX(-Math.PI / 2).translate(0, porthole.y, -d + porthole.r * 0.5 - 0.02);
  const bubble = mesh(cap, 0xffffff, { roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false });
  bubble.renderOrder = 3;
  for (const m of [shell, trim]) m.castShadow = true;
  g.add(shell, trim, inside, bubble);
  g.traverse((o) => { o.userData.noOccluder = true; });
  return g;
}
