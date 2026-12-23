// Ce que les animaux laissent par terre : crottins de cheval, bouses, petites crottes rondes, crottes de chien, flaques.
// Quelques modèles par sorte, partagés par toutes ; chaque crotte garde toujours le même (tiré de son identifiant).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mulberry32, seeded } from '../../sim/rng.js';

const VARIANTS = 3;
const TURN = Math.PI * 2;
const DOWN = 0.5; // (clarté du bas d'un tas, à l'ombre du reste)
const TEXTURE_SIZE = 64;

const KIND_OF = { horse: 'balls', cow: 'pat', dog: 'logs' }; // (les autres : des billes)
const COLORS = { balls: 0x664f30, pat: 0x4d3c20, logs: 0x5b3d20, pellets: 0x33281a };
const ROUGHNESS = { balls: 0.95, pat: 0.62, logs: 0.7, pellets: 0.55 };
// Largeur (m) du sol sali autour d'un tas, et d'une flaque.
const STAIN = { balls: 0.46, pat: 0.52, logs: 0.24, pellets: 0.3 };
const PUDDLE = { horse: 1, cow: 1.1, sheep: 0.55, goat: 0.55, dog: 0.45 };

const once = (make) => {
  let made;
  return () => (made ??= make());
};

/** Une boule cabossée : son clair-obscur (de son pied au sommet du tas, high m) est peint dans ses sommets. */
function lump(rng, { at, r, long = 1, flat = 1, segments = [9, 7], high }) {
  const geometry = new THREE.SphereGeometry(r, ...segments);
  const p = geometry.attributes.position;
  const [a, b] = [rng() * TURN, rng() * TURN];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
    const bump = 1 + 0.07 * Math.sin(x * 4 + a) * Math.cos(z * 5 + b) + 0.05 * Math.sin(y * 6 + a);
    p.setXYZ(i, p.getX(i) * bump, p.getY(i) * bump * flat, p.getZ(i) * bump * long);
  }
  geometry.rotateX((rng() - 0.5) * 0.9 * (long - 0.6)).rotateY(rng() * TURN).translate(...at);
  geometry.computeVertexNormals();
  return shaded(geometry, high, 0.86 + rng() * 0.24);
}

function shaded(geometry, high, tint = 1) {
  const p = geometry.attributes.position;
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) color.fill(tint * (DOWN + (1 - DOWN) * Math.min(1, Math.max(0, p.getY(i) / high))), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geometry;
}

// Crottins : un petit tas, et une ou deux boules qui ont roulé.
function balls(rng) {
  const ring = (n, far, y) => Array.from({ length: n }, (_, i) => {
    const turn = (i / n) * TURN + rng() * 0.5;
    const d = far * (0.85 + rng() * 0.3);
    return [Math.cos(turn) * d, y + rng() * 0.008, Math.sin(turn) * d];
  });
  const spots = [...ring(7, 0.094, 0.036), [0, 0.04, 0], ...ring(4, 0.052, 0.088), [0.005, 0.128, 0], ...ring(2, 0.21, 0.034)];
  return spots.map((at) => lump(rng, { at, r: 0.041 + rng() * 0.009, long: 1.22, flat: 0.9, high: 0.13 }));
}

// Bouse : une galette aux bords ondulés, plissée en rond, et une éclaboussure à côté.
function pat(rng) {
  const cake = (radius, height, x, z) => {
    const rows = 14;
    const profile = Array.from({ length: rows }, (_, i) => {
      const t = i / (rows - 1);
      return new THREE.Vector2(Math.max(1e-4, t * radius), height * ((1 - t ** 4) * 0.8 + 0.2 * Math.cos(t * 19) * (1 - t)));
    });
    const geometry = new THREE.LatheGeometry(profile.reverse(), 26);
    const p = geometry.attributes.position;
    const [a, b] = [rng() * TURN, rng() * TURN];
    for (let i = 0; i < p.count; i++) {
      const turn = Math.atan2(p.getZ(i), p.getX(i));
      const wave = 1 + 0.09 * Math.sin(turn * 3 + a) + 0.06 * Math.sin(turn * 7 + b);
      p.setXYZ(i, p.getX(i) * wave + x, Math.max(0.002, p.getY(i)), p.getZ(i) * wave + z);
    }
    geometry.computeVertexNormals();
    return shaded(geometry, height);
  };
  const side = rng() * TURN;
  return [cake(0.165, 0.042, 0, 0), cake(0.075, 0.024, Math.cos(side) * 0.17, Math.sin(side) * 0.17)];
}

// Billes (mouton, chèvre) : éparpillées, serrées au milieu.
function pellets(rng) {
  return Array.from({ length: 24 }, () => {
    const turn = rng() * TURN;
    const far = 0.12 * rng() ** 1.4;
    const at = [Math.cos(turn) * far, far < 0.03 ? 0.022 : 0.011, Math.sin(turn) * far];
    return lump(rng, { at, r: 0.012, long: 1.3, segments: [6, 5], high: 0.024 });
  });
}

// Crottes de chien : deux ou trois boudins courbes, aux bouts effilés.
function logs(rng) {
  const [rows, sides] = [10, 7];
  const log = (length, r, y, turn) => {
    const bend = (rng() - 0.5) * 0.05;
    const curve = new THREE.CatmullRomCurve3([-0.5, 0, 0.5].map((t) => new THREE.Vector3(t * length, 0, t === 0 ? bend : 0)));
    const geometry = new THREE.TubeGeometry(curve, rows, r, sides);
    const p = geometry.attributes.position;
    const [mid, v] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (sides + 1)) / rows;
      curve.getPointAt(t, mid);
      const thin = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 3.5)) * (1 + 0.1 * Math.sin(t * 21));
      v.fromBufferAttribute(p, i).sub(mid).multiplyScalar(thin).add(mid);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.rotateY(turn).translate((rng() - 0.5) * 0.03, y, (rng() - 0.5) * 0.03);
    geometry.computeVertexNormals();
    return shaded(geometry, 0.05);
  };
  return [log(0.13, 0.018, 0.017, rng()), log(0.11, 0.017, 0.018, 1.6 + rng()), log(0.07, 0.015, 0.045, 0.8 + rng())];
}

const SHAPES = { balls, pat, pellets, logs };

const shapes = new Map();
function shapeOf(kind, variant) {
  const key = `${kind}${variant}`;
  if (!shapes.has(key)) shapes.set(key, mergeGeometries(SHAPES[kind](mulberry32(variant * 53 + 7)).map((g) => g.toNonIndexed())));
  return shapes.get(key);
}

const texture = (pixel, colorSpace = THREE.NoColorSpace) => {
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) data.set(pixel(i % TEXTURE_SIZE, Math.floor(i / TEXTURE_SIZE)), i * 4);
  return Object.assign(new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE), {
    colorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true,
  });
};

// Brins de foin mal digérés : des traits clairs et sombres, dans la matière.
const fibres = once(() => {
  const rng = mulberry32(31);
  const columns = Array.from({ length: TEXTURE_SIZE }, () => rng());
  const map = texture((x, y) => {
    const strand = columns[(x + Math.floor(y / 9) * 17) % TEXTURE_SIZE];
    const v = 150 + strand * 80 + rng() * 25;
    return strand > 0.93 ? [255, 236, 170, 255] : [v, v * 0.97, v * 0.9, 255];
  }, THREE.SRGBColorSpace);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
});

const materials = new Map();
function materialOf(kind) {
  if (!materials.has(kind)) {
    materials.set(kind, new THREE.MeshStandardMaterial({ color: COLORS[kind], roughness: ROUGHNESS[kind], vertexColors: true, map: fibres() }));
  }
  return materials.get(kind);
}

// Une tache aux bords flous et irréguliers : sol mouillé d'une flaque, ou sali sous un tas.
const blots = Array.from({ length: VARIANTS }, (_, variant) => once(() => {
  const rng = mulberry32(variant * 91 + 5);
  const waves = [2, 3, 5, 8].map((n) => ({ n, turn: rng() * TURN, high: (0.05 + rng() * 0.1) / Math.sqrt(n / 2) }));
  return texture((x, y) => {
    const [u, v] = [x, y].map((k) => (k + 0.5) / (TEXTURE_SIZE / 2) - 1);
    const turn = Math.atan2(v, u);
    const edge = 0.72 + waves.reduce((sum, { n, turn: a, high }) => sum + high * Math.sin(turn * n + a), 0);
    const inside = 1 - THREE.MathUtils.smoothstep(Math.hypot(u, v), edge * 0.72, edge);
    return [255, 255, 255, Math.round(255 * inside)];
  });
}));

const groundPlane = once(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
const onGround = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 };
const wetMaterials = Array.from({ length: VARIANTS }, (_, i) => once(
  () => new THREE.MeshStandardMaterial({ ...onGround, color: 0x4a3a1a, map: blots[i](), opacity: 0.5, roughness: 0.55 })));
const stainMaterials = Array.from({ length: VARIANTS }, (_, i) => once(
  () => new THREE.MeshBasicMaterial({ ...onGround, color: 0x1a140a, map: blots[i](), opacity: 0.4 })));

function blot(material, width, turn) {
  const mesh = new THREE.Mesh(groundPlane(), material);
  mesh.scale.set(width, 1, width * 0.82);
  mesh.rotation.y = turn;
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  return mesh;
}

/** Le tas ou la flaque d (droppings.js) : un groupe à poser au sol. Formes et matières sont partagées : ne pas les libérer. */
export function droppingModel({ id, kind, species }) {
  const rng = seeded(id);
  const variant = Math.floor(rng() * VARIANTS);
  const group = new THREE.Group();
  group.rotation.y = rng() * TURN;
  if (kind === 'pee') {
    group.add(blot(wetMaterials[variant](), PUDDLE[species] ?? PUDDLE.horse, 0));
    return group;
  }
  const sort = KIND_OF[species] ?? 'pellets';
  const heap = new THREE.Mesh(shapeOf(sort, variant), materialOf(sort));
  heap.scale.setScalar(0.92 + rng() * 0.2);
  Object.assign(heap, { castShadow: true, receiveShadow: true });
  group.add(blot(stainMaterials[variant](), STAIN[sort], rng() * TURN), heap);
  return group;
}
