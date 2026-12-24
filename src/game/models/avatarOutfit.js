// Formes des tenues et coiffes des personnages réalistes : le maillage du GLB est repris une fois par variante (gardée
// en mémoire, partagée par tous), sans fichier en plus.
// - aZone : bras, jambe, main et hauteur au repos de chaque sommet (teinture : avatarTint.js) ;
// - équitation : le bas du pantalon se resserre dans des bottes hautes ; hiver : le haut prend du volume ;
// - sous une bombe ou un bonnet, les cheveux sont rentrés : tout ce qui dépasse de la coque y est ramené.
import * as THREE from 'three';

import { widenHeel } from './avatarHeel.js';
import { BOOT_TOP, ZONE_HEIGHT } from './avatarTint.js';
import { WINTER } from './avatarTeen.js';

const variants = new WeakMap(); // géométrie du GLB → Map(variante → géométrie)

/** Coque de la bombe (tackModels.helmetModel), avant échelle. */
const SHELL = { x: 0.115, y: 0.109, z: 0.129 };
const HAIR_INSET = 0.965; // cheveux rentrés : à cette part de la coque

// Jambes au repos (repère du personnage) : axe à ±LEG_X, cheville et genou.
const LEG_X = 0.095;
// Rayon de la botte selon la hauteur (m) : [hauteur, rayon].
const BOOT_RADII = [[0.07, 0.05], [0.12, 0.047], [0.26, 0.061], [0.34, 0.063], [0.4, 0.063]];
const PUFF = { torso: 0.02, arm: 0.013 };
const SHIRT = 0.005; // (manches de la chemise western)
const BOOTED = ['riding', 'western'];

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function table(rows, x) {
  if (x <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) {
    if (x > rows[i][0]) continue;
    const k = (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
    return rows[i - 1][1] + (rows[i][1] - rows[i - 1][1]) * k;
  }
  return rows[rows.length - 1][1];
}

/** Part de chaque groupe d'os dans un sommet : bras, jambe (pied compris), mollet seul, main, buste. */
function weightsOf(mesh, i, out) {
  out.arm = out.leg = out.calf = out.hand = out.torso = out.chest = 0;
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  for (let k = 0; k < 4; k++) {
    const w = skinWeight.getComponent(i, k);
    if (!w) continue;
    const n = mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name ?? '';
    if (/^(hand|thumb|index|middle|ring|pinky)/.test(n)) out.hand += w;
    else if (/^(upperarm|lowerarm)/.test(n)) out.arm += w;
    else if (/^(thigh|calf|foot|ball)/.test(n)) out.leg += w;
    else if (/^(spine|clavicle|pelvis)/.test(n)) out.torso += w;
    if (/^calf/.test(n)) out.calf += w;
    if (/^(spine_0[23]|clavicle)/.test(n)) out.chest += w;
  }
  return out;
}

/** Passage du repère des sommets (quantifiés) à celui du personnage au repos. À lire avant de déplacer les os. */
function restMatrix(mesh) {
  const bone = mesh.skeleton.bones[0];
  return new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(bone.matrixWorld)
    .multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix);
}

/** Positions au repos d'un maillage (repère du personnage, m), gardées avec la géométrie du GLB. */
export function restPositions(mesh) {
  const geo = mesh.geometry;
  if (geo.userData.rest) return geo.userData.rest;
  const M = restMatrix(mesh);
  const p = geo.attributes.position;
  const out = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(out, i * 3);
  geo.userData.rest = out;
  geo.userData.restInverse = M.invert();
  return out;
}

/** Botte : le bas du pantalon est ramené autour de la jambe, sans jamais l'élargir. */
function tuckBoot(v) {
  const s = v.x > 0 ? 1 : -1;
  const cz = -0.052;
  const dx = v.x - s * LEG_X;
  const dz = v.z - cz;
  const r = Math.hypot(dx, dz) || 1e-6;
  const k = 1 - smooth(BOOT_TOP + 0.03, BOOT_TOP + 0.12, v.y);
  const R = table(BOOT_RADII, v.y);
  if (r <= R) return;
  const target = R + (r - R) * 0.12;
  const f = 1 + (target / r - 1) * k;
  v.x = s * LEG_X + dx * f;
  v.z = cz + dz * f;
}

/** Bas du pantalon (m, au repos), et jusqu'où il s'étire quand on le rallonge ; devant, il s'arrête au cou-de-pied. */
const HEM_Y = 0.075;
const HEM_REACH = 0.24;
const HEM_FRONT_SHARE = 0.45;

/** Pantalon rallongé de drop (m) : il descend sur la chaussure, plus bas derrière que devant. */
function lowerHem(v, drop) {
  const share = HEM_FRONT_SHARE + (1 - HEM_FRONT_SHARE) * smooth(0.055, -0.045, v.z);
  v.y -= drop * share * (1 - smooth(HEM_Y, HEM_Y + HEM_REACH, v.y));
}

/** Cheveux (et crâne) rentrés dans la coque : hat = { c, r (demi-axes), tilt, rim } dans le repère du personnage. */
function tuckHair(v, hat) {
  const c = Math.cos(-hat.tilt);
  const s = Math.sin(-hat.tilt);
  const x = v.x - hat.c.x;
  const y0 = v.y - hat.c.y;
  const z0 = v.z - hat.c.z;
  const y = y0 * c - z0 * s;
  const z = y0 * s + z0 * c;
  // (sous le bord, rien ne bouge ; un fondu court évite une marche)
  const k = smooth(-0.03, 0.004, y);
  if (k <= 0) return;
  const d = Math.sqrt((x / hat.r.x) ** 2 + (Math.max(0, y) / hat.r.y) ** 2 + (z / hat.r.z) ** 2);
  if (d <= HAIR_INSET) return;
  const f = 1 + (HAIR_INSET / d - 1) * k;
  const nx = x * f;
  const ny = y > 0 ? y * f : y;
  const nz = z * f;
  v.set(hat.c.x + nx, hat.c.y + ny * c + nz * s, hat.c.z - ny * s + nz * c);
}

/** De combien le haut s'écarte du corps (m) : la doudoune gonfle, une chemise tombe à peine plus large que le bras. */
function clothThickness(outfit, w, y) {
  if (outfit === 'western' && w.arm > 0.5) return SHIRT * (1 - w.hand);
  if (outfit !== 'winter' || w.torso + w.arm <= 0.5) return 0;
  // (ni le cou, ni le bas du bassin, ni le poignet)
  return (PUFF.torso * w.torso + PUFF.arm * w.arm) * (1 - smooth(1.33, 1.4, y)) * smooth(0.86, 0.9, y + w.arm);
}

/**
 * Géométrie d'une variante : outfit ('stable', 'riding', 'western', 'winter'), hat (coiffe posée, ou null), zones
 * (teinture), hem (pantalon rallongé, m), isSpiked (talons aiguilles à élargir).
 * mesh : maillage du GLB au repos, avant que ses os soient accrochés au squelette du jeu.
 */
export function outfitGeometry(mesh, { outfit = 'stable', hat = null, zones = false, hem = 0, isSpiked = false } = {}) {
  const src = mesh.geometry;
  const key = `${outfit}:${hat?.key ?? ''}:${zones}:${hem}:${isSpiked}`;
  if (!variants.has(src)) variants.set(src, new Map());
  const known = variants.get(src);
  if (known.has(key)) return known.get(key);
  const rest = restPositions(mesh);
  const count = rest.length / 3;
  const geo = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geo.setAttribute(name, attr);
  geo.setIndex(src.index);
  const pos = new Float32Array(rest.length);
  const zone = zones ? new Float32Array(count * 4) : null;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const w = {};
  const toSource = src.userData.restInverse;
  const normals = src.attributes.normal;
  const isHead = mesh.material.name.startsWith('head');
  for (let i = 0; i < count; i++) {
    v.fromArray(rest, i * 3);
    weightsOf(mesh, i, w);
    if (zone) zone.set([w.arm + w.chest, w.leg, isHead ? Math.abs(v.x) : w.hand, v.y / ZONE_HEIGHT], i * 4);
    if (BOOTED.includes(outfit) && w.leg > 0.5 && (w.calf > 0.3 || v.y > 0.13)) tuckBoot(v);
    else if (hem && w.calf > 0.7) lowerHem(v, hem);
    if (isSpiked && w.leg > 0.5) widenHeel(v);
    const thick = normals ? clothThickness(outfit, w, v.y) : 0;
    if (thick) v.addScaledVector(n.fromBufferAttribute(normals, i).normalize(), thick);
    if (hat) tuckHair(v, hat);
    v.applyMatrix4(toSource).toArray(pos, i * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (zone) geo.setAttribute('aZone', new THREE.BufferAttribute(zone, 4));
  if (zone && outfit === 'western') geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); // (carreaux : avatarTint.js)
  geo.userData.shared = true;
  known.set(key, geo);
  return geo;
}

// ------------------------------------------------------------------ tête : mesures, bombe et sangles

/** Hauteur du bord avant de la bombe au-dessus des yeux (m) : juste au-dessus des sourcils. */
const RIM_OVER_EYES = 0.04;
const HELMET_TILT = -0.1;
/** Yeux → haut du crâne (m, par rapport à l'échelle de la tête) : au-delà, ce sont des cheveux, la bombe les tasse. */
const CROWN = 0.118;
const HELMET_SCALE = [0.74, 0.9];

/**
 * Bombe ajustée à la tête d'un personnage réaliste. heads : maillages au repos ; eyes : repère des yeux. Renvoie la
 * coiffe dans le repère du personnage : { key, c, r, tilt, scale }.
 */
export function fitHelmet(meshes, eyes) {
  const [, ey] = eyes;
  let half = 0;
  let front = -Infinity;
  let back = Infinity;
  for (const m of meshes) {
    if (m.material.name.startsWith('body')) continue;
    const isHair = m.material.name.startsWith('hair');
    const p = restPositions(m);
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1] - ey;
      if (isHair || y < 0.035 || y > 0.07) continue;
      half = Math.max(half, Math.abs(p[i]));
      front = Math.max(front, p[i + 2]);
      back = Math.min(back, p[i + 2]);
    }
  }
  if (!(half > 0)) return null;
  const raw = Math.max((half + 0.006) / SHELL.x, ((front - back) / 2 + 0.006) / SHELL.z);
  const scale = Math.max(HELMET_SCALE[0], Math.min(HELMET_SCALE[1], raw));
  const r = new THREE.Vector3(SHELL.x, SHELL.y, SHELL.z).multiplyScalar(scale);
  // Posée sur le front : l'arrière prend ce qui reste.
  const c = new THREE.Vector3(0, 0, front + 0.007 - r.z);
  const rim = ey + RIM_OVER_EYES;
  c.y = Math.max(rim + r.z * Math.sin(HELMET_TILT), ey + CROWN * 0.98 - r.y);
  return { key: 'helmet', c, r, tilt: HELMET_TILT, scale };
}

/** Bonnet : un peu plus près du crâne que la bombe, et plus bas sur le front et les oreilles. */
export function fitBeanie(helmet) {
  if (!helmet) return null;
  const r = helmet.r.clone().multiply(new THREE.Vector3(0.94, 1.04, 0.94));
  return { key: 'beanie', c: helmet.c.clone().add(new THREE.Vector3(0, -0.003, -0.002)), r, tilt: -0.2, scale: helmet.scale };
}

const STRAP_RADIUS = 0.0032;
const STRAP_SEGMENTS = 22;
const straps = new WeakMap(); // géométrie du GLB → sangles

const _ray = new THREE.Ray();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _hit = new THREE.Vector3();

/** Point de la tête (maillages au repos) touché en visant center depuis l'azimut az (0 devant) et la hauteur el. */
function surfaceAt(meshes, center, az, el) {
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  _ray.origin.copy(center).addScaledVector(dir, 0.4);
  _ray.direction.copy(dir).negate();
  let best = Infinity;
  const out = center.clone().addScaledVector(dir, 0.08);
  for (const m of meshes) {
    const p = restPositions(m);
    const idx = m.geometry.index.array;
    for (let t = 0; t < idx.length; t += 3) {
      _a.fromArray(p, idx[t] * 3);
      _b.fromArray(p, idx[t + 1] * 3);
      _c.fromArray(p, idx[t + 2] * 3);
      if (!_ray.intersectTriangle(_a, _b, _c, false, _hit)) continue;
      const d = _hit.distanceTo(_ray.origin);
      if (d < best) {
        best = d;
        out.copy(_hit);
      }
    }
  }
  return out.addScaledVector(dir, 0.0035);
}

/**
 * Sangles de la bombe sur un vrai visage (repère du personnage) : deux brins par côté, devant et derrière l'oreille,
 * qui se rejoignent sous le lobe, puis la jugulaire sous le menton. Calculées une fois par personnage ; renvoie
 * { geometries, buckles (positions) }.
 */
export function helmetStrapShapes(meshes, eyes, helmet) {
  const owner = meshes[0].geometry;
  if (!straps.has(owner)) straps.set(owner, strapShapes(meshes, eyes, helmet));
  return straps.get(owner);
}

function strapShapes(meshes, eyes, helmet) {
  const heads = meshes.filter((m) => m.material.name.startsWith('head'));
  const center = new THREE.Vector3(0, eyes[1] - 0.03, (helmet.c.z + eyes[2]) / 2);
  const at = (az, el) => surfaceAt(heads, center, az, el);
  const paths = [];
  const joint = {};
  for (const s of [1, -1]) {
    const buckle = at(s * 1.5, -0.62);
    joint[s] = buckle;
    paths.push([at(s * 1.05, 0.62), at(s * 1.14, 0.3), at(s * 1.24, -0.05), at(s * 1.36, -0.35), buckle]);
    paths.push([at(s * 2.1, 0.5), at(s * 2.05, 0.2), at(s * 1.9, -0.12), at(s * 1.7, -0.4), buckle]);
  }
  paths.push([joint[1], at(1.1, -0.8), at(0.6, -0.86), at(0, -0.88), at(-0.6, -0.86), at(-1.1, -0.8), joint[-1]]);
  const geometries = paths.map((pts) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, STRAP_SEGMENTS, STRAP_RADIUS, 6);
    geo.userData.shared = true;
    return geo;
  });
  return { geometries, buckles: [joint[1], joint[-1]] };
}

// ------------------------------------------------------------------ bonnet et écharpe

let knit = null;
/** Relief de maille (côtes verticales), partagé. */
function knitMap() {
  if (knit || typeof document === 'undefined') return knit;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  for (let x = 0; x < size; x++) {
    const g = Math.round(128 + 110 * Math.abs(Math.sin((x / size) * Math.PI * 2)));
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, 0, 1, size);
    if (x % 2) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = (x / 2) % 4; y < size; y += 8) ctx.fillRect(x, y, 3, 2);
  }
  knit = new THREE.CanvasTexture(c);
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
  knit.repeat.set(16, 5);
  knit.userData.shared = true;
  return knit;
}

const woolMaterial = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95, bumpMap: knitMap(), bumpScale: 1.4 });

function woolMesh(geo, material) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Bonnet de laine à revers, dans le repère du personnage (hat : fitBeanie). */
export function beanieModel(hat, hex = WINTER.wool) {
  const g = new THREE.Group();
  g.name = 'beanie';
  const mat = woolMaterial(hex);
  const dome = woolMesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
  dome.scale.copy(hat.r);
  const cuffShape = [[0.985, -0.03], [1.05, -0.024], [1.065, -0.002], [1.05, 0.018], [0.985, 0.023]].map(([x, y]) => new THREE.Vector2(x, y));
  const cuff = woolMesh(new THREE.LatheGeometry(cuffShape, 28), mat);
  cuff.scale.set(hat.r.x, 1, hat.r.z);
  g.add(dome, cuff);
  g.position.copy(hat.c);
  g.rotation.x = hat.tilt;
  return g;
}

/** Tour de cou en laine (deux tours un peu de travers), dans le repère du personnage. */
export function scarfModel(shoulderZ, hex = WINTER.wool) {
  const g = new THREE.Group();
  g.name = 'scarf';
  const mat = woolMaterial(hex);
  for (const [y, r, t, tilt] of [[1.345, 0.092, 0.036, 0.2], [1.388, 0.072, 0.029, 0.1]]) {
    const ring = woolMesh(new THREE.TorusGeometry(r, t, 10, 28).rotateX(Math.PI / 2), mat);
    ring.position.set(0, y, shoulderZ + 0.014);
    ring.rotation.x = tilt;
    g.add(ring);
  }
  return g;
}
