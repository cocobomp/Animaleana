// Le balisage d'une balade, comme sur un vrai sentier : à chaque croisement un poteau de bois, son losange jaune à flèche et
// sa planche au fer à cheval ; entre deux, de petits piquets au losange jaune. Une lueur court le long des prochains.
// Tous les panneaux tiennent en un appel de dessin ; leur bois va dans le lot du décor.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { BOARD_BAND, signAtlas } from './signAtlas.js';

const POST = { aside: [1.55, -1.55, 2.3, -2.3, 3.2, -3.2], room: 0.3, apart: 1.9, height: 2.5, radius: 0.055, sunk: 0.35 }; // (m ; aside : à droite du chemin, sinon à gauche ; apart : entre deux poteaux)
const DIAMOND = { half: 0.4, thick: 0.02, up: 2.02 }; // (m ; half : la demi-diagonale)
const BOARD = { long: 0.86, tall: 0.24, tip: 0.13, thick: 0.022, up: 1.5 };
const STAKE = { every: 12, aside: 1.15, height: 0.86, thick: 0.075, sunk: 0.25, half: 0.13, up: 0.7 };
const NEAR_POST = 6; // (m : pas de piquet près d'un poteau)
const NOWHERE = -1000;
const LOOK = 4; // (m avant et après un croisement, pour savoir d'où l'on vient et où l'on va)
const PLAIN = [0.95, 0.95]; // (un coin tout jaune de la planche)

/** Une plaque de contour outline [[x, y]], épaisse de thick : art(x, y) → [u, v] devant, back(…) derrière, tranche unie. */
function plate(outline, thick, { front, back, edge }) {
  const [position, normal, uv] = [[], [], []];
  const add = (points, n, uvOf) => points.forEach(([x, y, z]) => {
    position.push(x, y, z);
    normal.push(...n);
    uv.push(...uvOf(x, y));
  });
  const z = thick / 2;
  for (let i = 1; i < outline.length - 1; i++) {
    const [a, b, c] = [outline[0], outline[i], outline[i + 1]];
    add([[...a, z], [...b, z], [...c, z]], [0, 0, 1], front);
    add([[...a, -z], [...c, -z], [...b, -z]], [0, 0, -1], back);
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length, 0];
    add([[...a, -z], [...b, -z], [...b, z], [...a, -z], [...b, z], [...a, z]], n, edge);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

const rhomb = (half) => [[0, -half], [half, 0], [0, half], [-half, 0]];
const POINTED = [[0, -BOARD.tall / 2], [BOARD.long - BOARD.tip, -BOARD.tall / 2], [BOARD.long, 0], [BOARD.long - BOARD.tip, BOARD.tall / 2], [0, BOARD.tall / 2]];

/** La lueur qui montre la suite : une vague sur les piquets, un battement sur le prochain poteau. */
const GLOW_VERTEX = `#include <begin_vertex>
vMark = aMark;`;
const GLOW = `#include <emissivemap_fragment>
float ahead = vMark.x - uAhead.x;
float isNext = step(0.0, ahead) * step(vMark.x, uAhead.y + 0.5);
float wave = mod(ahead - gTime * 11.0, 34.0) - 17.0;
float beat = mix(exp(-wave * wave * 0.09), 0.55 + 0.45 * sin(gTime * 3.2), vMark.y);
totalEmissiveRadiance += diffuseColor.rgb * isNext * mix(beat, 0.6, uCalm) * mix(0.75, 0.42, vMark.y);`;

function signMaterial(texture) {
  const ahead = new THREE.Vector2(NOWHERE, NOWHERE);
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAhead: { value: ahead }, gTime: gfx.time, uCalm: { value: gfx.calm ? 1 : 0 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMark;\nvarying vec2 vMark;').replace('#include <begin_vertex>', GLOW_VERTEX);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uAhead;\nuniform float gTime;\nuniform float uCalm;\nvarying vec2 vMark;')
      .replace('#include <emissivemap_fragment>', GLOW);
  };
  material.customProgramCacheKey = () => 'ride-signs';
  return { material, ahead };
}

/** Le point à aside m à droite de p, et sa hauteur. */
function beside(p, aside, ground) {
  const [x, z] = [p.x - Math.cos(p.dir) * aside, p.z + Math.sin(p.dir) * aside];
  return { x, y: ground(x, z), z };
}

/** Le point à m devant une face tournée vers facing. */
const before = ({ x, z }, y, facing, m) => ({ x: x + Math.sin(facing) * m, y, z: z + Math.cos(facing) * m });
const nearest = (points, s) => points.reduce((best, p) => (Math.abs(p.s - s) < Math.abs(best.s - s) ? p : best));
/** De combien on tourne de from à to (rad, positif à droite). */
const turning = (from, to) => Math.atan2(Math.sin(from - to), Math.cos(from - to));

/** Chaque croisement : { x, z, s, coming, going (directions du chemin avant et après), turn }. */
function crossingsOf({ points, stops }) {
  return stops.map((s, i) => {
    const going = nearest(points, s + LOOK).dir;
    const coming = i ? nearest(points, Math.max(0, s - LOOK)).dir : going;
    return { ...nearest(points, s), s, coming, going, turn: turning(coming, going) };
  });
}

/** Un poteau de croisement : le losange vers le cavalier qui arrive, la planche vers la suite. */
function signpost(crossing, { isLast, cell }, { put, batch, timber, ground, isFree, posts, art }) {
  const { coming, going, s } = crossing;
  const spots = POST.aside.map((m) => beside({ ...crossing, dir: coming }, m, ground));
  const isAlone = (p) => posts.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > POST.apart);
  const foot = spots.find((p) => isAlone(p) && isFree(p.x, p.z, POST.room)) ?? spots[0];
  posts.push(foot);
  const tall = POST.height + POST.sunk;
  batch.add(new THREE.CylinderGeometry(POST.radius * 0.92, POST.radius, tall, 9), timber, [foot.x, foot.y + tall / 2 - POST.sunk, foot.z]);
  batch.add(new THREE.ConeGeometry(POST.radius * 1.05, 0.07, 9), timber, [foot.x, foot.y + POST.height + 0.03, foot.z]);
  const facing = coming + Math.PI;
  const front = (x, y) => cell(0.5 + x / DIAMOND.half / 2, 0.5 + y / DIAMOND.half / 2);
  put(plate(rhomb(DIAMOND.half), DIAMOND.thick, { ...art, front }), before(foot, foot.y + DIAMOND.up, facing, POST.radius + DIAMOND.thick), facing, [s, 1]);
  if (isLast) return;
  const board = (x, y) => art.board(x / BOARD.long, 1 - BOARD_BAND / 2 + (y / BOARD.tall) * BOARD_BAND);
  put(plate(POINTED, BOARD.thick, { ...art, front: board, back: board }), { ...foot, y: foot.y + BOARD.up }, going - Math.PI / 2, [s, 1]);
}

/** Un petit piquet, à droite puis à gauche du chemin. */
function stake(p, side, { put, batch, timber, ground, art }) {
  const foot = beside(p, STAKE.aside * side, ground);
  batch.add(new THREE.BoxGeometry(STAKE.thick, STAKE.height + STAKE.sunk, STAKE.thick), timber, [foot.x, foot.y + (STAKE.height - STAKE.sunk) / 2, foot.z], [0, p.dir, 0]);
  const facing = p.dir + Math.PI;
  put(plate(rhomb(STAKE.half), DIAMOND.thick, { ...art, front: () => art.board(...PLAIN) }), before(foot, foot.y + STAKE.up, facing, (STAKE.thick + DIAMOND.thick) / 2), facing, [p.s, 0]);
}

/**
 * Le balisage du chemin line (routeLine.js) : signs [{ label } ou { picture }], un par étape. batch, timber : le lot du
 * décor et son bois ; ground(x, z) ; isFree(x, z, marge) : on peut y planter un poteau. Rend { mesh, setAhead(s, sBut) :
 * la suite à montrer }.
 */
export function waymarks(line, signs, { batch, timber, ground, isFree }) {
  const crossings = crossingsOf(line);
  const { texture, cellOf } = signAtlas(crossings.map(({ turn }, i) => ({ turn, ...signs[i] })));
  const [back, edge] = [cellOf('back'), cellOf('edge')].map((cell) => () => cell(0.5, 0.5));
  const plates = [];
  const put = (geometry, { x, y, z }, facing, mark) => {
    geometry.rotateY(facing).translate(x, y, z);
    const marks = Array.from({ length: geometry.attributes.position.count }, () => mark).flat();
    geometry.setAttribute('aMark', new THREE.Float32BufferAttribute(marks, 2));
    plates.push(geometry);
  };
  const tools = { put, batch, timber, ground, isFree, posts: [], art: { back, edge, board: cellOf('board') } };
  crossings.forEach((c, i) => signpost(c, { isLast: i === crossings.length - 1, cell: cellOf(i) }, tools));
  stakesOf(line.points, line.stops, isFree).forEach((p, i) => stake(p, i % 2 ? -1 : 1, tools));
  const { material, ahead } = signMaterial(texture);
  const mesh = new THREE.Mesh(mergeGeometries(plates), material);
  plates.forEach((g) => g.dispose());
  Object.assign(mesh, { castShadow: true, receiveShadow: true });
  return { mesh, setAhead: (from, to) => ahead.set(from, to) };
}

/** Où planter les petits piquets : tous les douze mètres, loin des poteaux, de l'eau et des arbres. */
function stakesOf(points, stops, isFree) {
  const list = [];
  let last = NOWHERE;
  for (const p of points) {
    if (p.s - last < STAKE.every || stops.some((s) => Math.abs(s - p.s) < NEAR_POST) || !isFree(p.x, p.z, STAKE.aside)) continue;
    list.push(p);
    last = p.s;
  }
  return list;
}
