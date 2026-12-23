// Corde torsadée à trois brins : sa forme (un tube le long d'une ligne) et son dessin (couleur, relief).
// Sert à la cordelette, portée par le cheval (neckRope.js) ou pendue à la sellerie (tackModels.js).
import * as THREE from 'three';

/** Longueur d'un tour des brins, en rayons de corde (sur une corde serrée : un peu plus de trois diamètres). */
export const LAY = 6.6;
/** Brins d'une corde unie, et d'une corde bicolore ; ceux de sa première couleur se suivent : de loin, un brin sur deux faisait une corde toute blanche. */
const PLAIN_STRANDS = 3;
const TWO_TONE_STRANDS = 5;
const FIRST_TONE_STRANDS = 3;
/** Un fil clair court dans un des brins d'une corde unie (le « traceur » des vraies cordes). */
const TRACER = [236, 226, 205];

/** Repères le long d'une ligne : tangente, et deux directions en travers qui ne tournent pas d'un anneau à l'autre. */
function framesOf(points, closed, normals) {
  const n = points.length;
  const tangents = points.map((_, i) => {
    const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    return new THREE.Vector3().subVectors(b, a).normalize();
  });
  const start = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let last = start;
  return tangents.map((t, i) => {
    const u = (normals ? normals[i] : last).clone().addScaledVector(t, -(normals ? normals[i] : last).dot(t)).normalize();
    last = u;
    return { u, v: new THREE.Vector3().crossVectors(t, u) };
  });
}

/**
 * Tube le long de points (THREE.Vector3). closed : une boucle (le premier point n'est pas répété) ; normals : direction
 * d'un bord de chaque anneau (sinon elle est portée d'un anneau au suivant). UV : u autour, v un tour des brins.
 * geometry.userData.ring : nombre de sommets par anneau.
 */
export function ropeTube(points, { r, radial = 8, closed = false, normals = null } = {}) {
  const frames = framesOf(points, closed, normals);
  const n = points.length;
  const rows = closed ? n + 1 : n;
  let length = 0;
  const along = [0];
  for (let i = 1; i < rows; i++) along.push(length += points[i % n].distanceTo(points[i - 1]));
  // (une boucle : un nombre entier de tours, le dessin se referme)
  const turns = closed ? Math.max(1, Math.round(length / (LAY * r))) : length / (LAY * r);
  const pos = [];
  const nrm = [];
  const uv = [];
  const d = new THREE.Vector3();
  for (let i = 0; i < rows; i++) {
    const { u, v } = frames[i % n];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      d.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      pos.push(points[i % n].x + d.x * r, points[i % n].y + d.y * r, points[i % n].z + d.z * r);
      nrm.push(d.x, d.y, d.z);
      uv.push(j / radial, (along[i] / (length || 1)) * turns);
    }
  }
  const index = [];
  const w = radial + 1;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * w + j;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  if (!closed) for (const [row, flip] of [[0, false], [rows - 1, true]]) capEnd(index, row * w, radial, flip);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.userData.ring = w;
  return geo;
}

/** Ferme un bout du tube (éventail depuis le premier sommet de l'anneau). */
function capEnd(index, first, radial, flip) {
  for (let j = 1; j < radial - 1; j++) index.push(first, first + (flip ? j : j + 1), first + (flip ? j + 1 : j));
}

/** Nœud simple serré (centre à l'origine), du même dessin que la corde. */
export function ropeKnot(r) {
  const R = r * 1.45;
  const geo = new THREE.TorusKnotGeometry(R, r * 0.86, 36, 7, 2, 3);
  const uv = geo.attributes.uv;
  const turns = Math.round((R * 19) / (LAY * r));
  // (three.js range la longueur dans u : ici elle va dans v)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * turns);
  return geo;
}

const fract = (x) => x - Math.floor(x);

/** Un point du dessin : numéro du brin, place en travers du brin (0 à 1), rondeur (0 au creux, 1 au milieu). */
function strandAt(u, v, strands) {
  const s = strands * (u - v);
  const across = fract(s);
  return { strand: ((Math.floor(s) % strands) + strands) % strands, across, round: Math.sqrt(Math.max(0, 1 - (2 * across - 1) ** 2)) };
}

/** Remplit la toile (n × n) : pick(u, v, fibre) → [r, v, b]. Les fibres courent le long de la corde. */
function paint(ctx, n, pick) {
  const img = ctx.createImageData(n, n);
  if (!img?.data) return; // (toile factice des tests)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const fibre = fract(Math.sin((x + 1) * 12.9898 + Math.floor(y / 9) * 4.1414) * 43758.5453);
      const c = pick(x / n, y / n, fibre);
      const k = (y * n + x) * 4;
      for (let i = 0; i < 3; i++) img.data[k + i] = Math.min(255, c[i]);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const strandsOf = (second) => (second === null ? PLAIN_STRANDS : TWO_TONE_STRANDS);

/** Couleur de la corde : brins ronds, sombres dans les creux ; unie avec un fil clair, ou bicolore (second : hex). */
export function paintRopeColor(ctx, n, hex, second = null) {
  const tones = [rgb(hex), rgb(second ?? hex)];
  paint(ctx, n, (u, v, fibre) => {
    const { strand, across, round } = strandAt(u, v, strandsOf(second));
    const light = (0.4 + 0.72 * round) * (0.88 + 0.24 * fibre);
    const thread = second === null && strand === 0 && Math.abs(across - 0.5) < 0.12;
    return tones[strand < FIRST_TONE_STRANDS ? 0 : 1].map((c, i) => (thread ? TRACER[i] * 0.92 : c) * light + 10 * round);
  });
}

/** Relief de la corde (gris) : le même pour toutes les couleurs, unies ou bicolores (second : hex). */
export function paintRopeRelief(ctx, n, second = null) {
  paint(ctx, n, (u, v, fibre) => {
    const h = 255 * (0.12 + 0.76 * strandAt(u, v, strandsOf(second)).round + 0.1 * fibre);
    return [h, h, h];
  });
}
