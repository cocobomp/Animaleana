// 🍼 Le nid d'une maman dont c'est l'heure, dans la ferme : un creux de paille moelleux aux bords relevés, hérissé de brins
// (le chien et le chat ont leur panier tressé et son coussin). Elle y va au pas, se couche, et attend la joueuse
// (src/game/Babies.js). Le même nid sert au gros plan de la naissance (src/ui/minigames/birth3d.js).

import * as THREE from 'three';
import { fabricTexture } from './care/petTextures.js';
import { strawFloorTexture } from './care/textures.js';
import { walkHeight } from './interiorFloor.js'; // (au plancher, dans un bâtiment)
import { fitShade } from './softShade.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Rayon du nid, hauteur du bord et creux (parts de la longueur de l'animal). La lapine s'y allonge, les pattes derrière. */
const NEST = { room: 0.68, rabbitRoom: 0.98, rim: 0.12, dip: 0.024, strands: 340 };
const STRAW_COLORS = [0xe2b648, 0xd9a83c, 0xf0c95e, 0xc99634, 0xeccb6a];
/** Le devant du panier, plus bas : elle y entre d'un pas, et on voit ses petits. (z, en rayons ; part enlevée) */
const FRONT = { from: 0.62, to: 1.02, dip: 0.55 };
/** Le coussin du panier, du milieu au bord (rayon, hauteur : parts du panier). */
const CUSHION = [[0, 0.42], [0.3, 0.44], [0.62, 0.54], [0.84, 0.7], [0.94, 0.64], [0.96, 0.4]];
const CUSHION_FLAT = 0.34; // (son milieu, presque plat : en parts du panier)
const BASKET = { dog: { wicker: 0xa9753f, wool: ['#cdbd9f', '#c0ae8c'] }, cat: { wicker: 0xb98a58, wool: ['#d6bcb0', '#c9aa9e'] } };
const KNIT = 2.2; // (le tricot du coussin : carrés de motif par mètre)
const STRAW = 1.6;
const THICK = 0.07; // (m : dans la ferme, une bonne couche de paille, au-dessus du sable et de l'herbe)
const ROOMY = { horse: 1.3, rabbit: 1.35 }; // (couchées, la jument et la lapine sont bien plus longues que leur tronc)
const ARRIVED = 0.45; // (m)
const ASTRAY = 2.5; // (m : elle s'est éloignée du nid)
const HURRY = 1.15; // (elle y va d'un bon pas, sans courir)
const PATIENCE = 22; // (s : si un obstacle la bloque, le nid vient à elle)

/** Suite de nombres au hasard, toujours la même (les brins ne bougent pas d'une image à l'autre). */
function rng(seed) {
  let s = seed * 7919 + 13;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Le creux, à plat jusque-là (en rayons) ; au-delà, le bord relevé. */
const HOLLOW = 0.42;
/** Où l'on en est du bord relevé (0 au creux, 1 tout au bout), à d rayons du milieu ; et ce qui reste de l'épaisseur du creux. */
const edgeAt = (d) => Math.min(1, Math.max(0, (d - HOLLOW) / (1 - HOLLOW)));
const bedAt = (d) => 1 - edgeAt(d);

/** Le motif posé à plat, vu de dessus (k : carrés de motif par mètre). */
function layFlat(geo, k) {
  const { position: p, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * k, p.getZ(i) * k);
  return geo;
}

/** Le creux du nid : un disque bombé au bord, bosselé, plus bas au milieu. */
function bowlGeometry(r, rim, dip, seed) {
  const rings = new THREE.RingGeometry(0.001, 1, 40, 9);
  const p = rings.attributes.position;
  const n = rng(seed);
  const bumps = Array.from({ length: 6 }, () => [1 + Math.floor(n() * 5), n() * 6.28, 0.35 + n() * 0.65]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const d = Math.min(1, Math.hypot(x, y));
    const a = Math.atan2(y, x);
    const wave = bumps.reduce((s, [f, ph, k]) => s + Math.sin(a * f + ph) * k, 0) / 6;
    const edge = Math.sin(edgeAt(d) * Math.PI);
    const h = edge * rim * (1 + wave * 0.5) + bedAt(d) * dip + (d < 0.98 ? 0.006 : -0.01);
    const out = 1 + wave * 0.06;
    p.setXYZ(i, x * r * out, h, y * r * out);
  }
  rings.computeVertexNormals();
  return layFlat(rings, STRAW);
}

/** Des brins dorés, couchés dans tous les sens, surtout sur le bord. */
function strands({ r, rim, dip }, { count, seed }, mat) {
  const n = rng(seed + 5);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = n() * Math.PI * 2;
    const d = i % 4 === 0 ? Math.sqrt(n()) * 0.6 : 0.55 + n() * 0.5;
    const edge = Math.sin(edgeAt(d) * Math.PI);
    e.set((n() - 0.5) * 0.5, a + Math.PI / 2 + (n() - 0.5) * 1.6, (n() - 0.5) * 0.6);
    q.setFromEuler(e);
    const len = r * (0.16 + n() * 0.3);
    const w = r * (0.0045 + n() * 0.0035);
    m.compose(V(Math.cos(a) * d * r, edge * rim * 1.02 + bedAt(d) * dip + 0.006, Math.sin(a) * d * r), q, V(len, w, w));
    inst.setMatrixAt(i, m);
    inst.setColorAt(i, c.setHex(STRAW_COLORS[i % STRAW_COLORS.length]));
  }
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

/** L'osier : des brins croisés, clairs et foncés. */
function wickerTexture(color) {
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const c = canvas.getContext('2d');
  const base = new THREE.Color(color);
  const tone = (k) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  c.fillStyle = tone(0.55);
  c.fillRect(0, 0, S, S);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const over = (x + y) % 2 === 0;
      c.fillStyle = tone(over ? 1.12 : 0.9);
      c.fillRect(x * 16 + (over ? 0 : 2), y * 16 + 3, over ? 16 : 12, 10);
      c.fillStyle = tone(1.35);
      c.fillRect(x * 16 + (over ? 0 : 2), y * 16 + 4, over ? 16 : 12, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 2); // (des brins fins, serrés : pas des briques)
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const smooth = (k) => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};
const frontDip = (z) => 1 - FRONT.dip * smooth((z - FRONT.from) / (FRONT.to - FRONT.from));

/** Abaisse le devant d'une pièce du panier. */
function lowerFront(geo, r) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * frontDip(p.getZ(i) / r));
  geo.computeVertexNormals();
  return geo;
}

/** La hauteur du coussin à cette distance du milieu (d, en rayons). */
function cushionAt(d) {
  const i = Math.max(1, CUSHION.findIndex(([x]) => x >= d));
  const [[x0, y0], [x1, y1]] = [CUSHION[i - 1], CUSHION[i]];
  return y0 + (y1 - y0) * smooth((d - x0) / (x1 - x0));
}

/** Le panier (chien, chat) : une corbeille d'osier ovale, son bord roulé et son coussin creusé. */
function basket(species, r, keep) {
  const look = BASKET[species];
  const g = new THREE.Group();
  const h = r * 0.3;
  const wicker = keep(new THREE.MeshStandardMaterial({ map: keep(wickerTexture(look.wicker)), roughness: 0.85, side: THREE.DoubleSide }));
  const wall = [[0.86, 0], [0.96, 0.25], [1.02, 0.62], [1.05, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h));
  g.add(new THREE.Mesh(keep(lowerFront(new THREE.LatheGeometry(wall, 44), r)), wicker));
  const rim = new THREE.TorusGeometry(r * 1.05, r * 0.045, 8, 44).rotateX(Math.PI / 2).translate(0, h, 0);
  g.add(new THREE.Mesh(keep(lowerFront(rim, r)), wicker));
  const pad = CUSHION.map(([x, y]) => new THREE.Vector2(x * r, y * h));
  const knit = keep(new THREE.MeshStandardMaterial({ map: keep(fabricTexture('knit', look.wool, 5)), roughness: 1, side: THREE.DoubleSide }));
  g.add(new THREE.Mesh(keep(layFlat(lowerFront(new THREE.LatheGeometry(pad, 44), r), KNIT)), knit));
  // (la hauteur où elle se couche : le milieu du coussin)
  return { group: g, floor: h * 0.44, heightAt: (x, z) => h * cushionAt(Math.hypot(x, z) / r) * frontDip(z / r) };
}

/**
 * Le nid : { group, r, floor (la hauteur où l'animal se couche), flat (le rayon de son milieu plat), heightAt(x, z) (la
 * hauteur de sa surface), dispose }. len : la longueur de l'animal ; k : la densité des brins ; thick : l'épaisseur de paille, au moins (m).
 */
export function buildNest(species, len, { seed = 3, k = 1, thick = 0 } = {}) {
  const trash = [];
  const keep = (x) => {
    trash.push(x);
    return x;
  };
  const r = Math.max(0.16, len * (species === 'rabbit' ? NEST.rabbitRoom : NEST.room));
  const group = new THREE.Group();
  let floor = 0;
  let heightAt;
  if (BASKET[species]) {
    const b = basket(species, r, keep);
    group.add(b.group);
    floor = b.floor;
    heightAt = b.heightAt;
  } else {
    const rim = Math.max(len * NEST.rim, thick);
    floor = Math.max(len * NEST.dip, thick);
    const tex = keep(strawFloorTexture());
    const bed = new THREE.Mesh(keep(bowlGeometry(r, rim, floor, seed)), keep(new THREE.MeshStandardMaterial({ map: tex, color: 0xffe2a0, roughness: 1, side: THREE.DoubleSide })));
    const inst = strands({ r, rim, dip: floor }, { count: Math.round(NEST.strands * k), seed }, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 })));
    keep(inst.geometry);
    keep({ dispose: () => inst.dispose() });
    group.add(bed, inst);
    heightAt = (x, z) => {
      const d = Math.min(1, Math.hypot(x, z) / r);
      return Math.sin(edgeAt(d) * Math.PI) * rim + bedAt(d) * floor;
    };
  }
  group.traverse((m) => {
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = true;
  });
  const flat = r * (BASKET[species] ? CUSHION_FLAT : HOLLOW);
  return { group, r, floor, flat, heightAt, dispose: () => trash.forEach((x) => x.dispose?.()) };
}

/** L'endroit du nid : son box, sinon un coin tranquille de chez elle, sinon là où elle est. */
function nestSpot(game, e) {
  const p = e.position;
  const stall = e.data.stalled ? game.world.stallOf?.(e.data) : null;
  if (stall) return V(stall.x, 0, stall.z);
  const home = e.home;
  if (!game.isHome || !home || Math.hypot(home.x - p.x, home.z - p.z) > 40) return V(p.x, 0, p.z);
  const spot = V(home.x + (home.hw ?? home.r) * 0.35, 0, home.z - (home.hd ?? home.r) * 0.35);
  game.world.resolveCollisions(spot);
  return game.world.isWater?.(spot.x, spot.z) ? V(p.x, 0, p.z) : spot;
}

/** Pose le nid dans la ferme et y envoie la maman e (AnimalEntity). Renvoie { entity, dispose }. */
export function layNest(game, e) {
  const spot = nestSpot(game, e);
  const len = (e.data.look?.bodyLen ?? 1) * e.scale * (ROOMY[e.data.species] ?? 1);
  const nest = buildNest(e.data.species, len, { seed: (e.data.look?.seed ?? 3) % 97 + 1, k: 0.6, thick: THICK });
  const put = (x, z) => nest.group.position.set(x, walkHeight({}, game.world, { x, z }, 0), z);
  put(spot.x, spot.z);
  game.scene.add(nest.group);
  e.data.housed = false;
  e.nest = { x: spot.x, z: spot.z, floor: nest.floor, flat: nest.flat, there: false, waited: 0, put };
  return {
    entity: e,
    dispose() {
      nest.group.removeFromParent();
      nest.dispose();
      e.nest = null;
      fitShade(e.model);
      if (e.posing === 'down') e.posing = null;
    },
  };
}

/** À chaque image (AnimalEntity.update) : elle y va, puis se couche et n'en bouge plus. */
export function nestStep(e, dt) {
  const n = e.nest;
  const p = e.root.position;
  const d = Math.hypot(n.x - p.x, n.z - p.z);
  e.state = 'idle';
  e.timer = 5;
  e.sleeping = !!n.mum && n.there; // (les petits dorment contre elle ; elle, elle attend, éveillée)
  if (n.there && d > ASTRAY) n.there = false; // (appelée ailleurs : elle y retourne à pied)
  if (!n.there) {
    n.waited += dt;
    if (n.waited > PATIENCE) {
      n.x = p.x;
      n.z = p.z;
      n.put(p.x, p.z);
    }
    if (d > ARRIVED && n.waited <= PATIENCE) {
      e.target.set(n.x, 0, n.z);
      e.targetSpeed = e.sp.walkSpeed * HURRY;
      return;
    }
    n.there = true;
    n.waited = 0;
    if (n.flat) fitShade(e.model, n.flat * 2);
  }
  e.targetSpeed = 0;
  n.up = (n.up ?? 0) + (n.floor - (n.up ?? 0)) * Math.min(1, dt * 2);
  if (n.heading !== undefined) e.heading += Math.atan2(Math.sin(n.heading - e.heading), Math.cos(n.heading - e.heading)) * Math.min(1, dt * 3);
  // (glisser doucement au milieu du nid, puis se coucher : les compagnons par leur pose, le bétail comme après la sieste)
  p.x += (n.x - p.x) * Math.min(1, dt * 2);
  p.z += (n.z - p.z) * Math.min(1, dt * 2);
  if (e.sleeping) return;
  if (['dog', 'cat', 'rabbit'].includes(e.data.species)) e.posing = 'down';
  else if (e.data.species !== 'horse' && e.model?.anim) e.model.anim.sleptAt = e.time;
}
