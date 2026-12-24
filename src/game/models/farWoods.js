// Les arbres des lointains (farHills.js, mountains.js) : des centaines de sapins et de feuillus très simples, semés là
// où le lieu porte un bois ou une haie. Ils donnent leur silhouette aux crêtes, en deux appels de dessin par secteur.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mulberry32 } from '../../sim/rng.js';
import { SEA_LEVEL } from '../../sim/shore.js';
import { gfx } from '../gfx.js';
import { farTreeTexture } from './farTreeTextures.js';
import { keepCrownAtDistance } from './foliageAlpha.js';
import { clearHaze } from './hillNoise.js';

// Arbres des bois lointains : nombre, distance (m) au-delà de laquelle la brume les efface, taille (m).
const TREES = { high: 5200, low: 2800 };
const TREES_REACH = { high: 180, low: 110 };
const TREE_SIZE = [8, 14];
const TREE_TRIES = 14;
// Bois découpés en secteurs autour de la ferme : ceux qui sont derrière la caméra ne sont pas dessinés.
const SECTORS = 6;
/** Lisière : des arbres débordent du bois de quelques mètres (m), et son sol ondule d'autant (pas de bord au cordeau). */
export const EDGE_SPILL = 11;
/** En montagne, plus d'arbres au-dessus de cette hauteur (m). */
export const TREE_LINE = 62;
// Part des sapins dans un bois (en montagne : presque que des sapins).
const FIR_SHARE = 0.45;
const FIR_SHARE_HIGH = 0.9;
const FIR = 0x5f7a5a;
// Part de brume gardée par beau temps (celle des pentes qui les portent).
const HAZE_SHARE = '0.64';
const LEAFY = { spring: 0x8fb257, summer: 0x618a3f, autumn: 0xd08a44, winter: 0x9a8272 };

/** Arbre lointain de 1 m : deux cartes croisées, éclairées d'en haut (sombres au pied). */
function farTree() {
  const card = () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geo = mergeGeometries([card(), card().rotateY(Math.PI / 2)]);
  const { position: p, normal: n } = geo.attributes;
  const col = [];
  for (let i = 0; i < p.count; i++) {
    n.setXYZ(i, p.getX(i) * 0.9, 0.75, p.getZ(i) * 0.9);
    const v = 0.55 + 0.55 * p.getY(i);
    col.push(v, v, v);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Tire les places : par secteur, les feuillus puis les sapins. */
function treeSpots(landAt, { r0, seed, heightAt, fields, quality, sea }) {
  const rng = mulberry32(Math.floor(seed * 1000) + 5);
  const lists = Array.from({ length: SECTORS * 2 }, () => []);
  const spill = () => (rng() - 0.5) * 2 * EDGE_SPILL * rng();
  for (let k = 0; k < TREES[quality]; k++) {
    for (let guard = 0; guard < TREE_TRIES; guard++) {
      const a = rng() * Math.PI * 2;
      // (plus serrés au pied, où la pente monte le plus vite)
      const r = r0 + 1 + rng() ** 1.8 * TREES_REACH[quality];
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const { wood, hedge } = landAt(x + spill(), z + spill());
      if (!wood) continue;
      const y = heightAt(x, z);
      if ((!fields && y > TREE_LINE) || (sea && y < SEA_LEVEL + 4)) continue;
      const size = TREE_SIZE[0] + rng() * (TREE_SIZE[1] - TREE_SIZE[0]);
      const isFir = !hedge && rng() < (fields ? FIR_SHARE : FIR_SHARE_HIGH);
      lists[Math.floor((a / (Math.PI * 2)) * SECTORS) * 2 + (isFir ? 1 : 0)].push({ x, z, y, s: hedge ? size * 0.6 : size, r: rng() * 6.283, t: rng() });
      break;
    }
  }
  return lists;
}

/**
 * Arbres lointains : éclairés pareil des deux côtés, sans reflet (à contre-jour, un soleil bas les voilait de beige) ;
 * neige poudrée (snowy) sur leurs branches claires, l'ombre reste.
 */
function dressFarTrees(mat, snowy) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0);\nmaterial.specularF90 = 0.0;')
      .replace('#include <fog_fragment>', clearHaze(HAZE_SHARE));
    if (!snowy) return;
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float gSnowTop;')
      .replace('#include <map_fragment>', `#include <map_fragment>
float lit = sampledDiffuseColor.g;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// (l'ombre des branches reste sombre et froide)
diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.7, 0.85, 1.0), gSnowTop), vec3(0.76, 0.79, 0.84), gSnowTop * 0.85 * smoothstep(0.3, 0.44, lit));`);
  };
}

/**
 * Sème les arbres des bois et des haies sur les pentes tournées vers la ferme. landAt(x, z) → { wood, hedge } ;
 * opts : { r0 (pied des pentes, m), seed, heightAt, fields (campagne), season, snowy, quality, sea }.
 */
export function farWoods(landAt, opts) {
  const { season, snowy } = opts;
  const g = new THREE.Group();
  if (typeof document === 'undefined') return g; // (tests sans page : pas d'image à peindre)
  const kinds = [season === 'winter' ? 'bare' : 'leafy', 'fir'];
  const geo = farTree();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  const mats = kinds.map((kind, isFir) => {
    const mat = new THREE.MeshStandardMaterial({ map: farTreeTexture(kind), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
    dressFarTrees(mat, snowy);
    if (isFir || season !== 'winter') keepCrownAtDistance(mat);
    return mat;
  });
  treeSpots(landAt, opts).forEach((list, i) => {
    if (!list.length) return;
    const isFir = i % 2;
    const im = new THREE.InstancedMesh(geo, mats[isFir], list.length);
    list.forEach((p, k) => {
      const wide = p.s * (0.85 + p.t * 0.4);
      m4.compose(new THREE.Vector3(p.x, p.y - 0.8, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(wide, p.s, wide));
      im.setMatrixAt(k, m4);
      im.setColorAt(k, c.setHex(isFir ? FIR : LEAFY[season] ?? LEAFY.summer).multiplyScalar(0.75 + p.t * 0.55));
    });
    im.userData.noOccluder = true;
    g.add(im);
  });
  return g;
}
