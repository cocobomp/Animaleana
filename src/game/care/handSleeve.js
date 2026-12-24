// La manche de notre main pendant les soins : bord-côte en tricot au poignet, puis le tissu, long (il sort toujours de
// l'image). Retroussée, elle laisse voir l'avant-bras nu.

import * as THREE from 'three';

import { tube } from './tube.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SIDE = v3(0, 0, 1);

/** Une main qui travaille loin de nous (foin, éponge) : sa manche s'efface, au lieu d'un bras de trois mètres. */
export const FAR_SLEEVE = { from: 0.09, to: 0.24 };
/** Une manche retroussée : part de sa largeur au poignet. */
const ROLLED = 1.22;
/** Où finit le bras nu, caché sous le bord-côte (m depuis le milieu de la paume, manche au poignet). */
const UNDER_CUFF = 0.07;
const CUFF = { from: -0.044, step: 0.008, rows: 6, r: [0.026, 0.0215], ribs: 20, depth: 0.06, segs: 80 };
const CLOTH = { from: -0.087, length: 0.62, rows: 26, segs: 36, r: 0.03, grow: 0.011, flat: 0.86 };
const GATHER = { r: 0.024, over: 0.014 }; // (froncé sur le bord-côte : il part de sa largeur, puis bouffe)
/** Les plis du tissu : hauteur (m), et combien il y en a le long de la manche. */
const FOLDS = { deep: 0.0021, along: 21, around: 2 };
const MIDDLE = 0.002; // (le bras passe un peu du côté du pouce)

/** Le bord-côte : le rayon ondule autour du poignet, comme les côtes du tricot. */
function cuffGeometry() {
  const rows = Array.from({ length: CUFF.rows + 1 }, (_, i) => i);
  const geo = tube(rows.map((i) => v3(CUFF.from - i * CUFF.step, 0, MIDDLE)), rows.map(() => CUFF.r), SIDE, { segs: CUFF.segs, cap0: true, cap1: false });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [y, z] = [p.getY(i), p.getZ(i) - MIDDLE];
    const k = 1 + CUFF.depth * Math.max(0, Math.cos(Math.atan2(y, z) * CUFF.ribs));
    p.setXYZ(i, p.getX(i), y * k, z * k + MIDDLE);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Le tissu : il s'élargit vers le coude, avec des plis en biais, plus serrés près du bord-côte. */
function clothGeometry() {
  const rows = Array.from({ length: CLOTH.rows + 1 }, (_, i) => (i / CLOTH.rows) ** 1.5);
  const radius = (k) => {
    const puff = Math.sin((Math.min(1, (k * CLOTH.length) / GATHER.over) * Math.PI) / 2);
    return GATHER.r + (CLOTH.r - GATHER.r) * puff + CLOTH.grow * Math.min(1, k * 2.5);
  };
  const path = rows.map((k) => v3(CLOTH.from - k * CLOTH.length, 0, MIDDLE));
  const geo = tube(path, rows.map((k) => [radius(k), radius(k) * CLOTH.flat]), SIDE, { segs: CLOTH.segs, cap0: false });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i) - MIDDLE];
    const angle = Math.atan2(y, z);
    const along = Math.max(0, (CLOTH.from - x) / CLOTH.length);
    const wave = Math.sin(along ** 0.6 * FOLDS.along + Math.sin(angle * FOLDS.around + along * 9) * 1.4 + angle);
    const deep = (FOLDS.deep * wave * Math.exp(-along * 2.2)) / Math.max(1e-6, Math.hypot(y, z));
    p.setXYZ(i, x, y * (1 + deep), z * (1 + deep) + MIDDLE);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Dans le programme d'une matière : la manche s'efface du poignet vers le coude, entre from et to (m, main de taille 1). */
export function fadeSleeve(sh, { from, to }) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vArm;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArm = -position.x;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vArm;')
    .replace('#include <alphatest_fragment>', `diffuseColor.a *= 1.0 - smoothstep(${from.toFixed(3)}, ${to.toFixed(3)}, vArm);\n#include <alphatest_fragment>`);
}

/** La peau s'arrête sous le bord-côte : quand la manche s'efface, on ne voit pas le bras nu coupé net. bare : voir handSleeve. */
export function endUnderCuff(material, bare) {
  const from = bare + UNDER_CUFF;
  material.alphaTest = 0.5;
  material.onBeforeCompile = (sh) => fadeSleeve(sh, { from, to: from + 0.002 });
  material.customProgramCacheKey = () => `hand-skin-${from.toFixed(3)}`;
}

function fadeAway(material, fade) {
  material.transparent = true;
  // (presque invisible, elle ne compte plus dans la profondeur : sinon le fond resterait net derrière elle)
  material.alphaTest = 0.06;
  material.onBeforeCompile = (sh) => fadeSleeve(sh, fade);
  material.customProgramCacheKey = () => `hand-sleeve-${fade.from}-${fade.to}`;
}

/**
 * La manche, dans le repère de la main (petHand.js). keep : ce qu'on crée, à libérer. bare : l'avant-bras nu (m) sous une
 * manche retroussée ; 0 : elle va jusqu'au poignet. fade : loin de nous, elle s'efface vers le coude ({ from, to }).
 */
export function handSleeve(keep, { color, bare = 0, fade = null }) {
  const g = new THREE.Group();
  g.name = 'sleeve';
  g.position.x = -bare;
  // (retroussée, elle est plus large que l'avant-bras : au même diamètre, il la perçait et son bord paraissait déchiré)
  if (bare > 0) g.scale.set(1, ROLLED, ROLLED);
  const knit = new THREE.Color(color);
  const cloth = keep(new THREE.MeshStandardMaterial({ color: knit, roughness: 0.92 }));
  const cuff = keep(new THREE.MeshStandardMaterial({ color: knit.clone().multiplyScalar(0.86), roughness: 0.95 }));
  for (const [geo, material] of [[cuffGeometry(), cuff], [clothGeometry(), cloth]]) {
    if (fade) fadeAway(material, fade);
    const mesh = new THREE.Mesh(keep(geo), material);
    mesh.castShadow = !fade;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
