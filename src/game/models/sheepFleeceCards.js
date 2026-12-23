// La toison en mèches d'un mouton (sheepCards.js) suit la tonte : chaque mèche rentre avec la peau qui la porte et ne garde
// que sa racine, mouton par mouton (toison qui repousse) ou mèche par mèche (sous la tondeuse, src/game/care/fleece.js).
// Le déplacement de sa racine, de la toison pleine à la toison tondue, est semé avec elle (attribut woolMove, lu par
// sheepCoat.js) ; la coupe de chaque mèche est un point d'une petite image, rangée comme l'image des couleurs.
import * as THREE from 'three';

import { shornWeight } from '../../sim/sheepLook.js';
import { CARD_VARIANTS, TINT_WIDTH } from './furSow.js';
import { addCardLook } from './ruminantLook.js';
import { neckFold, puffAt, tuftAt } from './sheepCoat.js';

/** Laine qui reste après la tondeuse (m). */
const STUBBLE = 0.012;
/** Boucles : place laissée autour de la mèche dans sa bande, balancement (part de la bande), clair et sombre d'un tour. */
const CURL = { room: 1.75, sway: 0.2, shade: 0.2, tilt: 0.55 };
/** Lumière enveloppante de la laine. */
const WRAP = 0.6;
/** Côté d'une case de la grille des sommets de la peau (m). */
const CELL = 0.06;

const whole = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
whole.needsUpdate = true;
whole.userData.shared = true;

const smooth = THREE.MathUtils.smoothstep;
const _off = new THREE.Vector3();

/** Place du sommet i, toison f (0 tondue, 1 pleine) : la même que le programme de la robe (sheepCoat.js, LONG_V). */
function woolPlace(prim, S, B, { i, f, out }) {
  const shorn = shornWeight(B, f);
  puffAt(prim, S.pos, i, B, _off).multiplyScalar((B.puff ?? 0) * f);
  const fold = (B.folds ?? 0) * (0.4 + 0.6 * f) * neckFold(S.pos[i * 3 + 2], S.measure) * prim.puffW[i];
  const tuft = tuftAt(B, S.measure, [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]]) * smooth(prim.mask[i * 4 + 1], 0.3, 0.7);
  for (let c = 0; c < 3; c++) out[c] = S.pos[i * 3 + c] + prim.dPos[i * 3 + c] * shorn + _off.getComponent(c) + prim.puffN[i * 3 + c] * fold + prim.nrm[i * 3 + c] * tuft;
  return out;
}

/**
 * Le pelage à semer d'un gabarit : la peau, toison pleine, et le chemin de chaque sommet jusqu'à la toison tondue
 * (woolMove : xyz ; w : tours de la mèche, écrits au semis par sheepCards.js ; 0 : poil ras). Normales adoucies sur la
 * laine. Jamais dessiné : il ne sert qu'au semis.
 */
export function fleeceShape(prim, S, B) {
  const n = prim.count;
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const move = new Float32Array(n * 4);
  const [full, bare] = [[0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    woolPlace(prim, S, B, { i, f: 1, out: full });
    woolPlace(prim, S, B, { i, f: 0, out: bare });
    const isWool = prim.mask[i * 4 + 1] < 0.5 && prim.mask[i * 4 + 2] < 0.5;
    position.set(full, i * 3);
    move.set([bare[0] - full[0], bare[1] - full[1], bare[2] - full[2], 0], i * 4);
    const from = isWool ? prim.puffN : prim.nrm;
    normal.set([from[i * 3], from[i * 3 + 1], from[i * 3 + 2]], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  const put = (name, array, size) => geo.setAttribute(name, new THREE.BufferAttribute(array, size));
  put('position', position, 3);
  put('normal', normal, 3);
  put('uv', prim.uv, 2);
  put('skinIndex', prim.si, 4);
  put('skinWeight', prim.sw, 4);
  put('sheepMask', prim.mask, 4);
  put('sheepEar', prim.ear, 1);
  put('woolMove', move, 4);
  geo.setIndex(new THREE.BufferAttribute(prim.index, 1));
  return geo;
}

// La mèche frisée tourne sur elle-même : elle se balance dans sa bande, son dessus prend la lumière, son dessous est à
// l'ombre. Rien de plus à dessiner : la bande reste plate, c'est la lecture de l'image qui ondule.
const CURL_F = /* glsl */ `
float woolX = vCardUv.x * ${CARD_VARIANTS}.0;
float woolTurn = 6.2832 * (vWoolWaves * vCardOwn.x + vCardOwn.z * 2.0 + floor(woolX) * 0.37);
float woolCurl = step(0.01, vWoolWaves) * smoothstep(0.0, 0.2, vCardOwn.x);
float woolU = (fract(woolX) - 0.5) * mix(1.0, ${CURL.room.toFixed(2)}, step(0.01, vWoolWaves)) + 0.5 + ${CURL.sway.toFixed(2)} * sin(woolTurn) * woolCurl;
vec4 hair = texture2D(cardAtlas, vec2((floor(woolX) + clamp(woolU, 0.0, 1.0)) / ${CARD_VARIANTS}.0, vCardUv.y));
if (vCardOwn.x > vWoolKeep || woolU < 0.0 || woolU > 1.0) discard;`;

const DEPTH_V = 'vCardT = normalize(normalMatrix * cardDir);';
const NORMAL_F = 'vec3 normal = normalize(vNormal + vCardS * (hair.g - 0.5) * cardLook.w';

/**
 * Branche les mèches (FurCards) sur la tonte ; bare : { value }, la toison du mouton (0 pleine, 1 tondue) ; long : la
 * longueur de sa laine (m).
 */
export function wearFleece(cards, { bare, long }) {
  const { material } = cards;
  const worn = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  cards.woolCut = { value: whole };
  cards.woolWorn = { value: 0 };
  material.defines = { ...material.defines, WOOL_CARDS: '' };
  material.onBeforeCompile = (sh, renderer) => {
    worn(sh, renderer);
    Object.assign(sh.uniforms, { woolBare: bare, woolCut: cards.woolCut, woolWorn: cards.woolWorn, woolStub: { value: Math.min(1, STUBBLE / long) } });
    // (tondue, la mèche n'a plus de fond à l'ombre : sa racine est à l'air, de la couleur de la peau)
    sh.vertexShader = sh.vertexShader.replace(DEPTH_V, `${DEPTH_V}\nif (vWoolKeep < 1.0) vCardOwn.y = 0.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWoolKeep;\nvarying float vWoolWaves;\nvarying vec3 vWoolTone;')
      .replace('vec4 hair = texture2D(cardAtlas, vCardUv);', CURL_F)
      .replace(NORMAL_F, `${NORMAL_F} - vCardT * sin(woolTurn) * woolCurl * ${CURL.tilt.toFixed(2)}`)
      .replace('#include <alphamap_fragment>', `diffuseColor.rgb *= vWoolTone * (1.0 + ${CURL.shade.toFixed(2)} * cos(woolTurn) * woolCurl);\n#include <alphamap_fragment>`);
    addCardLook(sh, { wrap: WRAP });
  };
  material.customProgramCacheKey = () => `${key()}|fleece-v2`;
  return cards;
}

/** Case de la grille où tombe une coordonnée (m), et son numéro. */
const cellOf = (v) => Math.floor(v / CELL) + 64;
const cellKey = (a, b, c) => (a * 128 + b) * 128 + c;

/** Les points rangés par case : { numéro : [indices] }. */
function gridOf(points) {
  const cells = new Map();
  for (let i = 0; i < points.count; i++) {
    const k = cellKey(cellOf(points.getX(i)), cellOf(points.getY(i)), cellOf(points.getZ(i)));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  return cells;
}

/** Sommet de la peau (skin) le plus proche de chaque mèche : c'est sa coupe qu'elle suit. */
function nearestVertices(points, skin) {
  const cells = gridOf(skin);
  const near = new Uint16Array(points.count);
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const [a, b, c] = [cellOf(x), cellOf(y), cellOf(z)];
    let best = Infinity;
    for (let n = 0; n < 27; n++) {
      const key = cellKey(a + (n % 3) - 1, b + (Math.floor(n / 3) % 3) - 1, c + Math.floor(n / 9) - 1);
      for (const v of cells.get(key) ?? []) {
        const far = (skin.getX(v) - x) ** 2 + (skin.getY(v) - y) ** 2 + (skin.getZ(v) - z) ** 2;
        if (far >= best) continue;
        best = far;
        near[i] = v;
      }
    }
  }
  return near;
}

/**
 * Tond les mèches une à une. skin : places de la peau du semis (fleeceShape). Renvoie { cut(values) } (coupe de chaque sommet de la
 * peau : 0 pleine, 0,5 tondue, 1 rasée) et { dispose } (la toison redevient entière).
 */
export function cardShears(cards, skin) {
  const { rows, count, points } = cards.shape;
  const near = nearestVertices(points.attributes.position, skin);
  const image = new Uint8Array(TINT_WIDTH * rows);
  const map = new THREE.DataTexture(image, TINT_WIDTH, rows, THREE.RedFormat);
  map.needsUpdate = true;
  cards.woolCut.value = map;
  cards.woolWorn.value = 1;
  return {
    cut(values) {
      for (let c = 0; c < count; c++) image[c] = Math.round(values[near[c]] * 255);
      map.needsUpdate = true;
    },
    dispose() {
      cards.woolCut.value = whole;
      cards.woolWorn.value = 0;
      map.dispose();
    },
  };
}
