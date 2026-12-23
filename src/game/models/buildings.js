// Bâtiments et décor : maison, écurie, refuge, clinique, gîte, clôtures…
// Chaque bâtiment regarde vers +Z (la porte est devant).
// Les matériaux (enduit, planches, tuiles, ardoises, pierres) sont des textures dessinées par le code,
// avec un relief léger (cartes de normales) en qualité « high ».
// Toutes les pièces fixes d'un bâtiment sont fusionnées par matériau (MeshBatch) :
// une dizaine d'appels de rendu par bâtiment au lieu d'une centaine.

import * as THREE from 'three';
import { signTexture, plasterTexture, planksTexture, roofTexture, stoneTexture, buildingNormal, waterNormalTexture } from '../textures.js';
import { gfx } from '../gfx.js';
import { beam, hay, painted, PAINT, plain, rod, roofing, roundBale, wood as woodOf, WOOD, zinc } from './propKit.js';
import { MeshBatch } from './shapes.js';
import { arenaSandMaterial } from './arenaSand.js';
import { facadeMaterial } from './facade.js';
import { roofSnowEdges, snowEdgeMaterial, snowLedge } from './snowEdges.js';
import { windowGlass } from './windowGlass.js';

const mat = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

/** Copie d'une texture partagée avec sa propre répétition (l'image n'est pas dupliquée). */
function tiled(tex, rx = 1, ry = 1, rot = 0) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  if (rot) {
    t.center.set(0.5, 0.5);
    t.rotation = rot;
  }
  t.userData = {};
  return t;
}

/** Couleur + relief d'une surface de bâtiment (le relief n'existe qu'en qualité « high »). */
function surface(kind, colorTex, rx = 1, ry = 1, rot = 0, scale = 0.7) {
  const out = { map: tiled(colorTex, rx, ry, rot) };
  const n = buildingNormal(kind);
  if (n) {
    out.normalMap = tiled(n, rx, ry, rot);
    out.normalScale = new THREE.Vector2(scale, scale);
  }
  return out;
}

function add(parent, geo, material, pos, rot) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Boîte dont les UV suivent les mètres (une tuile de texture = `tile` mètres). */
function box(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile);
    }
  }
  return g;
}

/** Géométrie d'un toit à deux pans (faîte le long de x), épaisseur 0,18 m. */
function gableRoofGeo(w, d, h, overhang = 0.5) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2 - overhang, -0.18);
  shape.lineTo(d / 2 + overhang, -0.18);
  shape.lineTo(d / 2 + overhang, 0);
  shape.lineTo(0, h);
  shape.lineTo(-d / 2 - overhang, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w + overhang * 2, bevelEnabled: false });
  geo.translate(0, 0, -(w + overhang * 2) / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** Triangle de pignon (UV en mètres / tile). */
function gableGeo(d, h, tile) {
  const gable = new THREE.Shape();
  gable.moveTo(-d / 2, 0);
  gable.lineTo(d / 2, 0);
  gable.lineTo(0, h);
  gable.closePath();
  const g = new THREE.ShapeGeometry(gable);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}

/** Cylindre entre deux points (gouttières, descentes). */
function tube(b, material, a, c, r, seg = 8) {
  const A = new THREE.Vector3(...a);
  const C = new THREE.Vector3(...c);
  const len = A.distanceTo(C);
  const mid = A.clone().add(C).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), C.clone().sub(A).normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  b.add(new THREE.CylinderGeometry(r, r, len, seg), material, mid.toArray(), [e.x, e.y, e.z]);
}

/** Fenêtres et lanternes qui s'allument la nuit : le monde garde la liste de leurs matériaux. */
export const windowMaterials = [];

function windowMat() {
  const m = windowGlass();
  windowMaterials.push(m);
  return m;
}

function lampMat() {
  const m = mat(0xfff0c8, 0.3, { emissive: 0xffc66b, emissiveIntensity: 0 });
  windowMaterials.push(m);
  return m;
}

function sign(parent, text, pos, bg, width = 3.2) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width / 4),
    new THREE.MeshStandardMaterial({ map: signTexture(text, bg), roughness: 0.7 }),
  );
  m.position.set(...pos);
  parent.add(m);
  return m;
}

// Toits : la photo de chaque sorte de couverture (les bardeaux prennent les ardoises).
const ROOF_PHOTO = { slate: 'slate', tiles: 'tiles', shingle: 'slate', metal: 'metal', turf: 'plaster' };
const ROOF_SNOW = 0.3;
// Murs : la photo de chaque sorte (timber : planches ou rondins à l'horizontale).
const WALL_PHOTO = { planks: 'siding', timber: 'planks', stone: 'stone' };

/**
 * Matériaux d'un bâtiment (partagés par toutes ses pièces) : photos des façades (facade.js) quand elles sont chargées,
 * textures peintes par le code sinon.
 */
function materials({ wall, roof, wallTex, roofTex, doorColor, shutters, trimColor }) {
  const planks = wallTex === 'planks';
  const wallSurf = planks ? surface('planks', planksTexture(), 1, 1, 0, 0.8) : surface('plaster', plasterTexture(), 1, 1, 0, 0.55);
  const photo = (kind, color, opts) => facadeMaterial(kind, color, opts);
  const M = {
    wall: photo(WALL_PHOTO[wallTex] ?? 'plaster', wall, { rotate: planks }) ?? mat(wall, 0.9, wallSurf),
    stone: photo('stone', 0xb3aa9b) ?? mat(0xd8d2c8, 0.95, surface('stone', stoneTexture(), 1, 1, 0, 0.9)),
    trim: mat(trimColor, 0.7),
    roof: photo(ROOF_PHOTO[roofTex] ?? 'slate', roof, { relief: 1.1, roughness: roofTex === 'turf' ? 1 : 0.75 })
      ?? mat(roof, 0.8, surface('roof-slate', roofTexture(roofTex === 'tiles' ? 'tiles' : 'slate'), 0.5, 0.5, Math.PI / 2, 0.8)),
    ridge: mat(new THREE.Color(roof).multiplyScalar(0.8).getHex(), 0.7),
    zinc: mat(0x8e969c, 0.45, { metalness: 0.55 }),
    door: photo('planks', doorColor, { rotate: true, roughness: 0.6 }) ?? mat(doorColor, 0.6, surface('planks', planksTexture(), 0.5, 0.5, 0, 0.6)),
    brass: mat(0xd2ab4e, 0.3, { metalness: 0.85 }),
    iron: mat(0x2c2c30, 0.6, { metalness: 0.4 }),
    glass: windowMat(),
    lamp: lampMat(),
    dark: mat(0x1c1612, 0.95),
    snow: snowEdgeMaterial(),
  };
  M.roof.userData.snow = ROOF_SNOW; // (la neige tient sur tous les toits, tôle et tourbe comprises)
  if (shutters) M.shutter = photo('planks', shutters, { rotate: true, roughness: 0.7 }) ?? mat(shutters, 0.75, surface('planks', planksTexture(), 0.3, 0.5, 0, 0.5));
  return M;
}

/** Fenêtre : encadrement, vitre, croisillons, linteau, appui et volets éventuels. rotY oriente la façade. */
function windowAt(b, M, x, y, z, rotY, { w = 0.92, h = 1.02 } = {}) {
  b.local([x, y, z], rotY, () => {
    const fw = w + 0.18;
    const fh = h + 0.18;
    b.add(new THREE.BoxGeometry(fw, fh, 0.1), M.trim, [0, 0, 0]);
    b.add(new THREE.BoxGeometry(w, h, 0.08), M.glass, [0, 0, 0.02]);
    b.add(new THREE.BoxGeometry(0.05, h, 0.12), M.trim, [0, 0, 0.03]);
    b.add(new THREE.BoxGeometry(w, 0.05, 0.12), M.trim, [0, h * 0.1, 0.03]);
    // Appui saillant et linteau.
    b.add(new THREE.BoxGeometry(fw + 0.16, 0.08, 0.22), M.trim, [0, -fh / 2 - 0.02, 0.07]);
    b.add(new THREE.BoxGeometry(fw + 0.1, 0.1, 0.14), M.trim, [0, fh / 2 + 0.03, 0.03]);
    if (M.shutter) {
      for (const s of [-1, 1]) {
        const sw = w * 0.6;
        b.add(new THREE.BoxGeometry(sw, fh, 0.05), M.shutter, [s * (fw / 2 + sw / 2 + 0.02), 0, 0.04]);
        // Barres et écharpe (Z) des volets.
        for (const k of [-0.36, 0.36]) b.add(new THREE.BoxGeometry(sw - 0.06, 0.05, 0.02), M.shutter, [s * (fw / 2 + sw / 2 + 0.02), k * fh, 0.075]);
        b.add(new THREE.BoxGeometry(0.05, fh * 0.68, 0.02), M.shutter, [s * (fw / 2 + sw / 2 + 0.02), 0, 0.075], [0, 0, s * 0.62]);
      }
    }
  });
}

/** Porte à panneaux avec encadrement, poignée, seuil en pierre et lanterne. */
function door(b, M, w, z) {
  b.add(new THREE.BoxGeometry(w + 0.24, 2.3, 0.1), M.trim, [0, 1.13, z]);
  b.add(new THREE.BoxGeometry(w, 2.1, 0.1), M.door, [0, 1.05, z + 0.03]);
  for (const y of [0.55, 1.5]) {
    for (const x of [-w / 4, w / 4]) b.add(new THREE.BoxGeometry(w * 0.36, 0.7, 0.04), M.door, [x, y, z + 0.09]);
  }
  b.add(new THREE.SphereGeometry(0.045, 10, 8), M.brass, [w * 0.38, 1.05, z + 0.13]);
  b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), M.brass, [w * 0.38, 1.05, z + 0.1], [Math.PI / 2, 0, 0]);
  // Seuil en pierre et linteau.
  b.add(new THREE.BoxGeometry(w + 0.5, 0.12, 0.5), M.stone, [0, 0.06, z + 0.2]);
  b.add(new THREE.BoxGeometry(w + 0.4, 0.14, 0.16), M.trim, [0, 2.34, z + 0.03]);
  // Lanterne à côté de la porte (elle s'allume la nuit).
  const lx = w / 2 + 0.42;
  b.add(new THREE.BoxGeometry(0.05, 0.05, 0.22), M.iron, [lx, 2.2, z + 0.1]);
  b.add(new THREE.BoxGeometry(0.16, 0.22, 0.16), M.lamp, [lx, 2.05, z + 0.2]);
  b.add(new THREE.BoxGeometry(0.2, 0.04, 0.2), M.iron, [lx, 2.18, z + 0.2]);
  b.add(new THREE.BoxGeometry(0.2, 0.03, 0.2), M.iron, [lx, 1.93, z + 0.2]);
}

/**
 * Bâtiment générique : murs, soubassement, chaînages d'angle, toit à deux pans avec rives,
 * gouttières et descentes, pignons, porte, fenêtres, cheminée éventuelle.
 * Renvoie le chantier { g, b, M, w, d, h, roofH, ov } : les pièces en plus s'ajoutent à b avant finish().
 */
function building({
  w, d, h, wall, roof, roofH = 2.2, doorColor = 0x6a4126, windows = 2, doorW = 1.2, wallTex = 'plaster', roofTex = 'slate',
  shutters = null, chimney = null, overhang = 0.5, trimColor = 0xf1ebe0,
}) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const M = materials({ wall, roof, wallTex, roofTex, doorColor, shutters, trimColor });
  const tile = wallTex === 'planks' ? 1.6 : 3;
  const ov = overhang;

  b.add(box(w, h, d, tile), M.wall, [0, h / 2, 0]);
  // Soubassement en pierre.
  b.add(box(w + 0.16, 0.55, d + 0.16, 1.6), M.stone, [0, 0.27, 0]);
  // Chaînages d'angle.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(new THREE.BoxGeometry(0.24, h - 0.5, 0.24), M.trim, [sx * (w / 2 + 0.01), h / 2 + 0.25, sz * (d / 2 + 0.01)]);
  // Toit, faîtage, planches de rive, gouttières.
  M.roof.userData.rise = roofH;
  b.add(gableRoofGeo(w, d, roofH, ov), M.roof, [0, h, 0]);
  b.add(roofSnowEdges({ half: w / 2 + ov, reach: d / 2 + ov, low: h + 0.02, high: h + roofH + 0.08 }), M.snow);
  b.add(new THREE.BoxGeometry(w + ov * 2 + 0.1, 0.16, 0.34), M.ridge, [0, h + roofH + 0.02, 0]);
  for (const sz of [-1, 1]) {
    b.add(new THREE.BoxGeometry(w + ov * 2 + 0.06, 0.2, 0.06), M.trim, [0, h - 0.04, sz * (d / 2 + ov)]);
    tube(b, M.zinc, [-(w / 2 + ov), h - 0.14, sz * (d / 2 + ov + 0.05)], [w / 2 + ov, h - 0.14, sz * (d / 2 + ov + 0.05)], 0.065, 8);
  }
  // Descentes de gouttière aux deux coins arrière-droit et avant-gauche : un coude sous le débord
  // (de la gouttière vers le mur), puis un tuyau vertical collé au chaînage d'angle.
  for (const [sx, sz] of [[1, 1], [-1, -1]]) {
    const px = sx * (w / 2 + 0.19);
    const pz = sz * (d / 2 + 0.19);
    tube(b, M.zinc, [px, h - 0.16, sz * (d / 2 + ov + 0.05)], [px, h - 0.32, pz], 0.04);
    tube(b, M.zinc, [px, h - 0.32, pz], [px, 0.12, pz], 0.04);
  }
  // Pignons (triangles de mur sous le toit) et planches de rive.
  const slope = Math.atan2(roofH, d / 2 + ov);
  const slopeLen = Math.hypot(roofH, d / 2 + ov);
  const gg = gableGeo(d, roofH * (d / 2) / (d / 2 + ov), tile);
  for (const s of [-1, 1]) {
    b.add(s > 0 ? gg : gg.clone(), M.wall, [s * w / 2, h, 0], [0, s * Math.PI / 2, 0]);
    for (const sz of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.06, 0.2, slopeLen + 0.1), M.trim, [s * (w / 2 + ov + 0.02), h + roofH / 2 - 0.08, sz * (d / 2 + ov) / 2], [sz * slope, 0, 0]);
    }
  }
  door(b, M, doorW, d / 2 + 0.02);
  for (let i = 0; i < windows; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (w * 0.3 + Math.floor(i / 2) * 0.6);
    windowAt(b, M, x, h * 0.55, d / 2 + 0.03, 0);
    windowAt(b, M, w / 2 + 0.03, h * 0.55, (i % 2 === 0 ? -1 : 1) * d / 4, Math.PI / 2);
  }
  if (chimney) {
    const [cx, cz] = chimney;
    const top = h + roofH + 0.6;
    const base = h + roofH * Math.max(0, 1 - Math.abs(cz) / (d / 2 + ov)) - 0.6;
    b.add(box(0.8, top - base, 0.8, 1.2), M.stone, [cx, (top + base) / 2, cz]);
    b.add(new THREE.BoxGeometry(0.96, 0.12, 0.96), M.iron, [cx, top + 0.06, cz]);
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), M.iron, [cx, top + 0.25, cz]);
  }
  return { g, b, M, w, d, h, roofH, ov };
}

function finish(site, size) {
  site.b.build(site.g);
  return { group: site.g, size };
}

export function house(label) {
  const s = building({ w: 10, d: 7, h: 4, wall: 0xf1e6d2, roof: 0x55606a, windows: 2, roofTex: 'slate', shutters: 0x5b7f8f, chimney: [2.5, -1] });
  // Petit perron.
  s.b.add(box(2.4, 0.25, 1.2, 1.2), s.M.stone, [0, 0.12, 4.1]);
  sign(s.g, label, [0, 3.3, 3.56], '#5b4636', 2.4);
  return finish(s, [10, 7]);
}

export function stable(label) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const w = 16;
  const d = 7;
  const h = 3.4;
  const M = materials({ wall: 0x9a6640, roof: 0x6b5446, wallTex: 'planks', roofTex: 'shingle', doorColor: 0x5e3b22, shutters: null, trimColor: 0xe8dfcf });
  b.add(box(w, h, d, 1.6), M.wall, [0, h / 2, 0]);
  b.add(box(w + 0.16, 0.4, d + 0.16, 1.6), M.stone, [0, 0.2, 0]);
  b.add(gableRoofGeo(w, d, 1.8, 1.2), M.roof, [0, h, 0]);
  b.add(new THREE.BoxGeometry(w + 2.5, 0.16, 0.34), M.ridge, [0, h + 1.82, 0]);
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 2 + i * 4;
    // Portes de box en deux parties, avec croix de Saint-André.
    b.add(new THREE.BoxGeometry(1.7, 1.4, 0.1), M.door, [x, 0.7, d / 2 + 0.05]);
    b.add(new THREE.BoxGeometry(1.8, 0.09, 0.14), M.trim, [x, 1.42, d / 2 + 0.06]);
    b.add(new THREE.BoxGeometry(1.8, 0.09, 0.14), M.trim, [x, 0.04, d / 2 + 0.06]);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.09, 1.4, 0.14), M.trim, [x + s * 0.86, 0.7, d / 2 + 0.06]);
      b.add(new THREE.BoxGeometry(0.08, 1.75, 0.13), M.trim, [x, 0.72, d / 2 + 0.07], [0, 0, s * 0.68]);
    }
    // Ouverture sombre au-dessus de la demi-porte.
    b.add(new THREE.BoxGeometry(1.6, 0.9, 0.06), M.dark, [x, 1.95, d / 2 + 0.02]);
    b.add(new THREE.BoxGeometry(1.8, 0.09, 0.14), M.trim, [x, 2.45, d / 2 + 0.06]);
  }
  b.build(g);
  sign(g, label, [0, 3.0, d / 2 + 0.08], '#3f2a1c', 3);
  return { group: g, size: [w, d] };
}

export function refuge(label, local = false) {
  const s = building({
    w: 9, d: 7, h: 3.6, wall: local ? 0xe2cda6 : 0xc8dcc8, roof: local ? 0x9a4a32 : 0x4b6e5c, windows: 2,
    doorColor: 0x2f5a46, roofTex: local ? 'tiles' : 'slate', shutters: local ? 0x7a3b2a : null, chimney: local ? [-2.8, -1.2] : null,
  });
  sign(s.g, label, [0, 3.05, 3.6], local ? '#7a3b2a' : '#2f5a46', 3);
  return finish(s, [9, 7]);
}

export function vetClinic(label) {
  const s = building({ w: 9, d: 7, h: 3.6, wall: 0xf6f6f3, roof: 0x5b6d7a, windows: 2, doorColor: 0x2e7d5b });
  const green = mat(0x2fae62, 0.5, { emissive: 0x2fae62, emissiveIntensity: 0.3 });
  s.b.add(new THREE.BoxGeometry(0.32, 1.0, 0.12), green, [3.75, 3.0, 3.6]);
  s.b.add(new THREE.BoxGeometry(1.0, 0.32, 0.12), green, [3.75, 3.0, 3.6]);
  sign(s.g, label, [0, 3.05, 3.6], '#2e7d5b', 2.6);
  return finish(s, [9, 7]);
}

/** Le gîte selon le pays : matière et couleur des murs, toit, volets ; awning : auvent sur toute la façade. */
const LODGES = {
  bretagne: { wallTex: 'stone', wall: 0xa7a196, roof: 0x46596e, shutters: 0x44688a },
  alpes: { wallTex: 'timber', wall: 0x6e4c34, roof: 0x5e5a54, roofH: 2.3, overhang: 1.15, shutters: 0x3c5a4b, trimColor: 0x8a6a4a },
  islande: { wallTex: 'timber', wall: 0x35322f, roof: 0x6b6b45, roofTex: 'turf', roofH: 3.4, chimney: null },
  canada: { wallTex: 'timber', wall: 0x8d6a45, roof: 0x4a5c52, roofTex: 'metal', overhang: 0.9, logs: true, trimColor: 0x6a4c33 },
  japon: { wall: 0xeee6d2, roof: 0x3c4248, roofH: 1.6, overhang: 0.9, chimney: null, trimColor: 0x5a4433, awning: 0x3c4248 },
  angleterre: { wallTex: 'stone', wall: 0xc9b084, roof: 0x6a6658, roofH: 3.4, doorColor: 0x2f5a46, trimColor: 0xe6dcc6 },
  andalousie: { wall: 0xf3eee2, roof: 0xa5603f, roofTex: 'tiles', roofH: 1.5, shutters: 0x35618a, trimColor: 0xc49a55, doorColor: 0x4a3322, chimney: null },
  kentucky: { wallTex: 'timber', wall: 0xe4e0d5, roof: 0x3f4a46, shutters: 0x2a3f37, awning: 0x3f4a46 },
  pampa: { wall: 0xd9b195, roof: 0xa5603f, roofTex: 'tiles', roofH: 1.5, shutters: 0x4d6a55, chimney: null, awning: 0xa5603f },
  australie: { wallTex: 'timber', wall: 0xb5a488, roof: 0x96604c, roofTex: 'metal', roofH: 2.1, awning: 0x96604c, trimColor: 0xe6dfcf },
};
const LODGE = { wallTex: 'planks', wall: 0xa8784e, roof: 0x5e4030, roofTex: 'shingle', roofH: 3, shutters: 0x6b2e22, chimney: [-2.6, -1.4], overhang: 0.5 };

/** Auvent de façade : un pan de toit sur des consoles (rien au sol : on passe dessous). */
function awning({ b, M, w, d, h }, depth = 1.35) {
  const [y, slope] = [h - 0.62, 0.3];
  b.add(beam(w + 0.5, 0.06, depth), M.roof, [0, y, d / 2 + depth * 0.48], [slope, 0, 0]);
  b.add(beam(w + 0.5, 0.12, 0.05), M.trim, [0, y - Math.sin(slope) * depth * 0.5, d / 2 + depth * 0.96]);
  for (let i = 0; i <= 4; i++) {
    const x = -w / 2 + 0.2 + (i * (w - 0.4)) / 4;
    if (i !== 2) rod(b, M.trim, [x, y - 0.95, d / 2 + 0.03], [x, y - 0.2, d / 2 + depth * 0.8], 0.045, 6);
    b.add(beam(0.07, 0.1, depth), M.trim, [x, y - 0.07, d / 2 + depth * 0.48], [slope, 0, 0]);
  }
}

/** Murs de rondins : des troncs couchés sur la façade et les côtés, qui se croisent aux angles. */
function logWalls({ b, M, w, d, h }) {
  const r = 0.15;
  for (let y = 0.7; y < h - 0.1; y += r * 1.9) {
    for (const s of [-1, 1]) {
      rod(b, M.wall, [-w / 2 - 0.35, y, s * d / 2 - s * 0.05], [w / 2 + 0.35, y, s * d / 2 - s * 0.05], r, 8);
      rod(b, M.wall, [s * w / 2 - s * 0.05, y + r, -d / 2 - 0.35], [s * w / 2 - s * 0.05, y + r, d / 2 + 0.35], r, 8);
    }
  }
}

/** Le gîte d'un lieu de voyage (place : son identifiant), à la mode du pays. */
export function lodge(label, place) {
  const look = { ...LODGE, ...(LODGES[place] ? { wallTex: 'plaster', roofTex: 'slate', shutters: null } : null), ...LODGES[place] };
  const s = building({ w: 9, d: 7, h: 3.2, windows: 2, ...look });
  if (look.logs) logWalls(s);
  if (look.awning) awning(s);
  sign(s.g, label, look.awning ? [0, 2.2, 4.86] : [0, 2.8, look.logs ? 3.72 : 3.6], '#4a3a2c', look.awning ? 1.3 : 2);
  return finish(s, [9, 7]);
}

/** Dépendance d'un lieu (grange, chalet d'alpage, maison de tourbe) : un bâtiment simple de taille [w, d, h]. */
export function outbuilding([w, d, h], look) {
  const s = building({ w, d, h, windows: 0, wallTex: 'timber', overhang: 0.7, ...look });
  if (look.logs) logWalls(s);
  return s;
}

/** Panneau des petits boulots : deux poteaux, un cadre de planches sous son toit, des annonces punaisées, l'enseigne. */
export function jobBoard(label) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const frame = woodOf(WOOD.dark, { rotate: true });
  const board = woodOf(WOOD.light, { scale: 0.7 });
  for (const s of [-1, 1]) {
    b.add(beam(0.13, 2.5, 0.13), frame, [s * 0.98, 1.25, 0]);
    rod(b, frame, [s * 0.98, 1.95, 0.02], [s * 0.72, 2.3, 0.02], 0.03, 6);
  }
  b.add(beam(1.84, 1.06, 0.05), board, [0, 1.32, 0]);
  for (const y of [0.78, 1.87]) b.add(beam(1.9, 0.09, 0.1), frame, [0, y, 0.01]);
  for (const s of [-1, 1]) b.add(beam(2.5, 0.035, 0.36), roofing(0x565b5e), [0, 2.57, s * 0.14], [s * 0.5, 0, 0]);
  b.add(beam(2.5, 0.05, 0.07), frame, [0, 2.655, 0]);
  // annonces : papiers jaunis, un peu de travers, deux lignes d'encre et une punaise
  const papers = [plain(0xe9e1cd, 0.95), plain(0xd9cba8, 0.95)];
  const ink = plain(0x5a554b, 1);
  const pin = plain(0x8a3a30, 0.4);
  [[-0.62, 1.5, 0.34, 0.44], [-0.16, 1.36, 0.36, 0.28], [0.27, 1.5, 0.3, 0.4], [0.66, 1.32, 0.34, 0.44], [-0.2, 1.68, 0.3, 0.2]].forEach(([x, y, w, h], i) => {
    const tilt = ((i * 7) % 5) * 0.03 - 0.06;
    b.local([x, y, 0.032], 0, () => {
      b.add(new THREE.PlaneGeometry(w, h), papers[i % 2], [0, 0, i * 0.001], [0, 0, tilt]);
      for (let k = 0; k < Math.floor(h / 0.08) - 1; k++) b.add(new THREE.PlaneGeometry(w * (k ? 0.72 : 0.5), k ? 0.012 : 0.028), ink, [k ? 0 : -w * 0.1, h * 0.3 - k * 0.07, i * 0.001 + 0.002], [0, 0, tilt]);
      b.add(new THREE.SphereGeometry(0.016, 8, 6), pin, [0, h * 0.42, 0.012]);
    });
  });
  b.add(beam(1.72, 0.4, 0.05), frame, [0, 2.16, 0.05]);
  b.build(g);
  sign(g, label, [0, 2.16, 0.078], '#4a3a2c', 1.64);
  return { group: g, size: [2, 0.5] };
}

/**
 * Où est l'obstacle de saut du paddock : décalé du milieu (de la profondeur w du modèle), pour ne pas être
 * sur le chemin entre l'ouverture et le fond (les chevaux qui sortaient s'y cognaient).
 */
export const jumpOffset = (w) => Math.min(5, w / 4);

/**
 * Clôture rectangulaire avec une ouverture au milieu du côté avant (+z), sable et obstacle de saut (paddock).
 * w × d : taille en mètres (le paddock s'agrandit dans la vue construction).
 * ground(lx, lz) : hauteur du sol par rapport au centre, pour que poteaux, lisses et sable suivent le terrain.
 * L'obstacle de saut est en (jumpOffset(w), 0).
 */
/** Hauteur du sable des carrières au-dessus du terrain (m) : juste de quoi ne pas s'y mêler. */
export const SAND_LIFT = 0.004;
/** Réglages de matière du sable : décalage de profondeur (le terrain dessous ne le traverse pas). */
export const SAND_OFFSET = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };

/**
 * Sable d'une carrière (w × d, centré, à plat sur le terrain ground(x, z) du repère local) : au ras du sol, là où
 * tout le monde marche (world.heightAt) — posé 3 à 5 cm plus haut, il cachait l'ombre de contact des chevaux, et
 * sabots et pieds s'y enfonçaient. Maille fine (1,25 m) : il suit le relief de près.
 */
/** Sable d'une carrière de w × d m (arenaSand.js ; raked : part ratissée), sinon une couleur unie ; décalé en profondeur (SAND_OFFSET). */
export function sandMaterial(color, { w, d, raked }) {
  return arenaSandMaterial(color, { w, d, raked, ...SAND_OFFSET }) ?? mat(color, 1, SAND_OFFSET);
}

export function sandGeometry(w, d, ground = () => 0) {
  const geo = new THREE.PlaneGeometry(w, d, Math.ceil(w / 1.25), Math.ceil(d / 1.25)).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + SAND_LIFT);
  geo.computeVertexNormals();
  return geo;
}

export function paddock(w, d, ground = () => 0) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  // (bois peint en blanc : les petites taches de l'enduit, sans les joints de la photo des planches)
  const wood = facadeMaterial('plaster', 0xe4ded2, { roughness: 0.65, relief: 0.35 }) ?? mat(0xe9dfcf, 0.75, surface('planks', planksTexture(), 0.15, 0.6));
  const gap = 3;
  // Poteaux tous les 2,5 m environ, toujours aux coins et de chaque côté de l'ouverture.
  const path = [[gap / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2], [-gap / 2, d / 2]];
  const posts = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.5));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) posts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  const postGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.35, 8);
  const im = new THREE.InstancedMesh(postGeo, wood, posts.length);
  const m4 = new THREE.Matrix4();
  posts.forEach(([x, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, ground(x, z) + 0.67, z)));
  im.castShadow = true;
  im.receiveShadow = true;
  g.add(im);
  // Lisses d'un poteau à l'autre (penchées si le sol penche), et la neige qui les coiffe l'hiver.
  const snow = snowEdgeMaterial();
  for (const [x, z] of posts) b.add(snowLedge([x, ground(x, z) + 1.33, z], [x, ground(x, z) + 1.41, z], 0.1, x + z), snow);
  for (let i = 0; i < posts.length - 1; i++) {
    const [ax, az] = posts[i];
    const [bx, bz] = posts[i + 1];
    const ya = ground(ax, az);
    const yb = ground(bx, bz);
    const flat = Math.hypot(bx - ax, bz - az);
    const rot = new THREE.Euler(0, -Math.atan2(bz - az, bx - ax), Math.atan2(yb - ya, flat), 'YZX');
    for (const y of [0.55, 1.1]) {
      b.add(new THREE.BoxGeometry(Math.hypot(flat, yb - ya), 0.12, 0.05), wood, [(ax + bx) / 2, (ya + yb) / 2 + y, (az + bz) / 2], rot);
      b.add(snowLedge([ax, ya + y + 0.055, az], [bx, yb + y + 0.055, bz], 0.04, i + y), snow);
    }
  }
  // Sable de carrière, piétiné (il épouse le terrain : voir sandGeometry).
  const sand = new THREE.Mesh(sandGeometry(w - 0.3, d - 0.3, ground), sandMaterial(0xa28d6d, { w: w - 0.3, d: d - 0.3, raked: 0.35 }));
  sand.receiveShadow = true;
  g.add(sand);
  // Obstacle de saut (chandeliers et barres rayées), à côté du chemin de l'ouverture.
  const jx = jumpOffset(w);
  const y0 = ground(jx, 0);
  const red = painted(PAINT.oxblood);
  b.local([jx, y0, 0], 0, () => {
    for (const s of [-1, 1]) {
      for (const dx of [0, 0.4]) {
        b.add(beam(0.1, dx ? 1.05 : 1.3, 0.1), wood, [s * (1.6 + dx), dx ? 0.52 : 0.65, 0]);
        b.add(beam(0.09, 0.08, 0.6), wood, [s * (1.6 + dx), 0.04, 0]);
      }
      for (const y of [0.2, 0.95]) b.add(beam(0.36, 0.07, 0.05), wood, [s * 1.8, y, 0]);
      for (const dx of [0.13, 0.27]) b.add(beam(0.07, 0.72, 0.03), red, [s * (1.6 + dx), 0.58, 0]);
    }
    for (const y of [0.4, 0.75]) {
      // (barre à bandes : des tronçons blancs et rouges bout à bout)
      for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.64, 10), i % 2 ? red : wood, [-1.28 + i * 0.64, y, 0.07], [0, 0, Math.PI / 2]);
      for (const s of [-1, 1]) b.add(beam(0.06, 0.03, 0.12), wood, [s * 1.6, y - 0.06, 0.08]);
    }
  });
  b.build(g);
  return g;
}

export function hayBale() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  b.add(roundBale(0.62, 1.15), hay());
  const twine = plain(0xb39b70, 0.9);
  for (const x of [-0.36, -0.12, 0.12, 0.36]) b.add(new THREE.TorusGeometry(0.622, 0.006, 3, 20), twine, [x, 0.575, 0], [0, Math.PI / 2, 0]);
  b.build(g);
  return g;
}

/** Eau d'un abreuvoir : sombre au fond, des rides qui glissent, le ciel dedans. */
function troughWater() {
  const ripples = tiled(waterNormalTexture(), 0.9, 0.35);
  const m = mat(0x20424a, 0.06, { envMapIntensity: 1.5, normalMap: ripples, normalScale: new THREE.Vector2(0.16, 0.16) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gTime = gfx.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float gTime;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvNormalMapUv += vec2(gTime * 0.02, gTime * 0.013);');
  };
  m.customProgramCacheKey = () => 'trough-water';
  return m;
}

/** Abreuvoir en tôle galvanisée : une cuve creuse (parois, rebord roulé, pieds) et son eau à fleur de bord. */
export function trough() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const metal = zinc();
  const [W, H, D, T] = [1.8, 0.6, 0.7, 0.04];
  b.add(new THREE.BoxGeometry(W, 0.05, D), metal, [0, 0.1, 0]);
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(W, H - 0.08, T), metal, [0, H / 2 + 0.04, s * (D / 2 - T / 2)]);
    b.add(new THREE.BoxGeometry(T, H - 0.08, D), metal, [s * (W / 2 - T / 2), H / 2 + 0.04, 0]);
    tube(b, metal, [-W / 2, H, s * D / 2], [W / 2, H, s * D / 2], 0.028);
    tube(b, metal, [s * W / 2, H, -D / 2], [s * W / 2, H, D / 2], 0.028);
    b.add(new THREE.BoxGeometry(0.1, 0.1, D), metal, [s * 0.7, 0.05, 0]);
  }
  b.build(g);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W - T * 2, D - T * 2).rotateX(-Math.PI / 2), troughWater());
  water.position.y = H - 0.07;
  water.receiveShadow = true;
  g.add(water);
  return g;
}

export function torii() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const red = mat(0xc63c2b, 0.55);
  const black = mat(0x1d1d1d, 0.6);
  b.add(new THREE.CylinderGeometry(0.22, 0.25, 5, 16), red, [-2.2, 2.5, 0]);
  b.add(new THREE.CylinderGeometry(0.22, 0.25, 5, 16), red, [2.2, 2.5, 0]);
  b.add(new THREE.BoxGeometry(6.4, 0.35, 0.5), black, [0, 5.1, 0]);
  b.add(new THREE.BoxGeometry(5.6, 0.3, 0.4), red, [0, 4.3, 0]);
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.3, 0.32, 0.3, 16), black, [s * 2.2, 0.15, 0]);
  b.build(g);
  return g;
}

export function lighthouse() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const dark = mat(0x2b2b2b);
  const red = mat(0xc0392b);
  b.add(new THREE.CylinderGeometry(1.2, 1.8, 12, 24), mat(0xf4f2ee, 0.8, surface('plaster', plasterTexture(), 2, 3)), [0, 6, 0]);
  b.add(new THREE.CylinderGeometry(1.25, 1.25, 1.5, 24), red, [0, 4, 0]);
  b.add(new THREE.CylinderGeometry(1.25, 1.25, 1.5, 24), red, [0, 8.5, 0]);
  b.add(new THREE.CylinderGeometry(1.6, 1.6, 0.15, 24), dark, [0, 12, 0]);
  b.add(new THREE.CylinderGeometry(1, 1, 1.2, 16), mat(0xfff2b0, 0.2, { emissive: 0xffe28a, emissiveIntensity: 0.6 }), [0, 12.6, 0]);
  b.add(new THREE.ConeGeometry(1.4, 1.2, 16), dark, [0, 13.8, 0]);
  b.build(g);
  return g;
}

/** Sellerie : petit bâtiment en bois où l'on range selles, filets et licols. */
export function tackRoom(label) {
  const s = building({ w: 7, d: 5, h: 3, wall: 0x8a5a36, roof: 0x5a4636, roofH: 1.6, windows: 1, doorColor: 0x4a2c18, doorW: 1.4, wallTex: 'planks', roofTex: 'shingle' });
  const { b } = s;
  const wood = mat(0x6e4a2c, 0.8, surface('planks', planksTexture(), 0.3, 0.3));
  const leather = mat(0x7a3f1c, 0.45);
  const dark = mat(0x2a1a10, 0.6);
  // Porte-selles devant la façade, avec une selle posée dessus et un tapis.
  for (const x of [1.9, 3.1]) b.add(new THREE.BoxGeometry(0.1, 1, 0.1), wood, [x, 0.5, 2.9]);
  b.add(new THREE.BoxGeometry(1.4, 0.1, 0.12), wood, [2.5, 1.0, 2.9]);
  b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 14, 1, false, 0, Math.PI), leather, [2.5, 1.05, 2.9], [Math.PI / 2, 0, Math.PI / 2]);
  b.add(new THREE.BoxGeometry(0.05, 0.4, 0.04), dark, [2.18, 0.82, 2.9]); // étrivière
  b.add(new THREE.BoxGeometry(0.16, 0.05, 0.1), mat(0xb8b8b8, 0.3, { metalness: 0.8 }), [2.18, 0.6, 2.9]); // étrier
  b.add(new THREE.BoxGeometry(0.75, 0.04, 0.6), mat(0x2f5f9e, 0.9), [2.5, 1.02, 2.9]); // tapis de selle
  // Licols accrochés au mur.
  [-3.05, -2.65].forEach((x, i) => b.add(new THREE.TorusGeometry(0.16, 0.035, 6, 14), mat(i ? 0xc0392b : 0x2e86c1, 0.5), [x, 1.5, 2.56]));
  sign(s.g, label, [0, 2.7, 2.6], '#4a2c18', 2.0);
  return finish(s, [7, 5]);
}
