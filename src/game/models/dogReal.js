// Chiens réalistes : deux modèles d'artistes pour toutes les races (src/sim/dogLook.js) — le shiba inu de
// quander (Sketchfab, CC-BY 4.0) pour les chiens moyens et grands, le jack russell de FainoDS (Sketchfab, CC-BY 4.0)
// pour les petits —, préparés et animés pour le jeu (public/models/dog_shiba.glb, dog_jack.glb ; tools/chien/).
//
// Comme le cheval réaliste (horseReal.js), le GLB n'est qu'une source : à son arrivée on en tire une fois pour toutes
// la géométrie de repos (flottants, repère du chien), le squelette, les clips et les repères du corps. Chaque race a
// sa géométrie, partagée par les chiens de cette race : les os sont déplacés (membres, dos, encolure, museau, tête,
// oreilles, queue) et la peau les suit, le poil long épaissit la silhouette. Chaque chien a son squelette, ses
// matières (robe peinte par le shader de dogCoat.js) et son mixeur d'animations.
//
// Interface : la même que le chien procédural (animalModel.js), qui reste le modèle de repli tant que le GLB n'est
// pas là. Repère : regard vers +Z, y vers le haut, origine au sol sous le milieu du corps ; chien « de taille 1 »
// (garrot 0,57 m, un labrador), l'échelle de la race est appliquée par AnimalEntity.

import * as THREE from 'three';
import { getModel } from '../assets.js';
import { gfx } from '../gfx.js';
import { CONTACT_LIFT, CONTACT_OFFSET } from './contactOffset.js';
import { horseView } from './horseReal.js';
import { isCross } from '../../sim/crossBreed.js';
import { dogBuild, DOG_BUILDS, dogModelOf } from '../../sim/dogLook.js';
import { coatPlan, makeCoatUniforms, makeLandUniforms, setCoat, coatMaterial, furLow, furDetail, COAT_ROUGH_DRY } from './dogCoat.js';
import { giveBelly } from './roundBelly.js';
import { giveFarBody } from './farBody.js';
import { farPlaces, sheetsAfter } from './farBodyPlaces.js';
import { pendantEars, earSkullHide, buildPendantEars, faceShape, buildPompons } from './dogParts.js';
import { dogFurPlan, makeDogShells } from './dogFur.js';
import { makeDogCards } from './dogCards.js';
import { dogLocks, dogLockShare } from './dogLocks.js';
import { freeCardShapes } from './furCards.js';
import { loadDogRelief, reliefParams } from './dogRelief.js';
import { lidShape, markLids } from './dogEyes.js';
import { closedLids } from './dogLids.js';
import { paintNose } from './dogNose.js';
import { findClaws, measureFeet, trimClaws } from './dogFeet.js';
import { DogTongue } from './dogTongue.js';
import { applyCorps } from './dogCorps.js';
import { applyForme, formeNose, formeShare, readFormes, smoothBelly } from './dogForme.js';
import { restSeedOf } from './ruminantRest.js';
import { sculptDogHead, withoutTexels } from './dogSculpt.js';
import { neckShave, shaveCoat } from './dogShave.js';
import { curlPose, layCurl } from './dogSleep.js';
import { shapeTail, tailLength } from './dogTail.js';
import { drawLocks, skinCount } from './furLocks.js';
import { FUR_SHELL_DIST, furShellCount, furShellCut, makeFurUniforms } from './furShells.js';
import { giveMarks, setMarks } from './ownMarks.js';
import { petSkin } from './petSkin.js';

/** Clés des deux GLB (assets.js) : jamais « dog » (gltfAnimal.js le prendrait pour un animal GLB générique). */
export const REAL_DOG_KEYS = { shiba: 'dog_shiba', jack: 'dog_jack' };
/** Version réduite au-delà de cette distance à la caméra (m, divisée par la taille du chien) ; hystérésis 10 %. */
export const DOG_LOD_DIST = { low: 6, high: 16 };
/** Chien hors du champ : animé une image sur OFFSCREEN_STEP, avec le temps cumulé (comme le cheval). */
export const OFFSCREEN_STEP = 3;
/** Vitesses « naturelles » des allures (m/s, chien de taille 1) si le GLB ne les donne pas. */
export const NATURAL_SPEED = { walk: 0.95, trot: 2.4, run: 5.9 };

const MOVING = ['walk', 'trot', 'run'];
const LEG_KEYS = [['FL', 'L', true], ['FR', 'R', true], ['HL', 'L', false], ['HR', 'R', false]];
const LEG_BONES = { front: ['humerus', 'radius', 'metacarpus', 'toes'], hind: ['femur', 'tibia', 'metatarsus', 'htoes'] };

// Ce qui garde sa couleur d'origine dans la texture (yeux, dents, truffe, langue, coussinets), par modèle.
const MODEL = {
  shiba: {
    keep: { pads: 0.04, pink: true, uv: [[0, 0, 0.255, 0.13], [0.42, 0, 0.9, 0.1]], nose: [0.032, 0.3] },
    grain: 1,
  },
  jack: {
    keep: { dark: 0.02, pink: true, nose: [0.032, 0.25], darkLips: true },
    grain: 0.55,
    // (grain tiré de la texture sans ses plaques blanc et feu : voir furDetail)
    detail: true,
  },
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const _v = V();
const _w = V();
const _u = V();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

// Rugosité du pelage sec selon la robe (dogCoat.js : jamais sous COAT_ROUGH_DRY).
const ROUGH_RINGLETS = 0.86;
const ROUGH_DARK = COAT_ROUGH_DRY;
const ROUGH_SHEEN = 0.74;
const ROUGH_PLAIN = 0.82;

/** Rugosité du pelage : bouclettes mates, robe noire un peu lustrée, brune ou bringée foncée à peine. */
function coatRoughness(B, plan) {
  if (B.ringlets) return ROUGH_RINGLETS;
  if (plan.dark) return ROUGH_DARK;
  if (plan.sheen) return ROUGH_SHEEN;
  return ROUGH_PLAIN;
}

/** Rayon de la zone gonflée autour de chaque œil, rapporté à la demi-distance entre les yeux. */
const EYE_BULGE_R = 0.62;

/** Gonfle les deux yeux de k (0,2 : 20 % au centre), en douceur jusqu'au bord de la zone (pts : points de la race). */
function eyeBulge({ H, I, total, get, set, p }, k) {
  const eyes = [H[I('eyeL')], H[I('eyeR')]].map((e) => e.clone());
  const R = (eyes[0].distanceTo(eyes[1]) / 2) * EYE_BULGE_R;
  for (let j = 0; j < total; j++) {
    get(j, p);
    for (const c of eyes) {
      const dist = p.distanceTo(c);
      if (dist >= R) continue;
      const f = 1 - dist / R;
      p.sub(c).multiplyScalar(1 + k * f * f * (3 - 2 * f)).add(c);
    }
    set(j, p);
  }
}

/**
 * Yeux des adultes, rapportés à ceux du modèle (part en moins au centre) : ceux du jack, un globe à part, lui
 * faisaient un regard de peluche.
 */
const ADULT_EYE = { shiba: -0.06, jack: 0 };
/** Paupières closes : rotation (rad) depuis l'œil grand ouvert (dogEyes.js) ; au-delà, elles rentrent dans le globe. */
const LID_SHUT = { upper: 1.05, lower: -0.5 };
/** Globe du jack et orbite autour de lui : taille gardée, puis fondu jusqu'à tant de rayons du globe. */
const JACK_GLOBE = 0.8;
const JACK_ORBIT = 2.8;
/** Truffe des deux modèles trop grosse (6 cm de large pour un chien de 57 cm) : part en moins, et rayon du fondu. */
const NOSE_SHRINK = { shiba: 0.25, jack: 0.24 };
const NOSE_FADE = 2.3;
const NOSE_FORME = { shiba: 0.12, jack: 0 };
const NOSE_PUPPY = 0.1;
/** Texel des vibrisses et des cils du shiba (u0, v0, u1, v1) : un trait clair au-dessus de l'œil. */
const SHIBA_WHISKERS = [0.4035, 0.0195, 0.408, 0.09];
/** Part de l'élargissement du museau que garde la truffe (labrador : un museau large, pas une truffe d'ours). */
const NOSE_WIDEN = 0.2;

/** Rétrécit les globes du jack (chiots compris), leurs paupières et l'orbite d'un même geste (aucun jour autour du globe). */
function globeShrink({ H, I, n, total, ne, get, set, p }) {
  for (const [name, other] of [['eyeL', 'eyeR'], ['eyeR', 'eyeL']]) {
    const c = H[I(name)].clone();
    const far = H[I(other)];
    let r = 0;
    for (let j = total - ne; j < total; j++) {
      get(j, p);
      if (p.distanceToSquared(c) < p.distanceToSquared(far)) r = Math.max(r, p.distanceTo(c));
    }
    const R = Math.min(r * JACK_ORBIT, c.distanceTo(far) * 0.95);
    for (let j = 0; j < total; j++) {
      if (j >= n && j < total - ne) continue;
      get(j, p);
      const dist = p.distanceTo(c);
      if (dist >= R) continue;
      p.sub(c).multiplyScalar(1 - (1 - JACK_GLOBE) * (1 - smooth(r * 1.1, R, dist))).add(c);
      set(j, p);
    }
  }
}

/** Raccourcissement du museau du shiba : départ et plein effet, en part de la distance de l'œil au bout du nez. */
const SNOUT_RAMP = [0.16, 0.5];

/**
 * Part du raccourcissement à la distance t de l'œil (1 au bout du nez) : nulle sur les paupières — tirées en arrière
 * avec le museau, elles laissaient sortir le globe du boxer et des chiots —, puis de pente régulière, sans repli.
 */
function snoutRamp(t) {
  const [a, b] = SNOUT_RAMP;
  const middle = (a + b) / 2;
  if (t >= b) return (t - middle) / (1 - middle);
  const u = Math.max(0, (t - a) / (b - a));
  return ((b - a) * u * u * u * (1 - u / 2)) / (1 - middle);
}

/** Rétrécit la truffe et le bout du museau autour d'elle (pts : points du modèle au repos, avant toute déformation). */
function noseShrink(base, B, { n, get, set, p }) {
  const [r] = base.cfg.keep.nose;
  const keepLips = base.kind === 'jack' || B.beard > 0;
  const c = base.land.nose.clone();
  c.z -= r * 0.4;
  // (tête remodelée : la forme agrandit aussi la truffe ; chiot : elle est plus petite, pas seulement sa peinture)
  const shrink = NOSE_SHRINK[base.kind] + (B.forme ? NOSE_FORME[base.kind] + (B.puppy ? NOSE_PUPPY : 0) : 0);
  for (let j = 0; j < n; j++) {
    get(j, p);
    const dist = p.distanceTo(c);
    if (dist >= r * NOSE_FADE) continue;
    // (jack et barbus : les lèvres, sous la truffe, restent où elles sont — tirées vers elle, elles ouvraient la bouche ;
    // les autres races du shiba : elles suivent, sinon les dents du boxer se voyaient)
    const above = keepLips ? smooth(c.y - r * 1.4, c.y - r * 0.5, p.y) : 1;
    p.sub(c).multiplyScalar(1 - shrink * above * (1 - smooth(r * 0.9, r * NOSE_FADE, dist))).add(c);
    set(j, p);
  }
}

// ------------------------------------------------------------------ données de repos (une fois par GLB)

/**
 * Géométrie, squelette, clips et repères de repos tirés d'un GLB de chien, dans le repère du chien (flottants : les
 * positions du fichier sont quantifiées, c'est le squelette qui les remet à l'échelle). Gardé dans gltf.userData.
 */
export function realDogBase(gltf, kind) {
  if (gltf.userData.dogBase) return gltf.userData.dogBase;
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const toDog = scene.matrixWorld.clone().invert();
  const meshes = [];
  const lods = [];
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const lod = o.userData.lod || o.parent?.userData?.lod || /dog_lod/.test(o.name) || /dog_lod/.test(o.parent?.name ?? '');
    (lod ? lods : meshes).push(o);
  });
  const master = meshes.find((m) => m.material.name === 'dog_coat') ?? meshes[0];
  const bones = master.skeleton.bones;
  const names = bones.map((b) => b.name);
  const index = new Map(names.map((n, i) => [n, i]));
  const nb = bones.length;
  const restW = bones.map((b) => new THREE.Matrix4().multiplyMatrices(toDog, b.matrixWorld));
  const heads = restW.map((m) => V().setFromMatrixPosition(m));
  const rotW = restW.map((m) => new THREE.Quaternion().setFromRotationMatrix(m));
  const parent = bones.map((b) => (b.parent?.isBone && index.has(b.parent.name) ? index.get(b.parent.name) : -1));
  const B = (n) => index.get(n) ?? -1;

  // Primitives : pelage (et yeux du jack), position et normale de repos, peau ramenée aux os du squelette maître.
  const prims = {};
  let formes = {};
  const bm = new THREE.Matrix4();
  const acc = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  for (const mesh of meshes) {
    const role = mesh.material.name === 'dog_eye' ? 'eye' : 'coat';
    const g = mesh.geometry;
    const n = g.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const uv = new Float32Array(n * 2);
    const sk = mesh.skeleton;
    const remap = sk.bones.map((b) => index.get(b.name) ?? 0);
    const sIdx = g.attributes.skinIndex;
    const sWgt = g.attributes.skinWeight;
    const toM = new THREE.Matrix4().multiplyMatrices(toDog, mesh.matrixWorld);
    for (let i = 0; i < n; i++) {
      acc.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      let tot = 0;
      for (let k = 0; k < 4; k++) {
        const w = sWgt.getComponent(i, k);
        const bi = sIdx.getComponent(i, k);
        si[i * 4 + k] = remap[bi];
        sw[i * 4 + k] = w;
        tot += w;
        if (w <= 0) continue;
        bm.multiplyMatrices(sk.bones[bi].matrixWorld, sk.boneInverses[bi]);
        for (let e = 0; e < 16; e++) acc.elements[e] += bm.elements[e] * w;
      }
      for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot || 1;
      _m.multiplyMatrices(toM, mesh.bindMatrixInverse).multiply(acc).multiply(mesh.bindMatrix);
      _v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(_m);
      pos.set([_v.x, _v.y, _v.z], i * 3);
      nm.getNormalMatrix(_m);
      _w.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
      nrm.set([_w.x, _w.y, _w.z], i * 3);
      if (g.attributes.uv) uv.set([g.attributes.uv.getX(i), g.attributes.uv.getY(i)], i * 2);
    }
    prims[role] = { pos, nrm, si, sw, uv, index: Uint32Array.from(g.index.array), count: n, material: mesh.material };
    if (role === 'coat') formes = readFormes(g, scene.userData.formes);
  }
  for (const mesh of lods) {
    const role = mesh.material.name === 'dog_eye' ? 'eye' : 'coat';
    const p = prims[role];
    if (p && mesh.geometry.attributes.position.count === p.count && mesh.geometry.index) p.lodIndex = Uint32Array.from(mesh.geometry.index.array);
  }
  // Vibrisses des sourcils du shiba : trois lames sombres et raides au-dessus de chaque œil, de longs cils de dessin animé.
  if (kind === 'shiba') {
    const p = prims.coat;
    p.index = withoutTexels(p.index, p.uv, SHIBA_WHISKERS);
    if (p.lodIndex) p.lodIndex = withoutTexels(p.lodIndex, p.uv, SHIBA_WHISKERS);
  }

  // Ensembles d'os : membres (dans l'ordre de l'interface), oreilles, queue, encolure, tête et ses descendants.
  const desc = (i, set = new Set()) => {
    set.add(i);
    for (let k = 0; k < nb; k++) if (parent[k] === i) desc(k, set);
    return set;
  };
  const legSets = LEG_KEYS.map(([, s, front]) => new Set((front ? LEG_BONES.front : LEG_BONES.hind).map((b) => B(b + s))));
  const earSets = ['L', 'R'].map((s) => new Set([B('ear1' + s), B('ear2' + s)].filter((i) => i >= 0)));
  const ear2 = ['L', 'R'].map((s) => B('ear2' + s));
  const tailBones = [];
  for (let k = 1; B('tail' + k) >= 0; k++) tailBones.push(B('tail' + k));
  const tailSet = new Set(tailBones);
  const headSet = desc(B('head'));
  const neckSet = new Set([B('neck1'), B('neck2')]);
  const eyeSet = new Set([B('eyeL'), B('eyeR'), ...['lidUL', 'lidDL', 'lidUR', 'lidDR', 'lidU2L', 'lidD2L', 'lidU2R', 'lidD2R'].map(B)].filter((i) => i >= 0));
  const noseOut = new Set([...earSets[0], ...earSets[1], ...eyeSet]);
  const boneOf = (sets) => {
    const out = new Int8Array(nb).fill(-1);
    sets.forEach((s, j) => s.forEach((i) => { if (i >= 0) out[i] = j; }));
    return out;
  };
  const legOfBone = boneOf(legSets);

  // Appartenance de chaque sommet (pelage) : membres, oreilles, queue, tête, encolure.
  const coat = prims.coat;
  const n = coat.count;
  const W = {
    leg: new Float32Array(n * 4), limb: new Float32Array(n), ear: new Float32Array(n * 2), ear2: new Float32Array(n * 2),
    tail: new Float32Array(n), head: new Float32Array(n), neck: new Float32Array(n), nose: new Float32Array(n),
  };
  const part = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const w = coat.sw[i * 4 + k];
      if (!w) continue;
      const b = coat.si[i * 4 + k];
      const l = legOfBone[b];
      if (l >= 0) W.leg[i * 4 + l] += w;
      if (earSets[0].has(b)) W.ear[i * 2] += w;
      if (earSets[1].has(b)) W.ear[i * 2 + 1] += w;
      if (b === ear2[0]) W.ear2[i * 2] += w;
      if (b === ear2[1]) W.ear2[i * 2 + 1] += w;
      if (tailSet.has(b)) W.tail[i] += w;
      if (headSet.has(b)) W.head[i] += w;
      if (neckSet.has(b)) W.neck[i] += w;
      if (headSet.has(b) && !noseOut.has(b)) W.nose[i] += w;
    }
    // (jack : le dessous du tronc, entre les membres, ne suit pas leur raccourcissement — une pointe pendait sous le
    // ventre du carlin et du bouledogue —, et le blanc du dessous n'y fait plus une pastille isolée ; les poses, elles,
    // gardent les poids du squelette)
    const belly = kind === 'jack' && coat.pos[i * 3 + 1] > 0.15 ? smooth(-0.27, -0.21, coat.pos[i * 3 + 2]) * (1 - smooth(-0.03, 0.05, coat.pos[i * 3 + 2])) : 0;
    W.limb[i] = 1 - belly * (1 - smooth(0.035, 0.07, Math.abs(coat.pos[i * 3])));
    const legSum = Math.min(1, W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3]);
    // (jack : les poids par diffusion de chaleur débordent des membres sur les flancs et le ventre ; pris tels quels,
    // le tronc des masques de la robe suivait ces débords — plaques claires et foncées à bords dentelés sur les
    // robes unies — et le ventre mesuré remontait sur le dos)
    const legPart = kind === 'jack' ? smooth(0.3, 0.75, legSum * W.limb[i]) : legSum;
    part.set([Math.min(1, W.ear[i * 2] + W.ear[i * 2 + 1]), W.tail[i], W.head[i], legPart], i * 4);
  }
  // (robe : la tête comprend tout ce qui est devant l'os de la tête et au-dessus de la mâchoire, même porté par
  // l'encolure — chez le jack, le crâne l'est en partie)
  {
    const hz = heads[B('head')].z;
    let jaw = Infinity;
    for (let i = 0; i < n; i++) if (W.head[i] > 0.9) jaw = Math.min(jaw, coat.pos[i * 3 + 1]);
    for (let i = 0; i < n; i++) {
      const y = coat.pos[i * 3 + 1];
      const z = coat.pos[i * 3 + 2];
      const g = smooth(hz - 0.05, hz + 0.01, z) * smooth(jaw - 0.01, jaw + 0.02, y) * (1 - part[i * 4 + 3]) * (1 - W.tail[i]);
      part[i * 4 + 2] = Math.max(part[i * 4 + 2], g);
    }
  }
  // Os : à quel membre, oreille, à la queue, à la tête (pour déplacer leurs articulations comme la peau).
  const boneW = names.map((nm_, i) => ({
    leg: legOfBone[i], ear: earSets[0].has(i) ? 0 : earSets[1].has(i) ? 1 : -1, ear2: ear2.indexOf(i),
    tail: tailSet.has(i), head: headSet.has(i), neck: neckSet.has(i), nose: headSet.has(i) && !noseOut.has(i),
  }));

  // Repères du corps au repos.
  const hipZ = (heads[B('femurL')].z + heads[B('femurR')].z) / 2;
  const shZ = (heads[B('humerusL')].z + heads[B('humerusR')].z) / 2;
  let bellyY = Infinity;
  let topY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let noseZ = -Infinity;
  let nose = V();
  let tailTipZ = Infinity;
  const z0 = hipZ + 0.25 * (shZ - hipZ);
  const z1 = shZ - 0.25 * (shZ - hipZ);
  for (let i = 0; i < n; i++) {
    const x = coat.pos[i * 3];
    const y = coat.pos[i * 3 + 1];
    const z = coat.pos[i * 3 + 2];
    if (W.nose[i] > 0.5 && z > noseZ) {
      noseZ = z;
      nose = V(x, y, z);
    }
    if (W.tail[i] > 0.5) tailTipZ = Math.min(tailTipZ, z);
    if (part[i * 4 + 3] < 0.05 && W.tail[i] < 0.05 && W.head[i] < 0.05 && W.neck[i] < 0.5 && z > z0 && z < z1) {
      bellyY = Math.min(bellyY, y);
      topY = Math.max(topY, y);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
  }
  // (ventre : aussi le plus bas de la ligne médiane, quels que soient les poids — ceux du jack débordent des membres)
  {
    const mx = (minX + maxX) / 2;
    for (let i = 0; i < n; i++) {
      const z = coat.pos[i * 3 + 2];
      if (z <= z0 || z >= z1 || W.head[i] > 0.05 || W.tail[i] > 0.05) continue;
      if (Math.abs(coat.pos[i * 3] - mx) < 0.035) bellyY = Math.min(bellyY, coat.pos[i * 3 + 1]);
    }
  }
  const eyeL = heads[B('eyeL')];
  const eyeR = heads[B('eyeR')];
  const land = {
    hipZ, shZ, bellyY, topY, midX: (minX + maxX) / 2, halfW: (maxX - minX) / 2,
    head: heads[B('head')].clone(), noseZ, nose,
    eyeX: Math.abs(eyeL.x - eyeR.x) / 2, eyeY: (eyeL.y + eyeR.y) / 2, eyeZ: (eyeL.z + eyeR.z) / 2,
    elbowY: (heads[B('radiusL')].y + heads[B('radiusR')].y) / 2,
    tailTipZ, tailBaseZ: tailBones.length ? heads[tailBones[0]].z : hipZ,
    neckZ: (heads[B('neck1')].z + heads[B('head')].z) / 2,
  };
  // Bouts des oreilles (le plus loin de l'os de la tête : pointe d'une oreille dressée, bout du lambeau replié) et
  // bout de la queue.
  const earTip = [0, 1].map((s) => {
    const f = heads[B('head')];
    let best = f.clone();
    let bd = -1;
    for (let i = 0; i < n; i++) {
      if (W.ear[i * 2 + s] < 0.5) continue;
      const d = _v.fromArray(coat.pos, i * 3).distanceTo(f);
      if (d > bd) {
        bd = d;
        best = _v.clone();
      }
    }
    return best;
  });
  const tailTip = (() => {
    let best = tailBones.length ? heads[tailBones[tailBones.length - 1]].clone() : V(0, land.topY, hipZ - 0.1);
    let bd = -1;
    const t0 = tailBones.length ? heads[tailBones[0]] : best;
    for (let i = 0; i < n; i++) {
      if (W.tail[i] < 0.6) continue;
      const d = _v.fromArray(coat.pos, i * 3).distanceTo(t0);
      if (d > bd) {
        bd = d;
        best = _v.clone();
      }
    }
    return best;
  })();

  // Lambeau entier de l'oreille repliée du jack (rentré dans le crâne sous les oreilles dressées) : tout ce qui dépasse
  // du plan tangent au crâne à la racine de l'oreille, jusqu'à 1,4 fois sa longueur. (Les poids des oreilles du
  // squelette automatique n'en couvrent que le milieu : le bord et le pli restaient sur la tête, froissés.)
  // Chaque sommet du lambeau a une place cachée : sous la peau du crâne, dans sa direction depuis le centre de la tête
  // (3 mm sous le sommet du crâne le plus proche de cette direction). Le lambeau y est mis avant la déformation de la
  // race, qu'il suit alors comme le crâne. (Ramené sur un seul point, il tirait de longues lames et plissait la tête
  // là où il touche la joue.)
  const earFlap = kind !== 'jack' ? null : (() => {
    const hc = heads[B('head')].clone().lerp(V(land.midX, land.eyeY, land.eyeZ), 0.5);
    const out = [0, 1].map((s) => {
      const b1 = B(s === 0 ? 'ear1L' : 'ear1R');
      if (b1 < 0) return null;
      const root = heads[b1];
      const nrm = root.clone().sub(heads[B('head')]).normalize();
      const L = earTip[s].distanceTo(root);
      const ids = [];
      const cs = [];
      const tipP = earTip[s];
      for (let i = 0; i < n; i++) {
        _v.fromArray(coat.pos, i * 3);
        if (Math.sign(_v.x - land.midX) !== (s === 0 ? 1 : -1)) continue;
        // (le bout du lambeau, qui retombe contre la tempe, passe un peu sous le plan : pris aussi près du bout,
        // comme ce que le squelette automatique a pesé sur l'oreille)
        const nearTip = 1 - smooth(0.25 * L, 0.45 * L, _v.distanceTo(tipP));
        const d = _v.sub(root).dot(nrm);
        if (_v.length() > 1.4 * L) continue;
        const c = Math.max(smooth(0.002, 0.014, d), nearTip * smooth(-0.008, -0.003, d), W.ear[i * 2 + s] > 0.5 ? 1 : 0);
        if (c <= 0) continue;
        ids.push(i);
        cs.push(c);
      }
      return { ids: Uint32Array.from(ids), c: Float32Array.from(cs), hide: new Float32Array(ids.length * 3) };
    });
    const inFlap = new Uint8Array(n);
    for (const F of out) if (F) for (const i of F.ids) inFlap[i] = 1;
    // sommets du crâne (tête, ni oreilles ni lambeau) : direction et distance depuis le centre de la tête
    const skull = [];
    for (let i = 0; i < n; i++) {
      if (inFlap[i] || W.head[i] < 0.5 || W.ear[i * 2] + W.ear[i * 2 + 1] > 0.05) continue;
      _v.fromArray(coat.pos, i * 3).sub(hc);
      const r = _v.length();
      skull.push([_v.x / r, _v.y / r, _v.z / r, r]);
    }
    for (const F of out) {
      if (!F) continue;
      for (let k = 0; k < F.ids.length; k++) {
        _v.fromArray(coat.pos, F.ids[k] * 3).sub(hc);
        const r = _v.length();
        _v.multiplyScalar(1 / r);
        let best = r;
        let bc = 0.9;
        for (const q of skull) {
          const c = _v.x * q[0] + _v.y * q[1] + _v.z * q[2];
          if (c > bc) {
            bc = c;
            best = q[3];
          }
        }
        _w.copy(hc).addScaledVector(_v, Math.min(r, best) - 0.003);
        F.hide.set([_w.x, _w.y, _w.z], k * 3);
      }
    }
    return out;
  })();

  // Zone de la texture des oreilles d'origine (pelage des coques des oreilles dressées du jack).
  const earUv = [0, 1].map((s) => {
    const r = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      if (W.ear[i * 2 + s] < 0.6) continue;
      const u = coat.uv[i * 2];
      const v = coat.uv[i * 2 + 1];
      r[0] = Math.min(r[0], u);
      r[1] = Math.min(r[1], v);
      r[2] = Math.max(r[2], u);
      r[3] = Math.max(r[3], v);
    }
    // (on ne garde que le milieu : les bords de la zone touchent d'autres morceaux de la texture)
    const cu = (r[0] + r[2]) / 2;
    const cv = (r[1] + r[3]) / 2;
    return Number.isFinite(cu) ? [cu - (r[2] - r[0]) * 0.18, cv - (r[3] - r[1]) * 0.18, cu + (r[2] - r[0]) * 0.18, cv + (r[3] - r[1]) * 0.18] : [0.5, 0.5, 0.5, 0.5];
  });

  // Normales de repos recalculées (soudées par position) : référence pour celles des races.
  coat.weld = weldGroups(coat.pos, n);
  coat.nrmCalc = weldedNormals(coat.pos, coat.index, coat.weld, n);

  // Clips : allures, poses, transitions ; pose de la queue enroulée du shiba ; os à translation animée.
  const clips = {};
  let tailPose = null;
  const transBones = new Set();
  for (const c of gltf.animations) {
    if (c.name === 'pose_tail') {
      tailPose = {};
      for (const t of c.tracks) {
        const [bn] = t.name.split('.');
        tailPose[bn] = new THREE.Quaternion().fromArray(t.values, 0);
      }
      continue;
    }
    for (const t of c.tracks) if (t.name.endsWith('.position')) transBones.add(t.name.split('.')[0]);
    clips[c.name] = c;
  }
  const ext = gltf.scene.userData?.dog ?? {};
  const base = {
    formes,
    kind, names, index, parent, heads, rotW, restW, prims, W, part, boneW, land, earTip, earUv, earFlap, tailTip, tailBones, clips,
    tailPose, transBones: [...transBones].map((nm_) => index.get(nm_)).filter((i) => i !== undefined),
    natural: { ...NATURAL_SPEED, ...(ext.naturalSpeeds ?? {}) },
    // (gabarits du GLB : clips refaits pour des membres raccourcis ou allongés — « walk_court », « sit_long »…)
    gabarits: ext.gabarits ?? {},
    cfg: MODEL[kind],
  };
  // Oreilles d'origine effacées du crâne : droites du shiba pour les races aux oreilles modelées, lambeau du jack
  // (places cachées sur une surface de crâne interpolée, dogParts.js : remplacent celles calculées plus haut).
  base.earHide = earSkullHide(base, earFlap);
  if (earFlap) base.earFlap = base.earHide;
  // Attributs communs à toutes les races (robe) : position de repos d'origine, appartenance, grain du poil.
  const low = furLow(coat.material.map?.image, coat.uv, coat.pos, coat.index, n);
  base.means = low.none ? null : { lo: low.lo, hi: low.hi };
  base.detail = MODEL[kind].detail ? furDetail(coat.material.map?.image) : null;
  base.low = low.low;
  base.attrs = {
    cmpRest: new THREE.BufferAttribute(coat.pos.slice(), 3),
    cmpPart: new THREE.BufferAttribute(part, 4),
    cmpLow: new THREE.BufferAttribute(withLips(low.low, base), 2),
  };
  if (prims.eye) {
    const ne = prims.eye.count;
    const ep = new Float32Array(ne * 4);
    for (let i = 0; i < ne; i++) ep[i * 4 + 2] = 1;
    base.eyeAttrs = {
      cmpRest: new THREE.BufferAttribute(prims.eye.pos.slice(), 3),
      cmpPart: new THREE.BufferAttribute(ep, 4),
      cmpLow: new THREE.BufferAttribute(new Float32Array(ne), 1),
    };
  }
  base.landUniforms = makeLandUniforms(land);
  base.claws = kind === 'shiba' ? findClaws(coat) : [];
  // (doigts et griffes peints : pieds lisses du jack seulement)
  const feet = kind === 'jack' ? measureFeet(heads, index, coat.pos) : null;
  if (feet) {
    base.landUniforms.cFeet.value = feet;
    base.landUniforms.cFeetK.value = 1;
  }
  loadDogRelief(base.landUniforms, kind);
  // Les textures du GLB sont partagées par tous les chiens : jamais libérées avec l'un d'eux.
  for (const p of Object.values(prims)) if (p.material.map) p.material.map.userData.shared = true;
  gltf.userData.dogBase = base;
  return base;
}

/** Sommets confondus (au dixième de millimètre) : un numéro de groupe par sommet. */
function weldGroups(pos, n) {
  const key = new Map();
  const grp = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = key.size;
      key.set(k, id);
    }
    grp[i] = id;
  }
  return grp;
}

/**
 * Queue plus courte ou plus longue (tailLength), plus fine ou plus épaisse (B.tailThick), pour deformDog : autour de
 * la chaîne de ses os. Chaque sommet est projeté sur les segments des os de la queue qui le portent (moyenne pondérée
 * par la peau : pas de saut d'un os à l'autre) ; la ligne médiane est mise à l'échelle depuis la base (longueur, la
 * courbe garde sa forme), l'écart à la ligne médiane par une matrice de section propre à chaque os, interpolée le long
 * de la queue (épaisseur ; amincie, la section aplatie du panache est ramenée vers un cercle de même aire). Les deux
 * s'installent sur le premier tiers (la base reste soudée à la croupe). Modifie P (pelage) et H (articulations) ;
 * renvoie la distance de chaque sommet de la queue à sa ligne médiane (0 hors de la queue).
 */
function tailShape(base, B, P, H, n, wTail) {
  const rad = new Float32Array(n);
  const frac = new Float32Array(n);
  const mid = new Float32Array(n * 3);
  const long = tailLength(B, base.kind);
  const tb = base.tailBones;
  const m = tb.length;
  const coat = base.prims.coat;
  const last = tb[m - 1];
  const C = tb.map((i) => H[i].clone());
  C.push(base.tailTip.clone().add(H[last]).sub(base.heads[last]));
  const C0 = C[0];
  const seg = [];
  let tot = 0;
  for (let k = 0; k < m; k++) {
    const e = C[k + 1].clone().sub(C[k]);
    const len = Math.max(1e-6, e.length());
    e.divideScalar(len);
    const u = Math.abs(e.y) < 0.9 ? V(0, 1, 0).cross(e).normalize() : V(1, 0, 0).cross(e).normalize();
    seg.push({ e, u, v: e.clone().cross(u), len, s0: tot });
    tot += len;
  }
  const slot = new Map(tb.map((b, k) => [b, k]));
  const wk = new Float32Array(m);
  const tk = new Float32Array(m);
  const x = V();
  const q = V();
  const o = V();
  // Projection du sommet i : q (ligne médiane), o (écart), wk/tk (part et position sur chaque os) ; renvoie
  // l'abscisse curviligne depuis la base (-1 : pas porté par la queue).
  const project = (i) => {
    wk.fill(0);
    let sw = 0;
    for (let c = 0; c < 4; c++) {
      const k = slot.get(coat.si[i * 4 + c]);
      if (k === undefined) continue;
      wk[k] += coat.sw[i * 4 + c];
      sw += coat.sw[i * 4 + c];
    }
    if (!(sw > 0)) return -1;
    x.fromArray(P, i * 3);
    q.set(0, 0, 0);
    let s = 0;
    for (let k = 0; k < m; k++) {
      if (!wk[k]) continue;
      wk[k] /= sw;
      const S = seg[k];
      const t = clamp(_u.copy(x).sub(C[k]).dot(S.e) / S.len, 0, 1);
      tk[k] = t;
      q.addScaledVector(_u.copy(C[k]).addScaledVector(S.e, t * S.len), wk[k]);
      s += wk[k] * (S.s0 + t * S.len);
    }
    o.copy(x).sub(q);
    return s;
  };
  // Section de chaque os : axes principaux de l'écart (dans le plan perpendiculaire à l'os).
  const cov = Array.from({ length: m }, () => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) {
    if (wTail(i) < 0.9 || project(i) < 0) continue;
    for (let k = 0; k < m; k++) {
      if (wk[k] < 0.6) continue;
      const a = o.dot(seg[k].u);
      const b = o.dot(seg[k].v);
      const c = cov[k];
      c[0] += a * a;
      c[1] += a * b;
      c[2] += b * b;
      c[3]++;
    }
  }
  const th = B.tailThick;
  // (arrondi : complet à tailThick 0,6 et moins ; ou selon le port, B.tailRound — le panache du golden, aminci pour
  // être arrondi, devenait une lanière plate et fine : il garde son épaisseur, sa section s'arrondit à aire égale)
  const ro = Math.max(clamp((1 - th) / 0.4, 0, 1), B.tailRound ?? 0);
  const Sk = seg.map((S, k) => {
    const [a0, b0, c0, cnt] = cov[k];
    const M = new THREE.Matrix3();
    const E = S.e;
    let fM = th;
    let fN = th;
    let Ma = S.u;
    if (cnt >= 8) {
      const a = a0 / cnt;
      const b = b0 / cnt;
      const c = c0 / cnt;
      const ang = 0.5 * Math.atan2(2 * b, a - c);
      const r = Math.sqrt(((a - c) / 2) ** 2 + b * b);
      const l1 = (a + c) / 2 + r;
      const l2 = Math.max(1e-12, (a + c) / 2 - r);
      Ma = S.u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(S.v, Math.sin(ang));
      const ratio = clamp(Math.sqrt(l2 / Math.max(l1, 1e-12)), 0.15, 1);
      fM = th * ratio ** (0.5 * ro);
      fN = th * ratio ** (-0.5 * ro);
    }
    const Na = E.clone().cross(Ma);
    // S = e eᵀ + fM M Mᵀ + fN N Nᵀ (le long de l'os : inchangé)
    const el = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const er = E.getComponent(r);
        const mr = Ma.getComponent(r);
        const nr = Na.getComponent(r);
        el.push(er * E.getComponent(c) + fM * mr * Ma.getComponent(c) + fN * nr * Na.getComponent(c));
      }
    }
    M.set(...el);
    return M.elements;
  });
  // Aux articulations : moyenne des deux os voisins.
  const J = [];
  for (let k = 0; k <= m; k++) {
    const A = Sk[Math.max(0, k - 1)];
    const Bm = Sk[Math.min(m - 1, k)];
    J.push(A.map((v, i) => (v + Bm[i]) / 2));
  }
  const Sm = new Float32Array(9);
  const o2 = V();
  for (let i = 0; i < n; i++) {
    const w = wTail(i);
    if (!(w > 0)) continue;
    const s = project(i);
    if (s < 0) continue;
    const on = smooth(0, 0.3 * tot, s);
    const kl = 1 + (long - 1) * on;
    Sm.fill(0);
    for (let k = 0; k < m; k++) {
      if (!wk[k]) continue;
      for (let e = 0; e < 9; e++) Sm[e] += wk[k] * (J[k][e] + (J[k + 1][e] - J[k][e]) * tk[k]);
    }
    // (Matrix3.elements : colonnes)
    o2.set(
      Sm[0] * o.x + Sm[3] * o.y + Sm[6] * o.z,
      Sm[1] * o.x + Sm[4] * o.y + Sm[7] * o.z,
      Sm[2] * o.x + Sm[5] * o.y + Sm[8] * o.z,
    );
    o2.lerpVectors(o, o2, on);
    // (effilée : le rayon décroît jusqu'à la pointe — un panache ou une queue de loutre, pas une massue)
    if (B.tailTaper > 0) o2.multiplyScalar(1 - B.tailTaper * Math.pow(clamp(s / tot, 0, 1), 1.15));
    rad[i] = o2.length();
    frac[i] = clamp(s / tot, 0, 1);
    _w.copy(q).sub(C0).multiplyScalar(kl).add(C0);
    q.lerp(_w, w);
    mid.set([q.x, q.y, q.z], i * 3);
    x.lerp(_w.add(o2), w);
    P.set([x.x, x.y, x.z], i * 3);
  }
  for (let k = 1; k < m; k++) {
    const on = smooth(0, 0.3 * tot, seg[k].s0);
    const kl = 1 + (long - 1) * on;
    H[tb[k]].copy(C[k]).sub(C0).multiplyScalar(kl).add(C0);
  }
  rad.frac = frac;
  rad.mid = mid;
  return rad;
}

/** Normales lissées (somme des normales des faces, par groupe de sommets confondus : pas d'arête aux coutures). */
function weldedNormals(pos, index, grp, n) {
  let G = 0;
  for (let i = 0; i < n; i++) G = Math.max(G, grp[i] + 1);
  const acc = new Float32Array(G * 3);
  const a = V();
  const b = V();
  const c = V();
  for (let t = 0; t < index.length; t += 3) {
    const i0 = index[t];
    const i1 = index[t + 1];
    const i2 = index[t + 2];
    a.fromArray(pos, i0 * 3);
    b.fromArray(pos, i1 * 3).sub(a);
    c.fromArray(pos, i2 * 3).sub(a);
    b.cross(c);
    for (const i of [i0, i1, i2]) {
      const g = grp[i] * 3;
      acc[g] += b.x;
      acc[g + 1] += b.y;
      acc[g + 2] += b.z;
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const g = grp[i] * 3;
    a.set(acc[g], acc[g + 1], acc[g + 2]).normalize();
    out.set([a.x, a.y, a.z], i * 3);
  }
  return out;
}

// ------------------------------------------------------------------ géométrie d'une race (par ses os)

const shapes = new Map();
const SPARE_SHAPES = 6;

function releaseShape(S) {
  S.users = Math.max(0, S.users - 1);
  if (S.users > 0) return;
  S.idleAt = performance.now?.() ?? Date.now();
  const idle = [...shapes.values()].filter((x) => x.users === 0).sort((a, b) => a.idleAt - b.idleAt);
  for (const x of idle.slice(0, Math.max(0, idle.length - SPARE_SHAPES))) {
    shapes.delete(x.key);
    for (const g of [x.coatGeo, x.eyeGeo, x.earGeo, x.lodCoat, x.lodEye, x.shutEye, x.lockCoat, x.lockLod]) g?.dispose();
    freeCardShapes(x.cards);
  }
}

/**
 * Déformation d'une race : les os sont déplacés (membres raccourcis le long de leur axe, dos allongé, tronc élargi,
 * encolure allongée, tête grossie, museau raccourci, oreilles tournées et pliées, queue raccourcie) et la peau suit
 * avec les poids du squelette ; le poil long pousse la surface le long de sa normale. Les mêmes passes sont faites
 * sur les sommets et sur les articulations (têtes des os). Pures fonctions des données de repos et du gabarit B :
 * utilisées aussi par les tests (node).
 */
export function deformDog(base, B) {
  const coat = base.prims.coat;
  const n = coat.count;
  const P = coat.pos.slice();
  const N = coat.nrm.slice();
  const H = base.heads.map((h) => h.clone());
  const nbn = H.length;
  const W = base.W;
  const bw = base.boneW;
  const L = base.land;
  const idx = base.index;
  const I = (nm) => idx.get(nm) ?? -1;
  const eye = base.prims.eye;
  const EP = eye ? eye.pos.slice() : null;
  const EN = eye ? eye.nrm.slice() : null;
  // Points traités : sommets du pelage (0..n-1), articulations (n..n+nbn-1), sommets des yeux.
  const get = (j, out) => (j < n ? out.fromArray(P, j * 3) : j < n + nbn ? out.copy(H[j - n]) : out.fromArray(EP, (j - n - nbn) * 3));
  const set = (j, v) => {
    if (j < n) P.set([v.x, v.y, v.z], j * 3);
    else if (j < n + nbn) H[j - n].copy(v);
    else EP.set([v.x, v.y, v.z], (j - n - nbn) * 3);
  };
  const ne = eye ? eye.count : 0;
  const total = n + nbn + ne;
  const headI = I('head');
  // Poids d'un point : sommet (poids de la peau), articulation (son os), œil du jack (tête).
  const wLeg = (j, l) => (j < n ? W.leg[j * 4 + l] * W.limb[j] : j < n + nbn ? (bw[j - n].leg === l ? 1 : 0) : 0);
  const wHead = (j) => (j < n ? W.head[j] : j < n + nbn ? (bw[j - n].head ? 1 : 0) : 1);
  const wNose = (j) => (j < n ? W.nose[j] : j < n + nbn ? (bw[j - n].nose ? 1 : 0) : 0);
  const wNeck = (j) => (j < n ? W.neck[j] : j < n + nbn ? (bw[j - n].neck ? 1 : 0) : 0);
  const wTail = (j) => (j < n ? W.tail[j] : j < n + nbn ? (bw[j - n].tail ? 1 : 0) : 0);
  const wEar = (j, s) => (j < n ? W.ear[j * 2 + s] : j < n + nbn ? (bw[j - n].ear === s ? 1 : 0) : 0);
  const wEar2 = (j, s) => (j < n ? W.ear2[j * 2 + s] : j < n + nbn ? (bw[j - n].ear2 === s ? 1 : 0) : 0);
  const p = V();
  const d = V();
  const rot = (v, q, c) => v.sub(c).applyQuaternion(q).add(c);
  const legTop = LEG_KEYS.map(([, s, front]) => I((front ? 'humerus' : 'femur') + s));
  const legEnd = LEG_KEYS.map(([, s, front]) => I((front ? 'metacarpus' : 'metatarsus') + s));
  const T0 = legTop.map((i) => H[i].clone());
  smoothBelly(base, B, P);
  noseShrink(base, B, { n, get, set, p });

  // 0. Oreilles dressées du jack : le lambeau replié d'origine (remplacé par des coques) est d'abord caché sous la
  //    peau du crâne ; il suit ensuite toute la déformation comme le crâne. (Réduit au quart et à peine rentré, il
  //    restait visible, froissé, devant ou sous la coque.)
  // (le poil long ne les ressort pas : voir 9)
  const hidden = new Float32Array(n);
  const silkDrop = B.silky ? new Float32Array(n) : null;
  // (oreilles modelées — pendantes, en rose — : l'oreille d'origine des deux modèles est cachée de même, voir dogParts.js)
  const hideSet = hidesFlap(base, B) ? base.earFlap : base.earHide && pendantEars(B) ? base.earHide : null;
  if (hideSet) {
    for (const F of hideSet) {
      if (!F) continue;
      for (let k = 0; k < F.ids.length; k++) {
        const i = F.ids[k];
        p.fromArray(P, i * 3).lerp(_w.fromArray(F.hide, k * 3), F.c[k]);
        P.set([p.x, p.y, p.z], i * 3);
        hidden[i] = F.e ? F.e[k] : F.c[k];
      }
    }
  }

  // Tête de la race (retriever, courant, berger, chihuahua, bouledogue) : voir dogForme.js.
  applyForme(base, B, { P, H, EP });
  // Corps de la race (musclé, trapu, berger, lévrier…) : voir dogCorps.js.
  applyCorps(base, B, P);
  const ownCheek = 1 - formeShare(B);

  // (gueule du jack : fermée au repos dans le GLB, ouverte par l'os de la mâchoire — tools/chien/models.py jack_mouth)
  // 1. Membres : raccourcis ou allongés entre l'épaule (la hanche) et le poignet (le jarret), le pied suit sans se
  //    déformer ; épaissis autour de leur axe.
  for (let l = 0; l < 4; l++) {
    const T = H[legTop[l]].clone();
    const Wr = H[legEnd[l]].clone();
    const a = Wr.clone().sub(T);
    const len = a.length();
    a.normalize();
    // (dos qui descend du garrot à la croupe — berger allemand — : postérieurs un peu plus courts, le chien est
    // reposé au sol plus bas derrière, voir 8)
    const k = B.legs * (LEG_KEYS[l][2] ? 1 + 0.02 * B.slope : 1 - 0.075 * B.slope);
    for (let j = 0; j < total; j++) {
      const w = wLeg(j, l);
      if (!(w > 0)) continue;
      get(j, p);
      d.copy(p).sub(T);
      const al = d.dot(a);
      const perp = _u.copy(d).addScaledVector(a, -al);
      const a2 = al <= 0 ? al : al < len ? al * k : len * k + (al - len);
      // (pieds plus gros : chiots)
      p.addScaledVector(a, w * (a2 - al)).addScaledVector(perp, w * ((B.legW - 1) * smooth(0, 0.05, al) + (B.paws - 1) * smooth(len * 0.85, len * 1.05, al)));
      set(j, p);
    }
  }
  // 2. Tronc : dos plus long (chaque membre suit son épaule ou sa hanche), tronc plus large, ventre relevé (lévriers).
  const za = L.hipZ + 0.02;
  const zb = L.shZ - 0.02;
  const zm = (za + zb) / 2;
  const zoff = (z) => (B.back - 1) * (clamp(z, za, zb) - zm);
  const trunkZ = (z) => smooth(L.hipZ - 0.1, L.hipZ + 0.02, z) * (1 - smooth(L.shZ - 0.02, L.shZ + 0.12, z));
  // (tronc en poire — bouledogue — : poitrine et avant-main larges, croupe plus légère)
  const girthAt = (z) => B.girth * (1 + B.pear * (0.38 * clamp((z - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ), 0, 1) - 0.16));
  for (let j = 0; j < total; j++) {
    get(j, p);
    let lw = 0;
    let dz = 0;
    let dx = 0;
    for (let l = 0; l < 4; l++) {
      const w = wLeg(j, l);
      if (!(w > 0)) continue;
      lw += w;
      dz += w * zoff(T0[l].z);
      dx += w * (girthAt(T0[l].z) - 1) * (T0[l].x - L.midX) * trunkZ(T0[l].z);
    }
    lw = Math.min(1, lw);
    const h = (p.y - L.bellyY) / Math.max(0.05, L.topY - L.bellyY);
    const body = (1 - lw) * (1 - wHead(j)) * (1 - wTail(j));
    const tz = trunkZ(p.z);
    p.x = p.x + dx + body * (p.x - L.midX) * (girthAt(p.z) - 1) * tz * (1 - 0.4 * wNeck(j));
    p.z += dz + (1 - lw) * zoff(p.z);
    if (B.tuck) {
      const u = (p.z - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ);
      p.y += body * B.tuck * 0.05 * (1 - smooth(0.0, 0.45, h)) * smooth(-0.1, 0.25, u) * (1 - smooth(0.45, 0.8, u));
    }
    // (poitrine profonde, descendue jusqu'au coude : lévriers)
    if (B.chest) {
      const u = (p.z - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ);
      p.y -= body * B.chest * 0.035 * (1 - smooth(0.0, 0.5, h)) * smooth(0.5, 0.8, u) * (1 - smooth(1.05, 1.3, u));
    }
    set(j, p);
  }
  // 3. Encolure plus longue ou plus courte : la tête suit d'un bloc. (Plus longue : vers l'avant autant que vers le
  //    haut — le cou du shiba monte presque droit, un lévrier au long cou portait la tête d'un lama.)
  if (B.neck !== 1) {
    const N0 = H[I('neck1')].clone();
    const HJ = H[headI].clone();
    const a = HJ.clone().sub(N0);
    const len = a.length();
    a.normalize();
    // (part de chaque sommet mesurée le long du cou d'origine ; déplacement le long du cou allongé)
    const d = a.clone();
    if (B.neck > 1) d.lerp(_u.set(0, 0, 1), 0.55).normalize();
    for (let j = 0; j < total; j++) {
      const wh = wHead(j);
      const wn = wNeck(j);
      if (!(wh > 0 || wn > 0)) continue;
      get(j, p);
      const s = clamp(_u.copy(p).sub(N0).dot(a) / len, 0, 1);
      p.addScaledVector(d, (B.neck - 1) * len * (wh + wn * s));
      set(j, p);
    }
  }
  // 4. Tête plus grosse ou plus petite (oreilles, mâchoire, yeux compris), autour de l'os de la tête.
  //    Crâne plus étroit (headW) : le shiba a la tête large d'un spitz, les chiens de chasse et les lévriers l'ont
  //    fine ; moins vers le bout du museau (réglé à part : muzzleW).
  if (B.head !== 1 || B.headW !== 1) {
    const HJ = H[headI].clone();
    const noseLen = Math.max(0.05, (formeNose(base, B).z - base.heads[headI].z) * B.head);
    for (let j = 0; j < total; j++) {
      const wh = wHead(j);
      if (!(wh > 0)) continue;
      get(j, p);
      p.sub(HJ).multiplyScalar(1 + wh * (B.head - 1));
      const fz = 1 - 0.6 * smooth(0.45, 0.9, p.z / noseLen);
      p.x *= 1 + wh * fz * (B.headW - 1);
      p.add(HJ);
      set(j, p);
    }
    // Yeux du jack (maillage à part) : moins grossis que la tête et un peu rentrés dans l'orbite (sinon des yeux
    // globuleux de dessin animé sur le chihuahua ou le chiot).
    if (EP && B.head > 1.02) {
      const k = (1 + (B.head - 1) * 0.5) / B.head;
      for (const side of [1, -1]) {
        const c = V();
        let cnt = 0;
        for (let i = 0; i < ne; i++) {
          if (Math.sign(EP[i * 3] - L.midX) !== side) continue;
          c.x += EP[i * 3];
          c.y += EP[i * 3 + 1];
          c.z += EP[i * 3 + 2];
          cnt++;
        }
        if (!cnt) continue;
        c.multiplyScalar(1 / cnt);
        // (rentré vers le centre de la tête de ce que l'œil a perdu)
        const inward = HJ.clone().sub(c).multiplyScalar((1 - k) * 0.35);
        for (let i = 0; i < ne; i++) {
          if (Math.sign(EP[i * 3] - L.midX) !== side) continue;
          p.fromArray(EP, i * 3).sub(c).multiplyScalar(k).add(c).add(inward);
          EP.set([p.x, p.y, p.z], i * 3);
        }
      }
    }
  }
  // 4b. Grands yeux (chiots) : l'œil, ses paupières et le tour de l'orbite gonflés autour du centre de l'œil, de moins
  //     en moins loin de lui (le regard d'un chiot, pas un adulte en réduction aux petits yeux).
  //     Adultes : un peu plus petits que ceux du modèle.
  const eyeK = B.eyeBig > 0 ? B.eyeBig : B.puppy ? 0 : ADULT_EYE[base.kind];
  if (eyeK) eyeBulge({ H, I, total, get, set, p }, eyeK);
  if (ne) globeShrink({ H, I, n, total, ne, get, set, p });
  // 5. Museau plus court ou plus long, plus large ou plus fin, devant les yeux.
  if (B.snout !== 1 || B.muzzleW !== 1) {
    const HJ = H[headI].clone();
    const E = H[I('eyeL')].clone().add(H[I('eyeR')]).multiplyScalar(0.5);
    // bout du nez de la race (après la taille de la tête)
    const nose0 = formeNose(base, B).sub(base.heads[headI]).multiplyScalar(B.head).add(HJ);
    const f = nose0.clone().sub(E);
    f.x = 0;
    const flen = f.length();
    const tip = nose0.clone().sub(E);
    const noseR = base.cfg.keep.nose[0] * B.head;
    f.normalize();
    const side = V(1, 0, 0);
    const clearLids = base.kind === 'shiba' && B.snout < 1;
    for (let j = 0; j < total; j++) {
      const w = wNose(j);
      if (!(w > 0)) continue;
      get(j, p);
      d.copy(p).sub(E);
      const t = d.dot(f);
      if (t <= 0) continue;
      const on = smooth(0, 0.25 * flen, t);
      const lat = d.dot(side);
      const along = clearLids ? snoutRamp(t / flen) * flen : t * on;
      p.addScaledVector(f, w * along * (B.snout - 1)).addScaledVector(side, w * lat * (B.muzzleW - 1) * on * (B.muzzleW > 1 ? mix(NOSE_WIDEN, 1, smooth(noseR, noseR * 2, d.distanceTo(tip))) : 1));
      set(j, p);
    }
  }
  // 5b. Visage (modèle du shiba) : joues, bouche neutre, babines, crâne, stop, museau carré, paupières (dogParts.js).
  faceShape(base, B, P);
  lidShape(base, B, P);
  sculptDogHead(base, B, P);
  // 6. Oreilles : taille, puis port (dressées, pliées, tombantes) par rotation autour de la base et du pli.
  const earOps = pendantEars(B) ? [null, null] : earPlan(base, B, H);
  for (let s = 0; s < 2; s++) {
    const op = earOps[s];
    if (!op) continue;
    if (op.collapse !== undefined && base.earFlap?.[s]) {
      // (lambeau déjà caché sous la peau du crâne, voir plus haut) ; os des oreilles ramenés sur leur base
      for (let j = n; j < n + nbn; j++) if (wEar(j, s) > 0) set(j, get(j, p).lerp(op.base, 0.9));
      continue;
    }
    for (let j = 0; j < total; j++) {
      const we = wEar(j, s);
      if (!(we > 0)) continue;
      get(j, p);
      if (op.size !== 1) p.sub(op.base).multiplyScalar(1 + we * (op.size - 1)).add(op.base);
      const w2 = wEar2(j, s);
      if (op.fold && w2 > 0) rot(p, _q.identity().slerp(op.fold, w2), op.hinge);
      if (op.flat !== 1 && op.normal) {
        const t = _u.copy(p).sub(op.base).dot(op.normal);
        p.addScaledVector(op.normal, t * (op.flat - 1) * we);
      }
      if (op.turn) rot(p, _q.identity().slerp(op.turn, we), op.base);
      if (op.shift) p.addScaledVector(op.shift, we);
      set(j, p);
      if (j < n && (op.turn || op.fold)) {
        _w.fromArray(N, j * 3);
        if (op.fold && w2 > 0) _w.applyQuaternion(_q.identity().slerp(op.fold, w2));
        if (op.turn) _w.applyQuaternion(_q.identity().slerp(op.turn, we));
        N.set([_w.x, _w.y, _w.z], j * 3);
      }
    }
  }
  // 7. Queue : plus courte (écourtée) ou plus longue, plus fine ou plus épaisse. Autour de sa ligne médiane (la
  //    chaîne de ses os, projection lissée par les poids de la peau) et pas d'une droite : le panache du shiba est
  //    courbe, et l'aminci autour de sa corde devenait une lame plate et vrillée. Amincie (tailThick < 1), sa
  //    section aplatie de panache s'arrondit (vers un cercle de même aire).
  // (rayon de chaque sommet de la queue autour de sa ligne médiane : le poil ras ne la rase pas au-delà, voir 9)
  const tailR = base.tailBones.length ? tailShape(base, B, P, H, n, wTail) : null;
  // 8. Pieds au sol : le chien descend (ou monte) de ce que ses membres ont perdu (avant et arrière séparément).
  let minF = Infinity;
  let minH = Infinity;
  for (let i = 0; i < n; i++) {
    const lf = W.leg[i * 4] + W.leg[i * 4 + 1];
    const lh = W.leg[i * 4 + 2] + W.leg[i * 4 + 3];
    const y = P[i * 3 + 1];
    if (lf > 0.6) minF = Math.min(minF, y);
    if (lh > 0.6) minH = Math.min(minH, y);
  }
  const dropF = Number.isFinite(minF) ? minF : 0;
  const dropH = Number.isFinite(minH) ? minH : 0;
  const dropAt = (z) => dropH + (dropF - dropH) * clamp((z - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ), 0, 1);
  const legZ = LEG_KEYS.map((_, l) => H[legTop[l]].z);
  for (let j = 0; j < total; j++) {
    get(j, p);
    let lw = 0;
    let dy = 0;
    for (let l = 0; l < 4; l++) {
      const w = wLeg(j, l);
      if (!(w > 0)) continue;
      lw += w;
      dy += w * dropAt(legZ[l]);
    }
    lw = Math.min(1, lw);
    p.y -= dy + (1 - lw) * dropAt(p.z);
    set(j, p);
  }
  if (tailR) for (let i = 0; i < n; i++) if (W.tail[i] > 0) tailR.mid[i * 3 + 1] -= dropAt(tailR.mid[i * 3 + 2]);
  // 9. Poil long : la surface est poussée le long de sa normale (plus sur le cou et le poitrail : collerette ; à
  //    l'arrière des membres, sous le ventre, sur la queue et les oreilles : franges ; frisé : en touffes).
  if (B.fur < -0.0005) {
    // Poil ras : le double poil du shiba est raccourci (dogShave.js).
    shaveCoat(base, B, { P, nr: weldedNormals(P, coat.index, coat.weld, n), hidden, tailR, ownCheek });
  } else if (B.fur > 0.0005) {
    const nr = weldedNormals(P, coat.index, coat.weld, n);
    // (bouclettes serrées : touffes de boucles, lissées de proche en proche sur la peau — sans lissage, les grands
    // triangles de la tête et du corps se dressaient en éclats)
    const tufts = B.ringlets ? ringletTufts(P, coat.index, coat.weld, n) : null;
    // (bouclettes serrées : la poussée de chaque sommet notée, puis lissée sur la tête avant d'être appliquée — voir
    // plus bas)
    const push = tufts ? new Float32Array(n) : null;
    const headMask = tufts ? new Float32Array(n) : null;
    const lidKeep = tufts ? new Float32Array(n) : null;
    const noseR0 = base.cfg.keep.nose[0] * 0.8;
    // (hauteur du jarret au repos : haut du métatarse)
    const hockY = (base.heads[I('metatarsusL')].y + base.heads[I('metatarsusR')].y) / 2;
    for (let i = 0; i < n; i++) {
      p.fromArray(P, i * 3);
      _w.fromArray(nr, i * 3);
      const legSum = Math.min(1, W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3]);
      const ear = Math.min(1, W.ear[i * 2] + W.ear[i * 2 + 1]);
      const head = W.head[i] * (1 - ear);
      const tail = W.tail[i];
      const neck = W.neck[i] * (1 - W.head[i]);
      const r0 = base.prims.coat.pos;
      const y0 = r0[i * 3 + 1];
      const z0 = r0[i * 3 + 2];
      const h = (y0 - L.bellyY) / Math.max(0.05, L.topY - L.bellyY);
      const front = smooth(L.shZ - 0.06, L.shZ + 0.06, z0);
      let k = (1 - legSum) * (1 - head) * (1 - tail) * (1 - ear) * (0.7 + 0.4 * front * (1 - smooth(0.2, 0.8, h)) * B.ruff);
      k += neck * (0.3 + 0.5 * B.ruff - 0.6 * (1 - B.ruff));
      k += head * 0.12 * smooth(L.eyeY - 0.02, L.eyeY + 0.06, y0) * (1 - smooth(0.3, 0.6, (z0 - L.head.z) / Math.max(0.05, L.noseZ - L.head.z)));
      // barbe et sourcils touffus (labradoodle : bouille de nounours) : bas du museau, menton, au-dessus des yeux
      if (B.beard) {
        const hz = (z0 - L.head.z) / Math.max(0.05, L.noseZ - L.head.z);
        const ax = Math.abs(r0[i * 3] - L.midX);
        const muzzle = smooth(0.5, 0.7, hz) * (1 - smooth(L.eyeY - 0.03, L.eyeY - 0.005, y0)) * (1 - smooth(0.93, 1.0, hz));
        const brow = (1 - smooth(0.012, 0.03, Math.abs(y0 - L.eyeY - 0.022))) * smooth(0.25, 0.4, hz) * (1 - smooth(0.5, 0.6, hz)) * smooth(0.01, 0.025, ax);
        // (bouclettes serrées : les sourcils s'arrêtent au bord de la paupière — poussés avec les touffes, ils faisaient
        // une écharde de poil au-dessus de l'œil)
        const lid = B.ringlets ? smooth(0.035, 0.06, Math.hypot(ax - L.eyeX, y0 - L.eyeY, z0 - L.eyeZ)) : 1;
        k += head * (1 - ear) * B.beard * (0.9 * muzzle + 0.7 * brow * lid);
      }
      const paw = 1 - smooth(0.04, L.elbowY * 0.55, y0);
      // bouclettes serrées (lagotto) : boucles sur tout le crâne et les joues (pas sur le bout du museau, qui a sa barbe,
      // ni sur les paupières), et jusqu'en bas des pattes
      if (B.ringlets) {
        const hz = (z0 - L.head.z) / Math.max(0.05, L.noseZ - L.head.z);
        const dEye = Math.hypot(Math.abs(r0[i * 3] - L.midX) - L.eyeX, y0 - L.eyeY, z0 - L.eyeZ);
        k += head * B.ringlets * 0.3 * (1 - smooth(0.6, 0.85, hz)) * smooth(0.035, 0.06, dEye);
        k += legSum * B.ringlets * 0.35 * (1 - 0.6 * paw);
      }
      k += legSum * (1 - paw) * (0.3 + B.feather * 0.8 * smooth(-0.1, -0.7, _w.z) * smooth(L.elbowY * 0.3, L.elbowY, y0));
      k += (1 - legSum) * (1 - head) * (1 - tail) * B.feather * 0.7 * smooth(-0.3, -0.9, _w.y);
      k += ear * (0.1 + 0.4 * B.feather);
      // (racine de la queue épaissie aussi : le panache du saint-bernard faisait un bulbe sur une tige fine ; poil
      // effilé vers la pointe — sinon une boule au bout des queues courtes, une massue au bout des longues — et
      // frange qui pend sous la queue des races frangées : le drapeau du setter, le panache du golden)
      const tf = tailR?.frac?.[i] ?? 0;
      const under = base.kind === 'shiba' ? smooth(-0.15, -0.75, _w.y) : smooth(-0.15, -0.75, _w.z);
      k += Math.sqrt(tail) * B.tailFur * ((0.9 + 0.2 * B.feather) * (1 - B.tailTaper * 0.85 * tf ** 1.3) + B.feather * 2.4 * under * smooth(0.04, 0.3, tf) * (1 - tf) ** 1.2 * Math.min(1, 0.012 / B.fur));
      // (bouclettes serrées : sous le jarret, le métatarse arrière garde un poil ras — assis, il est couché au sol, et
      // ses boucles, plus épaisses que celles du pied posé, entraient de 1,6 cm dans le sol)
      if (B.ringlets) k *= 1 - 0.75 * B.ringlets * Math.min(1, W.leg[i * 4 + 2] + W.leg[i * 4 + 3]) * (1 - smooth(hockY, hockY + 0.05, y0)) * (1 - paw);
      // (jamais de poil sous la truffe : la barbe du labradoodle la froissait)
      if (!B.ringlets) k *= smooth(noseR0, noseR0 * 1.7, Math.hypot(r0[i * 3] - L.nose.x, y0 - L.nose.y, z0 - L.nose.z));
      let nz = B.curly ? 0.65 + 0.7 * fbm(p.x * 38, p.y * 38, p.z * 38) : 0.75 + 0.5 * fbm(p.x * 30, p.y * 30, p.z * 30);
      // (bouclettes serrées : la silhouette se festonne de touffes de boucles — bosses rondes, creux nets entre elles)
      if (tufts) nz = nz * (1 - B.ringlets) + B.ringlets * (0.62 + 0.8 * tufts[i]);
      // (panache touffu du spitz : des mèches dans sa silhouette — d'un poil égal, un bloc plein et lisse)
      // (bosses larges : à 2 cm, plus fines que les triangles de la queue du jack, elles froissaient le panache en papier)
      if (B.fluffy && tail > 0.2) nz = nz * (1 - tail) + tail * (0.62 + 0.76 * fbm(p.x * 26 + 5.3, p.y * 26, p.z * 26));
      // Sans collerette (setter, caniche, golden) : celle du shiba et ses joues de spitz d'abord raccourcies (sinon
      // une crinière de lion autour de la tête).
      let shave = 0;
      if (base.kind === 'shiba' && B.ruff < 0.5) {
        const x0 = r0[i * 3] - L.midX;
        shave = (1 - 2 * B.ruff) * 0.015 * (neck * 1.1 + ownCheek * head * 0.8 * (1 - smooth(L.eyeY - 0.06, L.eyeY - 0.01, y0))
          * smooth(L.eyeX * 0.8, L.eyeX * 1.6, Math.abs(x0)) * (1 - smooth(0.45, 0.65, (z0 - L.head.z) / Math.max(0.05, L.noseZ - L.head.z))));
      }
      if (push) {
        push[i] = (B.fur * k * nz - shave) * (1 - hidden[i]);
        headMask[i] = head;
        // (autour de l'œil — paupières, pli de l'arcade du modèle, deux couches de peau qui se chevauchent — : rien
        // de poussé, même après le lissage, comme le labradoodle)
        lidKeep[i] = 1 - head * (1 - smooth(0.035, 0.06, Math.hypot(Math.abs(r0[i * 3] - L.midX) - L.eyeX, y0 - L.eyeY, z0 - L.eyeZ)));
      } else p.addScaledVector(_w, (B.fur * k * nz - shave) * (1 - hidden[i]));
      // Poil soyeux (yorkshire) : la robe tombe, les flancs descendent en jupe sur le haut des membres (jamais les
      // pieds, posés au sol avant).
      if (B.silky) {
        const drop = B.silky * B.fur * 2.4 * (1 - smooth(0.1, 0.8, h)) * (1 - head) * (1 - tail) * (1 - ear) * (1 - 0.5 * legSum) * (1 - paw) * (1 - hidden[i]);
        p.y -= drop;
        // (couché : cette jupe de peau s'écrase au sol, elle n'est pas un appui — voir contactPoints, bodySilk)
        silkDrop[i] = drop;
      }
      // Franges (golden, setter, épagneuls, bernois) : le poil long pend — sous le ventre, à l'arrière des membres
      // (culotte des cuisses, franges des avant-bras), au poitrail. Poussé vers le bas et l'arrière plutôt que le long de
      // la normale : la silhouette se frange au lieu de gonfler (le gonflement seul ne se voyait pas).
      // (pas pour le poil soyeux du yorkshire, qui a sa jupe ; borné : assis ou couché, la frange entrait dans le sol)
      if (B.feather >= 0.6 && !B.silky) {
        const fe = Math.min(0.008, (B.feather - 0.5) * 2 * B.fur) * (1 - hidden[i]);
        const u = (z0 - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ);
        const trunk = (1 - legSum) * (1 - head) * (1 - tail) * (1 - ear);
        // (mèches : bord bas déchiqueté le long du corps, pas un ventre qui pend)
        const strand = 0.45 + 1.1 * fbm(z0 * 95 + 3.1, (r0[i * 3] - L.midX) * 40, 1.7);
        const belly = trunk * smooth(-0.6, -0.95, _w.y) * smooth(-0.05, 0.25, u) * (1 - smooth(0.8, 1.05, u)) * strand;
        const backLeg = legSum * (1 - paw) * smooth(-0.2, -0.75, _w.z) * smooth(L.elbowY * 0.35, L.elbowY * 0.75, y0) * (1 - smooth(L.elbowY * 0.95, L.elbowY * 1.25, y0));
        const chest = trunk * smooth(0.3, 0.8, _w.z) * smooth(0.85, 1.0, u) * (1 - smooth(0.25, 0.6, h));
        // (culotte des cuisses vers l'arrière seulement : assis, poussée vers le bas, elle entrait dans le sol)
        p.y -= fe * (2.0 * belly + 1.1 * chest);
        p.z -= fe * 1.6 * backLeg;
        p.z += fe * 0.9 * chest;
      }
      P.set([p.x, p.y, p.z], i * 3);
    }
    // Bouclettes serrées : sur la tête, poussée et direction lissées de proche en proche avant d'être appliquées. Autour
    // de l'œil, de la truffe et des lèvres, de petits triangles changent vite d'orientation (creux de l'orbite, pli de
    // la babine) : poussés de 2 à 3 cm le long de leur propre normale, avec une poussée qui passe de rien à tout en
    // un centimètre, ils se croisaient et se repliaient en éclats (l'« écharde » au-dessus de l'œil).
    if (push) {
      smoothOnMesh(push, 1, coat.index, coat.weld, n, 6, headMask);
      smoothOnMesh(nr, 3, coat.index, coat.weld, n, 4, headMask);
      for (let i = 0; i < n; i++) {
        _w.fromArray(nr, i * 3).normalize();
        p.fromArray(P, i * 3).addScaledVector(_w, push[i] * lidKeep[i]);
        P.set([p.x, p.y, p.z], i * 3);
      }
    }
  }
  if (tailR && base.kind === 'shiba') shapeTail(B, P, W.tail, tailR);
  trimClaws(P, base.claws);
  // 10. Oreilles d'origine cachées (voir 0) : rentrées de nouveau sous le crâne déformé — elles le suivaient de loin,
  //     et la grosse tête du chiot chihuahua en faisait ressortir des échardes et un bourrelet à la base de l'oreille.
  //     (jack seulement : chez le shiba, l'oreille modelée recouvre la place de l'oreille d'origine)
  if (hideSet && base.kind === 'jack') rehideEars(base, B, { pos: P, heads: H, hidden });
  // Normales : celles du modèle, tournées comme la surface (différence des normales recalculées avant et après).
  const nDef = weldedNormals(P, coat.index, coat.weld, n);
  for (let i = 0; i < n; i++) {
    _w.fromArray(N, i * 3).add(_v.fromArray(nDef, i * 3)).sub(_u.fromArray(coat.nrmCalc, i * 3)).normalize();
    N.set([_w.x, _w.y, _w.z], i * 3);
  }
  return { pos: P, nrm: N, heads: H, eyePos: EP, eyeNrm: EN, hidden, silkDrop: B.silky ? silkDrop : null };
}

/**
 * Crâne de la race autour des racines des oreilles, après sa déformation : centre de la tête (hc) et rayon du crâne dans
 * une direction (R, null hors de portée) — moyenne pondérée, dans un cône autour de la direction, des sommets visibles
 * de la tête entre 3 et 9 cm des racines (comme earSkullHide sur le modèle d'origine). Mis en cache sur D.
 */
function skullNearEars(base, B, D) {
  if (D.skullEars) return D.skullEars;
  const P = D.pos;
  const H = D.heads;
  const hidden = D.hidden;
  const coat = base.prims.coat;
  const n = coat.count;
  const W = base.W;
  const I = (nm) => base.index.get(nm) ?? -1;
  const hs = B.head ?? 1;
  const eyeM = H[I('eyeL')].clone().add(H[I('eyeR')]).multiplyScalar(0.5);
  const hc = H[I('head')].clone().lerp(eyeM, 0.35);
  const roots = ['ear1L', 'ear1R'].map((nm) => H[I(nm)]);
  const excl = (base.kind === 'jack' ? 0.03 : 0.042) * hs;
  const p = V();
  const skull = [];
  for (let i = 0; i < n; i++) {
    if (W.head[i] < 0.5 || hidden?.[i] > 0.02 || W.ear[i * 2] + W.ear[i * 2 + 1] > 0.01) continue;
    p.fromArray(P, i * 3);
    // (crâne autour des racines seulement : les cônes ne regardent pas plus loin, et tout le museau coûtait)
    const dRoot = Math.min(p.distanceTo(roots[0]), p.distanceTo(roots[1]));
    if (dRoot < excl || dRoot > 0.09 * hs) continue;
    p.sub(hc);
    const r = p.length();
    if (r < 1e-6) continue;
    skull.push(p.x / r, p.y / r, p.z / r, r);
  }
  const R = (dx, dy, dz) => {
    for (const lim of [0.8, 0.65, 0.45]) {
      let sw = 0;
      let sr = 0;
      for (let k = 0; k < skull.length; k += 4) {
        const c = dx * skull[k] + dy * skull[k + 1] + dz * skull[k + 2];
        if (c < lim) continue;
        const w = (c - lim) ** 2 + 1e-6;
        sw += w;
        sr += w * skull[k + 3];
      }
      if (sw > 1e-4) return sr / sw;
    }
    return null;
  };
  D.skullEars = { hc, R };
  return D.skullEars;
}

/**
 * Sommets d'oreille cachés (part hidden > 0,08) ramenés sous le crâne de la race, après sa déformation : rayon depuis le
 * centre de la tête au plus celui du crâne alentour (skullNearEars) moins 6,5 mm à l'échelle de la tête. Seulement
 * abaissés.
 */
function rehideEars(base, B, D) {
  const { hc, R } = skullNearEars(base, B, D);
  const P = D.pos;
  const hidden = D.hidden;
  // (6,5 mm : à 3 mm, une petite lame claire du lambeau ressortait à la tempe du chiot chihuahua, 1,4 mm dehors)
  const margin = 0.0065 * (B.head ?? 1);
  const p = V();
  for (let i = 0; i < base.prims.coat.count; i++) {
    if (!(hidden[i] > 0.08)) continue;
    p.fromArray(P, i * 3).sub(hc);
    const r = p.length();
    if (r < 1e-6) continue;
    const rs = R(p.x / r, p.y / r, p.z / r);
    if (rs === null || r <= rs - margin) continue;
    p.multiplyScalar((rs - margin) / r).add(hc);
    P.set([p.x, p.y, p.z], i * 3);
  }
}

/**
 * Lisse des valeurs par sommet (comps composantes) sur le maillage : moyenne des voisins par les arêtes des triangles,
 * sommets confondus (grp) traités ensemble ; mask (0 → 1 par sommet) : part lissée (0 : valeur gardée).
 */
function smoothOnMesh(vals, comps, index, grp, n, iters, mask) {
  let G = 0;
  for (let i = 0; i < n; i++) G = Math.max(G, grp[i] + 1);
  const val = new Float32Array(G * comps);
  const cnt = new Float32Array(G);
  const m = new Float32Array(G);
  for (let i = 0; i < n; i++) {
    const g = grp[i];
    for (let c = 0; c < comps; c++) val[g * comps + c] += vals[i * comps + c];
    cnt[g]++;
    m[g] = Math.max(m[g], mask[i]);
  }
  for (let g = 0; g < G; g++) for (let c = 0; c < comps; c++) val[g * comps + c] /= cnt[g] || 1;
  const sum = new Float32Array(G * comps);
  const deg = new Float32Array(G);
  for (let it = 0; it < iters; it++) {
    sum.fill(0);
    deg.fill(0);
    for (let t = 0; t < index.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = grp[index[t + e]];
        const b = grp[index[t + ((e + 1) % 3)]];
        for (let c = 0; c < comps; c++) {
          sum[a * comps + c] += val[b * comps + c];
          sum[b * comps + c] += val[a * comps + c];
        }
        deg[a]++;
        deg[b]++;
      }
    }
    for (let g = 0; g < G; g++) {
      if (!deg[g] || !(m[g] > 0)) continue;
      const w = 0.5 * m[g];
      for (let c = 0; c < comps; c++) val[g * comps + c] = (1 - w) * val[g * comps + c] + w * (sum[g * comps + c] / deg[g]);
    }
  }
  for (let i = 0; i < n; i++) {
    const g = grp[i];
    for (let c = 0; c < comps; c++) vals[i * comps + c] = val[g * comps + c];
  }
}

/**
 * Touffes de boucles (lagotto) de chaque sommet du pelage (0 → 1), lissées sur le maillage (groupes de sommets
 * confondus, voisins par les arêtes des triangles).
 */
function ringletTufts(P, index, grp, n) {
  let G = 0;
  for (let i = 0; i < n; i++) G = Math.max(G, grp[i] + 1);
  const val = new Float32Array(G);
  const cnt = new Float32Array(G);
  for (let i = 0; i < n; i++) {
    val[grp[i]] += curlTufts(P[i * 3] * 40, P[i * 3 + 1] * 40, P[i * 3 + 2] * 40);
    cnt[grp[i]]++;
  }
  for (let g = 0; g < G; g++) val[g] /= cnt[g] || 1;
  const sum = new Float32Array(G);
  const deg = new Float32Array(G);
  for (let it = 0; it < 2; it++) {
    sum.fill(0);
    deg.fill(0);
    for (let t = 0; t < index.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = grp[index[t + e]];
        const b = grp[index[t + ((e + 1) % 3)]];
        sum[a] += val[b];
        deg[a]++;
        sum[b] += val[a];
        deg[b]++;
      }
    }
    for (let g = 0; g < G; g++) if (deg[g]) val[g] = 0.5 * val[g] + 0.5 * (sum[g] / deg[g]);
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = val[grp[i]];
  return out;
}

/**
 * Touffes de boucles (lagotto) : bruit cellulaire déterministe, bosse ronde de 1 au centre d'une touffe à 0 au bord,
 * dans le creux entre deux touffes voisines (cellules de taille 1 : appeler avec la position × fréquence).
 */
function curlTufts(x, y, z) {
  const h = (a, b, c, k) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + k * 19.19) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let d1 = 9;
  let d2 = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const cx = xi + a;
    const cy = yi + b;
    const cz = zi + c;
    const dx = cx + 0.1 + 0.8 * h(cx, cy, cz, 0) - x;
    const dy = cy + 0.1 + 0.8 * h(cx, cy, cz, 1) - y;
    const dz = cz + 0.1 + 0.8 * h(cx, cy, cz, 2) - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) {
      d2 = d1;
      d1 = d;
    } else if (d < d2) d2 = d;
  }
  // (bosse arrondie : la distance au centre de la touffe, adoucie vers le creux entre deux touffes)
  const e = Math.sqrt(d2) - Math.sqrt(d1);
  return smooth(0, 0.6, e) * (1 - 0.4 * smooth(0.2, 0.9, Math.sqrt(d1)));
}

/** Bruit lisse simple (déterministe) pour les touffes de poil. */
function fbm(x, y, z) {
  const h = (a, b, c) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

/**
 * Port des oreilles d'une race, pour chaque côté : { base (centre de rotation), size, turn (rotation de toute
 * l'oreille autour de la base), fold + hinge (rotation de la partie au-delà du pli), flat (épaisseur), normal }.
 * Chiffres réglés à l'œil sur les deux modèles (oreilles droites du shiba, repliées en bouton du jack).
 */
function earPlan(base, B, H) {
  const I = (nm) => base.index.get(nm) ?? -1;
  const out = [null, null];
  const kind = base.kind;
  const want = B.ears;
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 1 : -1;
    const b1 = I(s === 0 ? 'ear1L' : 'ear1R');
    const b2 = I(s === 0 ? 'ear2L' : 'ear2R');
    if (b1 < 0) continue;
    const baseP = H[b1].clone();
    const fold = b2 >= 0 ? H[b2].clone() : baseP.clone();
    // bout de l'oreille, emmené comme la tête
    const tip = base.earTip[s].clone().sub(base.heads[b1]).multiplyScalar(B.head).add(baseP);
    const op = { base: baseP, size: B.earSize, turn: null, fold: null, hinge: fold, flat: 1, normal: null };
    const dir = tip.clone().sub(baseP).normalize();
    const qTo = (v) => new THREE.Quaternion().setFromUnitVectors(dir, v.clone().normalize());
    const axisRot = (axis, ang) => new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), ang);
    // (normale de l'oreille ≈ vers l'avant pour une oreille dressée)
    op.normal = V(0, 0, 1).addScaledVector(dir, -dir.z).normalize();
    if (kind === 'shiba') {
      if (want === 'floppy' || want === 'long') {
        // (pendante le long de la joue, pas écartée : sinon la tête paraît ronde comme celle d'un chow-chow)
        op.turn = qTo(V(side * 0.24, -1, 0.18));
        op.flat = 0.45;
        // (attachée plus bas et plus en arrière que l'oreille dressée du shiba : au niveau de l'œil)
        op.shift = V(-side * 0.008, -0.022, -0.012).multiplyScalar(B.head);
        if (want === 'long') op.size *= 1.25;
      } else if (want === 'semi') {
        // (seul le bout retombe vers l'avant : plié davantage, l'oreille n'était plus qu'une boule)
        op.fold = axisRot(V(1, 0, 0), 1.0);
      } else if (want === 'rose' || want === 'button') {
        op.turn = qTo(V(side * 0.9, 0.25, -0.6));
        op.fold = axisRot(V(1, 0, 0), want === 'rose' ? -1.2 : 1.4);
        op.flat = 0.7;
      } else if (want === 'bat') {
        op.turn = qTo(V(side * 0.75, 1, 0.1));
      }
      // (petites oreilles inclinées vers l'avant, dans le prolongement de la nuque : akita)
      if (B.earTilt && want === 'pointed') op.turn = axisRot(V(1, 0, 0), B.earTilt);
    } else {
      // jack : oreille en bouton (base dressée, lambeau replié vers l'avant et le bas)
      const dir1 = fold.clone().sub(baseP).normalize();
      const flap = tip.clone().sub(fold).normalize();
      const unfold = new THREE.Quaternion().setFromUnitVectors(flap, dir1);
      if (want === 'pointed' || want === 'bat') {
        // (le lambeau replié ne se déplie pas proprement : il est rentré dans le crâne, des coques le remplacent)
        op.collapse = 0;
        op.size = 1;
      } else if (want === 'semi') {
        op.fold = new THREE.Quaternion().identity().slerp(unfold, 0.45);
      } else if (want === 'floppy' || want === 'long') {
        op.turn = qTo(V(side * 0.35, -1, 0.15));
        op.fold = new THREE.Quaternion().identity().slerp(unfold, 0.7);
      } else if (want === 'rose') {
        op.turn = axisRot(V(1, 0, 0), -0.9);
      }
    }
    out[s] = op;
  }
  return out;
}

/** Demi-largeur d'une oreille dressée (1 : la plus grande) à la hauteur h : flancs bombés, bout arrondi. */
const erectWidth = (h, bat) => (bat
  ? (0.8 + 0.2 * smooth(0, 0.35, h)) * Math.sqrt(Math.max(0, 1 - h ** 3)) * (1 - 0.22 * h)
  : (0.88 + 0.12 * smooth(0, 0.2, h)) * Math.max(0, 1 - h ** 1.35) ** 0.8);

/** Première case des oreilles dressées dans la robe de loin (farBodyPlaces.js) : les pièces du pelage ont les premières. */
const ERECT_CELL = 6;
/**
 * Oreilles dressées du jack (son oreille d'origine est repliée en bouton : elle est rentrée dans le crâne, voir
 * earPlan) : deux coques minces, pointues ('pointed' : spitz, yorkshire, corgi) ou larges et arrondies ('bat' :
 * chihuahua, bouledogue), creusées vers l'avant, plantées à la base de l'oreille d'origine et liées à son os (elles
 * bougent avec lui). Attributs de la robe comme le pelage (pour le shader : oreille et tête). Null sinon.
 */
function erectEars(base, D, B) {
  if (base.kind !== 'jack' || (B.ears !== 'pointed' && B.ears !== 'bat')) return null;
  const I = (nm) => base.index.get(nm) ?? -1;
  const bat = B.ears === 'bat';
  const NH = 8;
  const NW = 8;
  const low = [];
  const pos = [];
  const nrm = [];
  const uv = [];
  const rest = [];
  const part = [];
  const si = [];
  const sw = [];
  const idx = [];
  const Hh = 0.075 * B.head * B.earSize;
  // (pointues : un peu plus larges, et d'autant plus que l'oreille est grande — corgi ; fines, elles faisaient des
  // cornes)
  const Wb = Hh * (bat ? 0.8 : 0.72 + 0.2 * clamp((B.earSize - 1) / 0.4, 0, 1));
  const thick = Math.max(0.004, Hh * 0.05);
  // (plantées au-dessus du poil long : sous la fourrure du spitz ou du yorkshire, on ne voyait que leur pointe)
  const lift = Math.max(0, B.fur) * 0.7;
  // (bas de la coque fondu dans le crâne sur 1 à 2 cm : sa base pleine largeur ressortait en lame à la tempe du chiot
  // chihuahua, dont le crâne s'arrondit devant l'oreille)
  const SK = skullNearEars(base, B, D);
  const sink = (P, h) => {
    const w = 1 - smooth(-0.05, 0.15, h);
    if (!(w > 0)) return;
    _v.copy(P).sub(SK.hc);
    const r = _v.length();
    const rs = r > 1e-6 ? SK.R(_v.x / r, _v.y / r, _v.z / r) : null;
    if (rs === null) return;
    const rt = rs - 0.0015 * B.head;
    if (r > rt) P.copy(SK.hc).addScaledVector(_v, (r + (rt - r) * w) / r);
  };
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 1 : -1;
    const b1 = I(s === 0 ? 'ear1L' : 'ear1R');
    if (b1 < 0) continue;
    const up = V(side * (bat ? 0.52 : 0.3), 1, bat ? 0.02 : -0.06).normalize();
    const Bp = D.heads[b1].clone().addScaledVector(up, lift);
    const Bn = base.heads[b1].clone().addScaledVector(up, lift);
    const lat = V(0, 0, 1).cross(up).normalize().multiplyScalar(side); // vers l'extérieur
    if (lat.x * side < 0) lat.negate();
    const fwd = lat.clone().cross(up).normalize();
    if (fwd.z < 0) fwd.negate();
    // (ouverture tournée un peu vers le dehors)
    fwd.addScaledVector(lat, 0.35).normalize();
    lat.addScaledVector(fwd, -lat.dot(fwd)).normalize();
    const [u0, v0, u1, v1] = base.earUv[s];
    const start = pos.length / 3;
    for (let layer = 0; layer < 2; layer++) {
      for (let r = 0; r <= NH; r++) {
        const h = -0.2 + (1.2 * r) / NH;
        const hh = Math.max(0, h);
        for (let c = 0; c <= NW; c++) {
          const x = -1 + (2 * c) / NW;
          const w = erectWidth(hh, bat) * Wb * 0.5 * (0.6 + 0.4 * smooth(-0.15, 0.3, h));
          // (cornet : le bas s'enroule en tube, le haut s'ouvre ; le pavillon est épais au milieu, mince au bord)
          const cup = w * (1 - x * x) * (0.85 - 0.45 * hh);
          const back = layer * thick * (1.5 - x * x);
          const off = (q) => q.clone().addScaledVector(up, h * Hh * (1 - 0.05 * x * x * (1 - hh)))
            .addScaledVector(lat, x * w - 0.07 * Hh * hh * hh).addScaledVector(fwd, 0.45 * w - cup - back + 0.05 * Hh * hh * hh);
          const P = off(Bp);
          sink(P, h);
          const R = off(Bn);
          pos.push(P.x, P.y, P.z);
          rest.push(R.x, R.y, R.z);
          const nn = layer ? fwd.clone().negate() : fwd;
          nrm.push(nn.x, nn.y, nn.z);
          uv.push(u0 + (u1 - u0) * (c / NW), v0 + (v1 - v0) * (r / NH));
          part.push(1, 0, 1, 0);
          // (intérieur du pavillon : peau rose au creux, poil au bord — valeur négative de la lèvre, voir dogCoat.js)
          low.push(0, layer ? 0 : -(1 - smooth(0.35, 0.95, Math.abs(x))) * (1 - smooth(0.6, 0.98, hh)));
          si.push(b1, 0, 0, 0);
          sw.push(1, 0, 0, 0);
        }
      }
    }
    const row = NW + 1;
    const lay = row * (NH + 1);
    // (sens des triangles : face avant tournée vers l'avant, quel que soit le côté)
    const flip = lat.clone().cross(up).dot(fwd) < 0;
    const tri = (a, b, c) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
    for (let r = 0; r < NH; r++) {
      for (let c = 0; c < NW; c++) {
        const a = start + r * row + c;
        tri(a, a + 1, a + row);
        tri(a + 1, a + row + 1, a + row);
        const b = a + lay;
        tri(b, b + row, b + 1);
        tri(b + 1, b + row, b + row + 1);
      }
    }
    // bords : les deux couches reliées sur les côtés
    for (let r = 0; r < NH; r++) {
      for (const c of [0, NW]) {
        const a = start + r * row + c;
        const b = a + lay;
        if (c === 0) {
          tri(a, a + row, b);
          tri(b, a + row, b + row);
        } else {
          tri(a, b, a + row);
          tri(b, b + row, a + row);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setAttribute('cmpRest', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('cmpPart', new THREE.Float32BufferAttribute(part, 4));
  g.setAttribute('cmpLow', new THREE.Float32BufferAttribute(low, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.shared = true;
  // (deux coques par oreille, une case chacune)
  const shell = (NH + 1) * (NW + 1);
  const places = farPlaces(g.attributes.uv, idx, Array.from({ length: pos.length / 3 / shell }, (_, k) => ({ start: k * shell, count: shell, cell: ERECT_CELL + k })));
  if (places) g.setAttribute('farUv', places);
  return g;
}

const emptyBoneBoxes = (nb) => {
  const b = new Float32Array(nb * 6);
  for (let k = 0; k < nb; k++) b.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], k * 6);
  return b;
};

/** Boîtes englobantes par os (voir horseReal.js growBoneBoxes). */
function growBoneBoxes(box, pos, si, sw, count) {
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    for (let k = 0; k < 4; k++) {
      if (!(sw[i * 4 + k] > 0)) continue;
      const o = si[i * 4 + k] * 6;
      if (x < box[o]) box[o] = x;
      if (y < box[o + 1]) box[o + 1] = y;
      if (z < box[o + 2]) box[o + 2] = z;
      if (x > box[o + 3]) box[o + 3] = x;
      if (y > box[o + 4]) box[o + 4] = y;
      if (z > box[o + 5]) box[o + 5] = z;
    }
  }
  return box;
}

/** Le lambeau replié du jack est rentré dans le crâne (oreilles dressées ou modelées à sa place). */
const hidesFlap = (base, B) => !!base.earFlap && (B.ears === 'pointed' || B.ears === 'bat' || pendantEars(B));

/** Lambeau du jack : ce qui dépasse du crâne d'autant (m), sans descendre plus bas sous sa racine (la nuque dépasse aussi). */
const FLAP_LIFT = [0.007, 0.011];
const FLAP_DROP = 0.056;

/**
 * Appartenance des sommets d'une race. Le jack qui garde son oreille repliée : tout le lambeau est de l'oreille (le squelette
 * n'en pèse que le milieu ; le reste comptait pour la tête, et une oreille noire n'y faisait qu'une bande).
 */
function partOfBreed(base, B) {
  if (!base.earFlap || hidesFlap(base, B)) return base.attrs.cmpPart;
  base.flapPart ??= (() => {
    const part = base.attrs.cmpPart.clone();
    const at = new THREE.Vector3();
    const skull = new THREE.Vector3();
    const low = base.heads[base.index.get('ear1L')].y - FLAP_DROP;
    for (const flap of base.earFlap) {
      flap?.ids.forEach((i, k) => {
        const lift = at.fromBufferAttribute(base.attrs.cmpRest, i).distanceTo(skull.fromArray(flap.hide, k * 3));
        if (at.y > low) part.setX(i, Math.max(part.getX(i), smooth(...FLAP_LIFT, lift)));
      });
    }
    return part;
  })();
  return base.flapPart;
}

/** Géométries (partagées) d'une race, avec les attributs du shader de la robe et ses mesures. */
function shapeFor(base, B) {
  const key = `${base.kind}|${B.key}`;
  let S = shapes.get(key);
  if (S) {
    S.users++;
    return S;
  }
  const D = deformDog(base, B);
  const coat = base.prims.coat;
  const geo = (pos, nrm, prim, attrs) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(prim.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(prim.si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(prim.sw, 4));
    for (const [k, a] of Object.entries(attrs ?? {})) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(prim.index, 1));
    g.computeBoundingSphere();
    g.userData.shared = true;
    return g;
  };
  const lodGeo = (full, index) => {
    if (!index) return null;
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(full.attributes)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingSphere = full.boundingSphere?.clone() ?? null;
    g.userData.shared = true;
    return g;
  };
  S = { key, B, D, heads: D.heads, users: 1, cards: new Map() };
  // Pièces modelées (oreilles pendantes, pompons : dogParts.js) ajoutées au pelage ; peau de l'oreille d'origine cachée
  // rendue à la tête (elle ne ressort plus quand l'oreille bouge).
  const ears = buildPendantEars(base, D, B);
  const pom = buildPompons(base, D, B);
  const parts = ears || pom ? partLayout(base, D, B, ears, pom) : null;
  S.coatGeo = parts ? mergedCoatGeo(base, D, parts, ears, pom, B) : geo(D.pos, D.nrm, coat, { ...base.attrs, cmpPart: partOfBreed(base, B) });
  // (place dans la robe de loin : farBodyPlaces.js)
  const places = parts ? parts.farUv : (base.farUv ??= farPlaces(S.coatGeo.attributes.uv));
  if (places) S.coatGeo.setAttribute('farUv', places);
  const locks = dogLocks(base, S.coatGeo, { B, isParted: !!parts });
  if (locks) S.coatGeo = locks.geo;
  S.eyeGeo = base.prims.eye ? geo(D.eyePos, D.eyeNrm, base.prims.eye, base.eyeAttrs) : null;
  S.earGeo = erectEars(base, D, B);
  delete D.skullEars;
  S.lodCoat = lodGeo(S.coatGeo, parts ? parts.lodIndex : coat.lodIndex);
  // (sans oreilles modelées, la fin des indices — leurs triangles — n'est pas dessinée)
  if (parts && !ears) S.lodCoat?.setDrawRange(0, parts.lodIndex.length - parts.earTris);
  // (pelages à mèches : au près, au loin)
  if (locks) [S.lockCoat, S.lockLod] = [S.coatGeo, S.lodCoat].map((g) => g && locks.wear(g));
  if (parts || locks) {
    // (positions et normales de la race : celles de la géométrie fusionnée, les n premiers sommets sont ceux du pelage —
    // gardées en double, elles doublaient la mémoire des races aux oreilles modelées)
    D.pos = S.coatGeo.attributes.position.array;
    D.nrm = S.coatGeo.attributes.normal.array;
  }
  S.lodEye = S.eyeGeo ? lodGeo(S.eyeGeo, base.prims.eye.lodIndex) : null;
  S.shutEye = closedLids(base, D.eyePos);
  S.boneBox = emptyBoneBoxes(base.names.length);
  {
    const ga = S.coatGeo.attributes;
    growBoneBoxes(S.boneBox, ga.position.array, ga.skinIndex.array, ga.skinWeight.array, ga.position.count);
  }
  if (S.eyeGeo) growBoneBoxes(S.boneBox, D.eyePos, base.prims.eye.si, base.prims.eye.sw, base.prims.eye.count);
  if (S.earGeo) growBoneBoxes(S.boneBox, S.earGeo.attributes.position.array, S.earGeo.attributes.skinIndex.array, S.earGeo.attributes.skinWeight.array, S.earGeo.attributes.position.count);
  S.measure = measureDog(base, D, B);
  // (part cachée de chaque sommet : seulement pour fabriquer les pièces)
  D.hidden = null;
  shapes.set(key, S);
  return S;
}

/**
 * Disposition commune des pièces modelées d'un modèle (une fois par GLB) : [pelage | pompons | oreilles pendantes]. Les
 * coordonnées de texture, les poids (os des oreilles d'origine cachées rendus à la tête), le repos, l'appartenance, le
 * grain et les indices y sont les mêmes pour toutes les races (pièces de référence, sans rien de la race) : chaque race
 * ne garde que ses positions et ses normales. (Fusionnés pour chaque race, ces tableaux doublaient la mémoire des
 * chiens : +28 Mo pour 20 races au lieu de +14.) Sorte de pompons du modèle : celle de ses races (toupet et bracelets du
 * caniche pour le shiba, toupet seul du yorkshire pour le jack). Une race sans pompons les garde repliés en un point (pas
 * dessinés : triangles nuls, chaque boule suit un seul os) ; sans oreilles, la fin des indices n'est pas dessinée.
 * Renvoie null si la race ne peut pas la partager (pièces d'une autre sorte) : ses pièces sont alors laissées de côté.
 */
function partLayout(base, D, B, ears, pom) {
  const coat = base.prims.coat;
  const n = coat.count;
  const kindOf = (b) => (b.pompons ? 'pom' : b.topknot ? 'top' : '');
  if (!base.partKind) {
    const kinds = new Set(Object.entries(DOG_BUILDS).filter(([id]) => dogModelOf({ breed: id }) === base.kind).map(([, b]) => kindOf(b)).filter(Boolean));
    base.partKind = kinds.has('pom') ? 'pom' : kinds.has('top') ? 'top' : 'none';
  }
  const kind = base.partKind;
  if (pom && kindOf(B) !== kind) return null;
  if (base.parts) return base.parts;
  // Pièces de référence (repos du modèle d'origine, gabarit neutre) : seuls leurs attributs sans position sont gardés.
  const Dref = { pos: coat.pos, heads: base.heads, hidden: null };
  const pomT = kind === 'none' ? null : buildPompons(base, Dref, { pompons: kind === 'pom' ? 1 : 0, topknot: kind === 'top' ? 1 : 0, head: 1, legW: 1 });
  // (oreille de référence fabriquée sur une copie des articulations : buildPendantEars place les os des oreilles)
  const earsT = ears ?? buildPendantEars(base, { ...D, heads: D.heads.map((h) => h.clone()) }, { ...B, ears: 'floppy', earLen: 1, earW: 1, earSet: 0, feather: 0, curly: 0, puppy: false });
  const list = [pomT, earsT].filter(Boolean);
  const m = list.reduce((x, q) => x + q.count, 0);
  const cat = (key, k, T, first) => {
    const out = new T((n + m) * k);
    out.set(first.subarray(0, n * k));
    let o = n;
    for (const q of list) {
      out.set(q[key], o * k);
      o += q.count;
    }
    return out;
  };
  const si = cat('si', 4, Uint16Array, coat.si);
  const sw = cat('sw', 4, Float32Array, coat.sw);
  // (peau de l'oreille d'origine cachée dans le crâne : de l'os de l'oreille à celui de la tête — mêmes sommets pour
  // toutes les races du modèle aux pièces modelées)
  if (D.hidden) {
    const headI = base.index.get('head');
    const earB = new Set(['ear1L', 'ear2L', 'ear1R', 'ear2R'].map((nm) => base.index.get(nm)));
    const acc = new Map();
    for (let i = 0; i < n; i++) {
      const c = D.hidden[i];
      if (!(c > 0)) continue;
      acc.clear();
      for (let k = 0; k < 4; k++) {
        const w = sw[i * 4 + k];
        if (!(w > 0)) continue;
        const b = si[i * 4 + k];
        if (earB.has(b)) {
          acc.set(b, (acc.get(b) ?? 0) + w * (1 - c));
          acc.set(headI, (acc.get(headI) ?? 0) + w * c);
        } else acc.set(b, (acc.get(b) ?? 0) + w);
      }
      const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const tot = top.reduce((x, [, w]) => x + w, 0) || 1;
      for (let k = 0; k < 4; k++) {
        si[i * 4 + k] = top[k] ? top[k][0] : 0;
        sw[i * 4 + k] = top[k] ? top[k][1] / tot : 0;
      }
    }
  }
  // (indices sur 16 bits quand ils tiennent ; poids, os et appartenance sur un octet, comme dans les GLB)
  const IT = n + m < 65535 ? Uint16Array : Uint32Array;
  const joinIndex = (first) => {
    const len = first.length + list.reduce((x, q) => x + q.index.length, 0);
    const out = new IT(len);
    out.set(first);
    let o = first.length;
    let v = n;
    for (const q of list) {
      for (let i = 0; i < q.index.length; i++) out[o + i] = q.index[i] + v;
      o += q.index.length;
      v += q.count;
    }
    return out;
  };
  const sw8 = new Uint8Array(sw.length);
  for (let i = 0; i < sw.length; i += 4) {
    let tot = 0;
    let big = i;
    for (let k = 0; k < 4; k++) {
      sw8[i + k] = Math.round(sw[i + k] * 255);
      tot += sw8[i + k];
      if (sw[i + k] > sw[big]) big = i + k;
    }
    sw8[big] += 255 - tot;
  }
  const part = cat('part', 4, Float32Array, base.attrs.cmpPart.array);
  const part8 = new Uint8Array(part.length);
  for (let i = 0; i < part.length; i++) part8[i] = Math.round(Math.min(1, Math.max(0, part[i])) * 255);
  const uv = new THREE.BufferAttribute(cat('uv', 2, Float32Array, coat.uv), 2);
  const index = joinIndex(coat.index);
  base.parts = {
    n, m, pomStart: n, pomCount: pomT?.count ?? 0, earStart: n + (pomT?.count ?? 0), earCount: earsT.count,
    earTris: earsT.index.length,
    uv,
    farUv: farPlaces(uv, index, sheetsAfter(index, n)),
    skinIndex: new THREE.BufferAttribute(Uint8Array.from(si), 4),
    skinWeight: new THREE.BufferAttribute(sw8, 4, true),
    cmpRest: new THREE.BufferAttribute(cat('rest', 3, Float32Array, base.attrs.cmpRest.array), 3),
    cmpPart: new THREE.BufferAttribute(part8, 4, true),
    cmpLow: new THREE.BufferAttribute(withLips(cat('low', 1, Float32Array, base.low), base), 2),
    index: new THREE.BufferAttribute(index, 1),
    lodIndex: coat.lodIndex ? joinIndex(coat.lodIndex) : null,
  };
  return base.parts;
}

/** Bord des lèvres : écart entre la lèvre du haut et celle du bas (m, au repos) où la peau est noire, puis fondue. */
const LIP = { shiba: [0.0025, 0.007], jack: [0.003, 0.0075] };
/**
 * (poil bas de chaque sommet) → (poil bas, lèvre) : lèvre 1 là où la mâchoire et la lèvre du haut se touchent (gueule
 * fermée au repos). Sans ce trait noir, la gueule d'un chien clair
 * n'était qu'un pli dans une pâte.
 */
function withLips(low, base) {
  const out = new Float32Array(low.length * 2);
  for (let i = 0; i < low.length; i++) out[i * 2] = low[i];
  const { si, sw } = base.prims.coat;
  const pos = base.prims.coat.pos.slice();
  const jaw = base.index.get('jaw');
  // (gueule fermée : la mâchoire du modèle est entrouverte au repos)
  const shut = new THREE.Quaternion().setFromAxisAngle(AX, base.kind === 'shiba' ? JAW_CLOSED : 0);
  const up = [];
  const down = [];
  const zMouth = base.land.eyeZ - 0.005;
  for (let i = 0; i < base.prims.coat.count; i++) {
    if (pos[i * 3 + 2] < zMouth || pos[i * 3 + 1] > base.land.eyeY - 0.02) continue;
    let w = 0;
    for (let k = 0; k < 4; k++) if (si[i * 4 + k] === jaw) w += sw[i * 4 + k];
    if (w > 0.5) _v.fromArray(pos, i * 3).sub(base.heads[jaw]).applyQuaternion(shut).add(base.heads[jaw]).toArray(pos, i * 3);
    (w > 0.5 ? down : up).push(i);
  }
  const [near, far] = LIP[base.kind];
  // (la lèvre du haut seulement : celle du bas se peignait aussi sur sa face intérieure, comme une dent manquante)
  for (const i of up) {
    let best = Infinity;
    for (const j of down) best = Math.min(best, (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2);
    out[i * 2 + 1] = 1 - smooth(near, far, Math.sqrt(best));
  }
  markLids(base, out);
  return out;
}

/**
 * Géométrie du pelage d'une race avec ses pièces modelées (L : partLayout) : ses positions et ses normales, les autres
 * attributs et les indices partagés. Pompons absents : repliés sur l'articulation de leur os ; oreilles absentes : sur
 * celle de la tête, pas dessinées. Bouclettes serrées (lagotto) : repos de ses oreilles à elle (voir earRest).
 */
function mergedCoatGeo(base, D, L, ears, pom, B = {}) {
  const n = L.n;
  const N = n + L.m;
  const pos = new Float32Array(N * 3);
  const nrm = new Float32Array(N * 3);
  pos.set(D.pos.subarray(0, n * 3));
  nrm.set(D.nrm.subarray(0, n * 3));
  const headP = D.heads[base.index.get('head')];
  if (L.pomCount) {
    if (pom) {
      pos.set(pom.pos, L.pomStart * 3);
      nrm.set(pom.nrm, L.pomStart * 3);
    } else {
      // (chaque boule repliée sur l'articulation de son os : elle le suit sans sortir du corps)
      const si = L.skinIndex.array;
      for (let i = L.pomStart; i < L.pomStart + L.pomCount; i++) {
        const h = D.heads[si[i * 4]];
        pos.set([h.x, h.y, h.z], i * 3);
        nrm.set([0, 1, 0], i * 3);
      }
    }
  }
  if (ears) {
    pos.set(ears.pos, L.earStart * 3);
    nrm.set(ears.nrm, L.earStart * 3);
  } else {
    for (let i = L.earStart; i < L.earStart + L.earCount; i++) {
      pos.set([headP.x, headP.y, headP.z], i * 3);
      nrm.set([0, 1, 0], i * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  for (const k of ['uv', 'skinIndex', 'skinWeight', 'cmpRest', 'cmpPart', 'cmpLow']) g.setAttribute(k, L[k]);
  if (ears && B.ringlets) g.setAttribute('cmpRest', earRest(base, D, L, ears, B));
  // (pompons du caniche : rayon de chaque boule, ramenée à son centre par le shader hors de la coupe « caniche »)
  if (pom?.pom) {
    const pr = new Float32Array(N);
    pr.set(pom.pom, L.pomStart);
    g.setAttribute('cmpPom', new THREE.BufferAttribute(pr, 1));
  }
  g.setIndex(L.index);
  if (!ears) g.setDrawRange(0, L.index.count - L.earTris);
  g.computeBoundingSphere();
  g.userData.shared = true;
  return g;
}

/**
 * Repos des oreilles modelées d'une race aux bouclettes serrées (lagotto) : celui de la peau de SON oreille (positions
 * de la race ramenées au repère d'origine par la tête : décalage à l'os de la tête, divisé par sa taille), au lieu de
 * l'oreille de référence partagée — une plaque plate, la même pour les deux faces, plus courte et plus étroite que
 * l'oreille bombée du lagotto. Ses boucles (shader, tirées du repos) y étaient étirées en traînées, et le bord roulé de
 * l'oreille, sans épaisseur au repos, n'en était qu'une rayure. Copie du repos commun pour cette race (le reste du
 * pelage garde le sien).
 */
function earRest(base, D, L, ears, B) {
  const a = Float32Array.from(L.cmpRest.array);
  const hI = base.index.get('head');
  const h0 = base.heads[hI];
  const hD = D.heads[hI];
  const k = 1 / (B.head ?? 1);
  const P = ears.pos;
  for (let i = 0; i < L.earCount; i++) {
    const o = (L.earStart + i) * 3;
    a[o] = h0.x + (P[i * 3] - hD.x) * k;
    a[o + 1] = h0.y + (P[i * 3 + 1] - hD.y) * k;
    a[o + 2] = h0.z + (P[i * 3 + 2] - hD.z) * k;
  }
  return new THREE.BufferAttribute(a, 3);
}

/**
 * Mesures d'une race au repos (repère du chien) : hauteur du dos, du ventre, du coude, de la tête ; anneau de
 * l'encolure (collier) ; coupes du tronc (manteau) ; dessus du crâne (accessoires) ; points d'appui des pattes.
 */
function measureDog(base, D, B) {
  const P = D.pos;
  const H = D.heads;
  const W = base.W;
  const L = base.land;
  const n = base.prims.coat.count;
  const I = (nm) => base.index.get(nm) ?? -1;
  const hipZ = (H[I('femurL')].z + H[I('femurR')].z) / 2;
  const shZ = (H[I('humerusL')].z + H[I('humerusR')].z) / 2;
  const midZ = (hipZ + shZ) / 2;
  let topY = -Infinity;
  let bellyY = Infinity;
  let halfW = 0;
  const trunk = (i) => W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3] < 0.05 && W.head[i] < 0.05 && W.tail[i] < 0.05 && W.neck[i] < 0.5;
  for (let i = 0; i < n; i++) {
    const z = P[i * 3 + 2];
    if (!trunk(i) || Math.abs(z - midZ) > 0.04 * (B.back || 1)) continue;
    topY = Math.max(topY, P[i * 3 + 1]);
    bellyY = Math.min(bellyY, P[i * 3 + 1]);
    halfW = Math.max(halfW, Math.abs(P[i * 3] - L.midX));
  }
  // Encolure : coupe perpendiculaire à l'axe cou → tête, aux 40 % (là où se pose le collier).
  const N0 = H[I('neck1')];
  const HJ = H[I('head')];
  const axis = HJ.clone().sub(N0);
  const nlen = axis.length();
  axis.normalize();
  // (encolure du jack : ses os montent à la verticale alors que le cou penche vers l'avant ; perpendiculaire à eux, le
  // collier était un anneau à plat dont l'avant passait dans la gorge et la mâchoire — on n'en voyait qu'un bout rouge
  // sur le côté. Plan du collier incliné comme celui du shiba : axe à 40° au plus au-dessus de l'horizontale.)
  const AXMAX = 0.7;
  const neckAxis = Math.asin(clamp(axis.y, -1, 1)) > AXMAX ? V(0, Math.sin(AXMAX), Math.cos(AXMAX)) : axis.clone();
  // Contour de la coupe tiré de la surface (triangles coupés par le plan, échantillonnés tous les 3 mm), puis ellipse :
  // demi-axe de côté sur les secteurs des flancs du cou, du dessus sur ceux de la nuque, du dessous sur ceux de la
  // gorge, borné (le poitrail et la collerette qui débordent sous la gorge ne l'agrandissent plus) ; le collier
  // s'enfonce dans le poil sur un peu plus de la moitié de son épaisseur. (Le plus grand écart de quelques sommets, poil
  // et poitrail compris, faisait des races à poil du shiba — golden, samoyède, terre-neuve, bouvier — un cerceau qui
  // partait de derrière les oreilles et pendait sur le poitrail.)
  const ringAt = (t) => {
    const c = N0.clone().addScaledVector(axis, nlen * t);
    const ax = neckAxis;
    const part = base.part;
    const idx = base.prims.coat.index;
    const ly = V(0, 1, 0).addScaledVector(ax, -ax.y).normalize();
    const lx = ly.clone().cross(ax).normalize();
    if (lx.x < 0) lx.negate();
    const skip = (i) => part[i * 4] > 0.1 || part[i * 4 + 3] > 0.5 || W.head[i] > 0.7 || W.tail[i] > 0.1;
    const pts = [];
    const sd = (i) => (P[i * 3] - c.x) * ax.x + (P[i * 3 + 1] - c.y) * ax.y + (P[i * 3 + 2] - c.z) * ax.z;
    const ep = [];
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const tri = [idx[k], idx[k + 1], idx[k + 2]];
      const d = tri.map(sd);
      if ((d[0] > 0 && d[1] > 0 && d[2] > 0) || (d[0] < 0 && d[1] < 0 && d[2] < 0)) continue;
      if (tri.some(skip)) continue;
      ep.length = 0;
      for (const [u, w] of [[0, 1], [1, 2], [2, 0]]) {
        if (d[u] * d[w] > 0 || d[u] === d[w]) continue;
        const f = d[u] / (d[u] - d[w]);
        const iu = tri[u];
        const iw = tri[w];
        ep.push(V(P[iu * 3] + (P[iw * 3] - P[iu * 3]) * f, P[iu * 3 + 1] + (P[iw * 3 + 1] - P[iu * 3 + 1]) * f, P[iu * 3 + 2] + (P[iw * 3 + 2] - P[iu * 3 + 2]) * f));
      }
      if (ep.length < 2) continue;
      const m = Math.max(1, Math.ceil(ep[0].distanceTo(ep[1]) / 0.003));
      for (let j = 0; j <= m; j++) {
        const q = ep[0].clone().lerp(ep[1], j / m);
        if (q.distanceTo(c) < 0.25) pts.push(q);
      }
    }
    if (pts.length < 8) return { center: c, r: 0.05, rx: 0.05, ry: 0.05 };
    // (étendue du contour : x sur le côté, y vers la nuque)
    let x0 = Infinity;
    let x1 = -Infinity;
    let top = -Infinity;
    let bot = Infinity;
    for (const q of pts) {
      _w.copy(q).sub(c);
      const x = _w.dot(lx);
      const y = _w.dot(ly);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      top = Math.max(top, y);
      bot = Math.min(bot, y);
    }
    const side = (x1 - x0) / 2;
    const half = Math.min((top - bot) / 2, 1.3 * side);
    // Poil du cou au-dessus de la peau : collerette du shiba (à peu près 3 cm, rasée par les races à poil ras et à
    // l'encolure lisse) et poil ajouté de la race (voir deformDog, étape 9).
    const kNeck = Math.max(0, 0.3 + 0.5 * B.ruff - 0.6 * (1 - B.ruff));
    const ruff0 = base.kind === 'shiba' ? 0.031 : 0;
    const fur = Math.max(0, B.fur < 0 ? ruff0 + B.fur * neckShave(B) : ruff0 + B.fur * kNeck);
    const sink = 0.55 * fur;
    const center = c.clone().addScaledVector(lx, (x0 + x1) / 2).addScaledVector(ly, top - half);
    const rx = Math.max(side * 0.6, side - sink);
    const ry = Math.max(half * 0.6, half - sink);
    return { center, r: Math.max(rx, ry), rx, ry, lx, ly };
  };
  const collar = ringAt(0.4);
  // Coupes du tronc pour le manteau : de l'épaule à la hanche, rayon par secteur de 15° autour de l'axe du tronc,
  // centre propre à chaque coupe ([z, rayons, y du centre]). Mesurées sur la surface (triangles de la peau de la race
  // coupés par le plan de la tranche), pas sur ses sommets : les grands triangles du tronc du jack laissaient la plupart
  // des secteurs vides, remplis d'un rayon de 1,6 cm (le manteau rentrait sous la peau, des dents de scie sur le dos là
  // où un sommet tombait dans la tranche), et ses poids par diffusion de chaleur, qui débordent des membres sur les
  // flancs, écartaient presque tout le tronc (dessus et ventre mesurés à 3 cm l'un de l'autre). Chaque coupe prend le
  // plus grand rayon des tranches à ±1 cm (la peau bombe entre deux coupes).
  const rings = [];
  const SECT = 24;
  const z0 = hipZ - 0.04;
  const z1 = shZ + 0.04;
  const step = 0.02;
  const ycAt = (topY + bellyY) / 2;
  {
    const part = base.part;
    const idx = base.prims.coat.index;
    const dz = step / 2;
    const ns = Math.round((z1 + dz - (z0 - dz)) / dz) + 1;
    const zs0 = z0 - dz;
    // (échantillons de chaque tranche : x, y, appartenance aux membres)
    const sl = Array.from({ length: ns }, () => []);
    const skip = (i) => part[i * 4] > 0.1 || part[i * 4 + 1] > 0.5 || part[i * 4 + 2] > 0.3;
    const ep = [];
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = idx[t];
      const b = idx[t + 1];
      const c = idx[t + 2];
      if (skip(a) || skip(b) || skip(c)) continue;
      const za = P[a * 3 + 2];
      const zb = P[b * 3 + 2];
      const zc = P[c * 3 + 2];
      const lo = Math.max(0, Math.ceil((Math.min(za, zb, zc) - zs0) / dz));
      const hi = Math.min(ns - 1, Math.floor((Math.max(za, zb, zc) - zs0) / dz));
      for (let s = lo; s <= hi; s++) {
        const Z = zs0 + s * dz;
        ep.length = 0;
        for (const [u, w] of [[a, b], [b, c], [c, a]]) {
          const zu = P[u * 3 + 2];
          const zw = P[w * 3 + 2];
          if ((zu - Z) * (zw - Z) > 0 || zu === zw) continue;
          const f = (Z - zu) / (zw - zu);
          ep.push([P[u * 3] + (P[w * 3] - P[u * 3]) * f, P[u * 3 + 1] + (P[w * 3 + 1] - P[u * 3 + 1]) * f, part[u * 4 + 3] + (part[w * 4 + 3] - part[u * 4 + 3]) * f]);
        }
        if (ep.length < 2) continue;
        const [p, q] = ep;
        const m = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.004));
        for (let k = 0; k <= m; k++) {
          const f = k / m;
          sl[s].push(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f);
        }
      }
    }
    // Centre commun des coupes : milieu du dessus et du dessous du tronc sur la ligne médiane, mesuré au milieu du tronc
    // (vers les épaules, le dessus devient la crête de l'encolure et le dessous le sternum ou les pieds avant, serrés,
    // du jack : le centre sautait de 15 cm d'une coupe à l'autre).
    const sOf = (z) => clamp(Math.round((z - zs0) / dz), 0, ns - 1);
    let tSum = 0;
    let bSum = 0;
    let cnt = 0;
    for (let s = sOf(hipZ + 0.25 * (shZ - hipZ)); s <= sOf(shZ - 0.25 * (shZ - hipZ)); s++) {
      const S = sl[s];
      let top = -Infinity;
      let bot = Infinity;
      for (let k = 0; k < S.length; k += 3) {
        if (Math.abs(S[k] - L.midX) > 0.03) continue;
        top = Math.max(top, S[k + 1]);
        bot = Math.min(bot, S[k + 1]);
      }
      if (!(top > bot)) continue;
      tSum += top;
      bSum += bot;
      cnt++;
    }
    const topC = cnt ? tSum / cnt : topY;
    const botC = cnt ? bSum / cnt : bellyY;
    const yc = (topC + botC) / 2;
    const legCut = botC + 0.25 * (topC - botC);
    // Rayons de chaque tranche autour de ce centre ; les membres seulement au-dessus du quart bas du tronc (épaule,
    // cuisse).
    const cut = sl.map((S) => {
      if (S.length < 9) return null;
      const r = new Float32Array(SECT);
      for (let k = 0; k < S.length; k += 3) {
        if (S[k + 2] > 0.3 && S[k + 1] < legCut) continue;
        const px = S[k] - L.midX;
        const py = S[k + 1] - yc;
        const s = ((Math.round((Math.atan2(px, py) / (Math.PI * 2)) * SECT) % SECT) + SECT) % SECT;
        r[s] = Math.max(r[s], Math.hypot(px, py));
      }
      return r;
    });
    // Chaque coupe : le plus grand rayon des tranches à ±1 cm, secteur par secteur.
    const got = [];
    for (let z = z0, j = 1; z <= z1 + 1e-6; z += step, j += 2) {
      const r = new Float32Array(SECT);
      for (const o of [cut[j - 1], cut[j], cut[j + 1]]) if (o) for (let k = 0; k < SECT; k++) r[k] = Math.max(r[k], o[k]);
      rings.push([z, r, yc]);
      got.push(r.map((x) => (x > 0 ? 1 : 0)));
    }
    // Secteur sans surface (membres écartés, coupe au-delà des épaules où presque rien n'est mesuré) : le rayon de la coupe
    // voisine vers le milieu du tronc (en interpolant autour de la coupe, l'avant du manteau des races du jack s'ouvrait
    // en ailes devant les épaules), sinon interpolé entre les secteurs mesurés les plus proches.
    const mid = rings.reduce((b, x, i) => (Math.abs(x[0] - (hipZ + shZ) / 2) < Math.abs(rings[b][0] - (hipZ + shZ) / 2) ? i : b), 0);
    const fill = (i, from) => {
      const r = rings[i][1];
      const known = got[i].reduce((a, x) => a + x, 0);
      for (let k = 0; k < SECT; k++) {
        if (got[i][k] && known >= SECT / 2) continue;
        if (from !== null && !got[i][k]) {
          r[k] = rings[from][1][k];
          continue;
        }
        if (got[i][k]) continue;
        let a = 0;
        let b = 0;
        let da = 0;
        let db = 0;
        for (let d = 1; d < SECT && !a; d++) if (got[i][(k - d + SECT) % SECT]) [a, da] = [r[(k - d + SECT) % SECT], d];
        for (let d = 1; d < SECT && !b; d++) if (got[i][(k + d) % SECT]) [b, db] = [r[(k + d) % SECT], d];
        r[k] = a && b ? (a * db + b * da) / (da + db) : a || b || (topC - botC) / 2;
      }
      // (moins de la moitié des secteurs mesurés : à peine plus que la coupe voisine, partout ; jamais moins des trois
      // quarts de la coupe voisine — devant les épaules du jack, la tranche ne touche plus que l'encolure et le manteau
      // rentrait dans le poitrail)
      if (from === null) return;
      for (let k = 0; k < SECT; k++) {
        if (known < SECT / 2) r[k] = Math.min(r[k], rings[from][1][k] * 1.15);
        r[k] = Math.max(r[k], rings[from][1][k] * 0.75);
      }
    };
    if (rings.length) {
      fill(mid, null);
      for (let i = mid + 1; i < rings.length; i++) fill(i, i - 1);
      for (let i = mid - 1; i >= 0; i--) fill(i, i + 1);
    }
  }
  // Dessus du crâne entre les oreilles, bout du nez, bouche.
  let skullTop = HJ.clone();
  let noseTip = HJ.clone();
  for (let i = 0; i < n; i++) {
    if (W.head[i] < 0.6 || W.ear[i * 2] + W.ear[i * 2 + 1] > 0.05) continue;
    _v.fromArray(P, i * 3);
    if (Math.abs(_v.x - L.midX) < 0.02 && _v.y > skullTop.y && _v.z < HJ.z + 0.1 * B.head) skullTop = _v.clone();
    if (W.nose[i] > 0.6 && _v.z > noseTip.z) noseTip = _v.clone();
  }
  // Appuis : sommets les plus bas de chaque patte (repère du chien) ; calage au sol pendant l'animation.
  const soles = [0, 1, 2, 3].map((l) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      if (W.leg[i * 4 + l] < 0.8) continue;
      if (P[i * 3 + 1] < 0.02) pts.push(i);
    }
    const sorted = pts.sort((a, b) => P[a * 3 + 1] - P[b * 3 + 1]).slice(0, 6);
    return sorted;
  });
  return {
    hipZ, shZ, topY, bellyY, halfW, ycAt, collar, rings, skullTop, noseTip, soles,
    elbowY: (H[I('radiusL')].y + H[I('radiusR')].y) / 2,
    headY: HJ.y,
    // (axe du plan du collier, voir neckAxis)
    axis: neckAxis, nlen,
  };
}

// ------------------------------------------------------------------ construction

let contactTex = null;
function contactShadow(R, L) {
  if (!contactTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.75)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    contactTex = new THREE.CanvasTexture(c);
    contactTex.userData.shared = true;
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  // (décalée devant le sable des carrières, lui-même décalé — SAND_OFFSET — : il la coupait net sous les pattes)
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: contactTex, transparent: true, depthWrite: false, opacity: gfx.quality === 'high' ? 0.5 : 0.65, toneMapped: false, ...CONTACT_OFFSET,
  }));
  m.scale.set(R * 3.0, 1, L * 1.45);
  m.position.y = CONTACT_LIFT;
  m.renderOrder = -1;
  return m;
}

/** Modèles GLB des chiens chargés (assets.js) : l'un ou l'autre peut manquer. */
export const realDogReady = (kind) => !!getModel(REAL_DOG_KEYS[kind]);

/**
 * Construit le chien réaliste (ou null si son GLB n'est pas chargé : on prend alors le chien procédural).
 * look : la robe de l'animal (look.puppy : chiot) ; breedId : sa race ; gltf : le GLB chargé (tests).
 */
export function buildRealDogModel(look, breedId = null, gltf = null) {
  const lk = breedId && !look.breed ? { ...look, breed: breedId } : look;
  const B = dogBuild(lk, !!look.puppy);
  const src = gltf ?? getModel(REAL_DOG_KEYS[B.model]);
  if (!src) return null;
  const base = realDogBase(src, B.model);
  const S = shapeFor(base, B);
  const H = S.heads;
  const names = base.names;
  const nb = names.length;

  // Squelette du chien : mêmes noms que le GLB (les clips s'y lient), articulations de la race, rotations de repos
  // du modèle d'origine.
  const root = new THREE.Group();
  const bones = [];
  for (let i = 0; i < nb; i++) {
    const b = new THREE.Bone();
    b.name = names[i];
    bones.push(b);
  }
  for (let i = 0; i < nb; i++) {
    const b = bones[i];
    const pi = base.parent[i];
    if (pi < 0) {
      b.position.copy(H[i]);
      b.quaternion.copy(base.rotW[i]);
      root.add(b);
    } else {
      const pq = base.rotW[pi].clone().invert();
      b.position.copy(H[i]).sub(H[pi]).applyQuaternion(pq);
      b.quaternion.copy(pq).multiply(base.rotW[i]);
      bones[pi].add(b);
    }
    b.userData.restP = b.position.clone();
    b.userData.restQ = b.quaternion.clone();
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  const bone = (nm) => bones[base.index.get(nm)] ?? null;

  // Matières : robe du chien (uniformes propres) ; yeux du jack.
  const furPlan = dogFurPlan(B);
  const uniforms = { ...makeCoatUniforms(), ...base.landUniforms, ...makeFurUniforms(furPlan) };
  const plan = coatPlan(look, lk.breed);
  setCoat(uniforms, plan);
  const readSkin = () => (S.markSkin ??= petSkin(S.coatGeo, uniforms));
  setMarks(uniforms, look, readSkin);
  // Poil frisé (caniche, labradoodle) ou soyeux et frangé (yorkshire, setter, cavalier) : relief dans le shader.
  // (touffu : spitz — un relief de bouclettes léger, le poil n'est plus de la pâte à modeler)
  // (touffu : relief à peine marqué — à 0,4, des taches de pixels sombres en camouflage sur la face et le corps du loulou)
  // (bouclettes serrées du lagotto : leurs mèches enroulées couvrent toute la robe et remplacent la frisure douce, qui
  // les brouillait et coûtait quatre bruits de plus par pixel)
  // (touffu : des mèches aussi, celles du poil soyeux, plus légères — le panache et la collerette du spitz étaient lisses)
  uniforms.cCurl.value.set(B.curly ? 1 - B.ringlets : B.fluffy ? 0.12 * B.fluffy : 0, B.silky ? 1 : B.feather >= 0.8 ? 0.55 : B.fluffy ? 0.45 * B.fluffy : 0, B.ringlets);
  uniforms.cWrinkle.value = B.wrinkle ?? 0;
  uniforms.cReliefK.value.set(...reliefParams(B));
  // Os de la langue (indices contigus du squelette) : rose dans le shader jusqu'au bout.
  const tongueI = [1, 2, 3, 4, 5, 6].map((k) => base.index.get('tongue' + k)).filter((i) => i !== undefined);
  if (tongueI.length && Math.max(...tongueI) - Math.min(...tongueI) === tongueI.length - 1) uniforms.cTongue.value.set(Math.min(...tongueI), Math.max(...tongueI));
  const keepCfg = base.cfg.keep;
  const nose = S.measure.noseTip;
  // (barbe du labradoodle : truffe gardée plus serrée — le poil sombre de la lèvre du modèle, sous la truffe, restait
  // en tache grise déchirée dans la barbe)
  // (lagotto : barbe plus touffue encore, truffe gardée plus serrée)
  const noseK = B.ringlets ? 0.62 : 1;
  const spheres = keepCfg.nose ? [{ s: new THREE.Vector4(base.land.nose.x, base.land.nose.y + (1 - noseK) * keepCfg.nose[0] * 0.5, base.land.nose.z - keepCfg.nose[0] * 0.4, keepCfg.nose[0] * noseK), l: keepCfg.nose[1] * (B.beard ? 0.55 : 1) }] : [];
  void nose;
  // Truffe peinte pour toutes les races (dogNose.js) : bord net, narines, grain de cuir, humide ; celle de la texture
  // était une tache grise floue, cernée de poil clair sur les robes sombres.
  if (spheres.length) paintNose(uniforms, spheres[0], { keepNose: keepCfg.nose, ringlets: B.ringlets, coat: look.coat, snout: B.forme ? 1 : B.snout, puppy: B.puppy, shaped: !!B.forme });
  const coatMat = coatMaterial(base.prims.coat.material, uniforms, {
    role: 'fur', means: base.means, detail: base.detail, contrast: base.cfg.grain, keep: { ...keepCfg, spheres },
  });
  // (robe noire : un peu de lustre, sinon le poil n'a plus de modelé ; brune ou bringée foncée : un peu moins ; jamais
  // sous COAT_ROUGH_DRY, le reflet serré d'un jouet en plastique) (laine bouclée : mate, même marron)
  coatMat.roughness = coatRoughness(B, plan);
  const hb = { box: new THREE.Box3(), sphere: new THREE.Sphere(), boneBox: S.boneBox.slice(), skeleton, meshes: [], anim: null };
  const coatMesh = new DogMesh(S.coatGeo, coatMat, hb);
  const meshes = [coatMesh];
  const eyeMat = S.eyeGeo ? coatMaterial(base.prims.eye.material, uniforms, { role: 'keep' }) : null;
  let eyeMesh = null;
  if (S.eyeGeo) {
    eyeMesh = new DogMesh(S.eyeGeo, eyeMat, hb);
    meshes.push(eyeMesh);
  }
  if (S.earGeo) meshes.push(new DogMesh(S.earGeo, coatMat, hb));
  for (const m of meshes) {
    m.bind(skeleton, new THREE.Matrix4());
    m.castShadow = m !== eyeMesh;
    m.receiveShadow = true;
    root.add(m);
    hb.meshes.push(m);
  }
  // Poil en couches (furShells.js : qualité haute ; gros plans des soins, voir setFurCloseUp), sur le pelage réduit.
  const shells = makeDogShells({
    geo: S.lodCoat ?? S.coatGeo, coatMat, uniforms, plan: furPlan, parent: root, hb,
    make: (g, m) => {
      const sm = new DogMesh(g, m, hb);
      sm.bind(skeleton, new THREE.Matrix4());
      return sm;
    },
  });
  // Mèches (furCards.js) : poil mi-long et long, dans les gros plans des soins ; elles remplacent les couches.
  let isCloseUp = false;
  // Pelage dessiné : au près ou au loin, avec les mèches du contour (dogLocks.js) sauf dans ces gros plans.
  const wearCoat = () => {
    const [full, low] = isCloseUp || !S.lockCoat ? [S.coatGeo, S.lodCoat] : [S.lockCoat, S.lockLod];
    coatMesh.geometry = model.lodLevel ? low : full;
  };
  const grain = { contrast: coatMat.grain.z, relief: uniforms.cReliefK.value.clone() };
  // Œil ouvert : le globe ; fermé : ses paupières de poil (dogLids.js).
  let isShut = false;
  const lookOut = () => {
    if (!eyeMesh) return;
    const open = model.lodLevel ? S.lodEye ?? S.eyeGeo : S.eyeGeo;
    eyeMesh.geometry = isShut ? S.shutEye : open;
    eyeMesh.material = isShut ? coatMat : eyeMat;
  };
  const dressFur = () => {
    model.cards?.dispose();
    model.cards = isCloseUp ? makeDogCards({
      B, uniforms, store: S.cards, bare: base.cfg.keep.uv, geo: S.coatGeo, ears: S.earGeo, coat: coatMat, parent: root, hb,
      make: (g, m) => {
        const cm = new DogMesh(g, m, hb);
        cm.bind(skeleton, new THREE.Matrix4());
        return cm;
      },
    }) : null;
    shells.setCount(model.cards ? 0 : furShellCount(furPlan.n, { closeUp: isCloseUp }));
    // (sous des mèches courtes, une peau presque unie : les taches et les bosses peintes dans la texture se lisaient
    // entre elles en mouchetures)
    const kept = model.cards?.grain ?? 1;
    uniforms.cWorn.value = model.cards ? 1 : 0;
    coatMat.grain.z = grain.contrast * kept;
    uniforms.cReliefK.value.copy(grain.relief).multiplyScalar(kept);
  };
  const M = S.measure;
  const L = (M.shZ - M.hipZ) + 0.25;
  root.add(contactShadow(M.halfW + 0.03, L * 0.9));

  const legs = LEG_KEYS.map(([, s, front], l) => {
    const names4 = front ? LEG_BONES.front : LEG_BONES.hind;
    const top = bone((front ? 'scap' : 'femur') + s);
    return {
      top, pivot: bone(names4[0] + s), knee: bone(names4[1] + s), fetlock: bone(names4[2] + s), paw: bone(names4[3] + s),
      front, side: s === 'L' ? 1 : -1, soles: M.soles[l],
    };
  });
  const headB = bone('head');
  const neckB = bone('neck2');
  const tailB = base.tailBones.map((i) => bones[i]);
  const ears = [bone('ear1L'), bone('ear1R')].filter(Boolean);
  ears.forEach((e, i) => {
    e.userData.side = i === 0 ? 1 : -1;
    e.userData.rest = e.rotation.clone();
  });
  // Repères dans le repère des os (au repos) : bouche, dessus du crâne, collier, laisse, bout de la queue.
  const toLocal = (b, p) => b.worldToLocal(p.clone());
  const mouth = toLocal(headB, M.noseTip.clone().add(V(0, -0.035 * B.head, -0.02 * B.head)));
  const skull = toLocal(headB, M.skullTop);
  const collarC = toLocal(neckB, M.collar.center);
  // (bas du menton au repos : le plus bas des sommets de la tête devant l'anneau — le nœud du salon se pose dessous)
  let chinY = Infinity;
  for (let i = 0; i < base.prims.coat.count; i++) {
    if (base.W.head[i] > 0.5 && S.D.pos[i * 3 + 2] > M.collar.center.z) chinY = Math.min(chinY, S.D.pos[i * 3 + 1]);
  }
  const neckQi = neckB.getWorldQuaternion(new THREE.Quaternion()).invert();
  const collarN = M.axis.clone().applyQuaternion(neckQi);
  // Repère de l'anneau du collier (z le long du cou, x sur le côté gauche, -y vers la gorge), dans celui de l'os.
  const ringQ = (() => {
    const z = M.axis.clone().normalize();
    const x = V(1, 0, 0).addScaledVector(z, -z.x).normalize();
    const y = z.clone().cross(x);
    return neckQi.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)));
  })();
  // Repère de la tête (x à gauche, y en haut, z devant le chien au repos), dans celui de l'os de la tête.
  const headQ = headB.getWorldQuaternion(new THREE.Quaternion()).invert();
  const leashPoint = new THREE.Object3D();
  leashPoint.name = 'leashPoint';
  neckB.add(leashPoint);
  // (anneau du collier où s'accroche la laisse : sur le dessus de l'encolure, la laisse ne traverse pas le cou)
  leashPoint.position.copy(toLocal(neckB, M.collar.center.clone().add(V(0, M.collar.ry + 0.008, -0.004))));
  const lastTail = tailB[tailB.length - 1] ?? null;
  const model = {
    root,
    body: bone('root'),
    neck: neckB,
    head: headB,
    tail: tailB[0] ?? bone('pelvis'),
    tailTip: lastTail,
    tailBones: tailB,
    ears,
    legs,
    skeleton,
    bones,
    bone,
    coatMesh,
    eyeMesh,
    shutEyes: (on) => {
      if (on === isShut) return;
      isShut = on;
      lookOut();
    },
    shells,
    uniforms,
    coatPlan: plan,
    // (interface du modèle procédural : hauteurs en unités « taille 1 »)
    y0: (M.topY + M.bellyY) / 2,
    legTop: M.elbowY,
    saddleY: M.topY,
    headHeight: M.headY,
    headTilt: 0,
    snoutTip: [0, 0, 0],
    mouth,
    skull,
    leashPoint,
    // (rest : l'anneau dans le repère de repos du chien — centre et axe du cou —, pour les pièces liées au squelette)
    dogFit: { collar: { center: collarC, normal: collarN, q: ringQ, rx: M.collar.rx, ry: M.collar.ry, bone: neckB, rest: { center: M.collar.center.clone(), axis: M.axis.clone().normalize(), chinY } }, rings: M.rings, ycAt: M.ycAt, midX: base.land.midX, hipZ: M.hipZ, shZ: M.shZ, topY: M.topY, bellyY: M.bellyY },
    accessoryFit: { skull, headQ, mouth, headR: 0.085 * B.head, tailTip: lastTail },
    build: B,
    kind: B.model,
    puppy: !!B.puppy,
    realDog: true,
  };
  model.skinGear = (mesh) => skinDogGear(model, S, base, mesh, hb);
  model.drapeChest = (pts, clear) => drapeDogChest(S, base, pts, clear, uniforms.cCut.value.y);
  // Sillon du collier (dogCoat.js, cCollar*) : le poil est serré sous la bande d'un collier ou d'un accessoire du cou
  // porté. key : qui le porte ; null le retire. Plusieurs : l'ellipse la plus petite.
  uniforms.cCollarC.value.copy(M.collar.center);
  uniforms.cCollarN.value.copy(M.axis);
  if (M.collar.lx) uniforms.cCollarX.value.copy(M.collar.lx);
  const grooves = new Map();
  model.setGroove = (key, g = null) => {
    if (g) grooves.set(key, g);
    else grooves.delete(key);
    const all = [...grooves.values()];
    const r = uniforms.cCollarR.value;
    if (!all.length) {
      r.w = 0;
      return;
    }
    r.set(Math.min(...all.map((x) => x.rx)), Math.min(...all.map((x) => x.ry)), Math.max(...all.map((x) => x.w)), 1);
  };
  model.anim = new RealDogAnim(model, base, S);
  hb.anim = model.anim;
  model.bounds = hb;
  model.lodLevel = 0;
  model.setLod = (level, near = true) => {
    const l = S.lodCoat && level ? 1 : 0;
    shells.setNear(!l && near);
    model.cards?.setShown(!l && near);
    if (l === model.lodLevel) return;
    model.lodLevel = l;
    wearCoat();
    lookOut();
  };
  wearCoat();
  // Gros plan des soins (src/game/care/stage.js buildDouble) : plus de couches de poil, et quelques-unes en qualité
  // moyenne (furShells.js furShellCount).
  model.setFurCloseUp = (on) => {
    isCloseUp = !!on;
    dressFur();
    wearCoat();
  };
  model.staticPose = (kind = 'stand') => model.anim.staticPose(kind);
  model.setCoat = (lk2) => {
    setCoat(uniforms, coatPlan(lk2, lk2.breed ?? lk.breed));
    setMarks(uniforms, lk2, readSkin);
    // (robe à d'autres détails : autre programme, dogFeatures.js)
    for (const m of [...meshes, ...shells.meshes]) m.material.needsUpdate = true;
    model.cards?.refresh();
  };
  giveMarks(model, uniforms, readSkin);
  // Coupe du salon de toilettage (Groomer.refreshCutVisuals) : poil raccourci ou gonflé par le shader, collerette du
  // lion, pompons du caniche. null : poil de la race.
  // (coupe de la race tant que le salon n'en a pas fait : le caniche a ses pompons — sans eux, un samoyède)
  const breedCut = (isCross(lk) ? null : DEFAULT_CUT[lk.breed]) ?? null;
  model.setCut = (style) => {
    const f = Math.max(0.006, B.fur);
    const st = style ?? breedCut;
    const cut = {
      court: [-0.6 * f, -0.6 * f, -0.3 * f, -0.4 * f], tonte: [-0.8 * f, -0.8 * f, -0.5 * f, -0.6 * f],
      concours: [-0.25 * f, 0, 0, 0.3 * f], long: [0.35 * f, 0.35 * f, 0.2 * f, 0.3 * f],
      lion: [-0.7 * f, 0.03 + 0.6 * f, -0.3 * f, 0.02],
      // (pompons modelés de la race : seulement la crinière du devant au shader)
      caniche: B.pompons ? [-0.75 * f, 0.016, 0, 0] : [-0.7 * f, 0.01, 0.028, 0.03],
      // (coupe du lagotto : corps nettement raccourci, boucles égalisées sur le corps et l'encolure, pattes bouclées
      // un peu raccourcies, tête ronde bien gonflée — moins marquée, elle ne se voyait presque pas ; poitrail et pattes
      // plus courts aussi. Cinquième valeur : le haut des pattes, coudes et cuisses, raccourci comme le bas — de face,
      // la silhouette est faite des épaules et des coudes, que le bas des pattes et le tronc ne touchaient pas : la
      // coupe ne l'amincissait que de 4 %)
      lagotto: [-1.25 * f, -0.95 * f, -0.35 * f, 0.85 * f, -0.6 * f],
    }[st] ?? [0, 0, 0, 0];
    const ruffBefore = uniforms.cCut.value.y;
    uniforms.cCut.value.set(cut[0], cut[1], cut[2], cut[3]);
    uniforms.cCutLeg.value = cut[4] ?? 0;
    // (poil des couches raccourci comme le tronc : coupe rase, couches presque à la peau)
    const before = [uniforms.cShellCut.value, uniforms.cPom.value];
    uniforms.cShellCut.value = furShellCut(cut[0], f);
    uniforms.cPom.value = st === 'caniche' ? 1 : 0;
    if (model.cards && (Math.abs(before[0] - uniforms.cShellCut.value) > 1e-3 || before[1] !== uniforms.cPom.value)) dressFur();
    model.cut = style ?? null;
    // (collerette changée : les accessoires du cou, posés sur elle — foulard, nœud —, sont refaits par qui les porte,
    // voir AnimalEntity.applyGear ; posés avant la coupe — le salon l'applique une seconde après eux —, le foulard
    // restait sur la crinière d'avant, avalé par la collerette « lion »)
    if (model.onCutChange && Math.abs(ruffBefore - cut[1]) > 1e-6) model.onCutChange();
  };
  model.setCut(null);
  let disposed = false;
  model.dispose = () => {
    if (disposed) return;
    disposed = true;
    model.shutEyes(false); // (la matière de l'œil est libérée avec l'arbre)
    model.anim.dispose();
    shells.dispose();
    model.cards?.dispose();
    releaseShape(S);
  };
  model.anim.staticPose('stand');
  giveBelly(model, uniforms, 'dog');
  giveFarBody(model, 'dog');
  return model;
}

/** Sommets de la peau du tronc et du cou (ni tête, ni queue, ni bas des pattes), au repos de la race. */
function trunkSkinOf(S, base) {
  if (S.trunkSkin) return S.trunkSkin;
  const coat = base.prims.coat;
  const cp = S.D.pos;
  const W = base.W;
  const list = [];
  for (let i = 0; i < coat.count; i++) {
    const lw = W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3];
    if (W.head[i] > 0.1 || W.tail[i] > 0.1) continue;
    if (lw > 0.5 && cp[i * 3 + 1] < S.measure.bellyY + 0.3 * (S.measure.topY - S.measure.bellyY)) continue;
    list.push(i);
  }
  S.trunkSkin = Uint32Array.from(list);
  return S.trunkSkin;
}

/**
 * Plaque des points (repère de repos du chien, z devant) sur le devant de la peau du poitrail et du cou : chacun prend
 * le z de la peau la plus en avant sous lui (dans 1,5 cm en x et en y, au plus 4 cm devant et 12 cm derrière lui),
 * plus clear. Renvoie, pour chaque point, ce z de peau (NaN : pas de peau trouvée, le point est laissé). La peau : tout
 * sauf la tête et la queue (le bas du poitrail est pris dans les poids des antérieurs).
 */
function drapeDogChest(S, base, pts, clear, ruffPush = 0) {
  const cp = S.D.pos;
  if (!S.frontSkin) {
    const W = base.W;
    const list = [];
    for (let i = 0; i < base.prims.coat.count; i++) if (W.head[i] <= 0.1 && W.tail[i] <= 0.1) list.push(i);
    S.frontSkin = Uint32Array.from(list);
    // (part de la collerette du shader — coupe du salon, cCut.y : crinière du caniche gonflée de 1,6 cm —, comme
    // PUSH_V de dogCoat.js : sans elle, le foulard posé sur la peau était traversé par les boucles du poitrail, froissé
    // de face)
    const L = base.land;
    const part = base.part;
    const R0 = base.prims.coat.pos;
    const sm = (a, b, x) => smooth(a, b, x);
    S.frontRuff = Float32Array.from(list, (i) => {
      const u = (R0[i * 3 + 2] - L.hipZ) / Math.max(0.05, L.shZ - L.hipZ);
      return (1 - part[i * 4 + 3]) * (1 - part[i * 4 + 1]) * (1 - part[i * 4]) * sm(0.85, 1.05, u)
        * (1 - sm(L.head.z - 0.02, L.head.z + 0.05, R0[i * 3 + 2])) * (1 - part[i * 4 + 2] * 0.6);
    });
  }
  const list = S.frontSkin;
  const ruff = S.frontRuff;
  const R = 0.015;
  return pts.map((p) => {
    let best = -Infinity;
    for (let q = 0; q < list.length; q++) {
      const j = list[q];
      const z = cp[j * 3 + 2] + (ruffPush > 0 ? ruffPush * ruff[q] : 0);
      if (z <= best || z > p.z + 0.04 || z < p.z - 0.12) continue;
      if (Math.abs(cp[j * 3] - p.x) < R && Math.abs(cp[j * 3 + 1] - p.y) < R) best = z;
    }
    if (best === -Infinity) return NaN;
    p.z = best + clear;
    return best;
  });
}

/**
 * Pièce d'équipement (manteau : coque dans le repère du chien) changée en maillage lié au squelette : chaque sommet
 * prend les poids des sommets de la peau les plus proches (tronc, épaules, hanches). Elle suit alors la respiration,
 * les épaules et les hanches au lieu de rester rigide sur le dos. Renvoie le nouveau maillage.
 */
function skinDogGear(model, S, base, mesh, hb) {
  const coat = base.prims.coat;
  const cp = S.D.pos;
  trunkSkinOf(S, base);
  const geo = mesh.geometry;
  mesh.updateMatrix();
  geo.applyMatrix4(mesh.matrix);
  const pos = geo.attributes.position;
  const n = pos.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const p = V();
  const near = [];
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    near.length = 0;
    for (const j of S.trunkSkin) {
      const dd = (cp[j * 3] - p.x) ** 2 + (cp[j * 3 + 1] - p.y) ** 2 + (cp[j * 3 + 2] - p.z) ** 2;
      if (near.length < 4 || dd < near[3][0]) {
        near.push([dd, j]);
        near.sort((a, b) => a[0] - b[0]);
        if (near.length > 4) near.pop();
      }
    }
    const acc = new Map();
    for (const [dd, j] of near) {
      const f = 1 / (Math.sqrt(dd) + 0.004);
      for (let k = 0; k < 4; k++) {
        const w = coat.sw[j * 4 + k];
        if (w > 0) acc.set(coat.si[j * 4 + k], (acc.get(coat.si[j * 4 + k]) ?? 0) + w * f);
      }
    }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = top.reduce((x, [, w]) => x + w, 0) || 1;
    top.forEach(([b, w], k) => {
      si[i * 4 + k] = b;
      sw[i * 4 + k] = w / tot;
    });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  growBoneBoxes(hb.boneBox, pos.array, si, sw, n);
  const sk = new DogMesh(geo, mesh.material, hb);
  sk.castShadow = mesh.castShadow;
  sk.receiveShadow = true;
  mesh.parent?.remove(mesh);
  model.root.add(sk);
  sk.bind(model.skeleton, new THREE.Matrix4());
  hb.meshes = hb.meshes.filter((m) => m.parent);
  hb.meshes.push(sk);
  return sk;
}

// ------------------------------------------------------------------ élimination hors champ

const _bm = new THREE.Matrix4();
const FUR_MARGIN = 0.05;

/** Boîte englobante du chien d'après la pose (boîte de repos de chaque os emmenée par sa matrice de peau). */
function dogBounds(hb, mesh) {
  const box = hb.box.makeEmpty();
  const bones = hb.skeleton.bones;
  const inv = hb.skeleton.boneInverses;
  const bb = hb.boneBox;
  const mn = box.min;
  const mx = box.max;
  for (let k = 0; k < bones.length; k++) {
    const o = k * 6;
    if (!(bb[o] <= bb[o + 3])) continue;
    const e = _bm.multiplyMatrices(mesh.bindMatrixInverse, bones[k].matrixWorld).multiply(inv[k]).elements;
    const cx = (bb[o] + bb[o + 3]) * 0.5;
    const cy = (bb[o + 1] + bb[o + 4]) * 0.5;
    const cz = (bb[o + 2] + bb[o + 5]) * 0.5;
    const ex = (bb[o + 3] - bb[o]) * 0.5;
    const ey = (bb[o + 4] - bb[o + 1]) * 0.5;
    const ez = (bb[o + 5] - bb[o + 2]) * 0.5;
    const X = e[0] * cx + e[4] * cy + e[8] * cz + e[12];
    const Y = e[1] * cx + e[5] * cy + e[9] * cz + e[13];
    const Z = e[2] * cx + e[6] * cy + e[10] * cz + e[14];
    const EX = Math.abs(e[0]) * ex + Math.abs(e[4]) * ey + Math.abs(e[8]) * ez;
    const EY = Math.abs(e[1]) * ex + Math.abs(e[5]) * ey + Math.abs(e[9]) * ez;
    const EZ = Math.abs(e[2]) * ex + Math.abs(e[6]) * ey + Math.abs(e[10]) * ez;
    if (X - EX < mn.x) mn.x = X - EX;
    if (Y - EY < mn.y) mn.y = Y - EY;
    if (Z - EZ < mn.z) mn.z = Z - EZ;
    if (X + EX > mx.x) mx.x = X + EX;
    if (Y + EY > mx.y) mx.y = Y + EY;
    if (Z + EZ > mx.z) mx.z = Z + EZ;
  }
  if (box.isEmpty()) box.set(V(-0.5, 0, -0.6), V(0.5, 0.9, 0.6));
  box.expandByScalar(FUR_MARGIN);
  box.getBoundingSphere(hb.sphere);
  for (const m of hb.meshes) {
    m.boundingBox = box;
    m.boundingSphere = hb.sphere;
  }
}

/** Maillage du chien : boîte qui suit la pose (voir horseReal.js HorseMesh) ; dessiné : noté pour l'animation. */
class DogMesh extends THREE.SkinnedMesh {
  constructor(geometry, material, hb) {
    super(geometry, material);
    this.dog = hb;
  }

  updateMatrixWorld(force) {
    super.updateMatrixWorld(force);
    this.boundingBox = null;
    this.boundingSphere = null;
  }

  computeBoundingBox() {
    if (this.dog) dogBounds(this.dog, this);
    else super.computeBoundingBox();
  }

  computeBoundingSphere() {
    if (this.dog) dogBounds(this.dog, this);
    else super.computeBoundingSphere();
  }

  onBeforeRender() {
    if (this.dog?.anim) this.dog.anim.seen = true;
    drawLocks(this.geometry, this.dog?.lockShare);
  }

  onBeforeShadow() {
    if (this.dog?.anim) this.dog.anim.seen = true;
    // (les mèches ne font pas d'ombre : sur le poil d'à côté, de petites taches sales)
    drawLocks(this.geometry, 0);
  }
}

// ------------------------------------------------------------------ animation

/**
 * Gabarit d'une race : celui dont la longueur des membres et la taille des pieds sont les plus proches des siennes (en
 * rapport : 0,5 est aussi loin de 1 que 2), ou null pour les clips du modèle d'origine (longueur 1, pieds 1).
 * (Sur la seule longueur, le beagle — 0,88 — prenait le gabarit court des chiots du shiba, aux gros pieds : au trot,
 * ses pieds avant ne touchaient plus le sol et les arrière patinaient de 6 à 10 %.)
 */
export function pickGabarit(gabarits, legs, paws = 1) {
  const L = Math.max(0.05, legs);
  const P = Math.max(0.05, paws);
  let best = null;
  let bd = Math.abs(Math.log(L)) + Math.abs(Math.log(P));
  for (const [name, g] of Object.entries(gabarits ?? {})) {
    // (variante d'un gabarit — of — : jamais choisie seule, voir dogClips)
    if (g.of) continue;
    const d = Math.abs(Math.log(L / g.legs)) + Math.abs(Math.log(P / (g.paws ?? 1)));
    if (d < bd - 1e-6) {
      best = name;
      bd = d;
    }
  }
  return best;
}

/**
 * Clips d'un chien : ceux du modèle d'origine, remplacés par ceux de son gabarit (« sit_court » joue « sit »). back :
 * longueur du dos de la race — les clips d'une variante du gabarit (of, back : « sit_nain », assis des dos courts aux
 * pattes courtes) sont fondus avec ceux du gabarit selon elle, de la variante (dos de la variante ou plus court) au
 * gabarit (dos du gabarit ou plus long) ; clips fondus partagés par les races de même mélange (pas de 0,05).
 */
export function dogClips(base, gabarit, back = null) {
  const gabs = base.gabarits ?? {};
  const names = Object.keys(gabs);
  const out = {};
  const own = {};
  const vars = {};
  const G = gabarit ? gabs[gabarit] : null;
  const variant = G && back != null && G.back ? names.find((v) => gabs[v].of === gabarit && gabs[v].back) : null;
  for (const [name, clip] of Object.entries(base.clips)) {
    const m = name.match(/^(.+)_([a-z]+)$/);
    if (m && names.includes(m[2])) {
      if (m[2] === gabarit) own[m[1]] = clip;
      else if (m[2] === variant) vars[m[1]] = clip;
    } else out[name] = clip;
  }
  if (variant) {
    const V = gabs[variant];
    const f = Math.round(clamp((back - V.back) / (G.back - V.back), 0, 1) * 20) / 20;
    for (const [nm, vc] of Object.entries(vars)) {
      const gc = own[nm];
      if (!gc || f >= 1) continue;
      if (f <= 0) {
        own[nm] = vc;
        continue;
      }
      base.mixed ??= new Map();
      const key = `${nm}|${variant}|${f}`;
      if (!base.mixed.has(key)) base.mixed.set(key, mixClips(vc, gc, f, `${nm}_${gabarit}`));
      own[nm] = base.mixed.get(key);
    }
  }
  return { ...out, ...own };
}

/**
 * Clip mêlé de deux clips des mêmes os : a au poids 1 − f, b au poids f (rotations interpolées sur la sphère,
 * translations en ligne droite), aux instants des deux clips ; pistes de b seules ou de a seules gardées telles quelles.
 */
export function mixClips(a, b, f, name = a.name) {
  const byName = new Map(b.tracks.map((t) => [t.name, t]));
  const done = new Set();
  const tracks = [];
  for (const ta of a.tracks) {
    const tb = byName.get(ta.name);
    if (!tb) {
      tracks.push(ta.clone());
      continue;
    }
    done.add(ta.name);
    const times = Float32Array.from(new Set([...ta.times, ...tb.times])).sort();
    const n = ta.getValueSize();
    const ia = ta.createInterpolant();
    const ib = tb.createInterpolant();
    const vals = new Float32Array(times.length * n);
    const quat = ta instanceof THREE.QuaternionKeyframeTrack;
    for (let i = 0; i < times.length; i++) {
      const va = Array.from(ia.evaluate(times[i]));
      const vb = Array.from(ib.evaluate(times[i]));
      if (quat) {
        _qa.fromArray(va).slerp(_qb.fromArray(vb), f).toArray(vals, i * n);
      } else for (let k = 0; k < n; k++) vals[i * n + k] = va[k] + (vb[k] - va[k]) * f;
    }
    tracks.push(new ta.constructor(ta.name, times, vals));
  }
  for (const tb of b.tracks) if (!done.has(tb.name)) tracks.push(tb.clone());
  return new THREE.AnimationClip(name, Math.max(a.duration, b.duration), tracks);
}
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();

/**
 * Allure d'après la vitesse (m/s, ramenée à la taille et aux membres du modèle d'origine), avec hystérésis.
 * prev : allure de l'image précédente ('idle', 'walk', 'trot', 'run').
 */
const GAIT_UP = { walk: 1.7, trot: 3.9 };
const GAIT_DOWN = { trot: 1.45, run: 3.5 };
export function pickDogGait(prev, u) {
  if (!(u >= 0.05)) return 'idle';
  let g = prev === 'idle' || !prev ? 'walk' : prev;
  for (let k = 0; k < 3; k++) {
    if (g === 'walk' && u > GAIT_UP.walk) g = 'trot';
    else if (g === 'trot' && u > GAIT_UP.trot) g = 'run';
    else if (g === 'run' && u < GAIT_DOWN.run) g = 'trot';
    else if (g === 'trot' && u < GAIT_DOWN.trot) g = 'walk';
  }
  return g;
}

// Postures : clip qui la tient et transitions jouées une fois pour y entrer (depuis debout) ou en sortir.
const POSTURE = {
  stand: { clip: 'idle' },
  sit: { clip: 'sit', enter: 'sit_down', leave: 'stand_up' },
  lie: { clip: 'lie', enter: 'lie_down', from: 'sit', leave: 'get_up' },
  sleep: { clip: 'sleep', enter: 'lie_down', from: 'sit', leave: 'get_up' },
};
const ACTIONS = ['sniff', 'eat', 'drink', 'wag', 'paw', 'rollover', 'bow', 'jump'];

/**
 * Mixeur d'un chien : allures fondues selon la vitesse (chaque clip joué à vitesse réelle ÷ vitesse naturelle de
 * cette race : les pattes posées glissent peu), postures (assis, couché, endormi) avec leurs transitions, actions
 * (renifler, manger, boire, tours) ; par-dessus : regard, oreilles, queue (port de la race, frétillements), clignement
 * des yeux, respiration, halètement, embonpoint ; pattes jamais sous le sol.
 */
class RealDogAnim {
  constructor(model, base, S) {
    this.model = model;
    this.base = base;
    this.S = S;
    const B = model.build;
    this.bones = model.bones;
    // Décalage des articulations de la race pour les os dont un clip anime la translation (racine, membres, yeux…).
    //    (écart de la position locale : déplacement de l'os moins celui de son parent, dans le repère de repos du
    //    parent ; sans retirer celui du parent, il comptait deux fois le long des membres : le galgo volait au galop
    //    et le chiot s'enfonçait dans le sol)
    this.shift = base.transBones.map((i) => {
      const p = base.parent[i];
      const d = S.heads[i].clone().sub(base.heads[i]);
      if (p >= 0) d.sub(_u.copy(S.heads[p]).sub(base.heads[p]));
      return [this.bones[i], d.applyQuaternion(p >= 0 ? base.rotW[p].clone().invert() : new THREE.Quaternion())];
    });
    // Le mixeur note la position de chaque os au premier clip qui l'anime et la rend, telle quelle, quand aucun clip
    // actif ne l'anime : ce doit être celle du modèle d'origine (le décalage de la race est ajouté après chaque
    // mise à jour). Notée sur le squelette de la race, le décalage comptait deux fois dès qu'un clip de transition
    // (s'asseoir, se coucher, sauter) avait animé l'os puis s'était effacé : yeux sortis de la tête (saint-bernard,
    // chiots), membres des lévriers allongés de 4 à 5 cm, chien qui flottait.
    for (const [b, d] of this.shift) b.position.sub(d);
    this.mixer = new THREE.AnimationMixer(model.root);
    this.actions = {};
    this.w = {};
    this.names = [];
    this.list = [];
    // Clips du gabarit le plus proche de la longueur des membres de la race (pattes courtes du teckel, longues des
    // lévriers…) à la place de ceux du modèle d'origine.
    this.gabarit = pickGabarit(base.gabarits, B.legs, B.paws);
    // (pied posé en virage, voir footLock : écart latéral du membre jusqu'à 0,6 rad pour les petits chiens et les pattes
    // courtes, 0,38 pour les membres longs — à 0,6 pour tous, le membre du labrador s'écartait de 30° au lieu de 24°, celui
    // du saint-bernard de 36° en virage serré, sans pied qui glisse moins)
    this.sideMax = B.model === 'jack' || B.legs < 0.85 ? 0.6 : 0.38;
    // (assis des pattes courtes : celui du gabarit fondu avec celui de sa variante selon la longueur du dos — teckel,
    // corgi aux reins fléchis ; chiots carlin et bouledogue, trapus, sans)
    for (const [name, clip] of Object.entries(dogClips(base, this.gabarit, B.back ?? 1))) {
      const a = this.mixer.clipAction(clip);
      const once = ['sit_down', 'stand_up', 'lie_down', 'get_up', 'jump', 'paw', 'rollover'].includes(name);
      if (once) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      a.play();
      a.setEffectiveWeight(name === 'idle' ? 1 : 0);
      this.actions[name] = a;
      this.w[name] = name === 'idle' ? 1 : 0;
      this.names.push(name);
      this.list.push(a);
    }
    // (repères ci-dessous pris sur le squelette de la race)
    for (const [b, d] of this.shift) b.position.add(d);
    // Ancrage des hanches (voir anchorHips) : chaîne des os de la racine au bassin, écart de la race entre les hanches
    // et la racine.
    {
      const pel = base.index.get('pelvis');
      const chain = [];
      for (let i = pel; i >= 0; i = base.parent[i]) chain.unshift(i);
      const top = chain[0];
      const hips = ['femurL', 'femurR'].map((n) => base.index.get(n));
      const mid = (H) => H[hips[0]].clone().add(H[hips[1]]).multiplyScalar(0.5);
      this.hipE = mid(S.heads).sub(mid(base.heads)).sub(_u.copy(S.heads[top]).sub(base.heads[top]));
      this.hipChain = chain.map((i) => this.bones[i]);
      this.pelRestInv = base.rotW[pel].clone().invert();
      // (inclinaison de la tête, pour les oreilles : chaîne de la racine à la tête, direction « devant » dans son os)
      const hi = base.index.get('head');
      const hc = [];
      for (let i = hi; i >= 0; i = base.parent[i]) hc.unshift(i);
      this.headChain = hc.map((i) => this.bones[i]);
      this.headFwd = V(0, 0, 1).applyQuaternion(base.rotW[hi].clone().invert());
      this.pendant = pendantEars(B);
    }
    // Vitesse naturelle de chaque allure pour cette race : celle du modèle × longueur des membres.
    // (clips d'un gabarit : ses vitesses, pour la longueur de ses membres)
    const k = 0.35 + 0.65 * B.legs;
    const gab = this.gabarit ? base.gabarits[this.gabarit] : null;
    const natSrc = gab?.naturalSpeeds ?? base.natural;
    const kNat = k / (gab ? 0.35 + 0.65 * gab.legs : 1);
    this.natural = Object.fromEntries(MOVING.map((g) => [g, (natSrc[g] ?? NATURAL_SPEED[g]) * kNat]));
    this.speedScale = k;
    this.gait = 'idle';
    this.posture = 'stand';
    this.trans = null; // { name, to }
    this.target = {};
    for (const nm of this.names) this.target[nm] = 0;
    // Os : pose écrite par le mixeur (rétablie avant chaque mise à jour, voir horseReal.js restorePose).
    this.pose = this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
    // Port de la queue de la race (rotations locales des os de la queue) et des oreilles.
    this.tailRest = tailCarriage(model, base, B);
    // Direction de chaque os de la queue dans son propre repère (vers l'os suivant, le dernier comme son parent) : axe
    // du battement (voir overlay).
    this.tailDir = model.tailBones.map((b, i, tb) => {
      const bi = base.index.get(b.name);
      const nx = tb[i + 1] ? base.index.get(tb[i + 1].name) : -1;
      const pi = base.index.get(tb[Math.max(0, i - 1)].name);
      const d = nx >= 0 ? S.heads[nx].clone().sub(S.heads[bi]) : S.heads[bi].clone().sub(S.heads[pi]);
      if (d.lengthSq() < 1e-10) d.set(0, 0, -1);
      return d.applyQuaternion(base.rotW[bi].clone().invert()).normalize();
    });
    // (queues courtes dressées des petits chiens : battement un peu plus large, la pointe de 5 cm bougeait à peine)
    this.tailWagK = B.model === 'jack' && (B.tail === 'carrot' || B.tail === 'sickle' || B.tail === 'screw') ? 1.3 : 1;
    this.t = (model.root.id * 7.31) % 100;
    this.seen = false;
    this.seenNow = false;
    this.frame = -1;
    this.skipDt = 0;
    this.skipN = 0;
    this.blink = 0;
    this.blinkT = 2;
    this.look = new THREE.Vector2();
    this.wagAmt = 0;
    this.pant = 0;
    this.lidQ = ['lidUL', 'lidDL', 'lidUR', 'lidDR'].map((nm) => model.bone(nm)).map((b) => (b ? [b, b.quaternion.clone()] : null));
    this.eyes = ['eyeL', 'eyeR'].map((nm) => model.bone(nm)).filter(Boolean);
    this.jaw = model.bone('jaw');
    this.tongue = [1, 2, 3, 4, 5, 6].map((i) => model.bone('tongue' + i)).filter(Boolean);
    // (grands chiens, langue du shiba : dogTongue.js)
    // (jack : langue modelée en quatre os, posée dans le creux de la mâchoire du bas — tools/chien/models.py jack_mouth.
    // En haletant, elle glisse de 1,1 fois sa longueur, un peu vers le haut pour passer sur les incisives, s'allonge
    // (au plus de 55 %) et pend en arc — courbure par os, de plus en plus forte vers le bout. La gueule, charnière à la
    // commissure, s'ouvre une fois et demie plus que celle du shiba. Langue sortie de 2,2 à 3,2 cm devant les lèvres à
    // la taille de la tête d'un chien de taille 1 ; avant : ni mâchoire ni langue, la gueule restait fermée)
    this.jawK = B.model === 'jack' ? 1.5 : 1;
    this.tongueCurl = B.model === 'jack' ? [0, 0.22, 0.42, 0.55] : null;
    this.tongueStretch = null;
    this.tongueWay = null;
    if (this.tongue.length > 1 && this.jaw && B.model !== 'jack') {
      this.tongueWay = new DogTongue({
        skin: { pos: S.D.pos, si: base.prims.coat.si, sw: base.prims.coat.sw, count: base.prims.coat.count },
        bones: this.tongue, indices: this.tongue.map((b) => base.index.get(b.name)), jaw: base.index.get('jaw'), heads: S.heads, size: Math.sqrt(B.head ?? 1),
      });
    } else if (this.tongue.length > 1 && this.jaw) {
      const t1 = base.index.get('tongue1');
      const tn = base.index.get(this.tongue[this.tongue.length - 1].name);
      const d = S.heads[tn].clone().sub(S.heads[t1]);
      const len = d.length();
      // (longueurs de repos à la taille de la tête de la race — racine de head — : le museau raccourci du carlin
      // raccourcit aussi la langue, qui reprend sa longueur en sortant ; celui du teckel, plus long, la garde)
      const hk = Math.sqrt(B.head ?? 1);
      const lenS = Math.max(len, base.heads[tn].distanceTo(base.heads[t1]) * hk);
      // (museau raccourci : la langue glisse d'un peu plus que sa longueur dans la gueule, pas de toute sa longueur
      // de repos — sinon elle sortait presque entière, raide, à l'horizontale)
      const lenM = len + (lenS - len) * 0.3;
      // (tête remodelée : chanfrein plus haut au-dessus des lèvres, il faut avancer un peu plus pour les passer)
      d.normalize().multiplyScalar(lenM * 1.1 + (B.forme ? TONGUE_SHAPED * hk : 0)).add(V(0, lenM * 0.2, 0));
      this.tongueStretch = this.tongue.map((b, i) => {
        if (i === 0) return 0;
        const a = base.index.get(this.tongue[i - 1].name);
        const c = base.index.get(b.name);
        const def = S.heads[c].distanceTo(S.heads[a]);
        // (allongement borné : allongée de plus de la moitié, elle se pliait en équerre entre deux os)
        return Math.min(0.55, Math.max(0, (Math.max(def, base.heads[c].distanceTo(base.heads[a]) * hk) * 1.5) / Math.max(1e-6, def) - 1));
      });
      this.tongueSlide = d.applyQuaternion(base.rotW[base.index.get('jaw')].clone().invert());
    }
    this.breathe = model.bone('breathe');
    this.trick = null;
    this.lead = 'walk';
    // Rotation de repos (repère du chien) du parent de chaque os : pour tourner un os autour d'un axe du chien
    // (les os gardent les orientations arbitraires du GLB ; voir turn).
    this.pinv = new Map(this.bones.map((b, i) => [b, base.parent[i] >= 0 ? base.rotW[base.parent[i]].clone().invert() : new THREE.Quaternion()]));
    this.solePts = model.legs.map((l) => l.soles.map((i) => {
      const p = V().fromArray(S.D.pos, i * 3);
      return l.paw.worldToLocal(p);
    }));
    // Bout des doigts (le point de la sole le plus en avant au repos) : le point qui reste posé pendant l'appui, la
    // patte roule autour de lui en fin d'appui. (Suivie par l'os du pied, l'articulation qui monte et avance quand le
    // talon se lève, la prise d'appui faisait glisser les doigts vers l'arrière : 8 à 11 % aux postérieurs du teckel.)
    this.toePts = model.legs.map((l, k) => {
      let best = null;
      for (let i = 0; i < l.soles.length; i++) {
        const z = S.D.pos[l.soles[i] * 3 + 2];
        if (!best || z > best[1]) best = [this.solePts[k][i], z];
      }
      return best ? best[0] : V();
    });
    // Points de la peau qui touchent le sol à l'arrêt (corps, queue, tête : voir contactPoints), chacun suit ses os avec
    // leurs poids, comme le shader (lié à un seul os, un point de la cuisse assise passait sous le sol et le chien
    // s'asseyait en l'air).
    this.bodyPts = [];
    this.tailPts = [];
    this.headPts = [];
    // (le poil s'écrase un peu, pas de plusieurs centimètres : la croupe du terre-neuve assis entrait de 4 cm)
    // (bouclettes serrées : la laine bouclée et dense du lagotto ne s'écrase guère — assis sur une croupe enfoncée de
    // l'épaisseur de son poil, ses jarrets entraient de 1,6 cm dans le sol)
    this.bodyAllow = 0.004 + Math.max(0, B.fur) * 0.3 * (1 - 0.9 * (B.ringlets ?? 0));
    this.gOff = 0;
    this.plant = [null, null, null, null];
    // (correction de chaque membre tenu en appui, relâchée en fondu ; bascule d'assise fondue ; relèvement de chaque os
    // de la queue à l'image d'avant)
    this.lockAng = [0, 0, 0, 0];
    this.lockSide = [0, 0, 0, 0];
    this.sitTilt = 0;
    this.curlK = 0;
    this.curlSide = 1;
    this.tailRaise = [];
    // Les os à translation animée repartent de leur position du modèle d'origine (celle que le mixeur a notée, voir
    // plus haut) ; le décalage de la race est ajouté après chaque mise à jour. Fait en dernier : les repères
    // ci-dessus sont pris sur le squelette de la race.
    for (const [b, d] of this.shift) b.position.sub(d);
    this.savePose();
    this.contactPoints();
    this.measureNatural();
  }

  /**
   * Vitesse naturelle de chaque allure pour cette race, mesurée sur son squelette : vitesse à laquelle les doigts en
   * appui reculent sous le corps quand le clip est joué à sa vitesse (moyenne des antérieurs et des postérieurs).
   * (Déduite de la seule longueur des membres, elle laissait patiner les races aux membres changés : 30 à 50 % de la
   * vitesse pour le teckel et le corgi, 20 à 40 % pour les lévriers.) Une fois par race.
   */
  measureNatural() {
    const S = this.S;
    if (!S.natural) {
      const md = this.model;
      const feet = ['toesL', 'toesR', 'htoesL', 'htoesR'].map((nm) => md.bone(nm));
      const nat = {};
      const N = 48;
      for (const g of MOVING) {
        const a = this.actions[g];
        if (!a || feet.some((f) => !f)) continue;
        const T = a.getClip().duration;
        const tracks = feet.map(() => []);
        for (let k = 0; k <= N; k++) {
          for (const nm of this.names) {
            this.actions[nm].setEffectiveWeight(nm === g ? 1 : 0);
            this.actions[nm].time = nm === g ? (k / N) * T : 0;
          }
          this.restorePose();
          this.mixer.update(0);
          this.applyShift();
          md.root.updateMatrixWorld(true);
          // (bout des doigts, voir toePts)
          feet.forEach((f, j) => tracks[j].push(this.toePts[j].clone().applyMatrix4(md.legs[j].paw.matrixWorld)));
        }
        // vitesse de recul des doigts en appui (au plus 4 mm au-dessus de leur plus bas)
        const speed = tracks.map((tr) => {
          const ymin = Math.min(...tr.map((p) => p.y));
          let d = 0;
          let n = 0;
          for (let k = 1; k <= N; k++) {
            if (tr[k].y < ymin + 0.004 && tr[k - 1].y < ymin + 0.004) {
              d += tr[k - 1].z - tr[k].z;
              n++;
            }
          }
          return n ? d / ((n * T) / N) : null;
        });
        const ok = (x) => x !== null && x > 0.05;
        const fr = [speed[0], speed[1]].filter(ok);
        const hi = [speed[2], speed[3]].filter(ok);
        if (!fr.length || !hi.length) continue;
        const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
        nat[g] = (avg(fr) + avg(hi)) / 2;
      }
      S.natural = nat;
      for (const nm of this.names) this.actions[nm].setEffectiveWeight(this.w[nm]);
      this.restorePose();
    }
    for (const g of MOVING) if (S.natural[g] > 0.1) this.natural[g] = S.natural[g];
  }

  /**
   * Points de contact avec le sol des poses à l'arrêt (assis, couché, endormi, patte, roulade, renifler, manger, boire,
   * révérence) : pour chaque pose, les
   * sommets les plus bas du corps, de la queue et de la tête, plus un échantillon régulier ; calculés une fois par race
   * (géométrie partagée). Le corps repose dessus (bodyPts), la queue se relève (tailPts), l'encolure relève la tête
   * (headPts) : un échantillon fixe de 240 points manquait la croupe, la queue n'était tenue que par ses articulations
   * (sa peau épaisse entrait de 6 à 9 cm dans le sol), et rien ne tenait la tête (teckel qui renifle : -10 cm).
   */
  contactPoints() {
    const S = this.S;
    const base = this.base;
    const md = this.model;
    const coat = base.prims.coat;
    const W = base.W;
    const n = coat.count;
    if (!S.contact) {
      const cls = new Int8Array(n); // 0 corps, 1 queue, 2 tête, -1 ignoré (oreilles, langue)
      // (langue modelée du jack, ajoutée au bout de la peau : ignorée, et le pas d'échantillonnage du corps compté sans
      // elle — compté avec, il tombait sur d'autres sommets et manquait la croupe du chiot carlin assis)
      const tongueB = new Set([1, 2, 3, 4, 5, 6].map((k) => base.index.get('tongue' + k)).filter((k) => k !== undefined));
      let nSkin = 0;
      for (let i = 0; i < n; i++) {
        const ear = W.ear[i * 2] + W.ear[i * 2 + 1];
        let wt = 0;
        if (tongueB.size && base.kind === 'jack') for (let c = 0; c < 4; c++) if (tongueB.has(coat.si[i * 4 + c])) wt += coat.sw[i * 4 + c];
        cls[i] = wt > 0.5 ? -1 : W.tail[i] > 0.3 ? 1 : ear > 0.3 ? -1 : W.head[i] > 0.6 ? 2 : 0;
        if (!(wt > 0.5)) nSkin++;
      }
      const pick = [new Set(), new Set(), new Set()];
      const stride = [Math.ceil(nSkin / 100), 9, 14];
      for (let i = 0; i < n; i++) if (cls[i] >= 0 && i % stride[cls[i]] === 0) pick[cls[i]].add(i);
      const P = S.D.pos;
      const inv = md.skeleton.boneInverses;
      const ys = new Float32Array(n);
      const bm = new THREE.Matrix4();
      const poses = [['sit'], ['lie'], ['sleep'], ['paw', 0.3], ['rollover', 0.05], ['rollover', 0.12], ['rollover', 0.2], ['sniff', 0.1], ['sniff', 0.6], ['eat', 0.3], ['drink', 0.3], ['bow', 0.3]];
      for (const [clip, t] of poses) {
        if (!this.actions[clip]) continue;
        if (t === undefined) this.staticPose(clip);
        else this.clipPose(clip, t);
        md.root.updateMatrixWorld(true);
        const mats = md.bones.map((b, k) => bm.multiplyMatrices(b.matrixWorld, inv[k]).elements.slice());
        for (let i = 0; i < n; i++) {
          let y = 0;
          const x0 = P[i * 3];
          const y0 = P[i * 3 + 1];
          const z0 = P[i * 3 + 2];
          for (let c = 0; c < 4; c++) {
            const w = coat.sw[i * 4 + c];
            if (!(w > 0)) continue;
            const e = mats[coat.si[i * 4 + c]];
            y += w * (e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13]);
          }
          ys[i] = y;
        }
        // (les 20 plus bas de chaque classe, par insertion : trier tous les sommets à chaque pose coûtait le quart de
        // la fabrication d'une race)
        const best = [[], [], []];
        for (let i = 0; i < n; i++) {
          const k = cls[i];
          if (k < 0) continue;
          const b = best[k];
          const y = ys[i];
          if (b.length === 20 && y >= ys[b[19]]) continue;
          let j = b.length < 20 ? b.length : 19;
          while (j > 0 && ys[b[j - 1]] > y) {
            b[j] = b[j - 1];
            j--;
          }
          b[j] = i;
        }
        for (let k = 0; k < 3; k++) for (const i of best[k]) pick[k].add(i);
      }
      S.contact = pick.map((s) => Uint32Array.from(s));
      this.restorePose();
    }
    const infl = (i) => {
      const inf = [];
      for (let c = 0; c < 4; c++) {
        const w = coat.sw[i * 4 + c];
        if (w > 0.02) inf.push([this.bones[coat.si[i * 4 + c]], w]);
      }
      const tot = inf.reduce((a, x) => a + x[1], 0) || 1;
      return inf.map(([b, w]) => [b, b.worldToLocal(V().fromArray(S.D.pos, i * 3)), w / tot]);
    };
    // (repères pris sur le squelette de la race au repos)
    md.root.updateMatrixWorld(true);
    const hold = this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(this.bones[i].userData.restP);
      this.bones[i].quaternion.copy(this.bones[i].userData.restQ);
    }
    md.root.updateMatrixWorld(true);
    this.bodyPts = [...S.contact[0]].map(infl);
    // (races du jack : peau des antérieurs, pas un appui « hors pieds avant » pour l'assise — voir settleSit)
    // (1 ou 2 : antérieur gauche ou droit)
    this.bodyFront = base.kind === 'jack' ? Uint8Array.from([...S.contact[0]], (i) => (W.leg[i * 4] > 0.5 ? 1 : W.leg[i * 4 + 1] > 0.5 ? 2 : 0)) : null;
    // (races du jack : peau du ventre entre les cuisses, aux poids des deux postérieurs — couché, les cuisses repliées
    // l'entraînaient de 7 cm vers le bas : le yorkshire reposait sur cette pointe, croupe haute, pieds arrière à 2,6 cm)
    this.bodyMid = base.kind === 'jack' ? Uint8Array.from([...S.contact[0]], (i) => (W.leg[i * 4 + 2] > 0.08 && W.leg[i * 4 + 3] > 0.08 ? 1 : 0)) : null;
    // (yorkshire : de combien la jupe de peau descend sous le ventre — couché, elle s'écrase au sol et le corps se pose
    // sur le ventre : posé sur elle, il restait 4 cm plus haut, pieds arrière en l'air)
    this.bodySilk = base.kind === 'jack' && S.D.silkDrop ? Float32Array.from([...S.contact[0]], (i) => S.D.silkDrop[i]) : null;
    // (peau du tronc seule — ni membres : couché, voir lieSettle)
    this.bodyTrunk = Uint8Array.from([...S.contact[0]], (i) => (W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3] < 0.3 ? 1 : 0));
    const tb = md.tailBones;
    this.tailPts = [...S.contact[1]].map((i) => {
      let best = 0;
      let bw = -1;
      for (let c = 0; c < 4; c++) {
        const k = tb.indexOf(this.bones[coat.si[i * 4 + c]]);
        if (k >= 0 && coat.sw[i * 4 + c] > bw) {
          bw = coat.sw[i * 4 + c];
          best = k;
        }
      }
      return { inf: infl(i), bone: best };
    });
    this.headPts = [...S.contact[2]].map(infl);
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(hold[i][0]);
      this.bones[i].quaternion.copy(hold[i][1]);
    }
    md.root.updateMatrixWorld(true);
  }

  /** Pose d'un clip tenu à une fraction t de sa durée (comme les tours du spectacle), pieds et corps posés. */
  clipPose(clip, t) {
    for (const nm of this.names) {
      this.w[nm] = nm === clip ? 1 : 0;
      this.actions[nm].setEffectiveWeight(this.w[nm]);
      this.actions[nm].time = nm === clip ? t * this.actions[nm].getClip().duration : 0;
    }
    this.trans = null;
    this.restorePose();
    this.mixer.update(0);
    this.savePose();
    this.applyShift();
    const st = { moving: false, v: 0, sleeping: false, happy: 0, sad: false };
    this.overlay(0, st, true);
    this.ground(st);
    this.model.root.updateMatrixWorld(true);
  }

  /**
   * Décalages de la race ajoutés aux positions des clips (après le mixeur), hanches ancrées : les clips tournent le
   * corps autour de la racine du modèle d'origine ; une race dont les hanches ne sont pas au même endroit par rapport
   * à elle (dos du teckel 1,45 fois plus long, arrière-train plus bas) voyait ses hanches tourner sur un autre cercle —
   * assis, le corps basculé de 60°, la hanche du teckel entrait de 10 cm dans le sol et le chien était soulevé, croupe
   * en l'air. La racine est déplacée pour que les hanches restent où le clip met celles du modèle (plus l'écart de la
   * race, sans rotation).
   */
  applyShift() {
    for (const [b, d] of this.shift) b.position.add(d);
    const e = this.hipE;
    if (!e || e.lengthSq() < 1e-8) return;
    _q.identity();
    for (const b of this.hipChain) _q.multiply(b.quaternion);
    _q.multiply(this.pelRestInv);
    this.hipChain[0].position.add(_w.copy(e).sub(_v.copy(e).applyQuaternion(_q)));
  }

  /** Tourne un os de ang autour d'un axe du chien (axe vu par son parent au repos ; il suit le parent animé). */
  turn(b, axis, ang) {
    if (!b || !ang) return;
    _ax.copy(axis).applyQuaternion(this.pinv.get(b));
    b.quaternion.premultiply(_q.setFromAxisAngle(_ax, ang));
  }

  restorePose() {
    const bs = this.bones;
    for (let i = 0; i < bs.length; i++) {
      bs[i].position.copy(this.pose[i][0]);
      bs[i].quaternion.copy(this.pose[i][1]);
    }
  }

  savePose() {
    const bs = this.bones;
    for (let i = 0; i < bs.length; i++) {
      this.pose[i][0].copy(bs[i].position);
      this.pose[i][1].copy(bs[i].quaternion);
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model.root);
  }

  /** Pose figée (vignettes, caisse de transport, van) : debout, assis ou couché, sans temps qui passe. */
  staticPose(kind = 'stand') {
    const clip = { stand: 'idle', sit: 'sit', lie: 'lie', sleep: 'sleep' }[kind] ?? 'idle';
    for (const nm of this.names) {
      this.w[nm] = nm === clip ? 1 : 0;
      this.actions[nm].setEffectiveWeight(this.w[nm]);
      this.actions[nm].time = 0;
    }
    this.posture = kind === 'stand' ? 'stand' : kind;
    this.trans = null;
    this.restorePose();
    this.mixer.update(0);
    this.savePose();
    // (comme update : articulations de la race sous les translations des clips, puis pieds posés au sol)
    this.applyShift();
    const st = { moving: false, v: 0, sleeping: kind === 'sleep', happy: 0, sad: false };
    this.overlay(0, st, true);
    this.ground(st);
    if (kind === 'sleep') this.curlUp(1);
    this.model.root.updateMatrixWorld(true);
  }

  /**
   * Endormi pour de bon : il se met en rond (dogSleep.js), ventre et museau du côté de la caméra (il change de flanc quand
   * on ne le regarde pas) ; au réveil, il se déroule. Renvoie vrai quand la pose tient seule (rien à reposer au sol).
   */
  curlTime(dt, st) {
    const isAsleep = this.posture === 'sleep' && !this.trans && !this.trick && !st.moving;
    if (isAsleep && (this.curlK === 0 || !this.seenNow)) this.curlSide = this.model.root.worldToLocal(_v.copy(horseView.eye)).x > 0 ? -1 : 1;
    this.curlK = clamp(this.curlK + (isAsleep ? dt / CURL_TIME.asleep : -dt / CURL_TIME.awake), 0, 1);
    return this.curlK === 1;
  }

  /** En rond sur le flanc side (1 : gauche du modèle), au poids k (une pose par forme de race). */
  curlUp(k, side = 1) {
    this.S.curls ??= new Map();
    if (!this.S.curls.has(side)) this.S.curls.set(side, curlPose(this.model, { side, carried: this.tailRest }));
    layCurl(this.model, this.S.curls.get(side), k);
    // (en se mettant en rond ou en se déroulant : relevé de ce qui passerait sous le sol)
    const low = k < 1 ? this.skinLow(CURL_STEP) : 0;
    if (!(low < -this.bodyAllow)) return;
    this.model.body.position.y -= low + this.bodyAllow;
    this.model.root.updateMatrixWorld(true);
  }

  /**
   * Une image. st : { v (m/s, chien de taille 1), moving, posture ('stand' | 'sit' | 'lie' | 'sleep'), action
   * (ACTIONS ou null), sleeping, happy (0-1), sad, pull (laisse tendue 0-1), herd (troupeau), hot (halète), fat,
   * look (cible du regard dans le repère du chien ou null), wet }.
   */
  update(dt, st) {
    const md = this.model;
    this.restorePose();
    this.t += dt;
    // (allure au même nombre de Froude que le modèle : vitesse réelle rapportée à la racine de la hauteur des membres
    // — rapportée à la taille, un chihuahua galopait déjà à la vitesse où le labrador marche)
    const size = Math.min(1.6, Math.max(0.15, st.size ?? 1));
    const u = st.moving ? (st.v * Math.sqrt(size)) / Math.sqrt(this.speedScale) : 0;
    const g = pickDogGait(this.gait, u);
    this.gait = g;
    // Tours assis et couché (spectacle, éducation) : par les transitions s'asseoir / se coucher / se relever, comme sur
    // commande (en fondu direct, le labrador passait accroupi, antérieurs en l'air).
    const trickNow = this.trick && this.trick.age < 0.25 ? this.trick : null;
    const postureTrick = trickNow && (trickNow.clip === 'sit' || trickNow.clip === 'lie') && this.actions[trickNow.clip] ? trickNow : null;
    // Fin d'une roulade : le chien se relève (« se lever ») avant ce qui suit (le salut le remettait debout en 0,2 s).
    if (trickNow?.clip === 'rollover') this.rolled = true;
    else if (this.rolled) {
      this.rolled = false;
      if (this.actions.get_up && !st.moving) {
        const a = this.actions.get_up;
        a.reset();
        a.play();
        this.trans = { name: 'get_up', to: 'stand', roll: true };
        this.posture = 'stand';
      }
    }
    // (donner la patte : depuis l'assis, après « s'asseoir »)
    const pawTrick = trickNow?.clip === 'paw' && this.actions.paw && this.actions.sit_down ? trickNow : null;
    // Posture voulue (debout dès qu'il bouge) ; transitions jouées une fois.
    const want = st.moving ? 'stand'
      : postureTrick ? (postureTrick.w > 0.35 ? postureTrick.clip : 'stand')
        : pawTrick ? (pawTrick.w > 0.2 ? 'sit' : 'stand') : st.posture ?? 'stand';
    if (this.trans) {
      const a = this.actions[this.trans.name];
      if (!a || a.time >= a.getClip().duration - 0.05 || (st.moving && this.trans.to !== 'stand')) {
        this.posture = this.trans.to;
        this.trans = null;
      }
    }
    if (!this.trans && want !== this.posture) {
      const from = this.posture;
      let tr = null;
      let to = want;
      if (want === 'stand') tr = POSTURE[from]?.leave;
      else if (from === 'stand') {
        // (pour se coucher : on s'assoit d'abord)
        if (POSTURE[want].from === 'sit') {
          tr = 'sit_down';
          to = 'sit';
        } else tr = POSTURE[want].enter;
      } else if (from === 'sit' && (want === 'lie' || want === 'sleep')) tr = 'lie_down';
      else if ((from === 'lie' || from === 'sleep') && (want === 'lie' || want === 'sleep')) tr = null;
      else tr = POSTURE[from]?.leave ?? null;
      if (st.moving || !tr || !this.actions[tr]) {
        this.posture = st.moving ? 'stand' : to;
      } else {
        const a = this.actions[tr];
        a.reset();
        a.play();
        this.trans = { name: tr, to: tr === POSTURE[from]?.leave ? 'stand' : to };
      }
    }
    // Poids voulus.
    const target = this.target;
    for (let j = 0; j < this.names.length; j++) target[this.names[j]] = 0;
    const trick = trickNow && !postureTrick && !(pawTrick && (this.trans || this.posture !== 'sit')) ? trickNow : null;
    if (this.trick) this.trick.age += dt;
    let fadeK = 5;
    if (this.trans && (this.trans.roll || !trick)) {
      target[this.trans.name] = 1;
      fadeK = 12;
    } else if (trick && this.actions[trick.clip]) {
      target[trick.clip] = trick.w;
      const rest = 1 - trick.w;
      if (rest > 0.01) target[this.posture === 'stand' ? 'idle' : POSTURE[this.posture].clip] = rest;
      fadeK = 8;
    } else if (this.trans) {
      target[this.trans.name] = 1;
      fadeK = 12;
    } else if (st.moving) {
      target[g === 'idle' ? 'walk' : g] = 1;
    } else if (this.posture !== 'stand') {
      target[POSTURE[this.posture].clip] = 1;
      fadeK = 4;
    } else if (st.action && this.actions[st.action]) {
      target[st.action] = 1;
      fadeK = 4;
    } else {
      target.idle = 1;
      fadeK = 3;
    }
    const k = 1 - Math.exp(-dt * fadeK);
    let lead = null;
    let leadW = 0;
    for (let j = 0; j < this.list.length; j++) {
      const name = this.names[j];
      const a = this.list[j];
      const was = this.w[name];
      let w = was + (target[name] - was) * k;
      if (w < 0.002) w = 0;
      this.w[name] = w;
      // Une allure qui entre se cale sur la phase de celle qui sort.
      if (was < 0.02 && w >= 0.02 && MOVING.includes(name) && this.lead && this.lead !== name) {
        const from = this.actions[this.lead];
        if (from) a.time = (from.time / from.getClip().duration) * a.getClip().duration;
      }
      a.setEffectiveWeight(w);
      if (MOVING.includes(name)) {
        const nat = this.natural[name];
        // (petits chiens : pas plus rapides — la cadence monte comme 1 / racine de la taille)
        a.timeScale = Math.min(2.2 / Math.sqrt(Math.min(1, size)), Math.max(0.45, (st.moving ? st.v : nat) / nat));
        if (w > leadW) {
          lead = name;
          leadW = w;
        }
      } else if (trick && name === trick.clip && trick.time !== undefined) {
        a.timeScale = 0;
        a.time = trick.time * a.getClip().duration;
      } else {
        // (sur commande, « assis ! », « couché ! » : les transitions plus vives)
        // (après la roulade, le salut attend que le chien soit relevé : il se relève d'un bond)
        a.timeScale = this.trans?.name !== name ? 1 : this.trans.roll && trick ? 3 : st.quick || postureTrick || pawTrick || this.trans.roll ? 1.8 : 1;
      }
    }
    if (lead && leadW > 0.3) this.lead = lead;
    this.mixer.update(dt);
    this.savePose();
    this.applyShift();
    this.overlay(dt, st, false);
    if (!this.curlTime(dt, st)) this.ground(st, dt);
    if (this.curlK > 0) this.curlUp(smooth(0, 1, this.curlK), this.curlSide);
  }

  /** Procédural par-dessus les clips. */
  overlay(dt, st, still) {
    const md = this.model;
    const B = md.build;
    const t = this.t;
    const u = md.uniforms;
    const sleeping = !!st.sleeping;
    // Respiration (plus lente endormi, haletante après l'effort ou par la chaleur) et embonpoint.
    this.pant += ((st.hot || st.v > 3.5 ? 1 : 0) - this.pant) * Math.min(1, dt * 0.6);
    const rate = sleeping ? 1.4 : 2.3 + this.pant * 9;
    u.cBreath.value = Math.sin(t * rate) * (sleeping ? 0.004 : 0.0025 + this.pant * 0.002);
    u.cFat.value = Math.max(-0.012, Math.min(0.03, ((st.fat ?? 1) - 1) * 0.08));
    u.cWet.value = st.wet ?? 0;
    // Gueule entrouverte et langue qui pend quand il halète ou qu'il est content.
    // (content : ouverte au-delà de la moitié de sa joie seulement — à 0,25, au calme, elle restait entrouverte sur une
    // fente de dents)
    const open = Math.max(this.pant * 0.9, Math.max(0, (st.happy ?? 0) - 0.5) * 0.7) * (sleeping ? 0 : 1);
    // (au calme, la gueule du shiba, ouverte dans ses animations, est refermée : sinon il montre les dents. Jusqu'à
    // l'angle de la gueule fermée, mesuré depuis la pose de repos du GLB (elle-même entrouverte) — pas d'un angle
    // fixe : fermée de 0,1 rad, l'idle montrait encore une rangée de dents ; de 0,2, la marche, sans piste de
    // mâchoire, la refermait trop et les dents du bas passaient à travers la lèvre)
    let shut = 0;
    if (B.model === 'shiba' && this.jaw) {
      _q.copy(this.jaw.userData.restQ).invert().multiply(this.jaw.quaternion);
      const a = 2 * Math.atan2(_q.x, _q.w);
      shut = Math.max(0, a - JAW_CLOSED) * (1 - Math.min(1, open * 2.5));
    }
    // (petites races à la tête remodelée : les lèvres, bien jointes chez le jack russell, y bâillaient au repos)
    if (B.model === 'jack' && B.forme) shut = JAW_SHAPED * (1 - Math.min(1, open * 2.5));
    if (this.jaw && (open > 0.01 || shut > 0)) this.turn(this.jaw, AX, (open * 0.22 + this.pant * 0.1 + Math.sin(t * rate) * 0.03 * this.pant) * this.jawK - shut);
    // Langue : en haletant, elle glisse vers l'avant sur les dents du bas et pend hors de la gueule (rentrée dans la
    // géométrie pour la gueule fermée — voir faceShape —, elle restait au fond de la gueule ouverte : un rictus de dents)
    // (content, gueule ouverte sans haleter : la langue avance à moitié et repose sur les dents du bas)
    const tk = Math.max(smooth(0.05, 0.6, this.pant), 0.5 * smooth(0.1, 0.35, open));
    if (this.tongueWay) {
      if (tk > 0.01 || this.isTongueOut) this.tongueWay.lay(tk > 0.01 ? tk : 0, (...turned) => this.turn(...turned), this.pinv);
      this.isTongueOut = tk > 0.01;
    } else if (this.tongueSlide && tk > 0.01) {
      this.tongue[0].position.addScaledVector(this.tongueSlide, tk);
      // (jack : la langue s'allonge aussi en sortant — chaque os s'écarte du précédent ; seule, glissée de plus que sa
      // longueur, elle sortait tout entière de la gueule)
      for (let i = 1; i < this.tongue.length; i++) this.tongue[i].position.multiplyScalar(1 + this.tongueStretch[i] * tk);
      for (let i = 0; i < this.tongue.length; i++) this.turn(this.tongue[i], AX, tk * this.tongueCurl[i]);
    }
    // Regard : vers ce qui l'intéresse (le joueur proche), sinon il regarde autour de lui ; moins en marche.
    const moving = !!st.moving;
    const head = md.head;
    const neck = md.neck;
    let yaw = (Math.sin(t * 0.37) * 0.5 + Math.sin(t * 0.13 + 1.7) * 0.5) * 0.45 * (moving ? 0.15 : 1);
    let pitch = Math.sin(t * 0.21 + 0.6) * 0.08;
    if (st.look) {
      yaw = clamp(Math.atan2(st.look.x, Math.max(0.05, st.look.z)), -1.0, 1.0);
      pitch = clamp(-Math.atan2(st.look.y, Math.hypot(st.look.x, st.look.z)), -0.5, 0.4);
    }
    if (sleeping || this.posture === 'sleep') {
      yaw = 0;
      pitch = 0;
    }
    const lk = Math.min(1, dt * 3);
    this.look.x += (yaw - this.look.x) * (still ? 1 : lk);
    this.look.y += (pitch - this.look.y) * (still ? 1 : lk);
    if (head) {
      this.turn(neck, AXIS_Y, this.look.x * 0.45);
      this.turn(head, AXIS_Y, this.look.x * 0.4);
      this.turn(head, AX, this.look.y * 0.5);
    }
    if (st.sad && !moving) this.turn(neck, AX, 0.18);
    // Tirer en laisse : l'encolure se tend en avant, la tête regarde devant (portée par le garrot et l'encolure : le corps
    // entier basculé soulevait les postérieurs de 4 à 15 cm, le chien pédalait dans le vide).
    if (st.pull) {
      this.turn(neck, AX, 0.16 * st.pull);
      this.turn(head, AX, -0.12 * st.pull);
    }
    // (ce que l'air triste, la laisse et le regard ont tourné l'encolure et la tête vers le bas : gardé par sitHead)
    this.neckOff = (st.sad && !moving ? 0.18 : 0) + 0.16 * (st.pull ?? 0);
    this.headOff = head ? this.look.y * 0.5 - 0.12 * (st.pull ?? 0) : 0;
    // Chien de troupeau : tête basse, encolure tendue (« l'œil »).
    if (st.herd && moving) this.turn(neck, AX, 0.3);
    // Clignement des yeux (shiba : paupières ; jack : dogLids.js) ; yeux clos endormi.
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blink = 1;
      this.blinkT = 2.5 + ((Math.sin(t * 12.9898) * 43758.5) % 1 + 1) % 1 * 4;
    }
    this.blink = Math.max(0, this.blink - dt * 7);
    const closed = sleeping || this.posture === 'sleep' ? 1 : Math.sin(Math.PI * this.blink);
    for (const x of this.lidQ) {
      if (!x) continue;
      const [b] = x;
      const up = b.name.startsWith('lidU');
      this.turn(b, AX, (up ? LID_SHUT.upper : LID_SHUT.lower) * closed);
    }
    if (md.kind === 'jack') md.shutEyes(closed > 0.5);
    // Oreilles : elles bougent vers ce qu'il écoute, se couchent quand il est triste ou endormi, se dressent au jeu.
    // Tête basse (renifler, manger, boire, dormir) : l'oreille tombante continue de pendre vers le sol au lieu de se
    // rabattre sur l'œil avec la tête ; l'oreille droite ne pointe plus à l'horizontale vers l'avant (moins redressée).
    const ears = md.ears;
    let hang = 0;
    if (ears.length && this.headChain) {
      _q.identity();
      for (const b of this.headChain) _q.multiply(b.quaternion);
      _v.copy(this.headFwd).applyQuaternion(_q);
      const nose = Math.atan2(-_v.y, Math.hypot(_v.x, _v.z));
      hang = Math.max(0, nose - 0.12) * (this.pendant ? 0.7 : 0.45);
    }
    for (let i = 0; i < ears.length; i++) {
      const e = ears[i];
      const s = e.userData.side;
      const n1 = Math.sin(t * 1.3 + i * 2.1) + Math.sin(t * 0.47 + i);
      const flick = Math.max(0, Math.sin(t * 1.7 + i * 2.6) - 0.93) * 12;
      const down = (st.sad ? 0.35 : 0) + (sleeping ? 0.25 : 0);
      // (négatif : oreille couchée en arrière — ou, tombante, ramenée vers le bout du nez)
      this.turn(e, AX, n1 * 0.04 - flick * 0.2 - down * 0.5 - hang);
      this.turn(e, AZ, -s * (down * 0.35 + flick * 0.1));
    }
    // Queue : port de la race, plus haut au trot et au jeu, frétille quand il est content, basse s'il est triste.
    const tb = md.tailBones;
    if (tb.length) {
      const happy = st.happy ?? 0;
      this.wagAmt += ((sleeping ? 0 : Math.max(happy, st.action === 'wag' ? 1 : 0)) - this.wagAmt) * Math.min(1, dt * 3);
      const freq = 6 + happy * 6;
      const wag = Math.sin(t * freq) * (0.15 + 0.5 * this.wagAmt) * (B.tail === 'curl' ? 0.4 : 1) + Math.sin(t * 0.9) * 0.05;
      // (lévriers : au galop, la queue part en arrière dans l'axe du dos, en gouvernail — pas une ficelle entre les jarrets)
      const run = B.tail === 'whip' ? 0.6 : 0.25;
      // (panache relevé haut en action — trot, galop, jeu — : toller ; pas quand il est triste)
      const action = B.tailAction * (st.sad ? 0 : (moving ? 0.6 * Math.min(1, st.v / 2.2) : 0) + 0.35 * happy);
      const lift = (moving ? Math.min(1, st.v / 3) * run : 0) + happy * 0.15 + action - (st.sad ? 0.5 : 0) - (sleeping ? 0.2 : 0);
      const seat = SEAT_TAILS.has(B.tail) ? Math.min(1, (this.w.sit ?? 0) + (this.w.paw ?? 0)) : 0;
      const low = this.posture !== 'stand' ? 1 - seat : 0;
      for (let i = 0; i < tb.length; i++) {
        const b = tb[i];
        b.quaternion.copy(this.tailRest[i]);
        const f = 1 - i / tb.length;
        if (i === 0) this.turn(b, AX, lift - low * 0.35 + seat * TAIL_SEAT); // (positif : queue relevée)
        else if (seat > 0) this.turn(b, AX, -seat * TAIL_FLAT);
        // Battement de côté : autour de l'axe perpendiculaire à l'os et au côté du chien (dans le repère du parent : la
        // direction de l'os après son port, le côté par le repos du parent — le port courbe la queue dans le plan du dos,
        // le côté n'en change pas). Autour de la verticale, une queue dressée (jack, chihuahua, yorkshire), en
        // tire-bouchon (carlin) ou couchée sur le dos (spitz) tournait sur elle-même sans battre.
        _ax.copy(this.tailDir[i]).applyQuaternion(b.quaternion);
        _u.copy(AX).applyQuaternion(this.pinv.get(b));
        _w.crossVectors(_u, _ax);
        // (queue enroulée, en tire-bouchon : elle bat d'un bloc depuis sa base — chaque os battant autour de son axe, les
        // battements s'annulaient dans la boucle)
        const curled = B.tail === 'screw' || B.tail === 'curl';
        const ang = wag * (i === 0 ? (curled ? 1.1 : 0.8) : curled ? 0 : 0.25 * f) * this.tailWagK;
        if (ang && _w.lengthSq() > 1e-8) b.quaternion.premultiply(_q.setFromAxisAngle(_w.normalize(), ang));
      }
    }
    // Sabots… pattes : voir ground.
  }

  /**
   * Pattes jamais sous le sol (fondu entre deux clips, proportions de la race), queue au-dessus du sol : le corps est
   * relevé de ce qui dépasse, la queue relevée autour de sa base. Positions des points d'appui par les matrices des os
   * (une mise à jour des matrices du squelette par image, faite ici plutôt qu'au rendu).
   */
  /**
   * Pieds au sol. Au pas et au trot, la sole la plus basse est posée sur le sol (relevée tout de suite, descendue
   * en douceur) ; au galop et pendant le saut, le chien est seulement relevé (il a des temps de suspension) ; à
   * l'arrêt (debout, assis, couché, tours), les soles sont posées et le corps ne s'enfonce pas sous le sol.
   * dt : 0 pour une pose fixe (vignettes, caisse de transport) : sans transition.
   */
  ground(st, dt = 0) {
    const md = this.model;
    md.root.updateMatrixWorld(true);
    _m.copy(md.root.matrixWorld).invert();
    let low = Infinity;
    for (let l = 0; l < md.legs.length; l++) {
      const paw = md.legs[l].paw;
      for (const p of this.solePts[l]) {
        const y = _v.copy(p).applyMatrix4(paw.matrixWorld).applyMatrix4(_m).y;
        if (y < low) low = y;
      }
    }
    if (!Number.isFinite(low)) low = 0;
    const air = this.trick?.clip === 'jump' && this.trick.age < 0.25;
    let target;
    let floor = -low;
    if (st.moving || air) {
      target = !air && this.gait !== 'run' ? -low : Math.max(0, -low);
    } else {
      let lowB = Infinity;
      const skipMid = this.lying > 0.5 ? this.bodyMid : null;
      for (let q = 0; q < this.bodyPts.length; q++) {
        if (skipMid?.[q]) continue;
        _w.set(0, 0, 0);
        for (const [b, p, w] of this.bodyPts[q]) _w.addScaledVector(_v.copy(p).applyMatrix4(b.matrixWorld), w);
        const y = _w.applyMatrix4(_m).y + (skipMid && this.bodySilk ? this.bodySilk[q] : 0);
        if (y < lowB) lowB = y;
      }
      target = Math.max(-low, Number.isFinite(lowB) ? -(lowB + this.bodyAllow) : -Infinity);
      floor = target;
    }
    // (relevé tout de suite, redescendu en douceur — sauf au pas, où un pied est toujours posé : le chien qui tire en
    // laisse ne flotte plus ; plus vite au trot, à la réception d'un saut et pendant les tours, un salut dure 0,8 s)
    const rate = st.moving && !air && this.gait === 'walk' ? Infinity : st.moving && !air && this.gait === 'trot' ? 12 : air ? 25 : this.trick?.age < 0.5 ? 20 : 6;
    let off = dt > 0 ? this.gOff + (target - this.gOff) * Math.min(1, dt * rate) : target;
    off = Math.max(off, floor);
    this.gOff = off;
    if (Math.abs(off) > 0.0003) {
      md.body.position.y += off;
      md.root.updateMatrixWorld(true);
    }
    if (st.moving && !air && dt > 0) {
      this.footLock(dt);
      // (un membre tourné peut descendre un peu : le corps est relevé de ce qui passerait sous le sol)
      let low2 = Infinity;
      for (let l = 0; l < md.legs.length; l++) {
        for (const p of this.solePts[l]) {
          const y = _v.copy(p).applyMatrix4(md.legs[l].paw.matrixWorld).applyMatrix4(_m).y;
          if (y < low2) low2 = y;
        }
      }
      if (low2 < -0.0005) {
        md.body.position.y -= low2;
        this.gOff -= low2;
        md.root.updateMatrixWorld(true);
      }
    } else {
      this.plant.fill(null);
      this.lockAng.fill(0);
      this.lockSide.fill(0);
    }
    if (st.moving || air) return;
    // Assis (et en s'asseyant, en se relevant, en donnant la patte, au début de « se coucher ») : voir settleSit. La
    // bascule suit le poids de ces clips et se fond dans le temps (coupée net quand le poids des clips d'assise
    // passait sous 0,3, elle faisait se cabrer le teckel de 18 cm en une image au début de « se coucher »).
    const sitW = (this.w.sit ?? 0) + (this.w.sit_down ?? 0) + (this.w.stand_up ?? 0) + (this.w.paw ?? 0);
    const lieW = (this.w.lie ?? 0) + (this.w.sleep ?? 0) + (this.w.lie_down ?? 0) + (this.w.get_up ?? 0);
    // (pendant une transition, selon son avancement : la bascule vient en fin de « s'asseoir », part au début de « se
    // relever », et reste au début de « se coucher » jusqu'à ce que le corps touche)
    const prog = (nm) => (this.actions[nm] ? this.actions[nm].time / this.actions[nm].getClip().duration : 0);
    const settleW = this.trick?.clip === 'rollover' ? 0 : Math.min(1, (this.w.sit ?? 0) + (this.w.paw ?? 0)
      + (this.w.sit_down ?? 0) * smooth(0.5, 1, prog('sit_down'))
      + (this.w.stand_up ?? 0) * (1 - smooth(0, 0.45, prog('stand_up')))
      + (this.w.lie_down ?? 0) * (1 - smooth(0.25, 0.85, prog('lie_down'))));
    if (settleW > 0.002 || Math.abs(this.sitTilt) > 0.001) this.settleSit(settleW, dt);
    // Couché, endormi (races du jack aux membres changés : aucun clip couché de leur gabarit ; lévriers, au couché du
    // gabarit long accroupi, croupe en l'air) : postérieurs repliés au sol comme ceux du jack russell, puis le corps
    // reposé (voir foldHind).
    const lieSettle = this.base.kind === 'jack' || this.gabarit === 'long' ? Math.min(1, (this.w.lie ?? 0) + (this.w.sleep ?? 0) + (this.w.lie_down ?? 0) * smooth(0.4, 1, prog('lie_down')) + (this.w.get_up ?? 0) * (1 - smooth(0, 0.5, prog('get_up')))) : 0;
    if (!(lieSettle > 0.01)) this.lieTilt = 0;
    // (couché : la peau du ventre entre les cuisses — poids des deux postérieurs — n'est pas un appui ; voir bodyMid)
    this.lying = lieSettle;
    const skipMid = lieSettle > 0.01 ? this.bodyMid : null;
    if (lieSettle > 0.01 && this.trick?.clip !== 'rollover') {
      this.foldHind(lieSettle, true);
    }
    // (races du jack sans gabarit — cavalier, cocker, chihuahua, jack russell — : leur clip couché leur va, avant-bras
    // posés à plat ; seuls les postérieurs, que les membres un peu raccourcis laissaient de 0,8 à 2,8 cm en l'air, sont
    // repliés au sol. Le reste — bascule, corps reposé, antérieurs abaissés — les relevait sur leurs antérieurs dressés)
    if (lieSettle > 0.01 && this.trick?.clip !== 'rollover' && !(this.base.kind === 'jack' && !this.gabarit)) {
      // (poitrine profonde des lévriers posée, croupe encore en l'air : le corps bascule, l'avant sur son appui, jusqu'à
      // poser l'arrière)
      const zMid = (md.legs[0].pivot.getWorldPosition(_u).applyMatrix4(_m).z + md.legs[2].pivot.getWorldPosition(_v).applyMatrix4(_m).z) / 2;
      let tilt = 0;
      for (let pass = 0; pass < 3; pass++) {
        let fy = Infinity;
        let fz = 0;
        let ry = Infinity;
        let rz = 0;
        for (let q = 0; q < this.bodyPts.length; q++) {
          if (skipMid?.[q]) continue;
          const y = this.skinY(this.bodyPts[q]) + (this.bodySilk ? this.bodySilk[q] : 0);
          if (_w.z > zMid ? y < fy : y < ry) {
            if (_w.z > zMid) [fy, fz] = [y, _w.z];
            else [ry, rz] = [y, _w.z];
          }
        }
        const gap = ry - fy;
        if (!(gap > 0.006) || !(fz - rz > 0.05)) break;
        const th = Math.max(-0.3 - tilt, -gap / (fz - rz)) * lieSettle;
        if (!(Math.abs(th) > 0.001)) break;
        this.turn(md.body, AX, th);
        tilt += th;
        md.root.updateMatrixWorld(true);
      }
      // (fondue dans le temps : l'appui le plus bas de l'avant ou de l'arrière change d'un point à l'autre pendant « se
      // coucher », la bascule sautait de 4 cm en une image)
      const lt = dt > 0 ? (this.lieTilt ?? 0) + (tilt - (this.lieTilt ?? 0)) * Math.min(1, dt * 6) : tilt;
      if (Math.abs(lt - tilt) > 1e-5) {
        this.turn(md.body, AX, lt - tilt);
        md.root.updateMatrixWorld(true);
      }
      this.lieTilt = lt;
      let lowB = Infinity;
      const silk = this.bodySilk;
      for (let q = 0; q < this.bodyPts.length; q++) if (!skipMid?.[q]) lowB = Math.min(lowB, this.skinY(this.bodyPts[q]) + (silk ? silk[q] : 0));
      for (let l = 0; l < md.legs.length; l++) {
        for (const p of this.solePts[l]) lowB = Math.min(lowB, _v.copy(p).applyMatrix4(md.legs[l].paw.matrixWorld).applyMatrix4(_m).y);
      }
      // (au poids du couché : pendant « se coucher », reposé d'un coup sur le plus bas des appuis, le corgi sautait de 6 cm)
      if (Number.isFinite(lowB) && Math.abs(lowB + this.bodyAllow * 0.5) > 0.002) {
        md.body.position.y -= (lowB + this.bodyAllow * 0.5) * lieSettle;
        md.root.updateMatrixWorld(true);
      }
      // (races du jack aux membres changés — teckel, corgi, carlin, bouledogue, yorkshire, spitz nain — : antérieurs
      // allongés devant, qui flottaient de 3 à 6 cm. L'avant-bras s'abaisse au coude jusqu'à poser le poignet (à
      // l'épaisseur de la main au-dessus du sol), la main gardant son inclinaison — tournée d'autant en sens inverse au
      // poignet — ; puis la main se pose à plat au poignet. Si le poignet ne peut descendre assez, le bras descend à
      // l'épaule, l'avant-bras gardant son inclinaison. Le poitrail ne bouge pas. — En posant la main d'un seul coup de
      // coude, le poignet passait 1 à 1,4 cm sous le sol.)
      const sole = (l) => {
        let lo = Infinity;
        for (const p of this.solePts[l]) {
          _v.copy(p).applyMatrix4(md.legs[l].paw.matrixWorld).applyMatrix4(_m);
          if (_v.y < lo) [lo] = [_v.y, _q2v.copy(_v)];
        }
        return lo;
      };
      const head = (b, out) => out.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m);
      for (const l of this.base.kind === 'jack' ? [0, 1] : []) {
        const leg = md.legs[l];
        // (épaisseur de la main : plus grande distance de l'articulation des doigts à la sole)
        const r = this.solePts[l].reduce((a, p) => Math.max(a, p.length()), 0);
        for (let pass = 0; pass < 2; pass++) {
          if (!(sole(l) > 0.003)) break;
          const wr = head(leg.fetlock, _u);
          if (!(wr.y > r + 0.002)) break;
          const a = raiseAngle(head(leg.knee, _w), wr, r, 0.9) * lieSettle;
          if (!(Math.abs(a) > 1e-4)) break;
          this.turn(leg.knee, AX, a);
          leg.knee.updateMatrixWorld(true);
          this.turn(leg.fetlock, AX, -a);
          leg.fetlock.updateMatrixWorld(true);
        }
        for (let pass = 0; pass < 2; pass++) {
          if (!(sole(l) > 0.003)) break;
          const a = raiseAngle(head(leg.fetlock, _w), _q2v, 0.001, 0.9) * lieSettle;
          if (!(Math.abs(a) > 1e-4)) break;
          this.turn(leg.fetlock, AX, a);
          leg.fetlock.updateMatrixWorld(true);
        }
        for (let pass = 0; pass < 3; pass++) {
          const lo = sole(l);
          const room = Math.min(head(leg.fetlock, _u).y - r, head(leg.knee, _u).y - 1.5 * r);
          if (!(lo > 0.003) || !(room > 0.001)) break;
          const e = head(leg.knee, _u);
          const a = raiseAngle(head(leg.pivot, _w), e, e.y - Math.min(lo - 0.001, room), 0.8) * lieSettle;
          if (!(Math.abs(a) > 1e-4)) break;
          this.turn(leg.pivot, AX, a);
          leg.pivot.updateMatrixWorld(true);
          this.turn(leg.knee, AX, -a);
          leg.knee.updateMatrixWorld(true);
        }
      }
      if (this.base.kind === 'jack') {
        // (peau du flanc tirée par le bras descendu — poids du membre jusque sous le ventre — : jamais sous le sol)
        let lowB2 = Infinity;
        for (let q = 0; q < this.bodyPts.length; q++) if (this.bodyTrunk[q]) lowB2 = Math.min(lowB2, this.skinY(this.bodyPts[q]));
        if (lowB2 < -0.001) {
          md.body.position.y -= lowB2 * lieSettle;
          md.root.updateMatrixWorld(true);
        }
      }
      // (lévriers, caniche : antérieurs qui flottent au-dessus du sol, l'avant-bras descend, au coude puis au poignet,
      // jusqu'à poser le pied ; pas les petits chiens, dont l'avant-bras plongeait alors vers le sol, appuyé sur les
      // doigts)
      for (const l of this.gabarit === 'long' ? [0, 1] : []) {
        const leg = md.legs[l];
        for (const b of [leg.knee, leg.fetlock]) {
          let lo = Infinity;
          for (const p of this.solePts[l]) {
            _v.copy(p).applyMatrix4(leg.paw.matrixWorld).applyMatrix4(_m);
            if (_v.y < lo) [lo] = [_v.y, _u.copy(_v)];
          }
          if (!(lo > 0.006)) break;
          const c = _w.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m);
          this.turn(b, AX, raiseAngle(c, _u, 0.002, 0.6) * lieSettle);
          b.updateMatrixWorld(true);
        }
      }
    }
    // (aussi au début d'un tour assis ou patte, quand le chien reniflait encore)
    if (sitW < 0.1 && lieW < 0.1 && (!this.trick || this.trick.clip === 'sit' || this.trick.clip === 'paw')) this.settleStand();
    // Queue : sa peau (poil compris) au-dessus du sol, assis, couché, endormi — chaque os relevé, de la base au bout, de
    // ce qui passe encore sous le sol au-delà de lui. (Tenue par ses articulations seulement, la queue épaisse entrait
    // de 6 à 9 cm dans le sol, sur la table du salon ou la scène.)
    const tb = md.tailBones;
    const floorT = 0.004;
    if (tb.length && this.tailPts.length) {
      // (deux passes : une queue pendante qui plonge dans le sol — teckel assis — demande plus d'un os par passe.
      // Chaque os garde le sens de relèvement de l'image d'avant et ne retombe qu'en douceur : en choisissant à chaque
      // image le plus petit angle, la queue basculait d'une solution à l'autre — elle passait sous le corps et
      // disparaissait, 40 à 65 cm en une image)
      const fadeT = dt > 0 ? Math.exp(-dt * 5) : 0;
      const prev = this.tailRaise;
      const now = new Array(tb.length).fill(0);
      for (let pass = 0; pass < 2; pass++) {
        let any = false;
        for (let i = 0; i < tb.length; i++) {
          let lowY = Infinity;
          for (const pt of this.tailPts) {
            if (pt.bone < i) continue;
            const y = this.skinY(pt.inf);
            if (y < lowY) {
              lowY = y;
              _u.copy(_w);
            }
          }
          let th = 0;
          const max = i === 0 ? 1.4 : 1.0;
          if (lowY < floorT) th = raiseAngle(_v.setFromMatrixPosition(tb[i].matrixWorld).applyMatrix4(_m), _u, floorT + 0.004, max, now[i] || prev[i] || 0);
          if (pass === 0) {
            const held = (prev[i] ?? 0) * fadeT;
            if (held && (!th || Math.sign(th) === Math.sign(held)) && Math.abs(held) > Math.abs(th)) th = held;
          }
          if (Math.abs(th) < 1e-5) continue;
          any = true;
          now[i] += th;
          this.turn(tb[i], AX, th);
          tb[i].updateMatrixWorld(true);
        }
        if (!any) break;
      }
      this.tailRaise = now;
    }
    // Tête : jamais sous le sol (races aux pattes courtes qui reniflent, mangent ou boivent, roulade) — l'encolure la
    // relève de ce qui dépasse.
    if (this.headPts.length && md.neck) {
      for (let pass = 0; pass < 2; pass++) {
        let lowY = Infinity;
        for (const inf of this.headPts) {
          const y = this.skinY(inf);
          if (y < lowY) {
            lowY = y;
            _u.copy(_w);
          }
        }
        const floorH = 0.008;
        if (!(lowY < floorH)) break;
        this.turn(md.neck, AX, raiseAngle(_v.setFromMatrixPosition(md.neck.matrixWorld).applyMatrix4(_m), _u, floorH + 0.004, 0.8));
        md.neck.updateMatrixWorld(true);
      }
    }
    // Roulade : sur le dos, ce sont le dos, l'encolure, la tête et les oreilles qui touchent le sol (scène du
    // spectacle) — des parties que les points d'appui des poses ne couvrent pas toutes (oreilles du berger allemand
    // 5 cm, dos 15 cm sous la scène ; l'encolure relevée pour un point de la tête en descendait un autre). Le tour est
    // court et rare : à la fin, la peau entière (un sommet sur trois) est mesurée et le corps relevé.
    if (this.trick?.clip === 'rollover') {
      const lo = this.skinLow(3);
      if (lo < -this.bodyAllow) {
        md.body.position.y -= lo + this.bodyAllow;
        md.root.updateMatrixWorld(true);
      }
    }
  }

  /**
   * Pieds en appui tenus sur place (pas, trot, galop) : quand une patte se pose, la place de ses doigts dans le monde
   * est notée ; tant qu'elle reste posée, le membre est tourné à l'épaule ou à la hanche pour y ramener les doigts (de
   * l'avant à l'arrière et sur le côté). Les membres raccourcis ou allongés d'une race changent la longueur de la
   * foulée des clips (teckel : antérieurs 30 % plus courts que les postérieurs) : sans cela, les pieds patinaient en
   * appui (au galop aussi : 3 à 6 % de la course, 1,7 cm par appui pour le galgo).
   */
  footLock(dt = 1 / 60) {
    const md = this.model;
    const inv = _m; // (inverse de la racine, voir ground)
    // (rotation de la racine seule, et son échelle : sa matrice porte aussi la taille du chien)
    md.root.matrixWorld.decompose(_rt, _rq, _rs);
    _rq.invert();
    this.relTop ??= [0, 0, 0, 0];
    const lowOf = (leg, l) => {
      let low = Infinity;
      for (const p of this.solePts[l]) {
        const y = _v.copy(p).applyMatrix4(leg.paw.matrixWorld).applyMatrix4(inv).y;
        if (y < low) low = y;
      }
      return low;
    };
    for (let l = 0; l < md.legs.length; l++) {
      const leg = md.legs[l];
      // Le clip décide de l'appui (hauteur du pied dans sa pose). Prise d'appui à 15 mm du sol, lâchée à 20 : le pied
      // du clip arrive encore lancé en avant ; pris à 7 mm, il filait avec le corps jusqu'au sol puis s'arrêtait net
      // (2 cm en une image au pas) — tenu plus haut, il finit de descendre à sa place.
      const lowClip = lowOf(leg, l);
      const planted = !!this.plant[l];
      const down = lowClip < (planted ? 0.016 : 0.011);
      let ang = this.lockAng[l];
      let sd = this.lockSide[l];
      if (!down || !planted) {
        // Pied levé ou nouvelle prise : la correction d'avant s'efface — seulement une fois le pied à plus de 1 cm du
        // sol, en entier quand il est monté à 3 cm, et jamais de plus de 4 mm au bout des doigts par image (effacée
        // de 18 % par image, le pied encore posé sautait de 2 à 5 cm au trot).
        if (planted) this.relTop[l] = 0;
        if (ang || sd) {
          this.turn(leg.pivot, AX, ang);
          this.turn(leg.pivot, AZ, sd);
          leg.pivot.updateMatrixWorld(true);
          const low = lowOf(leg, l);
          const prevTop = this.relTop[l];
          this.relTop[l] = Math.max(prevTop, low);
          const cap0 = 1 - smooth(0.01, 0.03, prevTop);
          const cap1 = 1 - smooth(0.01, 0.03, this.relTop[l]);
          const ratio = cap0 > 1e-3 ? cap1 / cap0 : 0;
          const fade = Math.exp(-dt * 12 * smooth(0.01, 0.03, low)) * ratio;
          const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
          const arm = Math.max(0.05 * _rs.y, _w.setFromMatrixPosition(leg.pivot.matrixWorld).sub(toe).applyQuaternion(_rq).y);
          // (borne : 4 mm par image au ras du sol, 2 cm à 3 cm du sol)
          const dmax = ((0.004 + 0.016 * smooth(0.005, 0.03, low)) * _rs.y) / arm;
          const a2 = ang + clamp(ang * fade - ang, -dmax, dmax);
          const s2 = sd + clamp(sd * fade - sd, -dmax, dmax);
          this.turn(leg.pivot, AZ, s2 - sd);
          this.turn(leg.pivot, AX, a2 - ang);
          leg.pivot.updateMatrixWorld(true);
          ang = Math.abs(a2) > 1e-4 ? a2 : 0;
          sd = Math.abs(s2) > 1e-4 ? s2 : 0;
        }
        this.lockAng[l] = ang;
        this.lockSide[l] = sd;
        this.plant[l] = down ? this.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld) : null;
        continue;
      }
      // (en long et sur le côté : les membres d'un gabarit allongés ou raccourcis pour la race balancent le pied posé
      // de quelques millimètres avec le roulis du corps, 0,6 mm par image chez le teckel ; deux passes, le pied n'étant
      // pas à l'aplomb de l'articulation ; recalculée depuis la pose du clip à chaque image)
      let th = 0;
      let ph = 0;
      for (let pass = 0; pass < 2; pass++) {
        // (bout des doigts : le point posé, voir toePts)
        const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
        // écart dans le repère du chien (avant : +z), à corriger en tournant le membre autour de son articulation haute
        const err = _v.copy(toe).sub(this.plant[l]).applyQuaternion(_rq);
        const ez = err.z;
        const ex = err.x;
        const top = _w.setFromMatrixPosition(leg.pivot.matrixWorld);
        const Lg = Math.max(0.05, top.distanceTo(toe));
        // (trop loin de sa place, le pied repart : nouvelle prise d'appui, la correction s'efface en fondu)
        const off = !pass && Math.abs(ez) > 0.45 * Lg;
        // (rotation +θ autour de x : le pied, sous l'articulation, recule de L sin θ ; +φ autour de z : il part vers +x
        // de L sin φ ; bornées — sur le côté jusqu'à sideMax : en virage serré au pas, le corps tourne sous le pied
        // posé ; bornée à 0,2, la correction ne suivait plus et le postérieur des pattes courtes glissait de 8 à 10 cm
        // par appui, à 0,38 encore de 4 à 6 cm — teckel, corgi, jack russell)
        const sm = this.sideMax;
        const dth = clamp(Math.asin(clamp(ez / Lg, -0.5, 0.5)), -0.52 - th, 0.52 - th);
        const dph = clamp(-Math.asin(clamp(ex / Lg, -sm, sm)), -sm - ph, sm - ph);
        const moved = Math.abs(dth) >= 1e-4 || Math.abs(dph) >= 1e-4;
        if (moved) {
          th += dth;
          ph += dph;
          this.turn(leg.pivot, AX, dth);
          this.turn(leg.pivot, AZ, dph);
          leg.pivot.updateMatrixWorld(true);
        }
        if (off) {
          this.plant[l] = null;
          this.relTop[l] = 0;
        }
        if (off || !moved) break;
      }
      // (relâché au sol, la correction ne saute pas pour autant : la différence avec celle de l'image d'avant est
      // bornée de même)
      if (!this.plant[l]) {
        const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
        const arm = Math.max(0.05 * _rs.y, _w.setFromMatrixPosition(leg.pivot.matrixWorld).sub(toe).applyQuaternion(_rq).y);
        const dmax = (0.004 * _rs.y) / arm;
        const a2 = ang + clamp(th - ang, -dmax, dmax);
        const s2 = sd + clamp(ph - sd, -dmax, dmax);
        this.turn(leg.pivot, AX, a2 - th);
        this.turn(leg.pivot, AZ, s2 - ph);
        leg.pivot.updateMatrixWorld(true);
        th = a2;
        ph = s2;
      }
      this.lockAng[l] = th;
      this.lockSide[l] = ph;
    }
  }

  /**
   * Chien assis, posé sur sa croupe : le dos d'une race longue aux pattes avant courtes (teckel, corgi, petits chiens)
   * n'a pas la pente de celui du shiba du clip, et ses pieds avant restaient en l'air (30 cm pour le teckel, 22 pour
   * le corgi, 4 à 6 pour le jack ou le carlin). Le corps bascule vers l'avant autour de l'os racine, de l'écart entre
   * les pieds avant et le reste de l'appui (pieds arrière, croupe), puis est reposé au sol ; les pieds arrière qui
   * flottent encore (croupe au poil épais : terre-neuve) sont descendus en tournant le membre à la hanche.
   */
  settleSit(k = 1, dt = 0) {
    const md = this.model;
    const lowSole = (l, out) => {
      out.y = Infinity;
      for (const p of this.solePts[l]) {
        _v.copy(p).applyMatrix4(md.legs[l].paw.matrixWorld).applyMatrix4(_m);
        if (_v.y < out.y) out.copy(_v);
      }
      return out;
    };
    const f = V();
    const o = V();
    const t = V();
    // appui hors pieds avant : pieds arrière et peau du corps (croupe), avec la marge du poil — races du jack : sans la
    // peau des antérieurs (le bas d'un antérieur, aussi bas que le pied, rendait l'écart pieds avant / croupe presque
    // nul : selon un dixième de millimètre, le chiot carlin assis basculait ou non, croupe 2,8 cm sous le sol)
    const lowRest = () => {
      o.y = Infinity;
      for (const l of [2, 3]) if (lowSole(l, t).y < o.y) o.copy(t);
      for (let q = 0; q < this.bodyPts.length; q++) {
        if (this.bodyFront?.[q]) continue;
        const pt = this.bodyPts[q];
        const y = this.skinY(pt) + this.bodyAllow;
        if (y < o.y) o.set(_w.x, y, _w.z);
      }
      return o;
    };
    const lowFront = () => {
      lowSole(0, f);
      if (lowSole(1, t).y < f.y) f.copy(t);
      return f;
    };
    let total = 0;
    const settled = !this.trans && (this.w.sit ?? 0) + (this.w.paw ?? 0) > 0.7;
    // (pattes courtes du jack — teckel, corgi — : antérieurs tendus d'aplomb avant la bascule, le poitrail monte d'autant)
    const short = this.gabarit === 'court' && this.base.kind === 'jack';
    if (short) this.straightFront(k);
    for (let pass = 0; pass < 4; pass++) {
      lowFront();
      lowRest();
      // (positif : les pieds avant sont en l'air ; négatif : c'est la croupe qui flotte, l'avant posé — corrigé
      // seulement une fois assis : en s'asseyant, la croupe est encore en l'air)
      const gap = f.y - o.y;
      if (!(Math.abs(gap) > 0.004) || (gap < 0 && !settled)) break;
      const th = clamp(gap / Math.max(0.05, f.z - o.z), -0.4 - total, 0.7 - total);
      if (!(Math.abs(th) > 0.001)) break;
      const front = gap < 0;
      const floor = front ? f.y : o.y;
      this.turn(md.body, AX, th);
      total += th;
      md.root.updateMatrixWorld(true);
      // (la bascule se fait autour de l'appui qui touche : la croupe et les pieds arrière reviennent à leur hauteur
      // d'avant quand l'avant descend, les pieds avant quand l'arrière descend. Reposé sur le plus bas des appuis,
      // l'arrière-train montait — teckel et corgi assis croupe en l'air, pieds arrière à 10 cm du sol.)
      md.body.position.y -= (front ? lowFront().y : lowRest().y) - floor;
      md.root.updateMatrixWorld(true);
    }
    // Bascule pondérée (poids des clips d'assise) et fondue dans le temps : on corrige celle qu'on vient de trouver.
    const want = total * k;
    const tilt = dt > 0 ? this.sitTilt + (want - this.sitTilt) * Math.min(1, dt * 10) : want;
    this.sitTilt = tilt;
    if (Math.abs(tilt - total) > 1e-4) {
      const floor = lowRest().y;
      this.turn(md.body, AX, tilt - total);
      md.root.updateMatrixWorld(true);
      md.body.position.y -= lowRest().y - floor;
      md.root.updateMatrixWorld(true);
    }
    if (k < 0.05) return;
    if (short) {
      this.foldHind(k);
      // (antérieur tendu resté plus haut que l'autre — le corps un peu roulé de l'assis du clip, reins fléchis : 0,7 à
      // 0,9 cm sous le pied droit du teckel et du corgi — : l'omoplate tourne pour le poser à la hauteur de l'autre ;
      // pas en donnant la patte)
      if (!((this.w.paw ?? 0) > 0.05)) {
        const lo = Math.min(lowSole(0, t).y, lowSole(1, t).y);
        for (const l of [0, 1]) {
          const leg = md.legs[l];
          const s = lowSole(l, t);
          if (!leg.top || !(s.y > lo + 0.003)) continue;
          const c = _u.setFromMatrixPosition(leg.top.matrixWorld).applyMatrix4(_m);
          this.turn(leg.top, AX, raiseAngle(c, s, lo + 0.0005, 0.25) * k);
          leg.top.updateMatrixWorld(true);
        }
      }
    }
    // Pieds avant sous le sol (gabarit long du caniche : 2 cm) : le corps est relevé pour les poser, puis basculé autour
    // d'eux pour reposer la croupe — bascule fondue dans le temps quand le chien finit de s'asseoir ou se relève (prise
    // d'un coup à la fin de « s'asseoir », la tête du teckel aux reins fléchis sautait de 5 cm en une image).
    this.settledW = dt > 0 ? (this.settledW ?? 0) + ((settled ? 1 : 0) - (this.settledW ?? 0)) * Math.min(1, dt * 5) : settled ? 1 : 0;
    const sw = this.settledW;
    if (sw > 0.01 && lowFront().y < -0.003) {
      md.body.position.y -= f.y;
      md.root.updateMatrixWorld(true);
      for (let pass = 0; pass < 3; pass++) {
        lowFront();
        lowRest();
        const gap = f.y - o.y;
        if (!(gap < -0.003)) break;
        const floor = f.y;
        this.turn(md.body, AX, clamp(gap / Math.max(0.05, f.z - o.z), -0.25, 0) * sw);
        md.root.updateMatrixWorld(true);
        md.body.position.y -= lowFront().y - floor;
        md.root.updateMatrixWorld(true);
      }
    }
    // Pieds arrière encore en l'air au-dessus de la croupe posée (bouledogue, carlin : 2 cm) : le membre tourne à la
    // hanche, puis le jarret se plie, jusqu'à les poser.
    lowRest();
    const base = Math.max(0, o.y);
    // (deux passes : l'os ne tourne pas exactement dans le plan du corps, la première laisse 1 à 2 cm)
    for (const l of [2, 3]) {
      const leg = md.legs[l];
      for (let pass = 0; pass < 2; pass++) {
        for (const [b, max] of [[leg.pivot, 0.45], [leg.knee, 0.4]]) {
          const s = lowSole(l, t);
          if (!b || !(s.y > base + 0.004)) break;
          const c = _u.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m);
          this.turn(b, AX, raiseAngle(c, s, base + 0.001, max));
          b.updateMatrixWorld(true);
        }
      }
    }
    // (encolure et tête en dernier : après toutes les bascules du corps)
    if (short) this.sitHead(k);
  }

  /**
   * Oriente l'os b pour que son enfant (position monde child) parte dans la direction voulue want (repère du chien),
   * au poids k (0 : rien). Les enfants suivent (matrices mises à jour).
   */
  aimBone(b, child, want, k) {
    const md = this.model;
    const pos = _u.setFromMatrixPosition(b.matrixWorld);
    const cur = _v.copy(child).sub(pos);
    if (cur.lengthSq() < 1e-12) return;
    md.root.getWorldQuaternion(_rq);
    const w = _w.copy(want).applyQuaternion(_rq).normalize();
    const q = _q.setFromUnitVectors(cur.normalize(), w);
    if (k < 1) q.slerp(_qI, 1 - k);
    const bw = b.getWorldQuaternion(_q3);
    const pw = b.parent.getWorldQuaternion(_q4).invert();
    b.quaternion.copy(pw.multiply(q.multiply(bw)));
    b.updateMatrixWorld(true);
  }

  /**
   * Assis, pattes courtes du jack (teckel, corgi) : les antérieurs tendus d'aplomb sous l'épaule (le clip du gabarit
   * gardait le coude plié, l'humérus presque à plat : poitrail 5 cm plus bas, dos à 13° pour le teckel).
   */
  straightFront(k) {
    const md = this.model;
    for (const l of [0, 1]) {
      const leg = md.legs[l];
      const P = (b) => V().setFromMatrixPosition(b.matrixWorld);
      // (« donne la patte » : l'antérieur gauche levé reste tel que le clip le donne)
      const k2 = l === 0 ? k * (1 - Math.min(1, (this.w.paw ?? 0) * 1.5)) : k;
      if (k2 < 0.01) continue;
      // (humérus et radius dans l'axe, presque à la verticale ; paturon un peu incliné vers l'avant)
      this.aimBone(leg.pivot, P(leg.knee), _ax.set(0, -1, 0.12), k2);
      this.aimBone(leg.knee, P(leg.fetlock), _ax.set(0, -1, 0.06), k2);
      this.aimBone(leg.fetlock, P(leg.paw), _ax.set(0, -1, 0.3), k2);
    }
  }

  /**
   * Assis, pattes courtes du jack (teckel, corgi, chiots carlin et bouledogue) : encolure redressée et tête à niveau
   * comme celles du jack russell assis — tête au-dessus de la base du cou (SIT_NECK, angle de la base du cou à la tête
   * au-dessus de l'horizontale, vers l'avant) et à SIT_HEAD au-dessus de son port debout —, en gardant ce que l'air
   * triste, la laisse et le regard y ajoutent. L'assis du gabarit, aux reins fléchis, garde l'encolure à l'inclinaison du
   * chien debout : tête du teckel au niveau des épaules, museau vers l'avant (encolure à 73°, un chien accroupi), celle du
   * corgi renversée en arrière (tête 10 à 14° au-dessus de son port, contre 1,5 pour le jack russell).
   */
  sitHead(k) {
    const md = this.model;
    const n1 = md.bone('neck1');
    const hd = md.head;
    if (!n1 || !hd) return;
    const P = (b, o) => o.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m);
    const a = P(n1, _u);
    const h = P(hd, _v);
    const ang = Math.atan2(h.y - a.y, h.z - a.z);
    // (l'encolure tournée à sa base est celle de neck2, à mi-chemin : la moitié de son angle compte ici)
    const dn = clamp(ang - (SIT_NECK - 0.5 * (this.neckOff ?? 0)), -0.7, 0.35) * k;
    if (Math.abs(dn) > 1e-4) {
      this.turn(n1, AX, dn);
      n1.updateMatrixWorld(true);
    }
    md.root.getWorldQuaternion(_rq).invert();
    _w.copy(this.headFwd).applyQuaternion(hd.getWorldQuaternion(_q3)).applyQuaternion(_rq);
    const pitch = Math.asin(clamp(_w.y, -1, 1));
    const dh = clamp(pitch - (SIT_HEAD - (this.headOff ?? 0) - (this.neckOff ?? 0)), -0.5, 0.5) * k;
    if (Math.abs(dh) > 1e-4) {
      this.turn(hd, AX, dh);
      hd.updateMatrixWorld(true);
    }
  }

  /**
   * Assis, pattes courtes du jack : les postérieurs repliés comme ceux du jack russell — cuisse vers l'avant (un peu
   * relevée), jarret posé derrière, sous la hanche, métatarse à plat vers l'avant. (Le clip assis du gabarit, repris du
   * shiba sur des membres raccourcis, dressait la cuisse à la verticale, genou à 19 cm au-dessus de la hanche : un
   * arrière-train fripé, une centaine de triangles de la croupe étirés plus de trois fois.)
   */
  foldHind(k, lie = false) {
    const md = this.model;
    const inv = _m; // (inverse de la racine, voir ground)
    const loc = (b) => V().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
    for (const l of [2, 3]) {
      const leg = md.legs[l];
      const H = loc(leg.pivot);
      const K0 = loc(leg.knee);
      const A0 = loc(leg.fetlock);
      const T0 = loc(leg.paw);
      const Lf = H.distanceTo(K0);
      const Lt = K0.distanceTo(A0);
      const Lm = A0.distanceTo(T0);
      // hauteurs voulues (repère du chien, taille 1) : jarret et articulation des doigts près du sol
      const ya = 0.04;
      const yt = 0.035;
      // cuisse : vers l'avant, relevée de 25° (moins si le jarret ne peut plus atteindre le sol) ; couché, le genou
      // descend au sol le long du flanc, un peu écarté du ventre
      let e = lie ? Math.asin(clamp((0.075 - H.y) / Lf, -0.95, 0.3)) : 0.44;
      while (e > -1.2 && H.y + Lf * Math.sin(e) - ya > 0.92 * Lt) e -= 0.05;
      const side = lie ? Math.sign(K0.x - H.x || leg.side) * Lf * 0.25 : 0;
      const K = V(K0.x + side, H.y + Lf * Math.sin(e), H.z + Lf * Math.cos(e) * (lie ? 0.97 : 1));
      const A = V(A0.x, ya, K.z - Math.sqrt(Math.max(0, Lt * Lt - (K.y - ya) ** 2)));
      const T = V(T0.x, yt, A.z + Math.sqrt(Math.max(0, Lm * Lm - (A.y - yt) ** 2)));
      this.aimBone(leg.pivot, V().setFromMatrixPosition(leg.knee.matrixWorld), K.clone().sub(H), k);
      this.aimBone(leg.knee, V().setFromMatrixPosition(leg.fetlock.matrixWorld), A.clone().sub(K), k);
      this.aimBone(leg.fetlock, V().setFromMatrixPosition(leg.paw.matrixWorld), T.clone().sub(A), k);
    }
  }

  /**
   * Debout sur place (renifler, manger, boire) : le clip du shiba baisse l'avant du corps ; avec le dos long ou les
   * pattes avant courtes d'une race (teckel, corgi), l'avant-bras et les pieds avant passaient sous le sol, le chien
   * entier était relevé d'autant et les pieds arrière flottaient (9 cm pour le teckel, 3 pour le terre-neuve). Le
   * corps est redressé autour de l'os racine pour remettre l'avant (pieds et peau de la moitié avant) et l'arrière à la
   * même hauteur, puis reposé au sol.
   */
  settleStand() {
    const md = this.model;
    const zMid = (md.legs[0].pivot.getWorldPosition(_u).applyMatrix4(_m).z + md.legs[2].pivot.getWorldPosition(_v).applyMatrix4(_m).z) / 2;
    const F = V();
    const Hn = V();
    const scan = () => {
      F.y = Infinity;
      Hn.y = Infinity;
      for (let l = 0; l < 4; l++) {
        const out = l < 2 ? F : Hn;
        for (const p of this.solePts[l]) {
          _v.copy(p).applyMatrix4(md.legs[l].paw.matrixWorld).applyMatrix4(_m);
          if (_v.y < out.y) out.copy(_v);
        }
      }
      for (const pt of this.bodyPts) {
        const y = this.skinY(pt) + this.bodyAllow;
        const out = _w.z > zMid ? F : Hn;
        if (y < out.y) out.set(_w.x, y, _w.z);
      }
    };
    let total = 0;
    for (let pass = 0; pass < 3; pass++) {
      scan();
      // (positif : l'avant est plus bas, l'arrière flotte)
      const gap = Hn.y - F.y;
      if (!(Math.abs(gap) > 0.004)) break;
      const floor = Math.min(F.y, Hn.y);
      const th = clamp(-gap / Math.max(0.05, F.z - Hn.z), -0.35 - total, 0.35 - total);
      if (!(Math.abs(th) > 0.001)) break;
      this.turn(md.body, AX, th);
      total += th;
      md.root.updateMatrixWorld(true);
      scan();
      md.body.position.y -= Math.min(F.y, Hn.y) - floor;
      md.root.updateMatrixWorld(true);
    }
  }

  /** Point le plus bas de la peau animée (repère du chien, _m : inverse de la racine), un sommet sur step. */
  skinLow(step = 3) {
    const m = this.model.coatMesh;
    const n = m ? skinCount(m.geometry) : 0;
    let lo = Infinity;
    for (let i = 0; i < n; i += step) {
      const y = m.getVertexPosition(i, _q2v).applyMatrix4(m.matrixWorld).applyMatrix4(_m).y;
      if (y < lo) lo = y;
    }
    return lo;
  }

  /** Hauteur (repère du chien, _m : inverse de la racine) d'un point de peau ; sa position dans _w. */
  skinY(inf) {
    _w.set(0, 0, 0);
    for (const [b, p, w] of inf) _w.addScaledVector(_q2v.copy(p).applyMatrix4(b.matrixWorld), w);
    return _w.applyMatrix4(_m).y;
  }
}

/**
 * Angle (autour de l'axe x du chien, sens de turn) dont tourner un os de tête c pour amener le point q à la hauteur y
 * (repère du chien) : le plus petit en valeur absolue, borné à max. (Le sens dépend de la place du point : derrière
 * l'articulation, tourner vers le haut le relève ; devant elle — queue rabattue sous le chien assis —, il l'enfonce.)
 */
function raiseAngle(c, q, y, max, prefer = 0) {
  const dy = q.y - c.y;
  const dz = q.z - c.z;
  const R = Math.hypot(dy, dz);
  if (R < 1e-4) return 0;
  const phi = Math.atan2(dz, dy);
  const t = clamp((y - c.y) / R, -1, 1);
  const a = Math.acos(t);
  // y(θ) = R cos(φ + θ) : θ = ±a − φ, ramené dans ]−π, π]
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const t1 = wrap(a - phi);
  const t2 = wrap(-a - phi);
  let th = Math.abs(t1) < Math.abs(t2) ? t1 : t2;
  // (prefer : sens de relèvement à garder — celui de l'image d'avant —, s'il reste à portée)
  if (prefer) {
    const same = [t1, t2].filter((x) => Math.sign(x) === Math.sign(prefer) && Math.abs(x) <= max);
    if (same.length) th = Math.abs(same[0]) < Math.abs(same[same.length - 1]) ? same[0] : same[same.length - 1];
  }
  return clamp(th, -max, max);
}

const AXIS_Y = V(0, 1, 0);
const AX = V(1, 0, 0); // (tourner autour de x du chien, positif : vers le bas pour une tête qui regarde devant)
// (assis des pattes courtes, voir sitHead : encolure du jack russell assis, 104°, tête 2° au-dessus de son port debout)
const SIT_NECK = (104 * Math.PI) / 180;
const SIT_HEAD = (2 * Math.PI) / 180;
// Queues portées bas : posées derrière le chien assis (bassin redressé, elles passaient dessous et disparaissaient).
const SEAT_TAILS = new Set(['sabre', 'otter', 'plume', 'whip', 'brush', 'level', 'flag']);
const TAIL_SEAT = 1.1;
const TAIL_FLAT = 0.07;
// Se mettre en rond pour dormir, se dérouler au réveil (s) ; un sommet de la peau sur tant, mesuré au sol entre-temps.
const CURL_TIME = { asleep: 1.4, awake: 0.7 };
const CURL_STEP = 9;
const JAW_CLOSED = -0.12;
/** Petites races remodelées : mâchoire serrée d'autant au repos (rad). */
const JAW_SHAPED = 0.07;
/** … et langue avancée d'autant de plus en haletant (m). */
const TONGUE_SHAPED = 0.009;
/** Coupe de la race quand le salon n'en a pas fait (Groomer.refreshCutVisuals : setCut(null)). */
const DEFAULT_CUT = { caniche: 'caniche' }; // (gueule du shiba fermée : angle de la mâchoire depuis la pose de repos du GLB, rad)
const AZ = V(0, 0, 1);
const _ax = V();
const _q2v = V();

/**
 * Port de la queue de la race : rotation locale de chaque os de la queue. Shiba : la queue enroulée de son clip
 * d'origine (pose_tail) pour 'curl', sinon une courbe calculée (pendante, en faucille, dressée) ; jack : sa queue
 * dressée d'origine, ou une courbe.
 */
function tailCarriage(model, base, B) {
  const tb = model.tailBones;
  const n = tb.length;
  const rest = tb.map((b) => b.userData.restQ.clone());
  if (!n) return rest;
  const want = B.tail;
  if (base.kind === 'shiba' && want === 'curl' && base.tailPose) return tb.map((b, i) => base.tailPose[b.name]?.clone() ?? rest[i]);
  if (base.kind === 'jack' && (want === 'carrot' || want === 'stub')) return rest;
  // Direction de repos de la queue dans le repère du chien, puis courbe voulue : angle sous l'horizontale à la base,
  // courbure le long de la queue (positive : le bout remonte).
  // (troisième nombre : la courbure se concentre vers le bout — sabre, crochet du lévrier)
  // Queues basses (sabre, loutre, panache, fouet) : à 35-45° sous l'horizontale, bout relevé. (Portées à 50-70° et
  // courbées vers le bas, elles pendaient à la verticale le long de la cuisse et disparaissaient de la silhouette : le
  // golden, le labrador, le bernois, le berger allemand n'avaient plus de queue de profil, celle des lévriers passait
  // entre les jarrets.)
  const shapes = {
    sabre: [0.66, 0.26, 1.6], otter: [0.3, 0.14, 1.2], plume: [0.64, 0.25, 1.4], whip: [0.8, 0.55, 2.2], sickle: [-0.6, 0.55],
    carrot: [-1.0, 0.15], stub: [-0.2, 0], curl: [-1.1, 0.9],
    // (tire-bouchon serré sur la hanche : carlin ; panache couché à plat sur le dos : spitz nain ; drapeau à
    // l'horizontale : setter ; droite dans l'axe du dos : cocker)
    // (panache du spitz : part vers le haut puis se couche vers l'avant sur le dos, pointe vers la tête — courbé vers le
    // haut, il se dressait en colonne sur la croupe)
    screw: [-1.9, 4.6], flat: [-1.85, 1.05, 0.8], flag: [0.25, -0.15], level: [0.1, 0.05],
    // (panache du toller : au repos dans le prolongement du dos, un peu plus bas, le bout relevé en courbe ; relevé haut
    // en action, voir tailAction)
    brush: [0.42, 0.42, 1.3],
  };
  const [a0, curve, pw = 1] = shapes[want] ?? shapes.sabre;
  // Chaque os est orienté sur la courbe voulue : le premier part à a0 sous l'horizontale vers l'arrière, l'angle varie
  // ensuite régulièrement jusqu'au bout. (En ajoutant la courbure aux rotations de repos du GLB, les plis de la queue
  // d'origine restaient : bout de la queue des lévriers relevé en crochet, queue du cocker recourbée.)
  const out = rest.map((q) => q.clone());
  model.root.updateMatrixWorld(true);
  const total = curve * (base.kind === 'shiba' ? 1.6 : 1);
  const localDir = tb.map((b, i) => {
    const bi = base.index.get(b.name);
    const next = i + 1 < n ? base.heads[base.index.get(tb[i + 1].name)] : base.tailTip;
    const d = next.clone().sub(base.heads[bi]);
    if (d.lengthSq() < 1e-10) d.set(0, 0, -1);
    return d.applyQuaternion(base.rotW[bi].clone().invert()).normalize();
  });
  const wq = new THREE.Quaternion();
  const pq = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    tb[i].quaternion.copy(rest[i]);
    tb[i].updateWorldMatrix(true, false);
    tb[i].getWorldQuaternion(wq);
    const cur = localDir[i].clone().applyQuaternion(wq);
    const th = a0 - total * (i / Math.max(1, n - 1)) ** pw;
    const want = V(cur.x * 0.3, -Math.sin(th), -Math.cos(th)).normalize();
    q.setFromUnitVectors(cur, want);
    tb[i].parent.getWorldQuaternion(pq);
    out[i] = pq.clone().invert().multiply(q).multiply(wq);
    tb[i].quaternion.copy(out[i]);
  }
  for (let i = 0; i < n; i++) tb[i].quaternion.copy(rest[i]);
  model.root.updateMatrixWorld(true);
  return out;
}

// ------------------------------------------------------------------ entité du jeu

const _wv = V();
// (rotation inverse, position et échelle de la racine du chien : footLock)
const _rq = new THREE.Quaternion();
const _rt = V();
const _rs = V(1, 1, 1);
// (aimBone)
const _qI = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _q4 = new THREE.Quaternion();

/**
 * Poses imposées par les activités (src/game/Activities.js, après l'animation) : 'sit', 'down', 'paw', 'roll',
 * 'jump' (phase t), 'bow'. s : 0 → 1 (amplitude). Le chien réaliste joue le clip correspondant (tenu au temps voulu) à
 * l'image suivante. Renvoie true si le modèle est le chien réaliste (sinon l'activité garde sa pose habituelle).
 */
export function realDogPose(md, kind, s, sg = null, t = null) {
  if (!md?.realDog) return false;
  const a = md.anim;
  const map = { sit: 'sit', down: 'lie', paw: 'paw', roll: 'rollover', jump: 'jump', bow: 'bow', heel: 'sit' };
  const clip = map[kind];
  if (!clip) return true;
  let time;
  if (kind === 'roll') time = Math.min(1, Math.max(0, s)) * 0.22;
  else if (kind === 'jump') time = t ?? 0.5;
  else if (kind === 'paw') time = 0.15 + 0.3 * Math.min(1, s);
  a.trick = { clip, w: kind === 'jump' || kind === 'roll' ? 1 : Math.min(1, s * 1.5), time, age: 0 };
  if (sg && kind !== 'jump') {
    sg.rotation.x = 0;
    sg.rotation.z = 0;
  }
  return true;
}

/**
 * Animation d'une entité (AnimalEntity) au chien réaliste : ce qu'il fait (allure selon sa vitesse, assis, couché,
 * endormi, renifler, manger, boire, jouer, tirer en laisse, conduire le troupeau) ; renseigne e.gait et e.phase.
 */
export function animateRealDog(e, dt, sad) {
  const md = e.model;
  const anim = md.anim;
  // Version réduite au loin.
  if (horseView.on && md.setLod && !md.lodHold) {
    const far = gfx.quality === 'high' ? DOG_LOD_DIST.high : DOG_LOD_DIST.low;
    const d = _wv.setFromMatrixPosition(e.root.matrixWorld).distanceTo(horseView.eye) / Math.max(0.25, e.scale);
    md.setLod(d > far * (md.lodLevel ? 0.9 : 1) ? 1 : 0, d < FUR_SHELL_DIST);
    md.bounds.lockShare = dogLockShare(d, gfx.quality, { isCovered: !!e.data?.gear?.blanket, kept: md.uniforms.cShellCut.value });
  }
  // Hors du champ et livré à lui-même : animé une image sur OFFSCREEN_STEP avec le temps cumulé.
  if (anim.frame !== horseView.frame) {
    anim.frame = horseView.frame;
    anim.seenNow = false;
  }
  if (anim.seen) {
    anim.seenNow = true;
    anim.seen = false;
  }
  const d = e.data;
  if (!anim.seenNow && !e.scripted && !e.herdCtrl && !e.posing && !d.following && !d.leashed && horseView.on) {
    anim.skipDt += dt;
    if (++anim.skipN < OFFSCREEN_STEP) return;
    dt = anim.skipDt;
  } else {
    dt += anim.skipDt;
  }
  anim.skipDt = 0;
  anim.skipN = 0;
  const st = (e.dogSt ??= {});
  const v = e.speed / Math.max(0.25, e.scale);
  st.v = v;
  st.moving = e.speed > 0.06 && !e.sleeping && e.perch?.phase !== 'on';
  st.sleeping = !!e.sleeping;
  st.sad = sad;
  st.quick = !!e.posing;
  // (taille du chien : allures au même nombre de Froude, voir RealDogAnim.update)
  st.size = e.scale ?? 1;
  // Posture : endormi, couché sur commande, assis (au pied quand le maître s'arrête, sur la table du salon, au repos).
  e.restSeed ??= restSeedOf(e.data.id);
  const t = e.time;
  const idle = e.state === 'idle' && !e.herdCtrl && !e.scripted && !d.following;
  const restSit = idle && Math.sin(t * 0.11 + e.restSeed) > 0.55;
  const restLie = idle && Math.sin(t * 0.07 + e.restSeed * 1.7) > 0.75;
  let posture = 'stand';
  if (e.sleeping) posture = 'sleep';
  else if (e.posing === 'down') posture = 'lie';
  else if (e.posing === 'sit' || e.onTable) posture = 'sit';
  else if (d.following && !st.moving && e.atHeel) posture = 'sit';
  else if (restLie) posture = 'lie';
  else if (restSit) posture = 'sit';
  st.posture = posture;
  // Action : manger ou boire (selon l'équipement), renifler (promenade, au repos), frétiller (jeu, content).
  let action = null;
  if (e.state === 'eat') action = e.goal?.eq?.type === 'petFountain' || e.goal?.need === 'thirst' ? 'drink' : 'eat';
  else if (e.sniffing && !st.moving) action = 'sniff';
  else if (idle && Math.sin(t * 0.19 + e.restSeed * 0.7) > 0.8) action = 'sniff';
  else if (e.state === 'play') action = 'wag';
  st.action = action;
  // (happyFor : secondes de contentement données par un tour réussi, le « sourire » du spectacle)
  if (e.happyFor > 0) e.happyFor = Math.max(0, e.happyFor - dt);
  st.happy = e.state === 'play' ? 1 : sad ? 0 : (e.happyFor ?? 0) > 0 ? 1 : 0.25;
  st.pull = e.leashPull ?? 0;
  // (chien de troupeau au travail : seulement lui, pas le chien d'un client qui rejoint son maître)
  st.herd = d.role === 'herder' && !!e.herdCtrl?.pusher;
  st.hot = (e.panting ?? 0) > 0;
  st.fat = 1 + ((d.weight ?? 50) - 50) / 50 * 0.6;
  st.wet = e.wetAmt ?? 0;
  st.look = e.lookAt ?? null;
  anim.update(dt, st);
  e.gait = anim.gait === 'run' ? 2 : anim.gait === 'trot' ? 1 : 0;
  e.headDown = action === 'eat' || action === 'drink' || action === 'sniff' ? 1 : 0;
}
