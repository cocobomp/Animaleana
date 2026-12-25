// Un arbre du décor : son essence, sa place, sa teinte, et les maillages instanciés qui le dessinent (de près ou en plus
// simple). Les bois d'un lieu : grove.js ; les arbres immobiles des soins et de la route : stillWoods.js.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { bareTreeGeometry, FINEST_LEVEL } from './bareTree.js';
import { bambooGeometry, broadGeometry } from './broadTrees.js';
import { cypressGeometry, pineGeometry, spruceGeometry } from './conifers.js';
import { farTintOf, leavesOf, SPECIES, tintOf, TRUE_COLORS } from './essences.js';
import { tintHSL } from './nature.js';
import { agaveGeometry, bushGeometry, heatherGeometry, pampasGeometry, tuftGeometry } from './shrubs.js';
import { neutralOf } from './treeAtlas.js';
import { farCellOf } from './treeFar.js';
import { shadeAll } from './treeFill.js';
import { treeShade } from './treeShade.js';

// Clarté du feuillage pour une teinte donnée (le soleil du jeu est fort).
const LEAF_GAIN = 0.85;

const FORMS = {
  spruce: spruceGeometry, pine: pineGeometry, cypress: cypressGeometry, bamboo: bambooGeometry,
  heather: heatherGeometry, agave: agaveGeometry, pampas: pampasGeometry, tuft: tuftGeometry,
};
// La case de l'atlas qui habille ces formes (sa couleur moyenne : neutralOf).
const CELL = { spruce: 'spruceTop', pine: 'pine', cypress: 'pine', bamboo: 'hanging' };
const UP = new THREE.Vector3(0, 1, 0);
const frac = (x) => x - Math.floor(x);

/** Les pièces d'un arbre : [géométrie, matière ('cards' ou 'bark'), ombre (treeShade.js)]. */
function partsOf(species, shape, detail, season) {
  const { form, bark, full, hang } = SPECIES[species];
  const leaves = leavesOf(species, season);
  if (FORMS[form]) return [[FORMS[form](shape, detail, leaves), 'cards', 'leaves']];
  if (form === 'bush') return [[bushGeometry(shape, detail, leaves), 'cards', leaves ? 'leaves' : 'twigs']];
  const isPhoto = detail === 'near' && !bark;
  const cards = broadGeometry(shape, detail, { leaves, bark: isPhoto ? null : bark ?? 'bark', full, hang });
  const crown = [cards, 'cards', leaves ? 'leaves' : 'twigs'];
  if (!isPhoto) return [crown];
  // (de près, l'écorce photographiée ; nu, les rameaux fins sont aussi en volume)
  const wood = bareTreeGeometry(shape, leaves && gfx.quality !== 'high' ? FINEST_LEVEL - 1 : FINEST_LEVEL);
  return [[wood, 'bark', 'bark'], crown];
}

/**
 * L'allure d'une essence à cette saison : des arbres de même allure (le chêne et le hêtre, l'épicéa et le mélèze) partagent
 * leurs maillages, donc leurs appels de dessin. Leur taille et leur teinte leur appartiennent.
 */
export function lookOf(species, shape, season) {
  const { form, bark, full, hang } = SPECIES[species];
  const leaves = leavesOf(species, season);
  return [form, shape, leaves ?? 'nu', bark, leaves && full, hang].join('/');
}

/**
 * Les couleurs d'un arbre : color, pour ses cartes (la case de l'atlas ramenée à la teinte voulue) ; farColor, pour sa
 * silhouette à plat. Teinte blanche (nu, ou fleuri) : l'atlas a déjà la bonne couleur.
 */
function colorsOf(p, { species, season, tint }) {
  const wanted = new THREE.Color(tint ?? tintOf(species, season, p.r * 31));
  const farColor = new THREE.Color(farTintOf(species, wanted.getHex()));
  if (wanted.getHex() === TRUE_COLORS) return { color: wanted, farColor };
  // (chacun un peu plus jaune ou plus bleu, plus ou moins clair)
  tintHSL(farColor, (frac(p.r * 7.3) - 0.5) * 0.03, (frac(p.s * 9.1) - 0.5) * 0.1, (frac(Math.abs(p.x * 0.37 + p.z * 0.23)) - 0.5) * 0.06).multiplyScalar(LEAF_GAIN);
  const neutral = neutralOf(CELL[SPECIES[species].form] ?? leavesOf(species, season));
  return { color: new THREE.Color(...farColor.toArray().map((v, i) => v * neutral[i])), farColor };
}

/** L'arbre planté en p : essence, forme, matrice, teinte et silhouette lointaine. */
export function plantOne(p, { species, shape, season, tint = null }) {
  const { size, facing, lean = 0 } = SPECIES[species];
  const slim = 0.9 + frac(p.r * 13) * 0.2;
  const wide = p.s * size[0] * slim;
  const high = p.s * size[1] * (0.92 + frac(p.r * 5.7) * 0.16);
  const turn = facing === undefined ? p.turn ?? p.r : facing + (frac(p.r * 3.1) - 0.5) * 0.7;
  const q = new THREE.Quaternion().setFromAxisAngle(UP, turn);
  if (lean) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (frac(p.r * 7.7) - 0.5) * 2 * lean));
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - 0.05, p.z), q, new THREE.Vector3(wide, high, wide));
  return { x: p.x, y: p.y, z: p.z, s: p.s, matrix, ...colorsOf(p, { species, season, tint }), wide, high, cell: farCellOf(species, shape, season) };
}

/**
 * Un maillage instancié à remplir : place pour count arbres. Le feuillage ne reçoit pas d'ombre : la sienne est déjà dans
 * ses couleurs (crownShape.js), et celle du soleil y faisait des taches noires.
 */
function instances(geo, mat, count, { shadow, isLeafy }) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  im.castShadow = shadow;
  im.receiveShadow = !isLeafy;
  im.visible = false;
  return im;
}

/** Les maillages d'une essence à un détail. (L'herbe haute ne porte pas d'ombre : son pied est peint plus sombre.) */
export function meshesOf({ species, shape, count, season }, detail, mats) {
  return partsOf(species, shape, detail, season).map(([geo, kind, shade]) => {
    const isGrass = SPECIES[species].form === 'tuft';
    const im = instances(geo, mats[kind], count, { shadow: detail === 'near' && !isGrass, isLeafy: kind === 'cards' && !isGrass });
    im.userData.isBark = kind === 'bark';
    im.userData.noOccluder = isGrass; // (de l'herbe devant les sabots ne gâche pas une photo)
    im.customDepthMaterial = treeShade(geo, shade);
    if (!isGrass) shadeAll(im); // (prêt aussi quand c'est grove.js qui allume son ombre)
    return im;
  });
}
