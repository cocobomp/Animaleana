// Mèches du contour des chèvres et des moutons vus à la ferme (furLocks.js) : le poil qui pend sous le ventre et derrière les
// cuisses, la barbiche et le toupet ; la laine qui dépasse au ventre, au poitrail et sur le front. Plus légères que celles
// d'un chien ; la face, les pattes, les cornes et la mamelle restent nettes. Les races à longues mèches (poitevine, nez noir)
// ont déjà les leurs.
import * as THREE from 'three';

import { breedKey } from '../../sim/crossBreed.js';
import { goatCardPlan } from './goatCards.js';
import { growLocks, lockPlan, withLocks } from './furLocks.js';
import { sheepCardPlan } from './sheepCards.js';

/** Mèches d'une bête, d'un triangle chacune (la laine montre ses deux faces). */
export const RUMINANT_LOCKS = 200;
/** Largeur d'une mèche rapportée à sa longueur, et ses bornes (m) : le poil en pointes, la laine en flocons. */
const HAIR = { ratio: 0.36, min: 0.01, max: 0.024 };
const WOOL = { ratio: 1.05, min: 0.022, max: 0.05 };
/** Longueur d'une mèche de laine qui dépasse, rapportée à la toison ; poil de chèvre, rapporté au sien. */
const SHOWN = { wool: 1.25, hair: 1.15 };
/** Sous le ventre, la laine dépasse moins : des flocons serrés (longs, on aurait dit des glaçons). */
const BELLY_WOOL = 0.62;

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const DOWN = new THREE.Vector3(0, -1, -0.25);
const FORE = new THREE.Vector3(0, -0.5, 1);

/** Repères du gabarit S (sheepReal.js measureSheep). */
const landOf = ({ measure: { bellyY, topY, hipZ, shZ, eyeL, kneeY: [kneeY, hockY] } }) => ({
  bellyY, topY, hipZ, shZ, kneeY, hockY, midZ: (hipZ + shZ) / 2, eyeY: eyeL.c.y, eyeZ: eyeL.c.z,
});

/** Place d'un point du tronc : sous le ventre, au poitrail, derrière les cuisses, sur le dos (0 à 1). */
function trunkPlaces(land, [, y, z], [, ny, nz]) {
  const u = (z - land.hipZ) / (land.shZ - land.hipZ);
  const h = (y - land.bellyY) / (land.topY - land.bellyY);
  return {
    under: (1 - smooth(h, 0.05, 0.35)) * (1 - smooth(ny, -0.6, 0.05)),
    chest: smooth(u, 0.9, 1.2) * smooth(nz, 0.1, 0.6),
    rump: (1 - smooth(u, -0.2, 0.05)) * (1 - smooth(nz, -0.6, 0)),
    spine: smooth(ny, 0.75, 0.97),
  };
}

/** Toupet : au-dessus des yeux, entre les oreilles. */
const crown = (land, [x, y, z]) => smooth(y, land.eyeY + 0.03, land.eyeY + 0.06) * (1 - smooth(Math.abs(x), 0.03, 0.06)) * (1 - smooth(z, land.eyeZ, land.eyeZ + 0.03));

/** Le poil d'une chèvre qui dépasse en un point, ou null. */
function goatFringe(plan, land) {
  return ({ position, normal, goatMask: [, head, leg, hoof], goatPart: [horn, udder, beard], goatEar: [ear] }) => {
    if (hoof > 0.1 || horn > 0.1 || udder > 0.05 || ear > 0.2) return null;
    if (beard > 0.3) return plan.hasBeard ? { dir: DOWN, len: plan.beard, dense: 7, lift: 0.3, droop: 0.4, roll: 0.6 } : null;
    if (head > 0.5) {
      const top = crown(land, position);
      return top > 0.2 ? { dir: FORE, len: plan.brow, dense: 2 * top, lift: 0.5, droop: 0.2, roll: 0.5 } : null;
    }
    if (leg > 0.5) {
      const behind = (1 - smooth(normal[2], -0.7, -0.1)) * smooth(position[1], land.hockY + 0.04, land.hockY + 0.14);
      return behind > 0.1 ? { dir: DOWN, len: plan.rump, dense: 1.6 * behind, lift: 0.3, droop: 0.3, roll: 1 } : null;
    }
    const { under, chest, rump, spine } = trunkPlaces(land, position, normal);
    const len = mix(plan.side, Math.max(plan.low, plan.rump), Math.max(under, rump));
    return { dir: DOWN, len, dense: 0.12 + 3 * under + 1.6 * chest + 1.8 * rump + 0.9 * spine, lift: mix(0.22, 0.5, under), droop: 0.35 * Math.max(under, chest), roll: mix(0.2, 1, Math.max(under, rump)) };
  };
}

/** La laine d'un mouton qui dépasse en un point, ou null. */
function sheepFringe(plan, land) {
  return ({ position, normal, sheepMask: [, head, leg, hoof], sheepEar: [ear] }) => {
    if (hoof > 0.1 || ear > 0.2 || leg > 0.5) return null;
    if (head > 0.5) {
      const top = crown(land, position);
      return plan.cap && top > 0.2 ? { dir: FORE, len: plan.cap, dense: 2 * top, lift: 0.75, droop: 0.2, roll: 0.5 } : null;
    }
    const { under, chest, rump, spine } = trunkPlaces(land, position, normal);
    const len = mix(plan.body, plan.low * BELLY_WOOL, under);
    return { dir: DOWN, len, dense: 0.06 + 5.5 * under + 1.4 * chest + 1.4 * rump + 0.6 * spine, lift: mix(0.5, 0.75, under), droop: 0.4 * under, roll: mix(0.4, 1, under) };
  };
}

/** sown : la race d'après laquelle les racines sont plantées, une fois pour toutes celles du même gabarit. */
const KINDS = {
  goat: { planOf: goatCardPlan, fringe: goatFringe, width: HAIR, shown: SHOWN.hair, seed: 11, sown: { breed: 'alpine', stage: 'adult', beardSize: 1 } },
  sheep: { planOf: sheepCardPlan, fringe: sheepFringe, width: WOOL, shown: SHOWN.wool, seed: 13, sown: { breed: 'merinos', stage: 'adult' } },
};

/** La mèche d'une race (B) en un point de la peau : sa longueur et sa largeur. */
function lockAt({ planOf, fringe, width, shown }, B, land) {
  const grow = fringe(planOf(B), land);
  return (root) => {
    const hair = grow(root);
    if (!hair?.len) return null;
    const len = hair.len * shown;
    return { ...hair, len, width: THREE.MathUtils.clamp(len * width.ratio, width.min, width.max) };
  };
}

/**
 * Cible de forme (cornes, tonte) allongée des sommets des mèches : ils suivent la peau à leur racine ; folds : la mèche y
 * rentre tout entière (mouton tondu).
 */
function growMorph(geo, skin, { plan, folds }) {
  const [from, to] = [skin.attributes.position, geo.attributes.position];
  return ['position', 'normal'].map((name) => {
    const source = skin.morphAttributes[name][0];
    const out = new Float32Array(to.count * 3);
    out.set(source.array.subarray(0, plan.first * 3));
    plan.roots.forEach(({ tri, w }, i) => {
      const at = (attr, c) => tri.reduce((sum, v, k) => sum + attr.getComponent(v, c) * w[k], 0);
      for (let o = (plan.first + i * 3) * 3; o < (plan.first + i * 3 + 3) * 3; o++) {
        const home = folds && name === 'position' ? at(from, o % 3) - to.array[o] : 0;
        out[o] = at(source, o % 3) + home;
      }
    });
    return new THREE.BufferAttribute(out, 3);
  });
}

/** Version réduite du loin : les triangles de lod sur les sommets de worn (une seule copie en mémoire), sans mèches. */
function reduced(worn, lod) {
  const far = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(worn.attributes)) far.setAttribute(name, attr);
  far.setIndex(lod.index);
  far.morphAttributes = worn.morphAttributes;
  far.morphTargetsRelative = true;
  far.boundingSphere = worn.boundingSphere;
  return far;
}

/**
 * Pelages { near, far } du gabarit S (goatReal.js, sheepReal.js : shapeFor) avec les mèches de la race B, gardés avec lui ;
 * null : la race a ses propres mèches longues. kind : 'goat' ou 'sheep'.
 */
export function ruminantLocks(S, B, kind) {
  if (B.long > 0.005) return null;
  const { seed, sown } = KINDS[kind];
  S.fringes ??= { races: new Map(), store: new Map() };
  const { races, store } = S.fringes;
  const key = `${breedKey(B)}|${B.stage}|${!!B.buck}`;
  if (races.has(key)) return races.get(key);
  const land = landOf(S);
  const { normal, ...shared } = S.geo.attributes;
  S.fringes.plan ??= lockPlan({ attributes: shared, index: S.geo.index.array, rest: 'position', isTwoSided: true, at: lockAt(KINDS[kind], sown, land), count: RUMINANT_LOCKS, seed });
  const { plan } = S.fringes;
  const long = growLocks(S.geo, plan, lockAt(KINDS[kind], B, land));
  const worn = withLocks(long, plan, store);
  const [dPos, dNrm] = growMorph(long, S.geo, { plan, folds: kind === 'sheep' });
  Object.assign(worn.morphAttributes, { position: [dPos], normal: [dNrm] });
  worn.morphTargetsRelative = true;
  const coats = { near: worn, far: S.lodGeo && reduced(worn, S.lodGeo) };
  races.set(key, coats);
  return coats;
}
