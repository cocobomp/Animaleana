// Les arbres au loin : une image à plat par arbre, toujours tournée vers la caméra. Toutes les silhouettes tiennent dans
// une image (public/textures/feuillages-loin.webp, tirée des mêmes formes par tools/arbres/silhouettes.mjs) : un seul appel
// de dessin pour tous les arbres d'un pays, quelles que soient leurs essences. L'image porte des mesures, pas des
// couleurs : R la clarté (en racine), G la neige au plus fort de l'hiver, B la part de feuille ; la teinte vient de l'arbre.

import * as THREE from 'three';

import { gfx, keepFrameAlpha } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { lateTexture, TREE_TEX } from '../textureAssets.js';
import { WOOD_SKY } from './barkMaterial.js';
import { leavesOf, SPECIES } from './essences.js';
import { clearHaze } from './hillNoise.js';
import { sunThrough, THROUGH } from './treeMaterial.js';

export const FAR_SIZE = [1024, 768];
const INSET = 2;
// Sous chaque arbre, une marge vide (pixels) : les réductions de l'image ne prennent rien à la case voisine.
const FOOT = 7;

/** Silhouettes : at (gauche, haut, largeur, hauteur en pixels) et le morceau de monde qu'elles montrent (m). */
export const FAR_CELLS = {
  spruce0: { at: [0, 0, 136, 256], wide: 5.1, high: 9.6 },
  spruce1: { at: [136, 0, 120, 256], wide: 4.5, high: 9.6 },
  spruce2: { at: [256, 0, 84, 256], wide: 3.15, high: 9.6 },
  pine0: { at: [340, 0, 140, 256], wide: 5.5, high: 10 },
  pine1: { at: [480, 0, 140, 256], wide: 5.7, high: 9.8 },
  pine2: { at: [620, 0, 244, 256], wide: 10.8, high: 10.2 },
  cypress0: { at: [864, 0, 64, 256], wide: 2.4, high: 9.8 },
  leafy0: { at: [0, 256, 220, 220], wide: 9.4, high: 9.4 },
  leafy1: { at: [220, 256, 220, 220], wide: 9.4, high: 9.4 },
  leafy2: { at: [440, 256, 220, 220], wide: 9.4, high: 9.4 },
  bare0: { at: [0, 476, 220, 220], wide: 9.8, high: 9.8 },
  bare1: { at: [220, 476, 220, 220], wide: 9.8, high: 9.8 },
  bare2: { at: [440, 476, 220, 220], wide: 9.8, high: 9.8 },
  gum: { at: [928, 0, 96, 256], wide: 7.1, high: 9.6 },
  bamboo0: { at: [916, 256, 108, 114], wide: 8.4, high: 8.9 },
  bush0: { at: [916, 370, 108, 90], wide: 3.4, high: 2.2 },
  bareBush0: { at: [916, 460, 108, 90], wide: 3.4, high: 2.2 },
  clump0: { at: [720, 696, 96, 72], wide: 2.8, high: 2.1 }, // (un buisson rond, touffu jusqu'au sol)
  // (des arbres serrés en une seule image : un pan de bois, un bout de haie)
  copse0: { at: [660, 256, 256, 110], wide: 25, high: 10.7 },
  copse1: { at: [660, 366, 256, 110], wide: 25, high: 10.7 },
  bareCopse0: { at: [660, 476, 256, 110], wide: 25, high: 10.7 },
  bareCopse1: { at: [660, 586, 256, 110], wide: 25, high: 10.7 },
  hedge0: { at: [0, 696, 144, 72], wide: 13.5, high: 6.75 },
  hedge1: { at: [144, 696, 144, 72], wide: 13.5, high: 6.75 },
  hedge2: { at: [288, 696, 144, 72], wide: 13.5, high: 6.75 },
  bareHedge0: { at: [432, 696, 144, 72], wide: 13.5, high: 6.75 },
  bareHedge1: { at: [576, 696, 144, 72], wide: 13.5, high: 6.75 },
};

/** Ce que la case montre sous le sol (m) : la marge du pied. */
export const footOf = ({ at, high }) => (FOOT * high) / at[3];

/** La silhouette d'un arbuste : de haie, à tiges visibles (hedgePlants.js), nu l'hiver, ou touffu jusqu'au sol (shrubs.js). */
function bushCellOf(leaves) {
  if (!leaves) return 'bareBush0';
  return leaves.endsWith('Bough') ? 'bush0' : 'clump0';
}

/** La silhouette d'une essence, de forme shape, à cette saison (null : trop basse pour se voir de loin). */
export function farCellOf(species, shape, season) {
  const { form, hang } = SPECIES[species];
  if (form === 'broad') {
    if (hang) return 'gum';
    return `${leavesOf(species, season) ? 'leafy' : 'bare'}${shape}`;
  }
  if (form === 'bush') return bushCellOf(leavesOf(species, season));
  const name = `${form}${shape}`;
  if (FAR_CELLS[name]) return name;
  return FAR_CELLS[`${form}0`] ? `${form}0` : null;
}

/** Un pan de bois (copse) ou un bout de haie (hedge) à cette saison : une de ses images, choisie par x (0 à 1). */
export function groupCellOf(kind, species, season, x) {
  const name = leavesOf(species, season) ? kind : `bare${kind[0].toUpperCase()}${kind.slice(1)}`;
  const list = Object.keys(FAR_CELLS).filter((key) => key.replace(/\d$/, '') === name);
  return list[Math.floor(x * list.length) % list.length];
}

const uvOf = ([x, y, w, h]) => [(x + INSET) / FAR_SIZE[0], 1 - (y + h - INSET) / FAR_SIZE[1], (w - 2 * INSET) / FAR_SIZE[0], (h - 2 * INSET) / FAR_SIZE[1]];

/** Toujours face à la caméra (la matrice de l'instance ne porte que sa place et sa taille), à l'endroit ou retournée. */
const FACING = `
vec3 treeAt = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
vec2 toEye = normalize(cameraPosition.xz - treeAt.xz + 1e-4);
vec3 treeRight = vec3(toEye.y, 0.0, -toEye.x);
float mirror = fract(treeAt.x * 0.37 + treeAt.z * 0.71) < 0.5 ? -1.0 : 1.0;
// (un arbre seul est rond ; un pan de bois est à peine bombé)
float bulge = aCell.z * ${(FAR_SIZE[0] / FAR_SIZE[1]).toFixed(4)} > aCell.w * 1.6 ? 0.25 : 1.7;`;

// Le bois (l'image n'en garde que la clarté) ; clarté moyenne des feuilles dans l'image. (Réglée, comme la pente donnée à la
// lumière, pour que l'arbre à plat ait la couleur du même arbre en cartes, de tous côtés du soleil.)
const WOOD = 'vec3(1.2, 0.97, 0.74)';
const LEAF_MEAN = '2.07';

// Un arbre nu laisse voir le ciel entre ses rameaux : l'image dit la part de chaque point qu'ils couvrent, et le dessin s'y
// tient (sans anticrénelage : à la trame), sinon sa couronne devient une boule pleine, comme en feuilles. Son fût reste plein.
const COVER = `
{
  vec2 mipUv = vMapUv * vec2(${FAR_SIZE.map((v) => v.toFixed(1)).join(', ')});
  vec2 mdx = dFdx(mipUv);
  vec2 mdy = dFdy(mipUv);
  diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy)))) * 0.3;
}
float solid = max(tree.b, smoothstep(0.42, 0.3, vUp));
#ifdef ALPHA_TO_COVERAGE
diffuseColor.a = mix(tree.a, smoothstep(alphaTest, alphaTest + fwidth(diffuseColor.a), diffuseColor.a), solid);
if (diffuseColor.a < 0.02) discard;
#else
float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (solid < 0.5 ? tree.a <= grain : diffuseColor.a < alphaTest) discard;
#endif`;

/** Matière des silhouettes ; capped : la neige peut s'y poser ; haze : la part de brume gardée par beau temps (hillNoise.js). */
export function farTreeMaterial({ capped, haze = null }) {
  const m = new THREE.MeshStandardMaterial({ map: lateTexture(TREE_TEX.far), alphaTest: 0.36, roughness: 1, envMapIntensity: 0.85 });
  if (gfx.msaa) {
    m.alphaToCoverage = true;
    keepFrameAlpha(m);
  }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;\nvarying vec3 vTint;\nvarying float vUp;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
${FACING}
vMapUv = aCell.xy + vec2(0.5 + position.x * mirror, position.y) * aCell.zw;
vUp = position.y;
vTint = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  vTint = instanceColor;
#endif`)
      .replace('#include <color_vertex>', '')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(treeRight * position.x * bulge + vec3(toEye.x, 0.0, toEye.y) * 0.25 + vec3(0.0, 0.6 + 0.5 * position.y, 0.0));')
      // (l'éclairage ne doit pas être étiré par la taille de l'arbre)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(treeRight.x * position.x, position.y, treeRight.z * position.x);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float gSnowTop;\nvarying vec3 vTint;\nvarying float vUp;')
      .replace('#include <map_fragment>', `
vec4 tree = texture2D(map, vMapUv);
float clear = tree.r * tree.r;
diffuseColor.rgb = mix(${WOOD}, vTint * ${LEAF_MEAN}, tree.b) * clear * (0.55 + 0.6 * vUp);
${capped ? `// (sur les feuilles, seules les plaques franches : au loin, une forêt de sapins reste verte et blanche ; des rameaux nus,
// la neige tombe la première)
float laid = tree.g * gSnowTop * mix(gSnowTop, tree.g * (1.5 - 0.65 * gSnowTop), tree.b);
diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE} * (0.45 + 0.75 * tree.r), laid);` : ''}
diffuseColor.a = tree.a;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <alphatest_fragment>', COVER)
      // (sans reflet : à contre-jour, un soleil bas les voilait de beige)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0);\nmaterial.specularF90 = 0.0;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
reflectedLight.directDiffuse += diffuseColor.rgb * ${THROUGH.leaf} * tree.b * ${sunThrough('normal')};
#endif
reflectedLight.indirectDiffuse *= mix(${WOOD_SKY}, vec3(1.0), tree.b);`);
    if (haze) sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', clearHaze(haze));
  };
  m.customProgramCacheKey = () => `arbre-loin-${capped}-${haze}`;
  return m;
}

/**
 * Le maillage des silhouettes : place pour count arbres (put(i, arbre) en pose un ; code : son fondu, treeFade.js). Un
 * arbre : { x, y, z, wide, high (échelle), cell, color }.
 */
export function farTreeMesh(count, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const cells = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geo.setAttribute('aCell', cells);
  const mesh = new THREE.InstancedMesh(geo, material, count);
  const m4 = new THREE.Matrix4();
  mesh.userData.put = (i, t, code = 0) => {
    const c = FAR_CELLS[t.cell];
    m4.makeScale(c.wide * t.wide, c.high * t.high, c.wide * t.wide).setPosition(t.x, t.y - footOf(c) * t.high, t.z);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, t.farColor ?? t.color);
    mesh.instanceColor.array[i * 3] += code;
    cells.set(uvOf(c.at), i * 4);
    cells.needsUpdate = true;
  };
  return mesh;
}
