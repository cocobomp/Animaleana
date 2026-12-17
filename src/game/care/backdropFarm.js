// Quelques bâtiments de ferme au loin, derrière le pré des scènes de soin (backdrop.js) : une grange en planches au
// toit d'ardoise, un silo, des balles rondes de paille dans le champ. Des formes simples (peu de sommets, une matière
// par pièce) habillées des photos des bâtiments de la ferme (textureAssets.js, déjà chargées) ; la neige tient sur
// leurs toits quand elle tient à la ferme (snowCap.js).

import * as THREE from 'three';
import { BUILDING_TEX, sharedTexture } from '../textureAssets.js';
import { snowCap } from '../models/snowCap.js';

// La grange (m) : largeur, profondeur, hauteur des murs, du faîte au-dessus des murs, débord du toit.
const BARN = { w: 9, d: 6, wall: 3.6, ridge: 2.6, eave: 0.45 };
// Le silo : rayon, hauteur ; les balles rondes : rayon, largeur.
const SILO = { r: 1.4, h: 7.5 };
const BALE = { r: 0.62, w: 1.2 };
// Couleurs voulues (sRGB) des planches, des ardoises, du silo, de la paille.
const COLORS = { planks: 0x8a5a3c, slate: 0x5d6168, silo: 0xb9bcb8, siloTop: 0x7d858c, straw: 0xc9ad66, strawEnd: 0xb0924e, door: 0x4a3424 };
// Une dalle de photo couvre TILE m (les coordonnées de texture des boîtes sont mises à l'échelle : la photo est
// partagée, sa répétition ne change pas).
const TILE = 2.5;

/** Matière d'une photo de bâtiment teinte en color (la photo divisée par sa couleur moyenne), ou la couleur seule. */
function photoMaterial(keep, kind, color) {
  const d = BUILDING_TEX[kind];
  const map = d ? sharedTexture(d.color) : null;
  const c = new THREE.Color(color);
  if (map) c.setRGB(c.r / d.mean[0], c.g / d.mean[1], c.b / d.mean[2]);
  return keep(new THREE.MeshStandardMaterial({ map, color: c, roughness: 0.95 }));
}

/** Coordonnées de texture d'une géométrie à l'échelle du monde (une dalle par TILE m), sur ses plus grands côtés. */
function worldUv(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const az = Math.abs(n.getZ(i));
    const u = ax > az ? p.getZ(i) : p.getX(i);
    const v = Math.abs(n.getY(i)) > 0.9 ? p.getZ(i) : p.getY(i);
    uv.setXY(i, u / TILE, v / TILE);
  }
  return geo;
}

/** La grange : murs de planches, porte sombre, toit à deux pans en ardoise (la neige s'y pose). */
function barn(keep) {
  const g = new THREE.Group();
  const wood = photoMaterial(keep, 'planks', COLORS.planks);
  const slate = snowCap(photoMaterial(keep, 'slate', COLORS.slate), { threshold: 0.3 });
  const walls = new THREE.Mesh(keep(worldUv(new THREE.BoxGeometry(BARN.w, BARN.wall, BARN.d))), wood);
  walls.position.y = BARN.wall / 2;
  g.add(walls);
  // (le pignon : un prisme sous le toit)
  const gable = new THREE.Shape();
  gable.moveTo(-BARN.w / 2, 0);
  gable.lineTo(BARN.w / 2, 0);
  gable.lineTo(0, BARN.ridge);
  gable.closePath();
  const gableGeo = keep(new THREE.ExtrudeGeometry(gable, { depth: BARN.d, bevelEnabled: false }));
  gableGeo.translate(0, BARN.wall, -BARN.d / 2);
  worldUv(gableGeo);
  g.add(new THREE.Mesh(gableGeo, wood));
  const slope = Math.atan2(BARN.ridge, BARN.w / 2);
  const panW = Math.hypot(BARN.w / 2, BARN.ridge) + BARN.eave;
  const panGeo = keep(worldUv(new THREE.BoxGeometry(panW, 0.16, BARN.d + BARN.eave * 2)));
  for (const side of [-1, 1]) {
    const pan = new THREE.Mesh(panGeo, slate);
    pan.position.set((side * panW) / 2 * Math.cos(slope) - side * 0.1, BARN.wall + BARN.ridge / 2 + 0.12, 0);
    pan.rotation.z = -side * slope;
    g.add(pan);
  }
  const door = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.4, 2.8)), keep(new THREE.MeshStandardMaterial({ color: COLORS.door, roughness: 1 })));
  door.position.set(0, 1.4, BARN.d / 2 + 0.02);
  g.add(door);
  return g;
}

/** Le silo : un cylindre clair et son chapeau de métal. */
function silo(keep) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(SILO.r, SILO.r, SILO.h, 16, 1, true)), photoMaterial(keep, 'plaster', COLORS.silo));
  body.position.y = SILO.h / 2;
  g.add(body);
  const top = new THREE.Mesh(keep(new THREE.ConeGeometry(SILO.r * 1.08, SILO.r * 0.8, 16)), snowCap(keep(new THREE.MeshStandardMaterial({ color: COLORS.siloTop, roughness: 0.6, metalness: 0.3 })), { threshold: 0.2 }));
  top.position.y = SILO.h + SILO.r * 0.4;
  g.add(top);
  return g;
}

/**
 * Les bâtiments au loin et les balles de paille du champ. at : { barn, silo, bales } — des places { x, y, z, r }
 * (r : le lacet). Renvoie le groupe.
 */
export function farmBits(keep, at) {
  const g = new THREE.Group();
  if (at.barn) {
    const b = barn(keep);
    b.position.set(at.barn.x, at.barn.y, at.barn.z);
    b.rotation.y = at.barn.r ?? 0;
    g.add(b);
  }
  if (at.silo) {
    const s = silo(keep);
    s.position.set(at.silo.x, at.silo.y, at.silo.z);
    g.add(s);
  }
  const bales = at.bales ?? [];
  if (bales.length) {
    const geo = keep(new THREE.CylinderGeometry(BALE.r, BALE.r, BALE.w, 14));
    geo.rotateZ(Math.PI / 2);
    const side = keep(new THREE.MeshStandardMaterial({ color: COLORS.straw, roughness: 1 }));
    const end = keep(new THREE.MeshStandardMaterial({ color: COLORS.strawEnd, roughness: 1 }));
    // (une instance par balle : le côté roulé et les deux faces, deux matières — trois groupes du cylindre)
    const im = new THREE.InstancedMesh(geo, [snowCap(side, { threshold: 0.5 }), end, end], bales.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    bales.forEach((b, i) => {
      q.setFromAxisAngle(up, b.r ?? 0);
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x, b.y + BALE.r * 0.92, b.z), q, new THREE.Vector3(1, 1, 1)));
    });
    g.add(im);
  }
  return g;
}
