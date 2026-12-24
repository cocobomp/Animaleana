// La clôture de planches peintes (paddock, carrière) : des poteaux carrés à la tête taillée en pointe, jamais tout à fait
// d'aplomb, et des planches clouées du côté des chevaux, chacune passée à sa façon. Au ras du sol, la peinture s'en va.

import * as THREE from 'three';

import { boardGrain } from './boardGrain.js';
import { snowLedge } from './snowEdges.js';

const STEP = 2.5; // (m) entre deux poteaux, environ
const POST = { half: 0.06, height: 1.36, point: 0.045, lean: 0.022, turn: 0.07, sink: 0.05 };
const RAIL = { tall: 0.13, thick: 0.034, slip: 0.012 };
// Hauteurs (m) où l'ombre et l'usure du poteau changent, et leurs valeurs (0 à 1).
const POST_ROWS = [[0, 0.8, 1], [0.16, 0.45, 0.85], [0.42, 0.08, 0.4], [1.05, 0, 0.2], [POST.height, 0, 0.7], [POST.height + POST.point, 0, 0.9]];

const hash = (i, k) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const spread = (i, k, size) => (hash(i, k) - 0.5) * 2 * size;

/** Les poteaux [x, z] le long de path : tous les 2,5 m environ, toujours aux coins et aux deux bouts. */
export function fencePosts(path) {
  const posts = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) posts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return posts;
}

const rowAt = (y) => POST_ROWS.reduce((best, row) => (Math.abs(row[0] - y) < Math.abs(best[0] - y) ? row : best));

/** Un poteau carré, le pied à y = 0. */
function postGeometry() {
  const half = POST.half * Math.SQRT2;
  const points = POST_ROWS.map(([y], i) => new THREE.Vector2(i === POST_ROWS.length - 1 ? 0 : half, y));
  const geo = new THREE.LatheGeometry(points, 4, Math.PI / 4).toNonIndexed();
  geo.computeVertexNormals(); // (des faces nettes, pas un tonneau)
  return boardGrain(geo, { isUpright: true, shade: (y) => rowAt(y)[1], wear: (y) => rowAt(y)[2] });
}

function placePosts(parent, posts, { ground, wood }) {
  const im = new THREE.InstancedMesh(postGeometry(), wood, posts.length);
  const [m, q, e, at, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  posts.forEach(([x, z], i) => {
    q.setFromEuler(e.set(spread(i, 1, POST.lean), spread(i, 2, POST.turn), spread(i, 3, POST.lean)));
    im.setMatrixAt(i, m.compose(at.set(x, ground(x, z) - POST.sink * hash(i, 4), z), q, one));
  });
  im.castShadow = true;
  im.receiveShadow = true;
  parent.add(im);
}

/** Une planche d'un poteau a au suivant b, à y (m) du sol, clouée du côté du milieu (0, 0). */
function rail(batch, [a, b], y, { ground, wood, snow, seed }) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const flat = Math.hypot(dx, dz);
  const n = [-dz / flat, dx / flat];
  const inward = n[0] * (a[0] + b[0]) + n[1] * (a[1] + b[1]) > 0 ? -1 : 1;
  const off = inward * (POST.half + RAIL.thick / 2);
  const ends = [a, b].map((p, k) => [p[0] + n[0] * off, ground(...p) + y + spread(seed, k + 5, RAIL.slip), p[1] + n[1] * off]);
  const rise = ends[1][1] - ends[0][1];
  const geo = boardGrain(new THREE.BoxGeometry(Math.hypot(flat, rise), RAIL.tall, RAIL.thick), { shade: hash(seed, 7) * 0.26, wear: 0.12 + hash(seed, 8) ** 2 * 0.62 });
  const middle = ends[0].map((v, k) => (v + ends[1][k]) / 2);
  batch.add(geo, wood, middle, new THREE.Euler(0, -Math.atan2(dz, dx), Math.atan2(rise, flat), 'YZX'));
  if (!snow) return;
  const lift = ([px, py, pz]) => [px, py + RAIL.tall / 2 - 0.005, pz];
  batch.add(snowLedge(lift(ends[0]), lift(ends[1]), 0.035, seed), snow);
}

/**
 * Pose la clôture sur parent, ses planches dans batch. posts : fencePosts ; rails : hauteurs des planches (m) ; ground(x,
 * z) : hauteur du sol ; wood : matière de bois peint ; snow : matière de la neige qui la coiffe l'hiver (ou rien).
 */
export function boardFence(parent, batch, { posts, rails, ground, wood, snow = null }) {
  placePosts(parent, posts, { ground, wood });
  if (snow) for (const [x, z] of posts) batch.add(snowLedge([x, ground(x, z) + POST.height - 0.03, z], [x, ground(x, z) + POST.height + 0.05, z], 0.09, x + z), snow);
  for (let i = 0; i < posts.length - 1; i++) {
    rails.forEach((y, k) => rail(batch, [posts[i], posts[i + 1]], y, { ground, wood, snow, seed: i * rails.length + k }));
  }
}
