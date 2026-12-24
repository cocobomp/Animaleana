// Les outils du pansage et du bain : étrille en caoutchouc, brosse douce, cure-pied, peigne, éponge. Origine : là où
// l'outil touche le poil ; +y : vers l'extérieur du corps ; +x : vers où pointent les doigts qui le tiennent
// (groomHand.js) ; le grand côté est le long de z.

import * as THREE from 'three';

import { pebble } from './pebble.js';
import { canvasTex, rng } from './textures.js';
import { tube } from './tube.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SIDE = v3(0, 0, 1);
/** Près des grands animaux, l'outil et la main d'un ado (la main de groomHand.js est celle d'un enfant à la taille 1). */
export const TOOL_SIZE = 1.5;

function solid(geo, material) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Beaucoup de petites pièces pareilles (poils, dents) : places = [{ at, scale, lean: [x, z] }]. */
function many(keep, geo, material, places) {
  const mesh = new THREE.InstancedMesh(geo, material, places.length);
  const turn = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  places.forEach(({ at, scale = 1, lean = [0, 0] }, i) => {
    turn.setFromEuler(new THREE.Euler(lean[0], 0, lean[1]));
    mesh.setMatrixAt(i, matrix.compose(v3(...at), turn, v3(1, scale, 1)));
  });
  mesh.castShadow = true;
  keep({ dispose: () => mesh.dispose() });
  return mesh;
}

// ---------------------------------------------------------------- l'étrille

const CURRY = { rx: 0.05, rz: 0.066, square: 2.4, rings: [[0.93, 0.009], [1, 0.013], [1, 0.022], [0.95, 0.027], [0.8, 0.03]] };
const TEETH = [[0.9, 36], [0.64, 24], [0.36, 14]]; // (trois ovales de dents : part de la largeur, nombre)
const STRAP = { reach: 0.06, high: 0.068, low: 0.02, half: 0.013, thick: 0.0016, steps: 22 };

/** La sangle de l'étrille : une bande qui passe par-dessus la main. */
function strapGeometry() {
  const path = Array.from({ length: STRAP.steps + 1 }, (_, i) => {
    const a = (i / STRAP.steps) * Math.PI;
    return v3(0.006, STRAP.low + (STRAP.high - STRAP.low) * Math.sin(a) ** 0.55, -STRAP.reach * Math.cos(a));
  });
  return tube(path, path.map(() => [STRAP.half, STRAP.thick]), v3(1, 0, 0), { segs: 12, squircle: 4 });
}

function curry(g, keep) {
  const rubber = keep(new THREE.MeshStandardMaterial({ color: 0x3a5663, roughness: 0.62 }));
  g.add(solid(keep(pebble(CURRY)), rubber), solid(keep(strapGeometry()), rubber));
  const teeth = TEETH.flatMap(([k, n]) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { at: [Math.cos(a) * CURRY.rx * k, 0.0055, Math.sin(a) * CURRY.rz * k] };
  }));
  g.add(many(keep, keep(new THREE.CylinderGeometry(0.0042, 0.0022, 0.011, 7)), rubber, teeth));
}

// ---------------------------------------------------------------- la brosse

const BACK = { rx: 0.034, rz: 0.098, square: 3, tile: 0.2, rings: [[0.93, 0.026], [1, 0.03], [0.965, 0.036], [1, 0.043], [0.96, 0.048], [0.82, 0.0515]] };
const GRAIN = { size: 256, lines: 190 };
const TUFTS = { across: 7, along: 25, height: 0.029 };

/** Du hêtre verni : un fil fin et serré, le long de la brosse. */
function beech(x) {
  const { size, lines } = GRAIN;
  const r = rng(5);
  x.fillStyle = '#b67c43';
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < lines; i++) {
    const [at, sway, phase] = [r() * size, 1 + r() * 5, r() * 6];
    x.strokeStyle = r() < 0.7 ? `rgba(96,54,20,${0.05 + r() * 0.2})` : `rgba(255,214,150,${0.05 + r() * 0.12})`;
    x.lineWidth = 0.6 + r() ** 3 * 4;
    x.beginPath();
    for (let y = 0; y <= size; y += 16) x.lineTo(at + Math.sin((y / size) * Math.PI * 2 + phase) * sway, y);
    x.stroke();
  }
}

/** Une touffe de crins : foncée à la racine, claire au bout, un peu évasée. */
function tuftGeometry() {
  const geo = new THREE.CylinderGeometry(0.0026, 0.0046, TUFTS.height, 6, 2, true);
  const { position } = geo.attributes;
  const tint = [];
  for (let i = 0; i < position.count; i++) {
    const tip = 0.5 - position.getY(i) / TUFTS.height;
    const streak = i % 2 ? 0.6 : 1;
    tint.push(...[0.035 + 0.2 * tip, 0.022 + 0.125 * tip, 0.014 + 0.065 * tip].map((c) => c * streak));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  return geo;
}

function brush(g, keep) {
  const wood = keep(canvasTex(GRAIN.size, GRAIN.size, beech, { key: 'brushBeech' }));
  g.add(solid(keep(pebble(BACK)), keep(new THREE.MeshStandardMaterial({ map: wood, roughness: 0.38 }))));
  const r = rng(12);
  const places = [];
  for (let i = 0; i < TUFTS.across; i++) {
    for (let j = 0; j < TUFTS.along; j++) {
      const [u, w] = [(i / (TUFTS.across - 1)) * 2 - 1, (j / (TUFTS.along - 1)) * 2 - 1];
      if (Math.abs(u) ** 3 + Math.abs(w) ** 3 > 1.35) continue; // (les coins ronds)
      const [x, z] = [u * BACK.rx * 0.82 + (r() - 0.5) * 0.002, w * BACK.rz * 0.9 + (r() - 0.5) * 0.002];
      places.push({ at: [x * 1.06, TUFTS.height / 2 - 0.001, z * 1.02], scale: 0.96 + r() * 0.1, lean: [-w * 0.09 + (r() - 0.5) * 0.08, u * 0.12 + (r() - 0.5) * 0.08] });
    }
  }
  g.add(many(keep, keep(tuftGeometry()), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })), places));
}

// ---------------------------------------------------------------- le cure-pied

/** Sa poignée part du crochet vers notre main ; userData.bar : où la main la serre, et le sens du crochet. */
const PICK = { hook: [[0, 0, 0], [0.004, 0.012, 0], [0.001, 0.026, 0], [-0.014, 0.036, 0], [-0.034, 0.045, 0], [-0.052, 0.055, 0]], along: v3(-0.87, 0.49, 0), handle: 0.115 };
const HANDLE_R = [0.0088, 0.0116, 0.0134, 0.013, 0.0127, 0.0134, 0.0143, 0.0128, 0.0075].map((y, i) => new THREE.Vector2(i, y));

function pick(g, keep) {
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.28, metalness: 0.9 }));
  const lacquer = keep(new THREE.MeshStandardMaterial({ color: 0xb23a2c, roughness: 0.32 }));
  const hook = new THREE.CatmullRomCurve3(PICK.hook.map((p) => v3(...p))).getPoints(20);
  // (la pointe est plate et large, la tige ronde)
  g.add(solid(keep(tube(hook, hook.map((_, i) => (i < 5 ? [0.0056 - i * 0.0003, 0.0016 + i * 0.0005] : [0.0042, 0.0038])), SIDE, { segs: 10 })), steel));
  const from = v3(...PICK.hook.at(-1));
  const at = (d) => from.clone().addScaledVector(PICK.along, d);
  g.add(solid(keep(tube([at(-0.004), at(0.006)], [[0.0095, 0.0095], [0.0095, 0.0095]], SIDE, { segs: 14 })), steel));
  const swell = new THREE.SplineCurve(HANDLE_R).getPoints(30).map((p) => [p.y, p.y]);
  const path = swell.map((_, i) => at(0.004 + (i / (swell.length - 1)) * PICK.handle));
  g.add(solid(keep(tube(path, swell, SIDE, { segs: 18 })), lacquer));
  g.userData.bar = { at: at(0.066), axis: PICK.along.clone().negate() };
}

// ---------------------------------------------------------------- le peigne

const COMB = { long: 0.13, teeth: 24, tooth: 0.036, spine: [0.0022, 0.0095], at: 0.045 };

function comb(g, keep) {
  const metal = keep(new THREE.MeshStandardMaterial({ color: 0xd6dade, roughness: 0.26, metalness: 0.88 }));
  const spine = [-1, 1].map((s) => v3(0, COMB.at, (s * COMB.long) / 2));
  g.add(solid(keep(tube(spine, spine.map(() => COMB.spine), v3(1, 0, 0), { segs: 14, squircle: 4 })), metal));
  const places = Array.from({ length: COMB.teeth }, (_, i) => ({ at: [0, COMB.tooth / 2 + 0.001, ((i + 0.5) / COMB.teeth - 0.5) * COMB.long * 0.97] }));
  g.add(many(keep, keep(new THREE.CylinderGeometry(0.0015, 0.0007, COMB.tooth, 6)), metal, places));
}

// ---------------------------------------------------------------- l'éponge

const SPONGE = { rx: 0.043, rz: 0.062, square: 3.4, segs: 56, tile: 0.07, rings: [[0.86, 0], [0.96, 0.004], [1, 0.012], [1.01, 0.022], [1, 0.033], [0.95, 0.041], [0.84, 0.045], [0.55, 0.046]] };
const PORES = { size: 256, count: 620 };
const SUDS = 84;

/** Les trous de l'éponge : relief seul (gris) ou en couleur. */
function pores(x, isRelief) {
  const { size } = PORES;
  const r = rng(8);
  x.fillStyle = isRelief ? '#d8d8d8' : '#ecc257';
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < PORES.count; i++) {
    const big = r() ** 5;
    const [u, w, rad, turn] = [r() * size, r() * size, 1.3 + big * 9, r() * Math.PI];
    x.fillStyle = isRelief ? `rgba(0,0,0,${0.35 + 0.4 * r()})` : `rgba(122,78,16,${0.2 + 0.32 * r()})`;
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      x.beginPath();
      x.ellipse(u + dx, w + dy, rad, rad * 0.72, turn, 0, Math.PI * 2);
      x.fill();
    }
  }
}

/** La mousse au bord de l'éponge : des bulles serrées. */
function suds(keep) {
  const r = rng(31);
  const geo = keep(new THREE.IcosahedronGeometry(0.0046, 1));
  const mesh = new THREE.InstancedMesh(geo, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })), SUDS);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < SUDS; i++) {
    const a = ((i + r() * 0.8) / SUDS) * Math.PI * 2;
    const [k, out] = [0.5 + 1.3 * r() ** 2, 0.98 + 0.12 * r()];
    matrix.makeScale(k, k, k).setPosition(Math.cos(a) * SPONGE.rx * out, 0.001 + r() * 0.009, Math.sin(a) * SPONGE.rz * out);
    mesh.setMatrixAt(i, matrix);
  }
  keep({ dispose: () => mesh.dispose() });
  return mesh;
}

function sponge(g, keep) {
  const map = keep(canvasTex(PORES.size, PORES.size, (x) => pores(x, false), { key: 'spongePores' }));
  const bumpMap = keep(canvasTex(PORES.size, PORES.size, (x) => pores(x, true), { key: 'spongeRelief', srgb: false }));
  const dent = (x, y, z) => 0.0011 * (Math.sin(x * 210 + y * 90) + Math.sin(z * 170 - y * 130 + 1.3));
  g.add(solid(keep(pebble({ ...SPONGE, dent })), keep(new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 3, roughness: 0.9 }))), suds(keep));
}

const TOOLS = { curry, brush, pick, comb, sponge };

/** L'outil demandé, prêt à suivre le doigt. keep : ce qu'on crée, à libérer. */
export function groomTool(kind, keep) {
  const g = new THREE.Group();
  g.userData.kind = kind;
  TOOLS[kind](g, keep);
  return g;
}
