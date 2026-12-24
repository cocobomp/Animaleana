// Le fond des scènes de soin dehors (le pré du cheval, celui du bétail, le pré de la balle, le jardin) : la campagne
// de la ferme vue par-dessus la clôture. Les arbres et les buissons du kit nature de la ferme (natureKit.js : chênes,
// sapins, arbustes), une haie le long d'un champ, des collines en herbe photographiée qui ferment l'horizon, quelques
// bâtiments de ferme au loin (backdropFarm.js) ; le tout suit la saison : feuillus verts l'été, roux l'automne, nus
// l'hiver (et plus de sapins), la neige sur les branches et les toits quand elle tient à la ferme (gfx.snowTop), les
// collines blanchies avec le sol (ambience.js, decor.ground).
//
// Léger pour le téléphone : tout est instancié (un appel de rendu par modèle et par matière), les arbres lointains en
// version allégée (et tous en qualité basse), moins d'arbres et de buissons, des collines moins découpées ; rien n'y
// projette d'ombre. Sans le kit (tests, fichier manquant), outdoor.js garde ses arbres peints.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { kitForest, kitBushes } from '../models/natureKit.js';
import { GRASS_PHOTO, textureCopy } from '../textureAssets.js';
import { rng } from './textures.js';
import { farmBits } from './backdropFarm.js';
import { strawGrass, GRASS_LUMA } from './winterGrass.js';

// Les collines : un anneau autour de la scène, de RING.near à RING.far m, sur ±RING.arc rad de part et d'autre du
// fond ; elles montent jusqu'à RING.rise m (sous la portée de la caméra des soins : 60 m).
const RING = { near: 21, far: 47, arc: 1.75, rise: 10 };
const HILL_SEGS = { high: [56, 16], low: [32, 9] };
const HILL_TILE = 11; // (m par dalle de la photo d'herbe, vue de loin)
// Couleur des collines (sRGB, multipliée par la photo) et des haies, selon la saison.
const HILL_TINT = { spring: 0xd6e8b0, summer: 0xcfdcaa, autumn: 0xdccf98, winter: 0xffffff };
const HEDGE = { spring: 0x5f8f3a, summer: 0x4c7a32, autumn: 0x9a6a2e, winter: 0x5f5842 };
// (la photo de l'herbe est très verte : les collines en gardent le dessin, ravivé comme le pré, careGrass.js)
const HILL_BOOST = new THREE.Color(1.3, 1.45, 1.3);
// Part de sapins parmi les arbres (l'hiver, quand les feuillus sont nus : la campagne garde du vert).
const PINES = { winter: 0.4, other: 0.18 };
// Combien d'arbres et de buissons, en qualité haute et basse.
// (qualité basse : moins d'arbres devant — un sur LOW_FRONT gardé —, des buissons plus gros et plus espacés, deux
// modèles de feuillus et un de sapin)
const COUNT = { high: { wood: 20, hedgeStep: 0.85, variants: 0 }, low: { wood: 8, hedgeStep: 1.6, variants: 2 } };
const LOW_FRONT = 0.7;
// Au-delà de LOD_HIGH m, les arbres prennent leur version allégée (en qualité basse : tous).
const LOD_HIGH = 30;
// Par défaut, la scène est à CENTER_BACK m devant la ligne des arbres (le pré du cheval et celui du bétail).
const CENTER_BACK = 20;

/** La couleur d'une haie selon la saison (verte, rousse l'automne, brune l'hiver comme une haie de charmille). */
export const hedgeColor = (season) => HEDGE[season] ?? HEDGE.summer;

/** Bruit doux déterministe (somme de sinus) pour le relief des collines. */
const wave = (x, z, s) => Math.sin(x * 0.11 + s) * 0.5 + Math.sin(x * 0.27 + z * 0.13 + s * 2.1) * 0.3 + Math.sin(x * 0.53 - z * 0.21 + s * 3.7) * 0.2;

/**
 * La hauteur du sol du fond en (x, z) : plat près de la scène, puis des collines qui montent vers l'horizon. c : le
 * centre de l'anneau { x, z }.
 */
export function hillHeight(x, z, c, seed = 1) {
  const r = Math.hypot(x - c.x, z - c.z);
  const d = THREE.MathUtils.clamp((r - RING.near) / (RING.far - RING.near), 0, 1);
  const crest = 0.6 + 0.4 * wave(x, z, seed);
  return -0.35 + RING.rise * Math.pow(d, 1.7) * crest + 1.2 * d * wave(z * 1.7, x * 1.3, seed + 4);
}

/** Les collines : l'anneau découpé, ses sommets levés à hillHeight, la photo de l'herbe (l'hiver : paille). */
function hills(keep, { c, season, high, seed }) {
  const [na, nr] = high ? HILL_SEGS.high : HILL_SEGS.low;
  const geo = keep(new THREE.PlaneGeometry(1, 1, na, nr));
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = -Math.PI / 2 + p.getX(i) * 2 * RING.arc; // (le milieu de l'anneau : droit devant, vers -z)
    const r = RING.near - 1 + (p.getY(i) + 0.5) * (RING.far - RING.near + 1);
    const x = c.x + Math.cos(a) * r;
    const z = c.z + Math.sin(a) * r;
    p.setXYZ(i, x, hillHeight(x, z, c, seed), z);
    uv.setXY(i, x / HILL_TILE, z / HILL_TILE);
  }
  geo.computeVertexNormals();
  const winter = season === 'winter';
  const photo = textureCopy(GRASS_PHOTO.color);
  let mat;
  if (photo) {
    keep(photo);
    mat = new THREE.MeshStandardMaterial({ map: photo, roughness: 1, side: THREE.DoubleSide });
    mat.color.set(HILL_TINT[season] ?? HILL_TINT.summer);
    if (!winter) mat.color.multiply(HILL_BOOST);
    if (winter) strawGrass(mat, { luma: GRASS_LUMA.photo, gain: 0.95 });
  } else {
    mat = new THREE.MeshStandardMaterial({ color: winter ? 0x9a9466 : 0x7c9f5c, roughness: 1, side: THREE.DoubleSide });
  }
  keep(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return { mesh, mat };
}

/** Le sol du fond en (x, z) : les collines, ou le pré (y = 0) là où elles sont sous lui. */
const groundAt = (x, z, c, seed) => Math.max(0, hillHeight(x, z, c, seed));

/** Une place sur le sol du fond : { x, y, z, s, r }. */
const spot = (x, z, s, r, c, seed) => ({ x, y: groundAt(x, z, c, seed), z, s, r });

/** Les arbres : la rangée de devant (n, à la manière des anciens arbres du fond), et le bois sur les collines. */
function treeSpots({ xC, zFar, n, spread, c, high, r, seed }) {
  const front = [];
  const nFront = high ? n : Math.max(3, Math.round(n * LOW_FRONT));
  const step = (spread * (n - 1)) / Math.max(1, nFront - 1);
  for (let i = 0; i < nFront; i++) {
    const x = xC + (i - (nFront - 1) / 2) * step + (r() - 0.5) * 1.6;
    front.push(spot(x, zFar - 2 - r() * 8, 0.48 + r() * 0.25, r() * 6.28, c, seed));
  }
  const wood = [];
  const count = high ? COUNT.high.wood : COUNT.low.wood;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i / (count - 1) - 0.5) * 2 * (RING.arc - 0.25) + (r() - 0.5) * 0.12;
    const rad = RING.near + 10 + r() * 12;
    wood.push(spot(c.x + Math.cos(a) * rad, c.z + Math.sin(a) * rad, 0.6 + r() * 0.3, r() * 6.28, c, seed));
  }
  return [...front, ...wood];
}

/** Les haies : deux bouts le long d'un champ (un passage entre eux), et une autre qui part vers le fond. */
function hedgeSpots({ xC, zFar, c, high, r, seed }) {
  const step = high ? COUNT.high.hedgeStep : COUNT.low.hedgeStep;
  const size = () => (high ? 0.7 : 1.0) + r() * 0.3;
  const out = [];
  const z = zFar + 1;
  for (const [x0, x1] of [[xC - 26, xC - 5], [xC + 8, xC + 24]]) {
    for (let x = x0; x < x1; x += step * (0.8 + r() * 0.4)) out.push(spot(x, z + (r() - 0.5) * 0.5, size(), r() * 6.28, c, seed));
  }
  for (let zz = z - 1.5; zz > zFar - 9; zz -= step * (0.8 + r() * 0.4)) out.push(spot(xC - 5.5 + (r() - 0.5) * 0.4, zz, size(), r() * 6.28, c, seed));
  return out;
}

/** Rien ici ne fait d'ombre : les ombres ne couvrent que la scène, autour de l'animal. */
function noShadows(g, keep) {
  g.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
    for (const m of [].concat(o.material ?? [])) keep(m);
  });
}

/**
 * Le fond de la campagne (avec le kit nature). Mêmes options que farAway (outdoor.js) : xC, zFar (la ligne des arbres
 * de devant), season, seed, n, spread ; et high (qualité), center (le milieu de la scène, { x, z } : là d'où partent
 * les collines ; par défaut CENTER_BACK m devant les arbres), farm (les bâtiments et les haies : pas dans le jardin, qui a les siennes). Renvoie { group, mats }.
 */
export function kitBackdrop(keep, { xC = 0, zFar = -8, season = 'summer', seed = 7, n = 9, spread = 3.2, high = gfx.quality === 'high', center = null, farm = true } = {}) {
  const g = new THREE.Group();
  g.userData.far = true; // (en voyage, le fond du lieu le remplace : away.js)
  const r = rng(seed);
  // (le milieu de la scène : à CENTER_BACK m devant la ligne des arbres, là où se tient l'animal)
  const c = center ?? { x: xC, z: zFar + CENTER_BACK };
  const winter = season === 'winter';
  const lodFrom = high ? LOD_HIGH : 0;
  // (sapins parmi les feuillus : un arbre sur quelques-uns, plus l'hiver)
  const trees = treeSpots({ xC, zFar, n, spread, c, high, r, seed });
  const pineEvery = 1 / (winter ? PINES.winter : PINES.other);
  const pines = trees.filter((_, i) => i % Math.round(pineEvery) === 1);
  const leafy = trees.filter((_, i) => i % Math.round(pineEvery) !== 1);
  const q = high ? COUNT.high : COUNT.low;
  g.add(kitForest('deciduous', leafy, season, false, true, { lodFrom, variants: q.variants }));
  g.add(kitForest('pine', pines, season, false, true, { lodFrom, variants: q.variants ? 1 : 0 }));
  if (farm) {
    g.add(kitBushes(hedgeSpots({ xC, zFar, c, high, r, seed }), hedgeColor(season), season, false, true));
    const at = (x, z, rot = 0) => ({ x, y: groundAt(x, z, c, seed) - 0.1, z, r: rot });
    g.add(farmBits(keep, {
      barn: at(xC + 3.5, zFar - 18, -0.3),
      silo: at(xC + 10, zFar - 19.5),
      bales: [at(xC + 10, zFar + 3, 0.3), at(xC + 12.5, zFar + 4, 1.2), at(xC - 2, zFar - 3, 2)],
    }));
  }
  const h = hills(keep, { c, season, high, seed });
  g.add(h.mesh);
  noShadows(g, keep);
  return { group: g, mats: [h.mat], kit: true };
}
