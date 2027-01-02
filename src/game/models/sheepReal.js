// Moutons réalistes : un modèle d'artiste pour les 7 races et les agneaux — « Sheep_White_01 » de la Microsoft Rocketbox
// Avatar Library (MIT, © 2020 Microsoft), préparé et animé pour le jeu (public/models/sheep.glb, tools/mouton/).
//
// Comme le chien réaliste (dogReal.js), le GLB n'est qu'une source : à son arrivée on en tire une fois pour toutes la
// géométrie de repos (flottants, repère du mouton), le squelette, les clips, la cible de forme « shorn » (toison) et
// les masques de la robe. Chaque gabarit (race et stade : agneau, jeune, adulte) a sa géométrie, partagée par les
// moutons qui l'ont : les membres sont allongés ou raccourcis par leurs os (la peau les suit, le corps monte ou
// descend d'autant : les sabots restent au sol). Chaque mouton a son squelette (tête et oreilles à la taille de sa
// race), sa matière (robe peinte par le shader de sheepCoat.js), ses cornes et son mixeur d'animations.
// La toison suit l'état du jeu à chaque image (sheepFleece : pleine, tondue, qui repousse), sans rien reconstruire.
//
// Interface : la même que le mouton procédural (animalModel.js), qui reste le modèle de repli tant que le GLB n'est
// pas là (et dans les tests sans GLB). Repère : regard vers +Z, y vers le haut, origine au sol sous le milieu du
// corps ; mouton « de taille 1 » (garrot 0,70 m) ; l'échelle de la race est appliquée par AnimalEntity (la taille en
// plus de certaines races, Ouessant, est dans model.size).

import * as THREE from 'three';
import { getModel } from '../assets.js';
import { gfx } from '../gfx.js';
import { isGrazeStepping, isGrazingOn } from '../herdRhythm.js';
import { CONTACT_LIFT, CONTACT_OFFSET } from './contactOffset.js';
import { horseView } from './horseReal.js';
import { sheepBuild, sheepFleece, shornWeight } from '../../sim/sheepLook.js';
import { LONG_SKIRT, makeSheepUniforms, puffAt, setSheepCoat, sheepMaterial, hornMaterial, hornDepthMaterial } from './sheepCoat.js';
import { giveBelly } from './roundBelly.js';
import { giveWet } from './wetCoat.js';
import { giveFarBody } from './farBody.js';
import { makeSheepCards } from './sheepCards.js';
import { lockCards, sowSkin, spreadLocks, lockMaterial, makeLockUniforms, lockHash, setLockFloor } from './ruminantHair.js';
import { hoofCenters } from './ruminantHooves.js';
import { ruminantSkin } from './hoofedSkin.js';
import { giveMarks, setMarks } from './ownMarks.js';
import { addRuminantEyes } from './ruminantEyes.js';
import { ruminantLookUniforms, vertexOcclusion } from './ruminantLook.js';
import { GrazeNeck } from './grazeWalk.js';
import { IdleGestures } from './idleGestures.js';
import { GO_HOLD, restSeedOf, risingToGo } from './ruminantRest.js';
import { FUR_SHELL_DIST, furShellCount, makeFurUniforms } from './furShells.js';
import { isAlert, isWatching } from './attention.js';
import { holdShape, releaseShape } from './shapeCache.js';
import { makeSheepShells, sheepFurPlan } from './ruminantFur.js';
import { drawLocks, lockShare } from './furLocks.js';
import { ruminantLocks } from './ruminantLocks.js';

/** Clé du GLB (assets.js) : jamais « sheep » (gltfAnimal.js le prendrait pour un animal GLB générique). */
export const REAL_SHEEP_KEY = 'sheep_real';
/**
 * Version réduite au-delà de cette distance à la caméra (m, allongée pour un grand mouton, jamais raccourcie pour un
 * petit — lodScale) ; hystérésis 10 %. En basse, 15 m (13,5 m pour revenir au maillage complet) : la caméra normale du
 * téléphone (rig.dist 7 derrière la joueuse) voit le troupeau à 8-12,5 m — à 7 m, tous les moutons étaient en
 * version réduite, mèches de l'islandais cachées et animés une image sur deux.
 */
export const SHEEP_LOD_DIST = { low: 15, high: 18 };
/**
 * Taille qui allonge la distance de la version réduite : celle d'un grand animal ; jamais moins de 1 — l'agneau, le
 * chevreau, le veau (moitié de la taille) passaient en version réduite à 3,5-6 m, sous les yeux de la joueuse.
 */
export const lodScale = (scale) => Math.max(1, scale);
/** Mouton hors du champ : animé une image sur OFFSCREEN_STEP, avec le temps cumulé (comme le chien). */
export const OFFSCREEN_STEP = 3;
/** Au loin (version réduite), animé une image sur FAR_STEP. */
export const FAR_STEP = 2;
/** Vitesses « naturelles » des allures (m/s, mouton de taille 1) si le GLB ne les donne pas. */
export const NATURAL_SPEED = { walk: 0.77, trot: 2.12, run: 5.0 };

/** Mèches longues : un point de peau par sow² (m), écart entre deux mèches, largeur, nombre (qualité haute, basse). */
/** Ce poil éclaircit ses couleurs d'un cinquième (mesuré) : les vraies marques sont assombries d'autant (ownMarks.js). */
const MARK_TONE = 0.7;
const LONG_LOCKS = { sow: 0.02, gap: 0.021, width: 0.044, max: 900, maxLow: 360 };
const LOCK_LOOK = ruminantLookUniforms('sheep');
const MOVING = ['walk', 'trot', 'run'];
const ONCE = ['bleat', 'lie_down', 'get_up', 'jump'];
const LEG_KEYS = [['FL', 'L', true], ['FR', 'R', true], ['HL', 'L', false], ['HR', 'R', false]];
const LEG_BONES = { front: ['humerus', 'radius', 'metacarpus', 'toes'], hind: ['femur', 'tibia', 'metatarsus', 'htoes'] };
const TRUNK = new Set(['root', 'pelvis', 'spine1', 'spine2', 'chest']);
const HOLD_ALL = [0, 1, 2, 3];
/** Piétinement : temps minimal d'appui entre deux pas d'un même membre (s). */
const PIVOT_REST = 0.08;
/** Piétinement : demi-foulée (part de la longueur du membre) — posé autant en avant de sa place, il repart autant après. */
const PIVOT_HALF = 0.15;
/** Au pas en tournant : écart de côté (rad, à la hanche ou à l'épaule) d'un sabot posé en avance (turnLead, turnRate). */
const TURN_SIDE = 0.18;
/**
 * Correction la plus forte d'un sabot posé tenu (footLock, rad, à l'épaule ou à la hanche) : en long, de côté. Au-delà,
 * le sabot se lève et se repose d'un petit pas (replant) au lieu d'être traîné ou tenu membre lancé : à 0,52 rad en long
 * et 0,26 de côté, l'antérieur tenu de l'Ouessant au départ décollait de 9 cm et les membres s'écartaient de 15°.
 */
const ANG_MAX = 0.38;
const SIDE_MAX = 0.2;


const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const _v = V();
const _w = V();
const _u = V();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const AX = V(1, 0, 0);
const AY = V(0, 1, 0);
const AZ = V(0, 0, 1);

// ------------------------------------------------------------------ données de repos (une fois par GLB)

/** Luminance moyenne (linéaire) de la texture par région : laine, tête, pattes (grain du shader). */
const DEFAULT_MEANS = [0.42, 0.5, 0.16];

function textureMeans(map, uv, mask, n) {
  const img = map?.image;
  if (!img || typeof document === 'undefined' || !(img.width > 0)) return DEFAULT_MEANS;
  try {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, S, S);
    const px = ctx.getImageData(0, 0, S, S).data;
    if (!px || !px.length) return DEFAULT_MEANS;
    const lin = (x) => {
      const v = x / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const acc = [0, 0, 0];
    const cnt = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const u = uv[i * 2];
      const v = map.flipY ? 1 - uv[i * 2 + 1] : uv[i * 2 + 1];
      const x = clamp(Math.floor(u * S), 0, S - 1);
      const y = clamp(Math.floor(v * S), 0, S - 1);
      const o = (y * S + x) * 4;
      const l = 0.2126 * lin(px[o]) + 0.7152 * lin(px[o + 1]) + 0.0722 * lin(px[o + 2]);
      const w = mask[i * 4];
      const h = mask[i * 4 + 1];
      const g = mask[i * 4 + 2];
      const k = w > 0.7 ? 0 : h > 0.7 ? 1 : g > 0.7 ? 2 : -1;
      if (k < 0 || l < 0.02) continue;
      acc[k] += l;
      cnt[k]++;
    }
    return acc.map((a, k) => (cnt[k] > 4 ? a / cnt[k] : DEFAULT_MEANS[k]));
  } catch {
    return DEFAULT_MEANS;
  }
}

/** Clips du GLB, sans translation d'os hors de la racine ni échelle (un os qui se déplace s'étire). */
export function cleanClips(animations) {
  const out = {};
  for (const clip of animations ?? []) {
    const tracks = clip.tracks.filter((t) => {
      const [node, prop] = t.name.split('.');
      if (prop === 'scale' || prop === 'morphTargetInfluences') return false;
      return prop !== 'position' || node === 'root';
    });
    out[clip.name] = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }
  return out;
}

/**
 * Géométrie, squelette, clips, toison et repères de repos tirés du GLB du mouton, dans le repère du mouton (flottants :
 * les positions du fichier sont quantifiées). Gardé dans gltf.userData.
 */
export function realSheepBase(gltf) {
  if (gltf.userData.sheepBase) return gltf.userData.sheepBase;
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const toSheep = scene.matrixWorld.clone().invert();
  let master = null;
  let lodMesh = null;
  let hornMesh = null;
  scene.traverse((o) => {
    if (o.isSkinnedMesh) {
      if (/lod/.test(o.name) || o.userData?.lod || /lod/.test(o.parent?.name ?? '')) lodMesh = o;
      else if (!master) master = o;
    } else if (o.isMesh && /horn/.test(`${o.name} ${o.material?.name ?? ''}`)) hornMesh = o;
  });
  if (!master) throw new Error('Mouton réaliste : maillage introuvable');
  const bones = master.skeleton.bones;
  const names = bones.map((b) => b.name);
  const index = new Map(names.map((nm, i) => [nm, i]));
  const nb = bones.length;
  const restW = bones.map((b) => new THREE.Matrix4().multiplyMatrices(toSheep, b.matrixWorld));
  const heads = restW.map((m) => V().setFromMatrixPosition(m));
  const rotW = restW.map((m) => new THREE.Quaternion().setFromRotationMatrix(_m.extractRotation(m)));
  const parent = bones.map((b) => (b.parent?.isBone && index.has(b.parent.name) ? index.get(b.parent.name) : -1));

  // Sommets : position, normale et forme tondue de repos (repère du mouton), peau, UV, masques de la robe.
  const g = master.geometry;
  const n = g.attributes.position.count;
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const dPos = new Float32Array(n * 3);
  const dNrm = new Float32Array(n * 3);
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const uv = new Float32Array(n * 2);
  const mask = new Float32Array(n * 4);
  const sk = master.skeleton;
  const sIdx = g.attributes.skinIndex;
  const sWgt = g.attributes.skinWeight;
  const mp = g.morphAttributes?.position?.[0] ?? null;
  const mn = g.morphAttributes?.normal?.[0] ?? null;
  const masks = ['_wool', '_head', '_leg', '_hoof'].map((k) => g.attributes[k] ?? null);
  const toM = new THREE.Matrix4().multiplyMatrices(toSheep, master.matrixWorld);
  const acc = new THREE.Matrix4();
  const bm = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const lin = new THREE.Matrix3();
  for (let i = 0; i < n; i++) {
    acc.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    let tot = 0;
    for (let k = 0; k < 4; k++) {
      const w = sWgt.getComponent(i, k);
      const bi = sIdx.getComponent(i, k);
      si[i * 4 + k] = bi;
      sw[i * 4 + k] = w;
      tot += w;
      if (w <= 0) continue;
      bm.multiplyMatrices(sk.bones[bi].matrixWorld, sk.boneInverses[bi]);
      for (let e = 0; e < 16; e++) acc.elements[e] += bm.elements[e] * w;
    }
    for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot || 1;
    _m.multiplyMatrices(toM, master.bindMatrixInverse).multiply(acc).multiply(master.bindMatrix);
    _v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(_m);
    pos.set([_v.x, _v.y, _v.z], i * 3);
    nm.getNormalMatrix(_m);
    _w.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
    nrm.set([_w.x, _w.y, _w.z], i * 3);
    if (mp) {
      lin.setFromMatrix4(_m);
      _u.fromBufferAttribute(mp, i).applyMatrix3(lin);
      dPos.set([_u.x, _u.y, _u.z], i * 3);
    }
    if (mn) {
      _u.fromBufferAttribute(mn, i).applyMatrix3(nm);
      dNrm.set([_u.x, _u.y, _u.z], i * 3);
    }
    if (g.attributes.uv) uv.set([g.attributes.uv.getX(i), g.attributes.uv.getY(i)], i * 2);
    for (let k = 0; k < 4; k++) mask[i * 4 + k] = masks[k] ? masks[k].getX(i) : k === 0 ? 1 : 0;
  }
  const idx = Uint32Array.from(g.index.array);
  const lodIndex = lodMesh && lodMesh.geometry.attributes.position.count === n && lodMesh.geometry.index ? Uint32Array.from(lodMesh.geometry.index.array) : null;
  // (textures partagées entre tous les moutons : jamais libérées par disposeModel)
  for (const key of ['map', 'normalMap']) if (master.material[key]) master.material[key].userData.shared = true;

  // Os : membres, tête, encolure, oreilles, queue.
  const B = (nmb) => index.get(nmb) ?? -1;
  const domBone = new Uint16Array(n);
  // Part de chaque sommet portée par le tronc (épaule à moitié) : la laine longue ne pend que de là.
  const trunkW = new Float32Array(names.length);
  for (const [nm, w] of [['root', 1], ['pelvis', 1], ['spine1', 1], ['spine2', 1], ['chest', 1], ['neck1', 1], ['tail1', 1], ['scapL', 0.6], ['scapR', 0.6]]) if (B(nm) >= 0) trunkW[B(nm)] = w;
  const trunk = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) trunk[i] += sw[i * 4 + k] * trunkW[si[i * 4 + k]];
  // Part portée par les oreilles : leur ombre reculée (sheepCoat.js).
  const earW = new Float32Array(names.length);
  for (const nm of ['earL', 'earR']) if (B(nm) >= 0) earW[B(nm)] = 1;
  const ear = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) ear[i] += sw[i * 4 + k] * earW[si[i * 4 + k]];
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + best]) best = k;
    domBone[i] = si[i * 4 + best];
  }
  const legChains = LEG_KEYS.map(([, s, front]) => (front ? LEG_BONES.front : LEG_BONES.hind).map((b) => B(b + s)));
  const ext = scene.userData?.sheep ?? {};
  const natural = { ...NATURAL_SPEED, ...(ext.naturalSpeeds ?? {}) };

  // Cornes : maillage rigide enfant de l'os de la tête (géométrie partagée ; repère local gardé).
  let horns = null;
  if (hornMesh) {
    hornMesh.geometry.userData.shared = true;
    horns = {
      geometry: hornMesh.geometry,
      position: hornMesh.position.clone(),
      quaternion: hornMesh.quaternion.clone(),
      scale: hornMesh.scale.clone(),
      color: hornMesh.material?.color?.getHex?.() ?? 0xb9a786,
    };
  }

  // Direction du volume de la toison : la normale lissée sur 7 cm (gonflée le long de la normale brute, la toison
  // épaisse du mérinos faisait des arêtes et des facettes aux épaules et aux hanches).
  const puffN = smoothNormals(pos, nrm, n, 0.07);
  // Part du volume de chaque sommet (tronc et encolure laineux), lissée sur 9 cm : passée d'une arête à l'autre (épaule,
  // grasset), la toison gonflée surplombait le membre et se repliait (fente claire de l'épaule, faces retournées).
  const puffW = puffWeights(pos, nrm, mask, trunk, n, 0.09);
  const base = {
    names, index, parent, heads, rotW, nb,
    prim: { pos, nrm, dPos, dNrm, si, sw, uv, mask, trunk, ear, puffN, puffW, index: idx, lodIndex, count: n, material: master.material, domBone, occ: vertexOcclusion(g, n) },
    clips: cleanClips(gltf.animations),
    natural,
    legChains,
    horns,
    extras: ext,
    means: textureMeans(master.material.map, uv, mask, n),
    shapes: new Map(),
  };
  gltf.userData.sheepBase = base;
  return base;
}

/**
 * Part du volume de la toison de chaque sommet : laineux (masque de laine), ni tête, ni bas des pattes, porté par le
 * tronc (pas le creux de l'aisselle, porté par le membre) — puis moyennée sur un rayon r (comme smoothNormals : pas à
 * travers une paroi), pour que la toison gonflée descende en pente douce sur l'épaule et la cuisse.
 */
export function puffWeights(pos, nrm, mask, trunk, n, r) {
  const sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const w0 = new Float32Array(n);
  for (let i = 0; i < n; i++) w0[i] = sm(0.35, 0.8, mask[i * 4]) * (1 - mask[i * 4 + 1]) * (1 - mask[i * 4 + 2]) * sm(0.35, 0.9, trunk[i]);
  return smoothField(pos, nrm, n, r, w0, 1);
}

/** Normales moyennées (pondérées par la distance) sur un rayon r autour de chaque sommet (grille de voisinage). */
export function smoothNormals(pos, nrm, n, r) {
  const out = smoothField(pos, nrm, n, r, nrm, 3);
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]) || 1;
    out[i * 3] /= l;
    out[i * 3 + 1] /= l;
    out[i * 3 + 2] /= l;
  }
  return out;
}

/** Moyenne pondérée (1 − d²/r²) d'un champ à k composantes sur un rayon r, sans traverser une paroi (normales opposées). */
function smoothField(pos, nrm, n, r, field, k) {
  const grid = new Map();
  const key = (x, y, z) => `${x}|${y}|${z}`;
  for (let i = 0; i < n; i++) {
    const g = key(Math.floor(pos[i * 3] / r), Math.floor(pos[i * 3 + 1] / r), Math.floor(pos[i * 3 + 2] / r));
    if (!grid.has(g)) grid.set(g, []);
    grid.get(g).push(i);
  }
  const out = new Float32Array(n * k);
  const r2 = r * r;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const gx = Math.floor(x / r);
    const gy = Math.floor(y / r);
    const gz = Math.floor(z / r);
    let ws = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const j of grid.get(key(gx + a, gy + b, gz + c)) ?? []) {
        const dx = pos[j * 3] - x;
        const dy = pos[j * 3 + 1] - y;
        const dz = pos[j * 3 + 2] - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r2) continue;
        // (pas de l'autre côté d'une paroi : normales opposées ignorées — creux de l'aisselle, entre les cuisses)
        const dot = nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2];
        if (dot < 0) continue;
        const w = 1 - d2 / r2;
        for (let c2 = 0; c2 < k; c2++) out[i * k + c2] += field[j * k + c2] * w;
        ws += w;
      }
    }
    // (normales : la longueur est refaite par smoothNormals ; champ scalaire : moyenne)
    if (k === 1 && ws > 0) out[i] /= ws;
  }
  return out;
}

// ------------------------------------------------------------------ gabarit (une fois par race et stade)

export const emptyBoneBoxes = (nb) => {
  const b = new Float32Array(nb * 6);
  for (let k = 0; k < nb; k++) b.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], k * 6);
  return b;
};

export function growBoneBoxes(box, pos, si, sw, count) {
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

/**
 * Articulations d'un gabarit : membres allongés (legs) sous le coude et le grasset — avant-bras, canon et pied, jambe,
 * canon et pied — et tout le reste du corps monté d'autant (les sabots restent au sol ; les postérieurs sont allongés
 * pour que le dos reste horizontal). Renvoie { heads, D (déplacement de chaque os), rise }.
 */
export function sheepJoints(base, legs) {
  const H = base.heads;
  const nb = base.nb;
  const D = Array.from({ length: nb }, () => V());
  const chains = base.legChains;
  const [fr] = chains;
  const k = legs;
  const span = (c) => H[c[1]].y - H[c[3]].y; // (de l'articulation du coude / du grasset au pied)
  const rise = (k - 1) * span(fr);
  const kOf = (c) => 1 + rise / Math.max(0.05, span(c));
  for (let i = 0; i < nb; i++) D[i].set(0, rise, 0);
  for (const c of chains) {
    const kc = kOf(c);
    // (c[0] : bras ou cuisse, dans le tronc, inchangé ; c[1] avant-bras ou jambe ; c[2] canon ; c[3] pied)
    for (let j = 2; j < 4; j++) {
      const d = _v.copy(H[c[j]]).sub(H[c[j - 1]]).multiplyScalar(kc - 1);
      D[c[j]].copy(D[c[j - 1]]).add(d);
    }
  }
  // les os sous un pied (aucun) et les enfants suivent leur parent : déjà couverts par la chaîne
  const heads = H.map((h, i) => h.clone().add(D[i]));
  return { heads, D, rise };
}

/** Géométries (partagées) d'un gabarit, ses articulations et ses mesures. users : nombre de moutons qui l'utilisent. */
function shapeFor(base, B) {
  const key = `legs:${B.legs.toFixed(3)}`;
  let S = base.shapes.get(key);
  if (S) return S;
  const P = base.prim;
  const n = P.count;
  const J = sheepJoints(base, B.legs);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = P.pos[i * 3];
    let y = P.pos[i * 3 + 1];
    let z = P.pos[i * 3 + 2];
    for (let k = 0; k < 4; k++) {
      const w = P.sw[i * 4 + k];
      if (!(w > 0)) continue;
      const d = J.D[P.si[i * 4 + k]];
      x += d.x * w;
      y += d.y * w;
      z += d.z * w;
    }
    pos.set([x, y, z], i * 3);
  }
  const attrs = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(P.nrm, 3),
    uv: new THREE.BufferAttribute(P.uv, 2),
    skinIndex: new THREE.BufferAttribute(P.si, 4),
    skinWeight: new THREE.BufferAttribute(P.sw, 4),
    sheepMask: new THREE.BufferAttribute(P.mask, 4),
    sheepTrunk: new THREE.BufferAttribute(P.trunk, 1),
    sheepPuffN: new THREE.BufferAttribute(P.puffN, 3),
    sheepPuffW: new THREE.BufferAttribute(P.puffW, 1),
    sheepEar: new THREE.BufferAttribute(P.ear, 1),
    ruOcc: new THREE.BufferAttribute(P.occ, 2),
  };
  const morphP = new THREE.BufferAttribute(P.dPos, 3);
  const morphN = new THREE.BufferAttribute(P.dNrm, 3);
  const make = (index) => {
    const geo = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(attrs)) geo.setAttribute(k, a);
    geo.morphAttributes.position = [morphP];
    geo.morphAttributes.normal = [morphN];
    geo.morphTargetsRelative = true;
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.userData.shared = true;
    return geo;
  };
  const geo = make(P.index);
  const lodGeo = P.lodIndex ? make(P.lodIndex) : null;
  // (boîtes de repos par os, toison épaisse comprise : élimination hors champ)
  const boxPos = new Float32Array(pos);
  for (let i = 0; i < n * 3; i++) boxPos[i] -= P.dPos[i] * 0.7;
  const boneBox = growBoneBoxes(growBoneBoxes(emptyBoneBoxes(base.nb), pos, P.si, P.sw, n), boxPos, P.si, P.sw, n);
  S = { key, heads: J.heads, D: J.D, rise: J.rise, pos, geo, lodGeo, boneBox, measure: measureSheep(base, pos, J.heads) };
  base.shapes.set(key, S);
  return S;
}

/**
 * Repères d'un gabarit au repos (repère du mouton) : dessus du dos, ventre, hanches et épaules, demi-largeur, tête
 * (dessus, bout du nez, yeux), soles des sabots, anneau de l'encolure (collier, nœud du concours), bout de la queue.
 */
export function measureSheep(base, pos, H) {
  const P = base.prim;
  const n = P.count;
  const idx = base.index;
  const bi = (nm) => idx.get(nm) ?? -1;
  const dom = P.domBone;
  const name = (i) => base.names[dom[i]];
  const hipZ = (H[bi('femurL')].z + H[bi('femurR')].z) / 2;
  const shZ = (H[bi('humerusL')].z + H[bi('humerusR')].z) / 2;
  let topY = 0;
  let bellyY = Infinity;
  let halfW = 0;
  let headY = 0;
  let noseZ = -Infinity;
  const nose = V();
  const skull = V(0, -Infinity, 0);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const nmb = name(i);
    const head = P.mask[i * 4 + 1] > 0.5;
    if (TRUNK.has(nmb) && !head) {
      if (z > hipZ - 0.05 && z < shZ + 0.05) {
        if (Math.abs(x) < 0.06 && y > topY) topY = y;
        if (y < bellyY && Math.abs(x) < 0.12) bellyY = y;
      }
      halfW = Math.max(halfW, Math.abs(x));
    }
    if (head) {
      if (y > headY) headY = y;
      if (z > noseZ) {
        noseZ = z;
        nose.set(x, y, z);
      }
    }
  }
  // dessus du crâne : entre les oreilles
  const headB = bi('head');
  const hh = H[headB];
  for (let i = 0; i < n; i++) {
    if (P.mask[i * 4 + 1] < 0.5 || /^ear/.test(name(i))) continue;
    const z = pos[i * 3 + 2];
    if (Math.abs(z - (hh.z + 0.02)) > 0.05) continue;
    if (pos[i * 3 + 1] > skull.y) skull.set(0, pos[i * 3 + 1], z);
  }
  if (!Number.isFinite(skull.y)) skull.set(0, headY, hh.z);
  // yeux : le globe noté dans le GLB (mouton, chèvre), sinon à mi-chemin entre la tête et le nez ; œil gauche (x > 0) :
  // centre et rayon
  const eye = V(0, (skull.y + nose.y) / 2 + 0.01, hh.z + (nose.z - hh.z) * 0.38);
  const eyeL = { c: V(0.06, eye.y, eye.z), r: 0.009 };
  const ball = base.extras?.eyeBall;
  if (ball) {
    const rise = hh.y - base.heads[headB].y;
    eye.set(0, ball[1] + rise, ball[2]);
    eyeL.c.set(ball[0], ball[1] + rise, ball[2]);
    eyeL.r = ball[6];
  }
  // soles : sommets des onglons de chaque membre, les plus bas, et le bout des onglons (le plus en avant)
  const soles = base.legChains.map((c) => {
    const foot = c[3];
    const list = [];
    let lo = Infinity;
    for (let i = 0; i < n; i++) {
      if (dom[i] !== foot && dom[i] !== c[2]) continue;
      if (P.mask[i * 4 + 3] < 0.4 && pos[i * 3 + 1] > H[foot].y) continue;
      list.push(i);
      lo = Math.min(lo, pos[i * 3 + 1]);
    }
    const low = list.filter((i) => pos[i * 3 + 1] < lo + 0.015);
    let toe = low[0];
    for (const i of low) if (pos[i * 3 + 2] > pos[toe * 3 + 2]) toe = i;
    const pick = low.filter((_, j) => j % Math.max(1, Math.floor(low.length / 8)) === 0).slice(0, 8);
    if (toe !== undefined && !pick.includes(toe)) pick.push(toe);
    return { list: pick, toe };
  });
  // anneau de l'encolure : à mi-chemin de la base de l'encolure et de la tête, perpendiculaire à l'encolure
  const n2 = H[bi('neck2')];
  const axis = _u.copy(hh).sub(H[bi('neck1')]).normalize().clone();
  const c0 = n2.clone().lerp(hh, 0.25);
  const ring = [];
  for (let i = 0; i < n; i++) {
    const nmb = name(i);
    if (nmb !== 'neck1' && nmb !== 'neck2' && nmb !== 'head') continue;
    const p = _v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const d = _w.copy(p).sub(c0).dot(axis);
    if (Math.abs(d) < 0.03) ring.push(p.clone().addScaledVector(axis, -d));
  }
  const center = ring.length ? ring.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / ring.length) : c0.clone();
  // (repère de l'anneau : z le long de l'encolure, x vers la gauche, y vers le dessus)
  const rz = axis.clone();
  const rx = V(1, 0, 0).addScaledVector(rz, -rz.x).normalize();
  const ry = rz.clone().cross(rx);
  let ex = 0.04;
  let ey = 0.04;
  for (const p of ring) {
    const d = _v.copy(p).sub(center);
    ex = Math.max(ex, Math.abs(d.dot(rx)));
    ey = Math.max(ey, Math.abs(d.dot(ry)));
  }
  const tailB = bi('tail1');
  let tailTip = H[tailB]?.clone() ?? V(0, topY, hipZ - 0.2);
  for (let i = 0; i < n; i++) if (dom[i] === tailB && pos[i * 3 + 2] < tailTip.z) tailTip = V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  return {
    topY, bellyY, hipZ, shZ, halfW, headY, nose, noseZ, skull, eye, eyeL, soles,
    collar: { center, axis: rz, rx: ex, ry: ey, basis: new THREE.Matrix4().makeBasis(rx, ry, rz) },
    tailTip,
    kneeY: [H[bi('metacarpusL')].y, H[bi('metatarsusL')].y, H[bi('toesL')].y],
  };
}

/**
 * Laine longue (islandais) : des mèches effilées pendent des flancs, du dos, de la croupe et de l'encolure (pas sous le
 * ventre), plus longues en bas ; géométrie partagée par gabarit et longueur (voir ruminantHair.js). null sans laine longue.
 */
function sheepLocks(base, S, B) {
  if (!(B.long > 0.005)) return null;
  const isHigh = gfx.quality === 'high';
  const key = `${B.long.toFixed(3)}|${isHigh}`;
  S.locks ??= new Map();
  if (S.locks.has(key)) return S.locks.get(key);
  const P = base.prim;
  const M = S.measure;
  const Hh = Math.max(0.05, M.topY - M.bellyY);
  // (dPos : la racine rentre avec la cible « shorn » du corps, toison à moitié tondue)
  const skin = sowSkin({ pos: S.pos, nrm: P.puffN, si: P.si, sw: P.sw, dPos: P.dPos }, P.index, LONG_LOCKS.sow);
  const { pos } = skin;
  const cand = [];
  for (let i = 0; i < skin.count; i++) {
    const v = skin.of[i];
    if (P.mask[v * 4] < 0.6 || P.mask[v * 4 + 1] > 0.2 || P.mask[v * 4 + 2] > 0.2 || P.trunk[v] < 0.75) continue;
    const hl = (pos[i * 3 + 1] - M.bellyY) / Hh;
    if (hl < -0.25 || skin.nrm[i * 3 + 1] < -0.55) continue;
    cand.push({ i, hl });
  }
  const picks = spreadLocks(cand, pos, LONG_LOCKS.gap, isHigh ? LONG_LOCKS.max : LONG_LOCKS.maxLow).map(({ i, hl }) => ({
    i,
    len: B.long * (0.75 + 0.55 * (1 - Math.min(1, Math.max(0, hl)))) * (0.8 + 0.4 * lockHash(i + 5)),
    w: LONG_LOCKS.width * (0.8 + 0.4 * lockHash(i + 9)),
    back: pos[i * 3 + 2] < M.hipZ + 0.05 ? 0.4 : 0.1,
    side: lockHash(i + 31) < 0.5 ? 0 : 1,
  }));
  const geo = lockCards(picks, skin, 0.006);
  S.locks.set(key, geo);
  return geo;
}

// ------------------------------------------------------------------ construction

let contactTex = null;
export function contactShadow(R, L) {
  if (!contactTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 64, 64);
    contactTex = new THREE.CanvasTexture(c);
    contactTex.userData.shared = true;
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: contactTex, transparent: true, depthWrite: false, opacity: gfx.quality === 'high' ? 0.5 : 0.65, toneMapped: false, ...CONTACT_OFFSET,
  }));
  m.scale.set(R * 3.0, 1, L * 1.45);
  m.position.y = CONTACT_LIFT;
  m.renderOrder = -1;
  return m;
}

/** Le GLB du mouton est-il chargé ? */
export const realSheepReady = () => !!getModel(REAL_SHEEP_KEY);

/**
 * Construit le mouton réaliste (ou null si son GLB n'est pas chargé : on prend alors le mouton procédural).
 * look : la robe de l'animal (look.lamb : agneau, look.young : jeune, look.sex : 'm' pour les cornes des béliers,
 * look.fleece : toison figée 0-1 pour une vignette) ; breedId : sa race (anciennes sauvegardes) ; gltf : le GLB
 * (tests).
 */
export function buildRealSheepModel(look, breedId = null, gltf = null) {
  const src = gltf ?? getModel(REAL_SHEEP_KEY);
  if (!src) return null;
  const base = realSheepBase(src);
  const stage = look.lamb ? 'baby' : look.young ? 'young' : 'adult';
  const B = sheepBuild(look, { breed: breedId, stage, sex: look.sex ?? 'f' });
  const S = holdShape(shapeFor(base, B));
  const H = S.heads;
  const names = base.names;
  const nb = names.length;
  const M = S.measure;

  // Squelette : mêmes noms que le GLB (les clips s'y lient), articulations du gabarit, rotations de repos du modèle.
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
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  const bone = (nm) => bones[base.index.get(nm)] ?? null;
  // Tête et oreilles de la race (échelle des os : les clips n'animent pas d'échelle).
  const headB = bone('head');
  headB.scale.setScalar(B.head);
  for (const e of [bone('earL'), bone('earR')]) if (e) e.scale.setScalar(B.ears);
  for (const b of bones) {
    b.userData.restP = b.position.clone();
    b.userData.restQ = b.quaternion.clone();
  }
  root.updateMatrixWorld(true);

  // Matière : la toison du GLB recolorée (uniformes propres à ce mouton).
  const furPlan = sheepFurPlan(B);
  const uniforms = { ...makeSheepUniforms(), ...makeFurUniforms(furPlan) };
  setSheepCoat(uniforms, B);
  uniforms.sMeans.value.set(...base.means);
  uniforms.sLand.value.set(M.bellyY, M.topY, M.hipZ, M.shZ);
  uniforms.sKnee.value.set(M.kneeY[0], M.kneeY[1], M.kneeY[2], (M.hipZ + M.shZ) / 2);
  uniforms.sHead.value.set(M.eye.z, M.eye.y, M.noseZ, M.skull.y);
  uniforms.sEye.value.set(M.eyeL.c.x, M.eyeL.c.y, M.eyeL.c.z, M.eyeL.r);
  uniforms.sClaw.value.set(...hoofCenters({ pos: S.pos, mask: base.prim.mask, count: base.prim.count, middle: uniforms.sKnee.value.w }));
  if (base.extras.nostril) uniforms.sNostril.value.fromArray(base.extras.nostril).y += S.rise;
  const readSkin = () => (S.markSkin ??= ruminantSkin('sheep', S.geo, M));
  setMarks(uniforms, look, readSkin, MARK_TONE);
  const { mat, depth } = sheepMaterial(base.prim.material, uniforms);
  const hb = { box: new THREE.Box3(), sphere: new THREE.Sphere(), boneBox: S.boneBox, skeleton, meshes: [], anim: null,
    margin: WOOL_MARGIN + (B.puff ?? 0) * (1 + (B.lumps ?? 0)) + (B.folds ?? 0) + (B.long ?? 0) };
  const mesh = new SheepMesh(S.geo, mat, hb);
  mesh.customDepthMaterial = depth;
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.morphTargetInfluences = [0];
  root.add(mesh);
  hb.meshes.push(mesh);
  // Laine en couches (furShells.js : qualité haute ; gros plans des soins), sur la version réduite ; même toison
  // (influence de la cible « shorn » partagée).
  const shells = makeSheepShells({
    geo: S.lodGeo ?? S.geo, coatMat: mat, uniforms, plan: furPlan, parent: root, hb,
    make: (g, m) => {
      const sm = new SheepMesh(g, m, hb);
      sm.bind(skeleton, new THREE.Matrix4());
      sm.morphTargetInfluences = mesh.morphTargetInfluences;
      return sm;
    },
  });
  const eyes = addRuminantEyes({
    eyeBall: base.extras.eyeBall, shape: S, headBone: headB, headInverse: skeleton.boneInverses[base.index.get('head')], coat: B.colors.face,
  });
  // Cornes (béliers, races cornues) : à la taille de la race, rigides sur la tête.
  let horns = null;
  if (base.horns && B.hornSize > 0) {
    horns = new THREE.Mesh(base.horns.geometry, hornMaterial(B.colors.horn));
    horns.position.copy(base.horns.position);
    horns.quaternion.copy(base.horns.quaternion);
    // (mises à l'échelle autour de leur base, sur le crâne)
    // (base de la corne gauche, notée par Blender : x, y vers l'arrière, z en haut ; au milieu des deux cornes)
    const hs = base.extras?.horns?.base;
    horns.scale.copy(base.horns.scale).multiplyScalar(B.hornSize);
    if (hs) {
      const b0 = V(0, hs[2] + S.rise, -hs[1]).applyMatrix4(skeleton.boneInverses[base.index.get('head')]);
      const off = b0.clone().multiplyScalar(1 - B.hornSize);
      horns.position.multiplyScalar(B.hornSize).add(off);
    }
    horns.castShadow = true;
    horns.receiveShadow = true;
    headB.add(horns);
    root.updateMatrixWorld(true);
    horns.customDepthMaterial = hornDepthMaterial(1 / Math.max(1e-6, V().setFromMatrixColumn(horns.matrixWorld, 0).length()));
  }
  // Laine longue (islandais) : mèches en cartes, liées au même squelette, de la couleur de la laine.
  let locks = null;
  const lockU = makeLockUniforms();
  const lockGeo = sheepLocks(base, S, B);
  if (lockGeo) {
    const w = new THREE.Color(B.colors.wool);
    locks = new SheepMesh(lockGeo, lockMaterial(lockU, w, w.clone().multiplyScalar(0.9), 'sheep_locks', 'fine', LOCK_LOOK), hb);
    locks.name = 'sheep_locks';
    locks.bind(skeleton, new THREE.Matrix4());
    locks.castShadow = false;
    locks.receiveShadow = true;
    root.add(locks);
    hb.meshes.push(locks);
  }
  const L = (M.shZ - M.hipZ) + 0.45;
  const shadow = contactShadow(M.halfW + 0.05, L * 0.9);
  root.add(shadow);
  const size = B.size;
  root.scale.setScalar(size);
  root.updateMatrixWorld(true);

  const legs = LEG_KEYS.map(([, s, front], l) => {
    const n4 = front ? LEG_BONES.front : LEG_BONES.hind;
    return {
      top: bone(front ? `scap${s}` : `femur${s}`), pivot: bone(n4[0] + s), knee: bone(n4[1] + s), fetlock: bone(n4[2] + s), paw: bone(n4[3] + s),
      front, side: s === 'L' ? 1 : -1, soles: M.soles[l],
    };
  });
  const neckB = bone('neck2');
  const tailB = bone('tail1');
  const ears = [bone('earL'), bone('earR')].filter(Boolean);
  ears.forEach((e, i) => {
    e.userData.side = i === 0 ? 1 : -1;
    e.userData.rest = e.rotation.clone();
  });
  // Repères dans le repère des os (au repos) : bouche, dessus du crâne, anneau de l'encolure, bout de la queue. (Par
  // l'inverse de liaison de l'os, comme la peau : un repère de la tête suit la tête agrandie de la race ou de l'agneau.)
  const toLocal = (b, p) => p.clone().applyMatrix4(skeleton.boneInverses[bones.indexOf(b)]);
  const mouth = toLocal(headB, M.nose.clone().add(V(0, -0.03, -0.015)));
  const skull = toLocal(headB, M.skull);
  const collarC = toLocal(neckB, M.collar.center);
  const neckQi = neckB.getWorldQuaternion(new THREE.Quaternion()).invert();
  const ringQ = neckQi.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(M.collar.basis));
  const headQ = headB.getWorldQuaternion(new THREE.Quaternion()).invert();
  const leashPoint = new THREE.Object3D();
  leashPoint.name = 'leashPoint';
  neckB.add(leashPoint);
  leashPoint.position.copy(toLocal(neckB, M.collar.center.clone().addScaledVector(V(0, 1, 0), M.collar.ry + 0.01)));
  const tailTip = new THREE.Object3D();
  tailB?.add(tailTip);
  if (tailB) tailTip.position.copy(toLocal(tailB, M.tailTip));
  // Mamelle de la brebis (où l'agneau vient téter) : sous le ventre, devant les cuisses, portée par le bassin.
  const pelvisB = bone('pelvis');
  const teat = new THREE.Object3D();
  teat.name = 'teat';
  pelvisB?.add(teat);
  if (pelvisB) teat.position.copy(toLocal(pelvisB, V(0, M.bellyY - 0.03, M.hipZ + 0.07)));
  const model = {
    root,
    body: bone('root'),
    neck: neckB,
    head: headB,
    tail: tailB ?? bone('pelvis'),
    tailTip,
    ears,
    legs,
    skeleton,
    bones,
    bone,
    mesh,
    coatMesh: mesh,
    shells,
    eyes,
    horns,
    locks,
    lockUniforms: lockU,
    // (toison du moment pour les mèches des gros plans : 0 pleine, 1 tondue)
    woolBare: { value: 0 },
    uniforms,
    build: B,
    size,
    // (interface du modèle procédural : hauteurs en unités « taille 1 » — taille de la race comprise)
    y0: ((M.topY + M.bellyY) / 2) * size,
    legTop: M.bellyY * size,
    saddleY: M.topY * size,
    headHeight: M.headY * size,
    headTilt: 0,
    snoutTip: [0, 0, 0],
    mouth,
    skull,
    leashPoint,
    teat,
    // (même nom que le chien réaliste : salon.js et Beauty.js y posent nœud, clochette et bandana)
    // (dans le repère des os : leur échelle — taille de la race, tête agrandie — s'applique d'elle-même)
    // (collier et nœud par-dessus la toison gonflée de l'encolure)
    dogFit: { collar: { center: collarC, normal: M.collar.axis.clone().applyQuaternion(neckQi), q: ringQ, rx: M.collar.rx + (B.puff ?? 0) * 0.6, ry: M.collar.ry + (B.puff ?? 0) * 0.6, bone: neckB }, topY: M.topY, bellyY: M.bellyY, hipZ: M.hipZ, shZ: M.shZ },
    accessoryFit: { skull, headQ, mouth, headR: 0.075, tailTip },
    lamb: B.stage === 'baby',
    stage: B.stage,
    realSheep: true,
  };
  model.anim = new RealSheepAnim(model, base, S);
  hb.anim = model.anim;
  // (rotation la plus rapide selon la vitesse et ralenti pour tourner : AnimalEntity, voir RealSheepAnim.steer)
  model.turnRate = (v) => model.anim.turnRate(v);
  model.steer = (diff, dist, v, want, dt, urgent) => model.anim.steer(diff, dist, v, want, dt, urgent);
  model.bounds = hb;
  model.lodLevel = 0;
  // Toison dessinée : au loin, réduite ; au près, avec les mèches du contour (ruminantLocks.js) sauf dans les gros plans.
  let isCloseUp = false;
  const plain = { near: S.geo, far: S.lodGeo };
  const fringed = ruminantLocks(S, B, 'sheep') ?? plain;
  const wearFleece = () => {
    const { near, far } = isCloseUp ? plain : fringed;
    mesh.geometry = model.lodLevel ? far : near;
  };
  wearFleece();
  model.setLod = (level, near = true) => {
    const l = S.lodGeo && level ? 1 : 0;
    shells.setNear(!l && near);
    if (l === model.lodLevel) return;
    model.lodLevel = l;
    wearFleece();
    if (horns) horns.visible = !l || B.hornSize > 0.7;
    showWool();
  };
  // Laine de près : des mèches plantées sur la peau (sheepCards.js) à la place des couches et des mèches de loin.
  const showWool = () => {
    model.cards?.setShown(!model.lodLevel);
    if (locks) locks.visible = !model.lodLevel && !model.cards;
    uniforms.sState.value.z = model.cards ? 0 : (B.long ?? 0) * LONG_SKIRT;
  };
  // Gros plan des soins (src/game/care/stage.js buildDouble).
  model.setFurCloseUp = (on) => {
    isCloseUp = !!on;
    wearFleece();
    model.cards?.dispose();
    model.cards = on ? makeSheepCards({
      B, prim: base.prim, shape: S, uniforms, bare: model.woolBare, coat: mat, parent: root, hb,
      make: (g, m) => {
        const cm = new SheepMesh(g, m, hb);
        cm.bind(skeleton, new THREE.Matrix4());
        return cm;
      },
    }) : null;
    showWool();
    shells.setCount(model.cards ? 0 : furShellCount(furPlan.n, { closeUp: !!on }));
    for (const sm of shells.meshes) sm.morphTargetInfluences = mesh.morphTargetInfluences;
  };
  model.staticPose = (kind = 'stand') => model.anim.staticPose(kind);
  model.photoPose = () => model.anim.staticPose('stand');
  // Toison : figée (vignette, look.fleece), sinon celle de l'animal à chaque image (animateRealSheep).
  model.fleece = Number.isFinite(look.fleece) ? look.fleece : 1;
  model.setFleece = (f, now = true) => {
    model.fleece = clamp(f, 0, 1);
    if (now) model.anim.applyFleece(1e9);
  };
  // Coupe du salon de toilettage (Groomer.refreshCutVisuals) : « tonte » égalise et raccourcit la toison, « concours »
  // et « long » la gonflent un peu. null : la toison de l'animal.
  model.setCut = (style) => {
    model.cut = style ?? null;
    model.anim.cutK = style === 'tonte' || style === 'court' ? 0.55 : 0;
    model.anim.cutExtra = style === 'concours' || style === 'long' ? 0.15 : 0;
  };
  model.setCut(null);
  // Laine gonflée (concours de beauté : « fluff » frais).
  model.setFluff = (on) => {
    model.anim.fluffExtra = on ? 0.2 : 0;
  };
  let disposed = false;
  model.dispose = () => {
    if (disposed) return;
    disposed = true;
    model.anim.dispose();
    shells.dispose();
    model.cards?.dispose();
    releaseShape(base.shapes, S);
    shadow.geometry.dispose();
    shadow.material.dispose();
    horns?.customDepthMaterial?.dispose();
  };
  model.anim.applyFleece(1e9);
  model.anim.staticPose('stand');
  giveBelly(model, uniforms, 'sheep');
  giveWet(model, uniforms);
  giveMarks(model, uniforms, readSkin, MARK_TONE);
  giveFarBody(model, 'sheep');
  return model;
}

// ------------------------------------------------------------------ élimination hors champ

const _bm = new THREE.Matrix4();
const WOOL_MARGIN = 0.08;

/** Boîte englobante du mouton d'après la pose (boîte de repos de chaque os emmenée par sa matrice de peau). */
function sheepBounds(hb, mesh) {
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
  if (box.isEmpty()) box.set(V(-0.5, 0, -0.7), V(0.5, 1, 0.7));
  box.expandByScalar(hb.margin ?? WOOL_MARGIN);
  box.getBoundingSphere(hb.sphere);
  for (const m of hb.meshes) {
    m.boundingBox = box;
    m.boundingSphere = hb.sphere;
  }
}

/** Maillage du mouton : boîte qui suit la pose (voir dogReal.js DogMesh) ; dessiné : noté pour l'animation. */
export class SheepMesh extends THREE.SkinnedMesh {
  constructor(geometry, material, hb) {
    super(geometry, material);
    this.sheep = hb;
  }

  updateMatrixWorld(force) {
    super.updateMatrixWorld(force);
    this.boundingBox = null;
    this.boundingSphere = null;
  }

  computeBoundingBox() {
    if (this.sheep) sheepBounds(this.sheep, this);
    else super.computeBoundingBox();
  }

  computeBoundingSphere() {
    if (this.sheep) sheepBounds(this.sheep, this);
    else super.computeBoundingSphere();
  }

  onBeforeRender() {
    if (this.sheep?.anim) this.sheep.anim.seen = true;
    drawLocks(this.geometry, this.sheep?.lockShare);
  }

  onBeforeShadow() {
    if (this.sheep?.anim) this.sheep.anim.seen = true;
    drawLocks(this.geometry, 0);
  }
}

// ------------------------------------------------------------------ animation

/**
 * Allure d'après la vitesse (m/s, ramenée à la taille et aux membres du modèle d'origine), avec hystérésis.
 * prev : allure de l'image précédente ('idle', 'walk', 'trot', 'run').
 */
const GAIT_UP = { walk: 1.55, trot: 3.4 };
const GAIT_DOWN = { trot: 1.3, run: 3.0 };
export function pickSheepGait(prev, u) {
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

export const lying = (p) => p === 'lie' || p === 'sleep';

/**
 * Hauteur y (repère racine) d'un point de peau suivi par ses os (voir contactPoints) ; aussi rangé dans _w. s : poids de
 * la cible « shorn » ; puff : volume de la toison du moment (m, sheepCoat.js : gonflée avant le squelette).
 */
export function skinPoint(pt, s, inv, puff = 0) {
  _w.set(0, 0, 0);
  for (const [b, pr, ptip, w, off] of pt) {
    _v.lerpVectors(pr, ptip, s);
    if (puff && off) _v.addScaledVector(off, puff);
    _w.addScaledVector(_v.applyMatrix4(b.matrixWorld), w);
  }
  return _w.applyMatrix4(inv).y;
}

/** Écart de cap au-delà duquel un demi-tour commencé garde son côté (rad). */
const TURN_KEEP = 2.2;

/**
 * Mixeur d'un mouton : allures fondues selon la vitesse (chaque clip joué à vitesse réelle ÷ vitesse naturelle de son
 * gabarit : les sabots posés ne glissent pas, tenus sur place par footLock), postures (debout, couché, endormi) et leurs
 * transitions de ruminant (se coucher à genoux devant, se relever l'arrière-train d'abord), gestes (brouter, manger,
 * bêler, ruminer couché, gambader pour l'agneau) ; par-dessus : regard, oreilles, queue, tétée de l'agneau ; toison
 * (cible de forme) ; sabots jamais sous le sol, ventre posé au sol couché, museau au-dessus de l'herbe.
 */
export class RealSheepAnim {
  constructor(model, base, S) {
    this.model = model;
    this.base = base;
    this.S = S;
    const B = model.build;
    this.bones = model.bones;
    this.rootBone = model.body;
    // Le mixeur note la position de la racine au premier clip qui l'anime : ce doit être celle du modèle d'origine
    // (le gabarit monte le corps de S.rise, ajouté après chaque mise à jour, voir applyShift).
    this.rootBone.position.y -= S.rise;
    this.mixer = new THREE.AnimationMixer(model.root);
    this.actions = {};
    this.w = {};
    this.names = [];
    this.list = [];
    for (const [name, clip] of Object.entries(base.clips)) {
      const a = this.mixer.clipAction(clip);
      if (ONCE.includes(name)) {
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
    this.rootBone.position.y += S.rise;
    // Vitesse naturelle de chaque allure : celle du modèle, au prorata des membres (mesurée ensuite, measureNatural).
    const k = 0.35 + 0.65 * B.legs;
    this.natural = Object.fromEntries(MOVING.map((g) => [g, (base.natural[g] ?? NATURAL_SPEED[g]) * k]));
    this.speedScale = k;
    this.gait = 'idle';
    this.posture = 'stand';
    this.trans = null;
    this.hold = 10;
    this.target = {};
    for (const nm of this.names) this.target[nm] = 0;
    this.pose = this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
    this.t = (model.root.id * 7.31) % 100;
    this.seen = false;
    this.seenNow = false;
    this.frame = -1;
    this.skipDt = 0;
    this.skipN = 0;
    this.look = new THREE.Vector2();
    this.lead = 'walk';
    this.trick = null;
    this.bleatOn = false;
    this.shorn = 0;
    this.cutK = 0;
    this.cutExtra = 0;
    this.fluffExtra = 0;
    this.nurse = 0;
    this.wag = 0;
    this.jaw = model.bone('jaw');
    // Rotation de repos (repère du mouton) du parent de chaque os : pour tourner un os autour d'un axe du mouton.
    this.pinv = new Map(this.bones.map((b, i) => [b, base.parent[i] >= 0 ? base.rotW[base.parent[i]].clone().invert() : new THREE.Quaternion()]));
    // Soles et bout des onglons dans le repère du pied (au repos, sur le squelette du gabarit).
    // (par l'inverse de liaison du pied, comme la peau)
    const local = (b, i) => V().fromArray(S.pos, i * 3).applyMatrix4(model.skeleton.boneInverses[this.bones.indexOf(b)]);
    this.solePts = model.legs.map((l) => l.soles.list.map((i) => local(l.paw, i)));
    this.toePts = model.legs.map((l) => (l.soles.toe !== undefined ? local(l.paw, l.soles.toe) : V()));
    this.bodyPts = [];
    this.headPts = [];
    this.gOff = 0;
    this.plant = [null, null, null, null];
    this.lockAng = [0, 0, 0, 0];
    this.lockSide = [0, 0, 0, 0];
    this.relTop = [0, 0, 0, 0];
    // (seuils du sabot tenu dans le monde aussi — posé sous 1,15 cm, levé au-delà de 1,6 cm — : l'agneau, le chevreau et
    // l'Ouessant, deux fois plus petits que le modèle, posaient leurs sabots à 5 mm du sol et les levaient à 8 mm, ceux
    // qui frôlaient le sol sans se poser glissaient de 2 à 5 cm ; comme le veau, voir footLock)
    this.lockWorld = [0.016, 0.0115];
    // Piétinement (demi-tour sur place, petit pas lent, recul) : mouvement réel du corps (vitesse dans son repère, m/s,
    // et rotation, rad/s), poids du piétinement et pas de chaque membre en cours (voir trackMotion, shuffleSteps).
    this.om = 0;
    this.vb = new THREE.Vector2();
    this.mPrev = null;
    this.shufOn = false;
    this.shufT = 9;
    this.pv = [null, null, null, null];
    this.pvRest = [9, 9, 9, 9];
    this.nW = [V(), V(), V(), V()];
    this.rFar = null;
    // (pivot : point du corps autour duquel il tourne sur place, à pzW m devant la racine — le milieu de ses quatre
    // sabots, steer ; brake : part de la rotation voulue que ses sabots posés peuvent suivre à cette image, 0 à 1 ;
    // hurry : pressé — il suit sa mère, la joueuse, le chien —, ses pas du piétinement sont plus vifs)
    this.pzW = 0;
    this.brake = 1;
    this.satMax = 0;
    this.hurry = 0;
    // (laine longue : la toison du ventre pend plus bas — le mouton couché est relevé d'autant)
    this.skirt = (B.long ?? 0) * 0.09;
    this.rootBone.position.y -= S.rise;
    this.savePose();
    this.rootBone.position.y += S.rise;
    this.contactPoints();
    this.measureNatural();
    this.measureLift();
  }

  /**
   * Table de levée de chaque membre (une fois par gabarit, au repos) : hauteur dont monte la sole la plus basse quand le
   * genou et le canon se plient ensemble d'un angle α (antérieur : avant-bras en avant, canon replié en arrière ;
   * postérieur : jambe en arrière, canon en avant). Sert au petit pas qui replace un membre à l'arrêt (squareStep).
   */
  measureLift() {
    const S = this.S;
    if (!S.lift) {
      const md = this.model;
      const hold = this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
      for (const b of this.bones) {
        b.position.copy(b.userData.restP);
        b.quaternion.copy(b.userData.restQ);
      }
      md.root.updateMatrixWorld(true);
      const inv = md.root.matrixWorld.clone().invert();
      S.lift = md.legs.map((leg, l) => {
        const [kk, ff] = leg.front ? [-1, 1.6] : [1, -1.2];
        const lowY = () => {
          let lo = Infinity;
          for (const pt of this.solePts[l]) lo = Math.min(lo, _v.copy(pt).applyMatrix4(leg.paw.matrixWorld).applyMatrix4(inv).y);
          return lo;
        };
        const y0 = lowY();
        const tab = [0];
        const q0 = leg.knee.quaternion.clone();
        const q1 = leg.fetlock.quaternion.clone();
        for (let i = 1; i <= 12; i++) {
          this.turn(leg.knee, AX, kk * i * 0.1);
          this.turn(leg.fetlock, AX, ff * i * 0.1);
          leg.knee.updateMatrixWorld(true);
          tab.push(Math.max(tab[i - 1], lowY() - y0));
          leg.knee.quaternion.copy(q0);
          leg.fetlock.quaternion.copy(q1);
          leg.knee.updateMatrixWorld(true);
        }
        return { kk, ff, tab };
      });
      for (let i = 0; i < this.bones.length; i++) {
        this.bones[i].position.copy(hold[i][0]);
        this.bones[i].quaternion.copy(hold[i][1]);
      }
      md.root.updateMatrixWorld(true);
    }
    this.liftTab = S.lift;
  }

  /**
   * Mouvement réel du corps à cette image (avant le mixeur) : vitesse dans le repère de l'animal (vb : x de côté, y
   * vers l'avant, m/s) et rotation (om, rad/s), lissées. Elles décident du piétinement : quand la rotation domine
   * (demi-tour sur place : les sabots de l'arrière-train, à 0,5 m de la racine de la chèvre, 1 m de la vache, décrivent
   * un cercle) ou que l'animal avance à peine (début et fin d'un petit pas), le clip du pas — joué au moins à 0,45 fois
   * sa vitesse et fondu à l'entrée — balayait les sabots vers l'arrière sans que le corps avance : sabots
   * tenus jusqu'à 0,5 rad de correction puis traînés de 20 cm à 1 m. Piétinement : le corps reste sur la pose debout et
   * chaque sabot se lève et se repose à son tour (shuffleSteps).
   */
  trackMotion(dt, st) {
    const md = this.model;
    md.root.updateWorldMatrix(true, false);
    md.root.matrixWorld.decompose(_mp, _mq, _ms);
    _mf.set(0, 0, 1).applyQuaternion(_mq);
    const yaw = Math.atan2(_mf.x, _mf.z);
    // (vitesse du point autour duquel il tourne — le milieu de ses sabots quand il tourne sur place, steer —, pas de la
    // racine : tournant sur lui-même, ce point reste en place pendant que la racine décrit un petit cercle)
    const pz = this.pzW;
    let om = 0;
    let vx = 0;
    let vz = 0;
    if (this.mPrev && dt > 0) {
      const dy = Math.atan2(Math.sin(yaw - this.mPrev.yaw), Math.cos(yaw - this.mPrev.yaw));
      const dx = _mp.x + Math.sin(yaw) * pz - this.mPrev.x - Math.sin(this.mPrev.yaw) * pz;
      const dz = _mp.z + Math.cos(yaw) * pz - this.mPrev.z - Math.cos(this.mPrev.yaw) * pz;
      // (téléporté — van, changement de lieu — : rien)
      if (Math.abs(dy) < 0.5 && Math.hypot(dx, dz) < 0.6 * Math.max(1, _ms.y)) {
        om = dy / dt;
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        vx = (dx * c - dz * s) / dt;
        vz = (dx * s + dz * c) / dt;
      }
    }
    if (dt > 0) this.mPrev = { yaw, x: _mp.x, z: _mp.z };
    const k = Math.min(1, dt * 12);
    this.om += (om - this.om) * k;
    this.vb.x += (vx - this.vb.x) * k;
    this.vb.y += (vz - this.vb.y) * k;
    const sc = _ms.y;
    const rFar = this.pivotR(sc);
    const vT = Math.hypot(this.vb.x, this.vb.y);
    const natW = (this.natural.walk ?? 0.8) * sc;
    const trick = this.trick && this.trick.age < 0.25;
    const turnV = Math.abs(this.om) * rFar;
    // (tourné sur place sans encore avancer — vitesse de l'entité sous 6 cm/s — : il piétine aussi)
    const can = dt > 0 && (st.moving || turnV > 0.06 * sc) && !st.noLock && !trick && !this.trans && this.posture === 'stand' && !this.airLock;
    // (au-delà de 0,25 fois la vitesse naturelle du pas — un peu plus en tournant —, l'allure reprend : les pas un à un ne
    // suivraient plus ; elle est jouée au moins à 0,3 fois sa vitesse)
    const lim = this.shufOn ? 0.28 : 0.22;
    const pivot = turnV > 0.06 * sc && turnV > 0.6 * vT && vT < (lim + 0.08) * natW;
    // (lent et qui ne ralentit pas : un départ, un petit pas — l'arrêt depuis l'allure garde l'allure qui s'efface et ses
    // petits pas de replacement, footLock)
    this.accT = dt > 0 ? (this.accT ?? 0) + (((vT - (this.vTPrev ?? vT)) / dt) - (this.accT ?? 0)) * Math.min(1, dt * 6) : this.accT ?? 0;
    this.vTPrev = vT;
    const slow = vT < lim * natW && (this.shufOn || this.accT > -0.25 * natW);
    const want = can && (pivot || slow);
    // (shufT : temps depuis la fin du piétinement — l'allure qui reprend entre vite, moveTarget ; au départ, le corps qui
    // accélère n'attend pas : le piétinement gardé 0,2 s de plus laissait l'antérieur posé de l'Ouessant 10 cm en arrière,
    // tenu à 0,47 rad)
    this.shufT = want ? 0 : this.shufT + dt;
    const hold = this.accT > 0.6 * natW ? 0.03 : 0.2;
    this.shufOn = can && (want || (this.shufOn && this.shufT < hold));
  }

  /** Distance du sabot le plus loin au point autour duquel il tourne (m, monde ; voir pzW, turnRate). */
  pivotR(sc) {
    const ph = this.S.phase;
    if (!ph?.idle) return (this.rFar ?? 0.6) * sc;
    const z = this.pzW / Math.max(1e-3, sc);
    let r = 0;
    for (const q of ph.idle) r = Math.max(r, Math.hypot(q.x, q.z - z));
    return r * sc;
  }

  /**
   * Poids voulus en se déplaçant : l'allure, ou la pose debout quand il piétine (trackMotion) ; rend la vitesse du fondu
   * — l'allure qui reprend après le piétinement entre vite (le corps va déjà au quart de la vitesse du pas : fondue en
   * 0,5 s, les sabots posés restaient en arrière jusqu'à 0,5 rad).
   */
  moveTarget(target, clip) {
    const on = this.shufOn && !!this.actions.idle;
    target[on ? 'idle' : clip] = 1;
    return on ? 8 : this.shufT < 0.6 ? 12 : 5;
  }

  /**
   * Piétinement : chaque sabot posé glisse, dans le repère de l'animal, à la vitesse u (corps qui tourne et avance) ;
   * quand il a dépassé sa place d'une demi-foulée (0,15 de la longueur du membre) dans ce sens, il se lève et se repose
   * une demi-foulée en avant de sa place (pivotStep) — au plus deux à la fois, jamais les deux antérieurs ni les deux
   * postérieurs ensemble. Appelé après footLock (sabots posés tenus).
   */
  shuffleSteps(dt) {
    const md = this.model;
    md.root.matrixWorld.decompose(_pT, _pQ, _pS);
    _pQ.invert();
    const sc = _pS.y;
    let busy = 0;
    for (let l = 0; l < md.legs.length; l++) if (this.pv[l] || this.stepL?.l === l) busy++;
    // (besoin de chaque membre posé : 1 quand il a dépassé sa place d'une demi-foulée ; au-delà, la rotation attend —
    // satMax, brake)
    const need = _pNeed;
    for (let l = 0; l < md.legs.length; l++) {
      need[l] = 0;
      if (this.pv[l] || this.stepL?.l === l || !this.plant[l]) continue;
      const n = _pB.copy(this.nW[l]).sub(_pT).applyQuaternion(_pQ);
      const q = _pC.copy(this.plant[l]).sub(_pT).applyQuaternion(_pQ);
      const ex = q.x - n.x;
      const ez = q.z - n.z;
      const ux = -this.vb.x - this.om * (n.z - this.pzW);
      const uz = -this.vb.y + this.om * n.x;
      const um = Math.hypot(ux, uz);
      const half = PIVOT_HALF * this.legLen(l);
      const along = um > 0.02 * sc ? (ex * ux + ez * uz) / um : 0;
      need[l] = Math.max(along / half, Math.hypot(ex, ez) / (1.6 * half));
    }
    // (les membres qui ont dépassé leur demi-foulée sans pouvoir se lever à cette image font attendre la rotation —
    // satMax, brake ; celui qui part maintenant, non)
    const wait = () => {
      for (let l = 0; l < md.legs.length; l++) if (!this.pv[l]) this.satMax = Math.max(this.satMax, need[l] * 0.75);
    };
    if (busy >= 2) return wait();
    // (deux membres d'une même paire qui en auront besoin ensemble : le plus pressé part dès la moitié — sinon l'autre
    // attendait tout un pas, tenu au bout de sa correction, et glissait de 10 cm)
    const rest = this.pivotRest();
    let best = -1;
    let bestS = 0;
    for (let l = 0; l < md.legs.length; l++) {
      const mate = l ^ 1;
      if (!need[l] || this.pvRest[l] < rest || this.pv[mate] || this.stepL?.l === mate) continue;
      const lim = need[mate] > 0.5 && need[l] >= need[mate] ? 0.5 : 1;
      if (need[l] >= lim && need[l] - lim > bestS - 1e-6) {
        bestS = need[l] - lim;
        best = l;
      }
    }
    if (best >= 0) {
      this.pv[best] = { t: 0, T: this.pivotT(), toe0: this.plant[best].clone() };
      this.plant[best] = null;
    }
    wait();
  }

  /**
   * Décalage du point autour duquel il tourne, devant la racine (m, monde ; négatif : derrière) à la vitesse speed :
   * sur place, le milieu de ses quatre sabots — tournant autour de sa racine (au garrot), les postérieurs de la vache,
   * à 0,85 m, décrivaient un cercle 25 % plus grand que ses antérieurs et ses postérieurs piétinaient seuls — ; au pas,
   * sa racine (AnimalEntity déplace l'entité d'autant, voir pivotShift).
   */
  pivotZAt(speed) {
    const md = this.model;
    md.root.updateWorldMatrix(true, false);
    const sc = _ms.setFromMatrixScale(md.root.matrixWorld).y;
    const natW = (this.natural.walk ?? 0.8) * sc;
    return (this.S.phase?.pivotZ ?? 0) * sc * (1 - smooth(0.15 * natW, 0.4 * natW, speed));
  }

  /**
   * Rotation la plus rapide de l'animal (rad/s) à la vitesse speed (m/s, monde) — AnimalEntity, chèvre vers la
   * barrière. Sur place, celle que le piétinement suit : le sabot le plus loin du milieu des sabots glisse à ω·r et
   * chaque membre, une paire diagonale après l'autre, refait une foulée de 0,3 longueur de membre ; au pas, la rotation
   * de l'entité (3,5 rad/s) traînait les sabots posés de 20 cm à 1 m. Plus vite, elle remonte vers celle de l'allure.
   * La rotation de chaque image est encore freinée par les sabots posés qui attendent leur tour (brake).
   */
  turnRate(speed) {
    const md = this.model;
    md.root.updateWorldMatrix(true, false);
    const sc = _ms.setFromMatrixScale(md.root.matrixWorld).y;
    const pz0 = this.pzW;
    this.pzW = (this.S.phase?.pivotZ ?? 0) * sc;
    const r = Math.max(0.1, this.pivotR(sc));
    this.pzW = pz0;
    const L = (this.legRest ?? 0.55) * sc;
    const piv = clamp((2 * PIVOT_HALF * L) / (this.pivotT() + this.pivotRest()) / r, 0.5, 2.5);
    // (en avançant : le cercle le plus serré que suivent les sabots — pendant un appui, le corps avance d'une longueur
    // d'appui et le sabot le plus loin de la racine glisse de côté de rFar fois l'angle tourné ; posé une demi-foulée en
    // avance (turnLead), il tient ±0,18 rad à la hanche — ; à la même vitesse, la vache, plus longue, tourne plus large)
    const rF = Math.max(0.1, (this.rFar ?? 0.6) * sc);
    const stance = (this.S.phase?.stance?.walk ?? 0.4) * sc;
    const Rmin = (rF * stance) / (0.85 * 2 * TURN_SIDE * L);
    const natW = (this.natural.walk ?? 0.8) * sc;
    const k = smooth(0.2 * natW, 0.45 * natW, speed);
    return clamp(piv * (1 - k) + (speed / Rmin) * k, 0.2, 3.5);
  }

  /**
   * Au pas en tournant (allure, pas de piétinement) : écart de côté (rad, à l'épaule ou à la hanche) du sabot levé, pour
   * qu'il se pose une demi-foulée du côté où la rotation du corps l'entraînera pendant son appui ; posé droit, il était
   * tenu au bout de sa correction (0,2 rad) puis traîné. Appelé par footLock (repère _rt, _rq).
   */
  turnLead(l) {
    if (this.shufOn || Math.abs(this.om) < 0.15 || !this.lead) return 0;
    const a = this.actions[this.lead];
    const rate = Math.abs(a?.timeScale ?? 0);
    if (!(rate > 0.05) || !((this.w[this.lead] ?? 0) > 0.5)) return 0;
    const Ts = ((this.S.phase?.duty?.[this.lead] ?? 0.6) * a.getClip().duration) / rate;
    const n = _pB.copy(this.nW[l]).sub(_rt).applyQuaternion(_rq);
    const Lg = this.legLen(l);
    return Math.asin(clamp((this.om * (n.z - this.pzW) * Ts * 0.5) / Lg, -TURN_SIDE, TURN_SIDE));
  }

  /**
   * Ruminant réaliste qui tourne vers sa cible (AnimalEntity) : écart de cap diff (rad), cible à dist (m), vitesse et
   * vitesse voulue (m/s), pas de temps dt ; rend { turn : rotation de cette image (rad), speed : vitesse voulue, pz :
   * décalage du point autour duquel il tourne (m, devant la racine ; pivotShift) }. Tourné à plus de 90° de sa cible, ou
   * la cible dans son cercle de virage (au pas, il tourne large), il se retourne presque sur place, au pas du
   * piétinement, avant de repartir ; sous 57°, cible hors du cercle, il garde sa vitesse. Pressé (urgent : 1 s'il suit sa
   * mère ou la joueuse, 2 conduit par le chien de troupeau), il se retourne aussi sur place, à pas plus vifs, puis
   * repart vite — plus tôt conduit par le chien : la conduite du troupeau ne traîne pas — ; tournant deux fois plus vite
   * au trot, comme avant, la vache traînait un postérieur posé jusqu'à 54 cm.
   */
  steer(diff, dist, speed, want, dt, urgent = 0) {
    // (couché ou en train de se relever : il ne tourne ni n'avance, ses sabots seraient traînés — risingToGo)
    if (want > 0) this.goFor = GO_HOLD;
    if (want > 0 && (this.trans || this.posture !== 'stand')) return { turn: 0, speed: 0, pz: 0 };
    const ad = Math.abs(diff);
    this.hurry = urgent ? 1 : 0;
    const md = this.model;
    md.root.updateWorldMatrix(true, false);
    const sc = _ms.setFromMatrixScale(md.root.matrixWorld).y;
    const natW = (this.natural.walk ?? 0.8) * sc;
    // (il ne repart vraiment qu'à moins de 25 à 40° de sa cible : au pas, il ne tourne que de 0,3 rad/s pour la vache —
    // repartie à 60° de sa cible, elle décrivait un grand arc de 5 à 7 s)
    // (vitesse en se retournant rapportée à sa taille — 0,12 à 0,15 fois celle de son pas — : à 0,2 fois la vitesse
    // voulue, l'Ouessant, deux fois plus petit, allait déjà au pas et tournait au rythme de l'allure, 10 s pour un
    // demi-tour)
    const vPiv = Math.min(want, (urgent ? 0.12 : 0.15) * natW);
    let v = vPiv + (want - vPiv) * (urgent >= 2 ? smooth(1.9, 1.0, ad) : urgent ? smooth(1.3, 0.55, ad) : smooth(0.75, 0.3, ad));
    const tr = (x) => this.turnRate(x) * (urgent ? 1.3 : 1);
    if (want > 0) {
      // (rayon qu'il faudrait pour passer par la cible, et rayon de virage au pas : cercle des sabots, turnRate ; pressé
      // aussi — le veau qui rejoint sa place de tétée la contournait)
      const need = dist / (2 * Math.max(0.05, Math.sin(Math.min(ad, Math.PI / 2))));
      const spd = Math.max(speed, 0.45 * natW);
      if (ad > 0.1 && need < spd / tr(spd)) v = Math.min(v, 0.18 * natW);
    }
    const pz = this.pivotZAt(speed);
    this.pzW = pz;
    // (cible presque dans son dos : il finit son demi-tour du côté commencé — le veau, dont la mère s'éloignait, hésitait
    // d'un côté à l'autre et la laissait partir)
    const isBehind = ad > TURN_KEEP && this.turnSide;
    const side = isBehind ? this.turnSide : Math.sign(diff);
    this.turnSide = ad > 0.3 ? side : 0;
    return { turn: side * Math.min(ad, dt * tr(speed) * this.brake), speed: v, pz };
  }

  /**
   * Tourne l'entité e de dh (rad) autour du point du corps où il pivote à la vitesse speed (pivotZAt) : la racine est
   * déplacée d'autant (chèvre vers la barrière ; AnimalEntity applique le pz de steer).
   */
  pivotShift(e, dh, speed = 0) {
    const pz = this.pivotZAt(speed);
    this.pzW = pz;
    const h0 = e.heading;
    e.heading += dh;
    const p = e.root.position;
    p.x += pz * (Math.sin(h0) - Math.sin(e.heading));
    p.z += pz * (Math.cos(h0) - Math.cos(e.heading));
  }

  /** Durée d'un pas du piétinement (s) : un peu plus vif que le petit pas de replacement, 0,3 s au plus (la vache) ; pressé, plus vif encore. */
  pivotT() {
    return Math.min(0.3, (this.stepT ?? 0.3) * 0.85) * (this.hurry ? 0.8 : 1);
  }

  /** Temps minimal d'appui entre deux pas d'un même membre (s). */
  pivotRest() {
    return PIVOT_REST * (this.hurry ? 0.6 : 1);
  }

  /** Longueur d'un membre (épaule ou hanche → bout de l'onglon, monde). */
  legLen(l) {
    const leg = this.model.legs[l];
    return Math.max(0.05, _pD.setFromMatrixPosition(leg.pivot.matrixWorld).distanceTo(this.nW[l]));
  }

  /**
   * Un pas du piétinement (voir shuffleSteps) : le sabot se lève (carpe ou jarret fléchi, comme squareStep), suit un
   * chemin régulier de sa place de départ à sa place d'arrivée — une demi-foulée en avant de sa place sous le corps, dans
   * le sens où le corps l'entraîne — et s'y pose ; footLock le tient ensuite.
   */
  pivotStep(l, dt) {
    const md = this.model;
    const leg = md.legs[l];
    const S = this.pv[l];
    // (pas de replacement en marchant : posé là où le clip met ce sabot — posé ailleurs, il était tenu à 0,45 rad du
    // clip et traîné en l'air ; l'allure qui reprend pendant un pas du piétinement le fait finir vite, mais à la place
    // prévue : basculé sur celle du clip, l'onglon sautait de 10 cm en une image)
    const back = !!S.re;
    S.t += dt;
    S.p = Math.min(1, (S.p ?? 0) + dt / (back || !this.shufOn ? Math.min(S.T, 0.25) : S.T));
    const p = S.p;
    md.root.matrixWorld.decompose(_pT, _pQ, _pS);
    _pQi.copy(_pQ).invert();
    leg.pivot.updateMatrixWorld(true);
    const toeN = this.nW[l].copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
    const clipLow = this.soleLow(l);
    const n = _pB.copy(toeN).sub(_pT).applyQuaternion(_pQi);
    const ux = -this.vb.x - this.om * (n.z - this.pzW);
    const uz = -this.vb.y + this.om * n.x;
    const um = Math.hypot(ux, uz);
    const Lg0 = this.legLen(l);
    const lead = um > 0.02 * _pS.y && !back ? (PIVOT_HALF * Lg0) / um : 0;
    // (en piétinant, le sabot va à sa place en l'air et redescend droit : sa place d'arrivée est fixée aux deux tiers du
    // pas — elle bougeait encore avec le corps pendant qu'il se posait, et l'onglon finissait en glissant de 8 cm ; en
    // marchant, elle suit le sabot du clip jusqu'au bout — fixée, le membre s'y posait au bout de sa correction)
    const end = back || p < 0.7 || !S.endF ? _pE.set(-ux * lead, 0, -uz * lead).applyQuaternion(_pQ).add(toeN) : _pE.copy(S.endF);
    if (!back && p >= 0.7 && !S.endF) S.endF = end.clone();
    const target = _pC.copy(S.toe0).lerp(end, smooth(0.08, 0.7, p));
    let ga = 0;
    let gs = 0;
    const L = this.liftTab?.[l];
    // (le membre suit le chemin du sabot en long et de côté, se lève — genou et canon pliés — puis se recale : le pli
    // pousse l'onglon de côté)
    for (let pass = 0; pass < 3; pass++) {
      if (pass === 1 && L) {
        // (sabot levé de 3,6 cm au milieu du pas, au moins : tourné loin vers sa place, le membre s'allonge vers le sol
        // et le genou plié d'un angle fixe ne le décollait plus — replacé ainsi, le postérieur de la chèvre glissait de
        // 22 cm, corps soulevé ; replacé en marchant quand l'allure lève déjà ce membre, rien de plus)
        const want = (this.stepLift ?? 0.045) * 0.8;
        const clipUp = S.re ? smooth(0.5 * want, 2 * want, clipLow) : 0;
        const h = want * Math.sin(Math.PI * p) * (1 - clipUp);
        const low = this.soleLow(l) * _pS.y;
        if (low < h) {
          const al = this.liftAng(l, (h - low) / _pS.y);
          this.turn(leg.knee, AX, L.kk * al);
          this.turn(leg.fetlock, AX, L.ff * al);
          leg.knee.updateMatrixWorld(true);
        }
      }
      const err = _pB.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld).sub(target).applyQuaternion(_pQi);
      const Lg = Math.max(0.05, _pD.setFromMatrixPosition(leg.pivot.matrixWorld).distanceTo(target));
      // (de côté, 0,2 rad au plus, comme un sabot posé : à 0,28 rad, le postérieur levé de la chèvre partait loin sur le côté)
      const da = clamp(Math.asin(clamp(err.z / Lg, -0.5, 0.5)), -ANG_MAX - ga, ANG_MAX - ga);
      const ds = clamp(-Math.asin(clamp(err.x / Lg, -SIDE_MAX, SIDE_MAX)), -SIDE_MAX - gs, SIDE_MAX - gs);
      this.turn(leg.pivot, AX, da);
      this.turn(leg.pivot, AZ, ds);
      leg.pivot.updateMatrixWorld(true);
      ga += da;
      gs += ds;
    }
    this.lockAng[l] = ga;
    this.lockSide[l] = gs;
    if (p >= 1) {
      this.pv[l] = null;
      this.pvRest[l] = 0;
      // (posé seulement s'il touche : l'allure peut l'avoir levé entre-temps)
      this.plant[l] = this.soleLow(l) < 0.012 / _pS.y ? this.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld) : null;
      this.relTop[l] = 0;
    }
  }

  /** Angle de pli du genou et du canon (table du gabarit, liftTab) qui lève la sole du membre l de h (repère du modèle). */
  liftAng(l, h) {
    const tab = this.liftTab[l].tab;
    let i = 1;
    while (i < tab.length - 1 && tab[i] < h) i++;
    return 0.1 * (i - 1 + clamp((h - tab[i - 1]) / Math.max(1e-5, tab[i] - tab[i - 1]), 0, 1));
  }

  /** Hauteur de la sole la plus basse du membre l dans le repère du modèle (_m : inverse de la racine, voir ground). */
  soleLow(l) {
    const paw = this.model.legs[l].paw;
    let lo = Infinity;
    for (const p of this.solePts[l]) lo = Math.min(lo, _v.copy(p).applyMatrix4(paw.matrixWorld).applyMatrix4(_m).y);
    return lo;
  }

  /** Décalage du gabarit ajouté à la racine après le mixeur (corps monté de S.rise : sabots au sol). */
  applyShift() {
    this.rootBone.position.y += this.S.rise;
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

  /** Tourne un os de ang autour d'un axe du mouton (axe vu par son parent au repos ; il suit le parent animé). */
  turn(b, axis, ang) {
    if (!b || !ang) return;
    _u.copy(axis).applyQuaternion(this.pinv.get(b));
    b.quaternion.premultiply(_q.setFromAxisAngle(_u, ang));
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model.root);
  }

  /** Pose d'un clip tenu à une fraction t de sa durée, sans temps qui passe (mesures, poses figées). */
  clipPose(clip, t = 0) {
    for (const nm of this.names) {
      this.w[nm] = nm === clip ? 1 : 0;
      this.actions[nm].setEffectiveWeight(this.w[nm]);
      this.actions[nm].time = nm === clip ? t * this.actions[nm].getClip().duration : 0;
    }
    this.restorePose();
    this.mixer.update(0);
    this.savePose();
    this.applyShift();
  }

  /**
   * Vitesse naturelle de chaque allure pour ce gabarit, mesurée sur son squelette : vitesse à laquelle les onglons en
   * appui reculent sous le corps quand le clip est joué à sa vitesse (moyenne des antérieurs et des postérieurs).
   */
  measureNatural() {
    const S = this.S;
    if (!S.natural || !S.phase) {
      const md = this.model;
      const nat = {};
      const N = 36;
      // (table des phases : onglons de chaque membre dans le repère du modèle, à chaque instant de chaque allure, et à
      // l'arrêt — l'allure qui entre se cale sur les sabots posés, matchPhase)
      const phase = {};
      const toLocal = (p) => p.clone().applyMatrix4(_m.copy(md.root.matrixWorld).invert());
      for (const g of MOVING) {
        const a = this.actions[g];
        if (!a) continue;
        const T = a.getClip().duration;
        const tracks = md.legs.map(() => []);
        phase[g] = [];
        for (let k = 0; k <= N; k++) {
          this.clipPose(g, k / N);
          md.root.updateMatrixWorld(true);
          md.legs.forEach((l, j) => tracks[j].push(this.toePts[j].clone().applyMatrix4(l.paw.matrixWorld)));
          if (k < N) phase[g].push(md.legs.map((l, j) => toLocal(tracks[j][k])));
        }
        const s = md.size;
        const speed = tracks.map((tr) => {
          const ymin = Math.min(...tr.map((p) => p.y));
          let d = 0;
          let n = 0;
          for (let k = 1; k <= N; k++) {
            if (tr[k].y < ymin + 0.004 * s && tr[k - 1].y < ymin + 0.004 * s) {
              d += tr[k - 1].z - tr[k].z;
              n++;
            }
          }
          return n ? d / s / ((n * T) / N) : null;
        });
        const ok = (x) => x !== null && x > 0.05;
        const fr = [speed[0], speed[1]].filter(ok);
        const hi = [speed[2], speed[3]].filter(ok);
        if (!fr.length || !hi.length) continue;
        const avg = (xs) => xs.reduce((q, x) => q + x, 0) / xs.length;
        nat[g] = (avg(fr) + avg(hi)) / 2;
      }
      S.natural = nat;
      this.clipPose('idle', 0);
      md.root.updateMatrixWorld(true);
      phase.idle = md.legs.map((l, j) => toLocal(this.toePts[j].clone().applyMatrix4(l.paw.matrixWorld)));
      // (part d'appui de chaque allure et longueur d'un appui — ce que le corps avance pendant qu'un sabot est posé —,
      // repère du modèle : turnLead, turnRate)
      phase.duty = {};
      phase.stance = {};
      for (const g of Object.keys(phase)) {
        if (!MOVING.includes(g)) continue;
        let du = 0;
        let len = 0;
        for (let j = 0; j < md.legs.length; j++) {
          const ys = phase[g].map((f) => f[j].y);
          const ymin = Math.min(...ys);
          const on = phase[g].filter((f) => f[j].y < ymin + 0.012).map((f) => f[j].z);
          du += on.length / phase[g].length;
          len += on.length ? Math.max(...on) - Math.min(...on) : 0;
        }
        phase.duty[g] = du / md.legs.length;
        phase.stance[g] = len / md.legs.length;
      }
      // (debout : distance des onglons à la racine et longueur des membres, repère du modèle — turnRate)
      phase.rFar = Math.max(...phase.idle.map((q) => Math.hypot(q.x, q.z)));
      // (milieu des quatre sabots, en long : point autour duquel il tourne sur place — pivotZAt)
      phase.pivotZ = phase.idle.reduce((a, q) => a + q.z, 0) / phase.idle.length;
      phase.leg = Math.max(...[0, 2].map((j) => toLocal(_w.setFromMatrixPosition(md.legs[j].pivot.matrixWorld)).distanceTo(phase.idle[j])));
      S.phase = phase;
      this.staticPose('stand');
    }
    for (const g of MOVING) if (S.natural[g] > 0.1) this.natural[g] = S.natural[g];
    this.rFar = S.phase.rFar;
    this.legRest = S.phase.leg;
  }

  /**
   * Une allure qui entre (au départ, après le piétinement ou l'arrêt) : sa phase est celle où ses onglons en appui sont
   * au plus près des sabots posés (ou, sans sabot posé, de la pose debout) — prise au hasard, le clip trouvait un
   * antérieur posé loin derrière en début d'appui : tenu à 0,4-0,5 rad de correction, il glissait de 8 à 19 cm.
   */
  matchPhase(name, a) {
    const tab = this.S.phase?.[name];
    const idle = this.S.phase?.idle;
    if (!tab || !idle) return;
    const md = this.model;
    md.root.updateWorldMatrix(true, false);
    _m.copy(md.root.matrixWorld).invert();
    const held = md.legs.map((l, j) => (this.plant[j] ? _pC.copy(this.plant[j]).applyMatrix4(_m).clone() : null));
    if (!held.some(Boolean)) return;
    let best = -1;
    let bestC = Infinity;
    for (let k = 0; k < tab.length; k++) {
      let c = 0;
      for (let j = 0; j < md.legs.length; j++) {
        const q = tab[k][j];
        if (!held[j]) continue;
        c += (q.x - held[j].x) ** 2 + (q.z - held[j].z) ** 2;
        // (un sabot posé là où le clip lève ce membre : il serait lâché aussitôt)
        if (q.y > idle[j].y + 0.02) c += 0.01;
      }
      if (c < bestC) {
        bestC = c;
        best = k;
      }
    }
    if (best < 0) return;
    a.time = (best / tab.length) * a.getClip().duration;
    // (premier pas : un sabot posé loin de là où l'allure le met — plus de 0,12 longueur de membre — se replace aussitôt
    // d'un petit pas, au plus un par paire ; tenu, l'antérieur du mouton qui part montait à 0,38 rad, sabot soulevé)
    const far = [];
    for (let j = 0; j < md.legs.length; j++) {
      if (!held[j]) continue;
      const d = Math.hypot(tab[best][j].x - held[j].x, tab[best][j].z - held[j].z);
      if (d > 0.12 * (this.legRest ?? 0.55)) far.push([d, j]);
    }
    far.sort((x, y) => y[0] - x[0]);
    for (const [, j] of far) this.replant(j);
  }

  /** Allure qui entre (poids qui dépasse 0,02) : calée sur celle qui sort, ou sur les sabots posés (matchPhase). */
  enterGait(name, a) {
    const from = this.lead && this.lead !== name ? this.actions[this.lead] : null;
    if (from && (this.w[this.lead] ?? 0) > 0.02) a.time = (from.time / from.getClip().duration) * a.getClip().duration;
    else this.matchPhase(name, a);
  }

  /**
   * Points de la peau qui touchent le sol à l'arrêt : le ventre et le poitrail couché ou endormi, le museau qui broute
   * ou dort le menton posé. Pour chaque pose, les sommets les plus bas du corps et de la tête ; calculés une fois par
   * gabarit (géométrie partagée). Chaque point suit ses os avec leurs poids, toison comprise (cible de forme).
   */
  contactPoints() {
    const S = this.S;
    const base = this.base;
    const md = this.model;
    const P = base.prim;
    const n = P.count;
    const names = base.names;
    if (!S.contact) {
      const cls = new Int8Array(n); // 0 corps, 1 tête (oreilles comprises : elles pendent en broutant), -1 ignoré (membres)
      for (let i = 0; i < n; i++) cls[i] = this.contactClass(names[P.domBone[i]], P.mask[i * 4 + 1] > 0.5);
      const pick = [new Set(), new Set()];
      const inv = md.skeleton.boneInverses;
      const bm = new THREE.Matrix4();
      const ys = new Float32Array(n);
      for (const [clip, t, sunk] of this.contactPoses()) {
        if (!this.actions[clip]) continue;
        this.contactPose(clip, t, sunk);
        md.root.updateMatrixWorld(true);
        const mats = md.bones.map((b, k) => bm.multiplyMatrices(b.matrixWorld, inv[k]).elements.slice());
        for (let i = 0; i < n; i++) {
          if (cls[i] < 0) continue;
          let y = 0;
          const x0 = S.pos[i * 3];
          const y0 = S.pos[i * 3 + 1];
          const z0 = S.pos[i * 3 + 2];
          for (let c = 0; c < 4; c++) {
            const w = P.sw[i * 4 + c];
            if (!(w > 0)) continue;
            const e = mats[P.si[i * 4 + c]];
            y += w * (e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13]);
          }
          ys[i] = y;
        }
        for (let k = 0; k < 2; k++) {
          const best = [];
          for (let i = 0; i < n; i++) {
            if (cls[i] !== k) continue;
            if (best.length < 16) best.push(i);
            else {
              let wi = 0;
              for (let j = 1; j < 16; j++) if (ys[best[j]] > ys[best[wi]]) wi = j;
              if (ys[i] < ys[best[wi]]) best[wi] = i;
            }
          }
          for (const i of best) pick[k].add(i);
        }
      }
      S.contact = pick.map((s) => Uint32Array.from(s));
    }
    // (repères pris sur le squelette du gabarit au repos)
    const hold = this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
    for (const b of this.bones) {
      b.position.copy(b.userData.restP);
      b.quaternion.copy(b.userData.restQ);
    }
    md.root.updateMatrixWorld(true);
    // (position de liaison par l'inverse de liaison de chaque os, comme la peau : la tête agrandie compte)
    const bind = (i, s) => V(S.pos[i * 3] + P.dPos[i * 3] * s, S.pos[i * 3 + 1] + P.dPos[i * 3 + 1] * s, S.pos[i * 3 + 2] + P.dPos[i * 3 + 2] * s);
    const invs = md.skeleton.boneInverses;
    const B = md.build;
    const lin3 = new THREE.Matrix3();
    const infl = (i) => {
      const out = [];
      let tot = 0;
      for (let c = 0; c < 4; c++) if (P.sw[i * 4 + c] > 0.02) tot += P.sw[i * 4 + c];
      for (let c = 0; c < 4; c++) {
        const w = P.sw[i * 4 + c];
        if (!(w > 0.02)) continue;
        const k = P.si[i * 4 + c];
        // (volume de la toison : un déplacement, tourné par la partie linéaire de l'inverse de liaison)
        const off = puffAt(P, S.pos, i, B, V()).applyMatrix3(lin3.setFromMatrix4(invs[k]));
        out.push([this.bones[k], bind(i, 0).applyMatrix4(invs[k]), bind(i, 1).applyMatrix4(invs[k]), w / (tot || 1), off]);
      }
      return out;
    };
    this.bodyPts = [...S.contact[0]].map(infl);
    this.headPts = [...S.contact[1]].map(infl);
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(hold[i][0]);
      this.bones[i].quaternion.copy(hold[i][1]);
    }
    md.root.updateMatrixWorld(true);
  }

  /** Poses (clip, instant 0-1) où sont cherchés les points de la peau les plus bas (contactPoints). */
  contactPoses() {
    return [['lie', 0], ['sleep', 0], ['ruminate', 0.5], ['lie_down', 0.95], ['get_up', 0.05], ['graze', 0.1], ['graze', 0.6], ['eat', 0.3]];
  }

  /** Pose où chercher ces points (la vache : aussi affaissée sur son ventre, cowReal.js). */
  contactPose(clip, t) {
    this.clipPose(clip, t);
  }

  /**
   * Classe d'un sommet pour les points de contact au sol (contactPoints) : 1 tête (oreilles comprises : elles pendent en
   * broutant), 0 corps, −1 ignoré (membres ; la vache couchée repose aussi sur ses épaules, ses cuisses et ses
   * avant-bras repliés, cowReal.js).
   */
  contactClass(nm, head) {
    return head || nm === 'head' || nm === 'jaw' || /^ear/.test(nm) ? 1 : TRUNK.has(nm) || /^neck|^tail/.test(nm) ? 0 : -1;
  }

  /** Pose figée (vignettes, van, caisse) : debout (tête levée, de face), couché ou endormi, sans temps qui passe. */
  staticPose(kind = 'stand') {
    const clip = { stand: 'idle', lie: 'lie', sleep: 'sleep' }[kind] ?? 'idle';
    this.posture = kind === 'stand' ? 'stand' : kind;
    this.trans = null;
    this.bleatOn = false;
    this.clipPose(clip, 0);
    // (laine, poil long, mamelle de la pose figée, tout de suite : couché dans la caisse ou le van, les mèches longues
    // de l'islandais, du col noir, de la poitevine, de la Highland pendaient droit sous le ventre, à travers le plancher)
    this.applyFleece?.(1e9);
    const st = { moving: false, v: 0, sleeping: kind === 'sleep', posture: this.posture };
    this.look.set(0, 0);
    this.overlay(0, st, true);
    this.ground(st, 0);
    this.model.root.updateMatrixWorld(true);
  }

  /** Toison : poids de la cible de forme « shorn » et teinte de la laine tondue, fondus vers l'état voulu. */
  applyFleece(dt) {
    const md = this.model;
    const B = md.build;
    // (toison pas encore donnée — pose figée appelée pendant la construction : pleine)
    const fleece = Number.isFinite(md.fleece) ? md.fleece : 1;
    let target = shornWeight(B, fleece, this.fluffExtra + this.cutExtra);
    // (tonte du salon : toison égale et courte)
    if (this.cutK) target = Math.max(target, this.cutK);
    this.shorn += (target - this.shorn) * Math.min(1, dt * 1.6);
    if (Math.abs(target - this.shorn) < 1e-4) this.shorn = target;
    md.mesh.morphTargetInfluences[0] = this.shorn;
    md.uniforms.sState.value.x = clamp(this.shorn, 0, 1);
    // (volume de la toison : suit la toison du jeu, gonflé pour le concours, rasé par la tonte du salon)
    const puffT = (B.puff ?? 0) * (this.cutK ? 0.25 : clamp(fleece, 0, 1)) + (this.fluffExtra + this.cutExtra) * 0.12;
    this.puffNow = (this.puffNow ?? puffT) + (puffT - (this.puffNow ?? puffT)) * Math.min(1, dt * 1.6);
    md.uniforms.sPuff.value.x = this.puffNow;
    md.uniforms.sPuff.value.y = (B.folds ?? 0) * (0.4 + 0.6 * clamp(fleece, 0, 1));
    md.woolBare.value = 1 - (1 - this.shorn) / (1 + (B.fleece ?? 0));
    // (mèches de la laine longue : longueur de la toison du moment, repliées couché, racine poussée avec la toison)
    if (md.lockUniforms) md.lockUniforms.hState.value.set(clamp(1 - this.shorn, 0, 1.4) / Math.max(0.2, 1 + (B.fleece ?? 0)), 0, this.puffNow * 0.85, this.shorn);
    // (couché : la laine longue s'étale au sol au lieu de pendre sous le ventre)
    const lie = (this.w.lie ?? 0) + (this.w.sleep ?? 0) + (this.w.ruminate ?? 0) + 0.6 * ((this.w.lie_down ?? 0) + (this.w.get_up ?? 0));
    md.uniforms.sState.value.w = clamp(lie, 0, 1);
    if (md.lockUniforms) md.lockUniforms.hState.value.y = clamp(lie, 0, 1);
    setLockFloor(md.lockUniforms, md);
  }

  /** Avancer en broutant (st.grazeWalk) : l'encolure du clip qui broute sur les membres du pas (grazeWalk.js). */
  lowerNeck(dt, st) {
    const on = !!st.grazeWalk && !!st.moving;
    if (!on && !this.grazeNeck) return;
    this.grazeNeck ??= new GrazeNeck(this.mixer, this.actions.graze.getClip(), /^(neck|head|jaw)/);
    this.grazeNeck.update(dt, on, this.w.graze);
  }

  /**
   * Une image. st : { v (m/s, mouton de taille 1), moving, size, posture ('stand' | 'lie' | 'sleep'), action ('graze' |
   * 'eat' | 'nurse' | 'play' | null), play (gambade en courant : agneau), bleat (il bêle), ruminate, sad, herd, look
   * (cible du regard dans le repère du mouton ou null), noLock (sabots libres : tour du spectacle) }.
   */
  update(dt, st) {
    const md = this.model;
    this.restorePose();
    this.t += dt;
    this.hold += dt;
    this.trackMotion(dt, st);
    const size = clamp(st.size ?? 1, 0.15, 1.6);
    // (allure au même nombre de Froude que le modèle : vitesse rapportée à la racine de la taille et des membres)
    const u = st.moving ? (st.v * Math.sqrt(size)) / Math.sqrt(this.speedScale) : 0;
    const g = pickSheepGait(this.gait, u);
    this.gait = g;
    const trick = this.trick && this.trick.age < 0.25 ? this.trick : null;
    if (this.trick) this.trick.age += dt;
    // Posture voulue (debout dès qu'il bouge) ; transitions de ruminant jouées une fois.
    const want = st.moving || trick ? 'stand' : st.posture ?? 'stand';
    if (this.trans) {
      const a = this.actions[this.trans.name];
      if (!a || a.time >= a.getClip().duration - 0.05) {
        this.posture = this.trans.to;
        this.trans = null;
        this.hold = 0;
      }
    }
    if (!this.trans && want !== this.posture) {
      let tr = null;
      if (lying(want) && lying(this.posture)) this.posture = want; // (couché ↔ endormi : en fondu)
      else if (want === 'stand') tr = 'get_up';
      else tr = 'lie_down';
      if (tr) {
        const a = this.actions[tr];
        if (a) {
          a.reset();
          a.play();
          this.trans = { name: tr, to: want };
        } else this.posture = want;
      }
    }
    // Bêler : tête levée, bouche ouverte (clip joué une fois) — en marchant, la tête et la mâchoire seulement.
    const bl = this.actions.bleat;
    if (st.bleat && bl && !this.bleatOn && this.posture === 'stand' && !this.trans && !st.moving) {
      bl.reset();
      bl.play();
      this.bleatOn = true;
    }
    if (this.bleatOn && (!bl || bl.time >= bl.getClip().duration - 0.05 || st.moving || this.posture !== 'stand')) this.bleatOn = false;
    if (st.bleat && st.moving) this.bleatWalk = 1.6;
    // Poids voulus.
    const target = this.target;
    for (let j = 0; j < this.names.length; j++) target[this.names[j]] = 0;
    let fadeK = 4;
    let moveClip = null;
    if (trick && this.actions[trick.clip]) {
      target[trick.clip] = 1;
      fadeK = 14;
    } else if (this.trans) {
      target[this.trans.name] = 1;
      fadeK = 10;
    } else if (st.moving) {
      // (en se déplaçant, toujours l'allure : la gambade de l'agneau, jouée sur place pendant que le corps avançait,
      // faisait glisser ses sabots comme sur la glace ; il gambade à l'arrêt, action 'play')
      moveClip = g === 'idle' ? 'walk' : g;
      fadeK = this.moveTarget(target, moveClip);
    } else if (this.posture === 'lie') {
      target[st.ruminate && this.actions.ruminate ? 'ruminate' : 'lie'] = 1;
      fadeK = 1.5;
    } else if (this.posture === 'sleep') {
      target.sleep = 1;
      fadeK = 1.5;
    } else if (this.bleatOn) {
      target.bleat = 1;
      fadeK = 8;
    } else if ((st.action === 'graze' || st.action === 'eat') && this.actions[st.action]) {
      target[st.action] = 1;
      fadeK = 2.5;
    } else if (st.action === 'play' && this.actions.lamb_play) {
      target.lamb_play = 1;
      fadeK = 3.5; // (la tête qui broutait se relève en douceur pour jouer : à 6, elle sautait de 10 cm en une image)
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
      // (une allure qui entre se cale sur celle qui sort, ou sur les sabots posés)
      if (was < 0.02 && w >= 0.02 && MOVING.includes(name)) this.enterGait(name, a);
      a.setEffectiveWeight(w);
      if (MOVING.includes(name)) {
        const nat = this.natural[name];
        // (petits moutons, agneaux : la cadence monte comme 1 / racine de la taille, sans s'emballer ; arrêté, l'allure
        // qui s'efface est figée — jouée à sa vitesse naturelle, elle faisait glisser les sabots de 10 à 19 cm sur place)
        a.timeScale = st.moving ? Math.min(2.2 / Math.sqrt(Math.min(1, size)), Math.max(0.3, st.v / nat)) : 0;
        if (w > leadW) {
          lead = name;
          leadW = w;
        }
      } else if (trick && name === trick.clip) {
        a.timeScale = 0;
        a.time = trick.time * a.getClip().duration;
      } else if (this.trans?.name === name) {
        // (relevé pour repartir : vite)
        a.timeScale = st.moving ? 2.4 : st.quick ? 1.6 : 1;
      } else a.timeScale = name === 'lamb_play' ? 1.15 : 1;
    }
    if (lead && leadW > 0.3) this.lead = lead;
    // (vitesse de lecture de l'allure en tête : footLock efface ses corrections d'autant plus vite — l'agneau fait
    // presque deux fois plus de pas que le mouton à la même vitesse, la correction restait au poser suivant)
    this.leadRate = st.moving && this.lead ? Math.abs(this.actions[this.lead]?.timeScale ?? 1) : 1;
    this.lowerNeck(dt, st);
    this.mixer.update(dt);
    this.savePose();
    this.applyShift();
    this.overlay(dt, st, false);
    this.nurseReach(dt, st, false);
    this.applyFleece(dt);
    // (l'agneau qui gambade sur place : le corps libre de sauter, les sabots qui retombent tenus où ils se posent —
    // holdLegs ; sans eux, chaque appui glissait de 3 cm)
    this.airLock = (this.w.lamb_play ?? 0) > 0.3 && !st.moving;
    this.ground(st, dt, moveClip);
  }

  /**
   * Agneau qui tète : l'encolure monte ou descend jusqu'à ce que la bouche arrive à la hauteur de la mamelle de sa mère
   * (st.nurseY, hauteur dans le monde, donnée par l'entité), le museau relevé ; la bouche (monde) est rendue dans
   * this.mouthW pour que l'entité ajuste sa place (voir la chèvre, goatReal.js). Corrigé d'une image à l'autre.
   */
  nurseReach(dt, st, still) {
    const md = this.model;
    const on = st.action === 'nurse' && st.nurseY != null && this.posture === 'stand' && !this.trans && !st.moving;
    this.nurseK = (this.nurseK ?? 0) + ((on ? 1 : 0) - (this.nurseK ?? 0)) * (still ? 1 : Math.min(1, dt * 3));
    if (this.nurseK < 0.01 || !md.neck || !md.head || !md.mouth) {
      this.nurseK = on ? this.nurseK : 0;
      this.nurseBend = 0;
      this.mouthW = null;
      return;
    }
    this.nurseBend ??= -0.3;
    this.turn(md.neck, AX, this.nurseBend * this.nurseK);
    this.turn(md.head, AX, -0.35 * this.nurseK);
    md.head.updateWorldMatrix(true, false);
    const m = (this.mouthW ??= V()).copy(md.mouth);
    md.head.localToWorld(m);
    if (on) this.nurseBend = clamp(this.nurseBend + clamp((m.y - st.nurseY) * 3, -0.12, 0.12) * Math.min(1, dt * 8), -0.9, 0.9);
  }

  /** Procédural par-dessus les clips : regard, tétée, bêlement en marchant, oreilles, queue. */
  overlay(dt, st, still) {
    const md = this.model;
    const B = md.build;
    const t = this.t;
    const moving = !!st.moving;
    const stand = this.posture === 'stand' && !this.trans;
    // Regard : vers ce qui l'intéresse (le joueur proche), sinon il regarde autour de lui ; pas en broutant.
    let yaw = (Math.sin(t * 0.31) * 0.5 + Math.sin(t * 0.11 + 1.7) * 0.5) * 0.3 * (moving ? 0.15 : 1);
    let pitch = 0;
    if (st.look && !moving) {
      yaw = clamp(Math.atan2(st.look.x, Math.max(0.05, st.look.z)), -0.9, 0.9);
      pitch = clamp(-Math.atan2(st.look.y, Math.hypot(st.look.x, st.look.z)), -0.4, 0.3);
    }
    const free = stand && st.action !== 'graze' && st.action !== 'eat' && !this.bleatOn;
    if (!free && !lying(this.posture)) {
      yaw *= 0.2;
      pitch = 0;
    }
    if (this.posture === 'sleep') {
      yaw = 0;
      pitch = 0;
    }
    const lk = still ? 1 : Math.min(1, dt * 2.5);
    this.look.x += (yaw - this.look.x) * lk;
    this.look.y += (pitch - this.look.y) * lk;
    const neck = md.neck;
    const head = md.head;
    this.turn(neck, AY, this.look.x * 0.45);
    this.turn(head, AY, this.look.x * 0.35);
    this.turn(head, AX, this.look.y * 0.5);
    if (st.sad && stand && !moving) this.turn(neck, AX, 0.15);
    // Agneau qui tète : encolure tendue vers le haut sous le ventre de sa mère, queue qui frétille.
    this.nurse += ((st.action === 'nurse' && stand && !moving ? 1 : 0) - this.nurse) * (still ? 1 : Math.min(1, dt * 3));
    // (hauteur de la mamelle connue, st.nurseY : c'est nurseReach qui amène la bouche, après)
    if (this.nurse > 0.01 && st.nurseY == null) {
      this.turn(neck, AX, -0.45 * this.nurse);
      this.turn(head, AX, -0.35 * this.nurse);
    }
    // Bouche fermée au calme (l'arrêt du GLB mâchonne, la bouche entrouverte montrait les dents) ; elle s'ouvre pour
    // brouter, manger, ruminer et bêler.
    const chew = this.bleatOn || st.action === 'graze' || st.action === 'eat' || (this.posture === 'lie' && st.ruminate);
    this.jawShut = (this.jawShut ?? 1) + ((chew ? 0 : 1) - (this.jawShut ?? 1)) * (still ? 1 : Math.min(1, dt * 4));
    if (this.jawShut > 0.01) this.turn(this.jaw, AX, -0.07 * this.jawShut);
    // Bêler en marchant : tête levée, bouche ouverte un instant.
    if (this.bleatWalk > 0) {
      this.bleatWalk = Math.max(0, this.bleatWalk - dt);
      const b = Math.sin(Math.PI * Math.min(1, this.bleatWalk / 1.6));
      this.turn(neck, AX, -0.25 * b);
      this.turn(this.jaw, AX, 0.3 * b);
    }
    // Oreilles : port de la race (dressées du cheviot, tombantes du suffolk), un petit coup de temps en temps, basses
    // endormi ou triste.
    for (let i = 0; i < md.ears.length; i++) {
      const e = md.ears[i];
      const s = e.userData.side;
      const flick = Math.max(0, Math.sin(t * 1.7 + i * 2.6) - 0.93) * 12;
      const down = (st.sad ? 0.25 : 0) + (this.posture === 'sleep' ? 0.3 : 0);
      this.turn(e, AZ, s * (B.earUp - down + flick * 0.08));
      // (earFwd : oreilles portées vers l'avant — la chèvre, dont l'oreille du modèle se dresse à la verticale)
      this.turn(e, AX, (B.earFwd ?? 0) + Math.sin(t * 1.1 + i) * 0.04 - flick * 0.15);
    }
    // S'ébrouer, écouter, chasser une mouche sur son flanc, flairer l'herbe (idleGestures.js ; pas un petit : sa bouche le
    // mène à la mamelle, un geste de tête le poussait dans sa mère).
    if (!still && md.stage !== 'baby') (this.live ??= new IdleGestures()).apply(this, dt, free && !moving && !st.sad && !st.look);
    // Queue : frétille en broutant, en mangeant et en tétant.
    const tb = md.tail;
    if (tb) {
      const want = st.action === 'nurse' ? 1 : st.action === 'graze' || st.action === 'eat' ? 0.35 : 0;
      this.wag += (want - this.wag) * (still ? 1 : Math.min(1, dt * 3));
      if (this.wag > 0.01) this.turn(tb, AY, Math.sin(t * 16) * 0.35 * this.wag);
    }
  }

  /**
   * Sabots au sol. Aux allures, la sole la plus basse est posée sur le sol (relevée tout de suite, descendue en douceur
   * au trot et au galop, qui ont des temps de suspension) et les sabots en appui sont tenus sur place (footLock) ; à
   * l'arrêt (debout, couché, endormi), les soles et le ventre reposent sur le sol sans s'y enfoncer (toison épaisse ou
   * laine longue comprises) ; le museau qui broute ou dort reste au-dessus de l'herbe.
   * dt : 0 pour une pose fixe (vignettes, van) : sans transition.
   */
  ground(st, dt = 0, moveClip = null) {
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
    let hoofSlack = null;
    const air = !!(this.trick && this.trick.age < 0.25) || moveClip === 'lamb_play' || (this.w.lamb_play ?? 0) > 0.3 || (this.w.jump ?? 0) > 0.3;
    const sh = this.shorn;
    let target;
    let floor = -low;
    // (se relever ou se coucher en marchant — l'entité repart pendant que le clip se joue — : posé comme à l'arrêt, sur
    // les genoux et le poitrail ; posé sur les seules soles, le taureau à genoux passait de 4,7 à 5,3 cm sous le sol)
    if ((st.moving && !this.trans) || air) {
      target = !air && this.gait === 'walk' ? -low : Math.max(0, -low);
    } else {
      let lowB = Infinity;
      const lie = (this.w.lie ?? 0) + (this.w.sleep ?? 0) + (this.w.ruminate ?? 0) + (this.w.lie_down ?? 0) + (this.w.get_up ?? 0);
      if (lie > 0.05 || this.trans) {
        for (const pt of this.bodyPts) {
          const y = skinPoint(pt, sh, _m, this.puffNow ?? 0);
          if (y < lowB) lowB = y;
        }
        // (laine longue qui pend sous le ventre : déplacée par le shader, le corps est relevé d'autant ; le volume de la
        // toison est compté dans chaque point, skinPoint)
        lowB -= this.skirt * Math.max(0, 1 - clamp(sh, 0, 1)) * Math.min(1, lie);
      }
      // (couchée, les sabots repliés peuvent passer un peu sous le sol — lieSoleSlack, la vache : la sole d'un antérieur
      // replié, tournée vers l'arrière, la portait à plusieurs centimètres au-dessus de l'herbe)
      const slack = (this.lieSoleSlack ?? 0) * clamp(lie, 0, 1);
      target = Math.max(-low - slack, Number.isFinite(lowB) ? -(lowB + 0.006) : -Infinity);
      // (sabots entiers, pince comprise — hoofPts, la vache — : à genoux, la pince des antérieurs repliés passait 3,9 cm
      // sous l'herbe, plus bas que la sole ; elle reste dans la même marge que les soles)
      if (this.hoofPts && (lie > 0.05 || this.trans)) {
        hoofSlack = Math.max(slack, 0.008);
        const lowH = this.lowHoof(_m);
        if (Number.isFinite(lowH)) target = Math.max(target, -lowH - hoofSlack);
      }
      floor = target;
    }
    // (arrêté, sabots encore tenus : posé tout de suite comme au pas — un corps qui redescendait en douceur soulevait
    // les sabots tenus, lâchés aussitôt)
    const settling = !st.moving && !air && this.posture === 'stand' && !this.trans
      && ((this.w.walk ?? 0) + (this.w.trot ?? 0) + (this.w.run ?? 0) > 0.02 || this.plant.some(Boolean) || !!this.stepL);
    const rate = (st.moving && !air && this.gait === 'walk') || settling ? Infinity : st.moving && !air ? 10 : air ? 25 : this.trans ? 14 : 6;
    let off = dt > 0 ? this.gOff + (target - this.gOff) * Math.min(1, dt * rate) : target;
    off = Math.max(off, floor);
    this.gOff = off;
    if (Math.abs(off) > 0.0003) {
      md.body.position.y += off;
      md.root.updateMatrixWorld(true);
    }
    // Sabots en appui tenus (footLock) : aux allures, et à l'arrêt debout tant que l'allure s'efface (settle : les sabots
    // posés restent où ils sont, ceux qui étaient levés se posent, puis chaque membre resté de travers se replace d'un
    // petit pas, sabot levé). Ailleurs (couché, transition, saut, tour du spectacle) la correction s'efface en fondu :
    // coupée net, elle faisait sauter une patte de 12 cm en une image à chaque arrêt.
    // (airLock : en l'air par moments mais les sabots qui retombent sont tenus — le veau qui gambade sur place)
    const lockable = (!air || !!this.airLock) && dt > 0 && !st.noLock;
    const standing = this.posture === 'stand' && !this.trans;
    const moveW = (this.w.walk ?? 0) + (this.w.trot ?? 0) + (this.w.run ?? 0);
    const locked = this.lockAng.some((x) => x) || this.lockSide.some((x) => x) || !!this.stepL || this.pv.some(Boolean);
    // (certains membres seulement — la chèvre dressée garde ses postérieurs posés, voir RealGoatAnim.holdLegs)
    const only = lockable && !st.moving ? this.holdLegs() : null;
    if (only || (lockable && (st.moving || (standing && (moveW > 0.02 || locked || this.shufOn))))) {
      // (holdStep : les membres tenus se replacent d'un petit pas, sabot levé, quand le corps avance — la chèvre dressée
      // qui s'avance sur ses postérieurs jusqu'à la barrière)
      const holdStep = !!only && !!this.holdStep;
      if (st.moving || (only && !holdStep)) this.stepL = null;
      this.footLock(dt, (!only && !st.moving && moveW < 0.12) || holdStep, only);
      // (piétinement : demi-tour sur place, petit pas lent — chaque sabot se lève à son tour, trackMotion)
      if (this.shufOn && standing && !only) this.shuffleSteps(dt);
      // (frein de la rotation : un sabot posé près du bout de sa correction, qui attend son tour pour se lever — la
      // rotation de l'image suivante ralentit jusqu'au cinquième en piétinant, de moitié au plus en marchant, où le sabot
      // se replace plutôt (replant) : freiné davantage, le veau qui suit sa mère tournait autour d'elle ; vite serré,
      // lentement relâché)
      const bt = 1 - (this.shufOn ? 0.8 : 0.45) * smooth(0.85, 1.0, this.satMax);
      this.brake += (bt - this.brake) * Math.min(1, dt * (bt < this.brake ? 25 : 6));
      // (un membre tourné peut descendre un peu : le corps est relevé de ce qui passerait sous le sol)
      let low2 = Infinity;
      for (let l = 0; l < md.legs.length; l++) {
        if (only && !only.includes(l)) continue;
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
      this.releaseLock(dt);
      this.brake = 1;
      // (la correction des sabots tenus qui s'efface — la vache qui se couche en arrivant du pas — peut enfoncer un
      // onglon : le corps est relevé de ce qui dépasse la marge)
      if (hoofSlack !== null) {
        const lowH = this.lowHoof(_m);
        if (lowH < -hoofSlack - 0.0005) {
          md.body.position.y += -hoofSlack - lowH;
          this.gOff += -hoofSlack - lowH;
          md.root.updateMatrixWorld(true);
        }
      }
    }
    // Museau : jamais sous l'herbe (tête plus grosse d'une race ou d'un agneau qui broute, dort) — l'encolure le relève,
    // toujours vers l'avant (prefer : la solution qui ramenait la tête sous le poitrail était prise une image sur deux,
    // la tête du chevreau sautait de 22 cm) ; la correction est relâchée en douceur d'une image à l'autre.
    let need = 0;
    if (!st.moving && this.headPts.length && md.neck) {
      for (let pass = 0; pass < 2; pass++) {
        let lowY = Infinity;
        for (const pt of this.headPts) {
          const y = skinPoint(pt, sh, _m);
          if (y < lowY) {
            lowY = y;
            _u.copy(_w);
          }
        }
        const floorH = 0.012;
        if (!(lowY < floorH)) break;
        const a = raiseAngle(_v.setFromMatrixPosition(md.neck.matrixWorld).applyMatrix4(_m), _u, floorH + 0.004, 0.8 + need, -1);
        if (!a) break;
        this.turn(md.neck, AX, a);
        need += a;
        md.neck.updateMatrixWorld(true);
      }
    }
    const keep = dt > 0 ? Math.min(0, (this.noseLift ?? 0) + dt * 0.9) : 0;
    if (keep < need && md.neck) {
      this.turn(md.neck, AX, keep - need);
      md.neck.updateMatrixWorld(true);
    }
    this.noseLift = Math.min(need, keep);
  }

  /** Point le plus bas des onglons entiers (hoofPts : [{ b : os, p : point dans son repère }], repère inv), Infinity sans eux. */
  lowHoof(inv) {
    let lowH = Infinity;
    for (const { b, p } of this.hoofPts ?? []) {
      const y = _v.copy(p).applyMatrix4(b.matrixWorld).applyMatrix4(inv).y;
      if (y < lowH) lowH = y;
    }
    return lowH;
  }

  /**
   * Membres tenus à l'arrêt hors des allures : les quatre pendant la gambade sur place (airLock : agneau, chevreau,
   * veau) ; la chèvre dressée : ses postérieurs.
   */
  holdLegs() {
    return this.airLock && this.posture === 'stand' && !this.trans ? HOLD_ALL : null;
  }

  /** Sabots libres (couché, transition, saut) : la correction de footLock s'efface en fondu, sans à-coup. */
  releaseLock(dt, except = null) {
    const md = this.model;
    if (!except) this.stepL = null;
    const k = dt > 0 ? Math.exp(-dt * 7) : 0;
    for (let l = 0; l < md.legs.length; l++) {
      if (except?.includes(l)) continue;
      this.plant[l] = null;
      this.pv[l] = null;
      const a = this.lockAng[l] * k;
      const s = this.lockSide[l] * k;
      this.lockAng[l] = Math.abs(a) > 1e-3 ? a : 0;
      this.lockSide[l] = Math.abs(s) > 1e-3 ? s : 0;
      if (!this.lockAng[l] && !this.lockSide[l]) continue;
      this.turn(md.legs[l].pivot, AX, this.lockAng[l]);
      this.turn(md.legs[l].pivot, AZ, this.lockSide[l]);
      md.legs[l].pivot.updateMatrixWorld(true);
    }
  }

  /**
   * Sabots en appui tenus sur place (pas, trot, galop ; voir dogReal.js footLock) : quand un sabot se pose, la place de
   * ses onglons dans le monde est notée ; tant qu'il reste posé, le membre est tourné à l'épaule ou à la hanche pour
   * les y ramener (en long et sur le côté) ; la correction s'efface en fondu quand le sabot repart, de quelques
   * millimètres au plus par image.
   */
  footLock(dt = 1 / 60, settle = false, only = null) {
    const md = this.model;
    const inv = _m;
    md.root.matrixWorld.decompose(_rt, _rq, _rs);
    _rq.invert();
    const lowOf = (leg, l) => {
      let lo = Infinity;
      for (const p of this.solePts[l]) {
        const y = _v.copy(p).applyMatrix4(leg.paw.matrixWorld).applyMatrix4(inv).y;
        if (y < lo) lo = y;
      }
      return lo;
    };
    if (only) this.releaseLock(dt, only);
    for (let l = 0; l < 4; l++) this.pvRest[l] += dt;
    this.satMax = 0;
    let reBest = -1;
    let reErr = 0.012 * _rs.y;
    for (let l = 0; l < md.legs.length; l++) {
      const leg = md.legs[l];
      if (only && !only.includes(l)) continue;
      if (this.pv[l]) {
        this.pivotStep(l, dt);
        continue;
      }
      // (place du sabot sous le corps, sans correction : celle du clip — piétinement, shuffleSteps)
      this.nW[l].copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
      if (this.stepL?.l === l) {
        this.squareStep(l, dt);
        continue;
      }
      // (à l'arrêt, un membre presque droit glisse de son dernier centimètre vers sa place, sabot posé)
      if (settle && this.plant[l] && !this.stepL && Math.hypot(this.lockAng[l], this.lockSide[l]) < 0.03) {
        const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
        this.plant[l].lerp(toe, 1 - Math.exp(-dt * 2.5));
      }
      const lowClip = lowOf(leg, l);
      const planted = !!this.plant[l];
      // (seuils du sabot posé : 1,6 cm pour rester posé, 1,1 cm pour se poser ; lockDown d'un animal plus grand — la
      // vache roule plus longtemps sur sa pince avant de lever le sabot)
      // (lockWorld : seuils dans le monde — le veau, deux fois plus petit que le modèle, posait ses sabots à 5 mm du sol
      // et les levait à 1,2 cm : ceux qui frôlaient le sol sans se poser glissaient)
      const lw = this.lockWorld;
      const thr = planted ? Math.max(this.lockDown?.[0] ?? 0.016, lw ? lw[0] / _rs.y : 0) : Math.max(this.lockDown?.[1] ?? 0.011, lw ? lw[1] / _rs.y : 0);
      const down = lowClip < thr;
      let ang = this.lockAng[l];
      let sd = this.lockSide[l];

      if (!down || !planted) {
        if (planted) this.relTop[l] = 0;
        // (au pas en tournant : le sabot levé va se poser du côté où le corps l'entraînera — turnLead)
        const sT = this.turnLead(l);
        if (ang || sd || sT) {
          this.turn(leg.pivot, AX, ang);
          this.turn(leg.pivot, AZ, sd);
          leg.pivot.updateMatrixWorld(true);
          const lo = lowOf(leg, l);
          const prevTop = this.relTop[l];
          this.relTop[l] = Math.max(prevTop, lo);
          const cap0 = 1 - smooth(0.01, 0.03, prevTop);
          const cap1 = 1 - smooth(0.01, 0.03, this.relTop[l]);
          const ratio = cap0 > 1e-3 ? cap1 / cap0 : 0;
          const fade = Math.exp(-dt * 12 * smooth(0.01, 0.03, lo)) * ratio;
          const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
          const arm = Math.max(0.05 * _rs.y, _w.setFromMatrixPosition(leg.pivot.matrixWorld).sub(toe).applyQuaternion(_rq).y);
          // (leadRate : l'allure jouée plus vite que le clip — le veau fait deux fois plus de pas que la vache à la même
          // vitesse — : la correction s'efface d'autant plus vite, sinon elle restait au poser suivant et le sabot glissait)
          const dmax = ((0.004 + 0.016 * smooth(0.005, 0.03, lo)) * _rs.y * Math.max(1, this.leadRate ?? 1)) / arm;
          const a2 = ang + clamp(ang * fade - ang, -dmax, dmax);
          const s2 = sd + clamp((sd - sT) * fade + sT - sd, -dmax, dmax);
          this.turn(leg.pivot, AZ, s2 - sd);
          this.turn(leg.pivot, AX, a2 - ang);
          leg.pivot.updateMatrixWorld(true);
          ang = Math.abs(a2) > 1e-4 ? a2 : 0;
          sd = Math.abs(s2) > 1e-4 ? s2 : 0;
          // (sabot qui part : sa correction, qui ne s'efface qu'une fois le sabot levé, peut le tenir plus bas que le
          // clip — il raclait alors le sol en avançant, 13 cm pour l'antérieur de la vache au départ ; genou et canon
          // pliés d'autant, il se lève au moins comme dans le clip)
          // (l'onglon reste où il est en long et de côté : le pli le poussait, le veau au trot glissait de 2,7 cm)
          const lo2 = lowOf(leg, l);
          const L = this.liftTab?.[l];
          if (L && lo2 < lowClip - 0.003 && lo2 < 0.05 / _rs.y) {
            const al = this.liftAng(l, lowClip - lo2 + 0.004);
            const tb = _sT.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
            this.turn(leg.knee, AX, L.kk * al);
            this.turn(leg.fetlock, AX, L.ff * al);
            leg.knee.updateMatrixWorld(true);
            const e = _sL.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld).sub(tb).applyQuaternion(_rq);
            const Lg = Math.max(0.05, _sP.setFromMatrixPosition(leg.pivot.matrixWorld).distanceTo(tb));
            this.turn(leg.pivot, AX, Math.asin(clamp(e.z / Lg, -0.15, 0.15)));
            this.turn(leg.pivot, AZ, -Math.asin(clamp(e.x / Lg, -0.15, 0.15)));
            leg.pivot.updateMatrixWorld(true);
          }
        }
        this.lockAng[l] = ang;
        this.lockSide[l] = sd;
        this.plant[l] = down ? this.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld) : null;
        continue;
      }
      let th = 0;
      let ph = 0;
      for (let pass = 0; pass < 2; pass++) {
        const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
        const err = _v.copy(toe).sub(this.plant[l]).applyQuaternion(_rq);
        const ez = err.z;
        const ex = err.x;
        const top = _w.setFromMatrixPosition(leg.pivot.matrixWorld);
        const Lg = Math.max(0.05, top.distanceTo(toe));
        const off = !pass && Math.abs(ez) > 0.45 * Lg;
        const dth = clamp(Math.asin(clamp(ez / Lg, -0.5, 0.5)), -ANG_MAX - th, ANG_MAX - th);
        // (de côté : 0,2 rad au plus, en tournant comme en piétinant — au-delà, il se replace d'un pas : replant)
        const sm = SIDE_MAX;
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
      if (!this.plant[l]) continue;
      // (sabot posé au bout de sa correction : la rotation attend — brake — ; s'il reste loin de sa place notée, il
      // sera replacé d'un petit pas — replant — plutôt que traîné)
      this.satMax = Math.max(this.satMax, Math.abs(th) / ANG_MAX, Math.abs(ph) / SIDE_MAX);
      // (ou tenu en l'air : le membre tourné vers sa place notée l'a soulevé de plus de 2 cm — l'antérieur tenu de la
      // vache au départ, membre lancé, à 10 cm du sol)
      const lifted = Math.hypot(th, ph) > 0.15 && lowOf(leg, l) > thr + 0.025 / _rs.y;
      if (lifted || Math.abs(th) > ANG_MAX - 2e-3 || Math.abs(ph) > SIDE_MAX - 2e-3) {
        const e = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld).sub(this.plant[l]);
        const d = Math.max(Math.hypot(e.x, e.z), lifted ? 0.02 * _rs.y : 0);
        if (d > reErr) {
          reErr = d;
          reBest = l;
        }
      }
    }
    // Sabot posé qui ne peut plus suivre (au bout de sa correction, à plus de 1,2 cm de sa place notée) : en tournant ou
    // en piétinant, il se lève et se repose aussitôt d'un petit pas vif (pivotStep) là où l'allure le met — au plus deux
    // membres en l'air, jamais les deux d'une même paire ; arrêté, c'est le petit pas de replacement (squareStep). En
    // ligne droite, l'allure le lève bientôt d'elle-même : replacé, l'agneau au trot glissait de 1 à 2 cm à 8 appuis.
    if (reBest >= 0 && !settle && !only && (this.shufOn || Math.abs(this.om) > 0.25)) this.replant(reBest);
    // Arrêté, l'allure effacée : le membre le plus de travers (sabot tenu loin de sa place) se replace d'un petit pas,
    // un seul à la fois — le sabot se lève, revient sous le corps et se repose (jamais traîné au sol).
    if (settle && !this.stepL && !this.pv.some(Boolean)) {
      let best = -1;
      let bestD = 0.015 * _rs.y;
      for (let l = 0; l < md.legs.length; l++) {
        if (only && !only.includes(l)) continue;
        // (posé, ou tenu au bout de sa correction — vers 30°, la place notée est relâchée puis reprise d'une image à
        // l'autre : le sabot de la vache glissait de 6 cm en attendant son tour derrière un membre moins de travers)
        if (!this.plant[l] && !(Math.hypot(this.lockAng[l], this.lockSide[l]) > 0.3)) continue;
        const leg = md.legs[l];
        const toe = _u.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
        const Lg = _w.setFromMatrixPosition(leg.pivot.matrixWorld).distanceTo(toe);
        const d = Math.hypot(this.lockAng[l], this.lockSide[l]) * Lg;
        if (d > bestD) {
          bestD = d;
          best = l;
        }
      }
      // (durée du petit pas : 0,3 s pour un mouton ; la vache, deux fois plus grande, prend son temps : stepT, plus
      // longtemps pour un grand pas — stepRef : longueur au-delà de laquelle le pas dure plus, jusqu'à 1,8 fois)
      const T = (this.stepT ?? 0.3) * (this.stepRef ? clamp(bestD / this.stepRef, 1, 1.8) : 1);
      if (best >= 0) this.stepL = { l: best, t: 0, a0: this.lockAng[best], s0: this.lockSide[best], T };
    }
  }

  /** Replace d'un petit pas vif (pivotStep) le sabot posé l, s'il peut se lever maintenant (voir footLock). */
  replant(l) {
    const md = this.model;
    if (this.pv[l] || this.stepL || this.pv[l ^ 1] || this.pvRest[l] < this.pivotRest()) return;
    let busy = 0;
    for (let j = 0; j < md.legs.length; j++) if (this.pv[j]) busy++;
    if (busy >= 2) return;
    this.pv[l] = { t: 0, T: Math.min(0.22, this.pivotT()), toe0: this.plant[l].clone(), re: !this.shufOn };
    this.plant[l] = null;
  }

  /**
   * Petit pas pour se replacer à l'arrêt (voir footLock) : la correction du membre s'efface pendant que le sabot se lève
   * (carpe ou jarret fléchi) puis se repose à sa place.
   */
  squareStep(l, dt) {
    const md = this.model;
    const leg = md.legs[l];
    const S = this.stepL;
    S.t += dt;
    const p = clamp(S.t / S.T, 0, 1);
    const k = 1 - smooth(0.15, 0.85, p);
    const a = S.a0 * k;
    const s = S.s0 * k;
    // (place d'arrivée : l'onglon du clip, membre droit ; place de départ : notée au premier pas)
    leg.pivot.updateMatrixWorld(true);
    const toeEnd = _sE.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld);
    this.turn(leg.pivot, AX, a);
    this.turn(leg.pivot, AZ, s);
    leg.pivot.updateMatrixWorld(true);
    if (!S.toe0) S.toe0 = this.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld);
    // (sabot levé jusqu'à 4,5 cm — stepLift —, genou et canon pliés ensemble d'un angle qui suit sin(πp) : αmax lu une fois dans la
    // table du gabarit ; il ne traîne jamais au sol et le pli n'a pas d'à-coup)
    const L = this.liftTab?.[l];
    if (L) {
      if (S.amax === undefined) {
        const tab = L.tab;
        const want = this.stepLift ?? 0.045;
        let i = 1;
        while (i < tab.length - 1 && tab[i] < want) i++;
        S.amax = 0.1 * (i - 1 + clamp((want - tab[i - 1]) / Math.max(1e-5, tab[i] - tab[i - 1]), 0, 1));
      }
      const al = S.amax * Math.sin(Math.PI * p);
      this.turn(leg.knee, AX, L.kk * al);
      this.turn(leg.fetlock, AX, L.ff * al);
      leg.knee.updateMatrixWorld(true);
      // (le pli du genou et du canon pousse l'onglon de côté, au ras du sol : le membre est tourné à l'épaule ou à la
      // hanche pour que l'onglon suive un chemin régulier de sa place de départ à sa place d'arrivée, immobile tant
      // qu'il se lève et quand il se repose — sinon le sabot de la vache traînait de 2 à 4 cm en se levant, puis
      // sautait de 10 cm)
      const target = _sT.copy(S.toe0).lerp(toeEnd, smooth(0.2, 0.8, p));
      const err = _sL.copy(this.toePts[l]).applyMatrix4(leg.paw.matrixWorld).sub(target).applyQuaternion(_rq);
      const Lg = Math.max(0.05, _sP.setFromMatrixPosition(leg.pivot.matrixWorld).distanceTo(target));
      this.turn(leg.pivot, AX, Math.asin(clamp(err.z / Lg, -0.3, 0.3)));
      this.turn(leg.pivot, AZ, -Math.asin(clamp(err.x / Lg, -0.2, 0.2)));
      leg.pivot.updateMatrixWorld(true);
    }
    this.lockAng[l] = a;
    this.lockSide[l] = s;
    this.plant[l] = null;
    if (p >= 1) {
      this.lockAng[l] = 0;
      this.lockSide[l] = 0;
      this.stepL = null;
    }
  }

}

const _sE = V();
const _sT = V();
const _mp = V();
const _mq = new THREE.Quaternion();
const _ms = V(1, 1, 1);
const _mf = V();
const _pT = V();
const _pQ = new THREE.Quaternion();
const _pQi = new THREE.Quaternion();
const _pS = V(1, 1, 1);
const _pB = V();
const _pC = V();
const _pD = V();
const _pE = V();
const _pNeed = [0, 0, 0, 0];
const _sL = V();
const _sP = V();
const _rt = V();
const _rq = new THREE.Quaternion();
const _rs = V(1, 1, 1);

/** Angle (autour de x) dont tourner le point q autour de c pour qu'il monte à la hauteur y (voir dogReal.js). */
export function raiseAngle(c, q, y, max, prefer = 0) {
  const dy = q.y - c.y;
  const dz = q.z - c.z;
  const R = Math.hypot(dy, dz);
  if (R < 1e-4) return 0;
  const phi = Math.atan2(dz, dy);
  const t = clamp((y - c.y) / R, -1, 1);
  const a = Math.acos(t);
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const t1 = wrap(a - phi);
  const t2 = wrap(-a - phi);
  let th = Math.abs(t1) < Math.abs(t2) ? t1 : t2;
  if (prefer) {
    // (dans le sens voulu seulement, la plus petite, bornée : jamais l'autre sens, même quand max ne suffit pas)
    const same = [t1, t2].filter((x) => Math.sign(x) === Math.sign(prefer)).sort((x, z) => Math.abs(x) - Math.abs(z));
    th = same.length ? same[0] : 0;
  }
  return clamp(th, -max, max);
}

// ------------------------------------------------------------------ entité du jeu

const _wv = V();
const _iv = new THREE.Matrix4();

/**
 * Pose imposée par une activité (spectacle) : 'jump' (saut, t : avancement 0-1 du clip), 'come' (il court : sabots
 * libres, la scène déplace le modèle), 'down' (« couché ! » : il se couche par son clip et le reste tant qu'on le
 * redemande, src/sim/farmTricks.js), 'bow' (salut, s : 0-1 : il baisse la tête, comme à la mangeoire). Renvoie false
 * si ce n'est pas un mouton réaliste.
 */
export function realSheepPose(md, kind, s = 1, t = null) {
  if (!md?.realSheep) return false;
  const a = md.anim;
  if (kind === 'jump') a.trick = { clip: 'jump', time: t ?? 0.5, age: 0 };
  else if (kind === 'come') a.noLockFor = 0.3;
  else if (kind === 'down') a.downFor = 0.3;
  // (salut : tête baissée, comme la chèvre et la vache — avant, le salut basculait tout le modèle, ce qu'on ne fait
  // jamais à un modèle réaliste)
  else if (kind === 'bow') a.trick = s > 0.05 ? { clip: 'eat', time: 0.25, age: 0 } : null;
  return true;
}

const _nv = V();
const _nt = V();

/**
 * Place de l'agneau qui tète : à côté de sa mère, tourné vers sa croupe, la tête sous son ventre, devant la mamelle (le
 * museau ≈ 0,6 × sa taille devant son milieu) ; l'entité corrige ensuite d'après la bouche mesurée. Renvoie son cap.
 */
export function lambNurseSpot(e, mother, out) {
  const ms = (mother.scale ?? 1) * (mother.model?.size ?? 1);
  const ks = (e.scale ?? 1) * (e.model?.size ?? 1);
  const h = mother.heading ?? 0;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const side = e.nurseSide ?? 1;
  const back = -(mother.model?.dogFit?.hipZ ?? -0.3) - 0.07; // (mamelle : un peu devant les hanches)
  const ux = mother.position.x - fx * back * ms;
  const uz = mother.position.z - fz * back * ms;
  const lat = 0.2 * ms + 0.1 * ks;
  out.set(ux + fx * 0.6 * ks + fz * side * lat, 0, uz + fz * 0.6 * ks - fx * side * lat);
  return h + Math.PI + side * 0.45;
}

/**
 * Côté de la mère où tète le petit (1 ou −1, gardé dans e.nurseSide) : d'après son identifiant, mais des jumeaux qui
 * tètent la même mère prennent chacun un trayon (ils visaient souvent le même côté, se poussaient et restaient à 20–35 cm
 * de la mamelle). La mère retient qui tète de chaque côté (mother.nurseBy).
 */
export function nurseSideOf(e, mother) {
  const claims = (mother.nurseBy ??= {});
  let side = e.nurseSide ?? ((e.data?.id?.charCodeAt?.(2) ?? 1) % 2 ? 1 : -1);
  const other = claims[side];
  if (other && other !== e && other.nursing === mother) side = -side;
  claims[side] = e;
  e.nurseSide = side;
  return side;
}

/** Mamelle de la mère (monde) où vient la bouche de l'agneau : l'ancre « teat » du mouton réaliste, de son côté. */
export function lambTeatPoint(e, mother, out) {
  const md = mother.model;
  if (!md?.teat) return null;
  md.teat.getWorldPosition(out);
  const ms = (mother.scale ?? 1) * (md.size ?? 1);
  const h = mother.heading ?? 0;
  const side = e.nurseSide ?? 1;
  out.x += Math.cos(h) * side * 0.03 * ms;
  out.z -= Math.sin(h) * side * 0.03 * ms;
  return out;
}

/**
 * Animation d'une entité (AnimalEntity) au mouton réaliste : ce qu'il fait (allure selon sa vitesse, brouter, manger à
 * la mangeoire, couché et ruminer, dormir, bêler, gambader et téter pour l'agneau, mené par le chien de troupeau) ;
 * renseigne e.gait. La toison suit l'animal (sheepFleece) à chaque image.
 */
export function animateRealSheep(e, dt, sad) {
  const md = e.model;
  const anim = md.anim;
  const d = e.data;
  const scale = (e.scale ?? 1) * (md.size ?? 1);
  // Version réduite au loin.
  if (horseView.on && md.setLod && !md.lodHold) {
    const far = gfx.quality === 'high' ? SHEEP_LOD_DIST.high : SHEEP_LOD_DIST.low;
    const dist = _wv.setFromMatrixPosition(e.root.matrixWorld).distanceTo(horseView.eye) / lodScale(scale);
    md.setLod(dist > far * (md.lodLevel ? 0.9 : 1) ? 1 : 0, dist < FUR_SHELL_DIST);
    md.bounds.lockShare = lockShare(dist, gfx.quality);
  }
  // Toison de l'animal (pleine, tondue, qui repousse) : lue à chaque image, fondue en douceur.
  md.fleece = sheepFleece(d);
  // Hors du champ et livré à lui-même : animé une image sur OFFSCREEN_STEP avec le temps cumulé.
  if (anim.frame !== horseView.frame) {
    anim.frame = horseView.frame;
    anim.seenNow = false;
  }
  if (anim.seen) {
    anim.seenNow = true;
    anim.seen = false;
  }
  // (au loin, en version réduite : une image sur FAR_STEP — à cette distance, sur un téléphone, ça ne se voit pas)
  const step = !anim.seenNow ? OFFSCREEN_STEP : md.lodLevel ? FAR_STEP : 1;
  if (step > 1 && !e.scripted && !e.herdCtrl && !e.posing && !d.following && horseView.on) {
    anim.skipDt += dt;
    if (++anim.skipN < step) return;
    dt = anim.skipDt;
  } else {
    dt += anim.skipDt;
  }
  anim.skipDt = 0;
  anim.skipN = 0;
  const st = (e.sheepSt ??= {});
  st.v = e.speed / Math.max(0.15, scale);
  st.moving = e.speed > 0.06 && e.perch?.phase !== 'on';
  st.size = scale;
  st.sad = sad;
  st.quick = !!e.posing;
  st.herd = !!e.herdCtrl;
  e.restSeed ??= restSeedOf(d.id);
  const t = e.time ?? 0;
  const lamb = md.lamb;
  const idle = e.state === 'idle' && !e.herdCtrl && !e.scripted && !d.following && !st.moving;
  // Couché : endormi, ou au repos (il rumine). Hystérésis : un mouton qui vient de dormir reste couché, éveillé, quand
  // on s'approche (le jeu le réveille à moins de 2,5 m) ; il ne se relève que pour partir.
  if (e.sleeping) anim.sleptAt = t;
  const justWoke = anim.sleptAt !== undefined && t - anim.sleptAt < 12;
  // (une brebis dont l'agneau tète reste debout : nursedFor, compté par l'agneau)
  if (e.nursedFor > 0) e.nursedFor -= dt;
  const restLie = idle && !(e.nursedFor > 0) && Math.sin(t * 0.045 + e.restSeed) > 0.62;
  const rising = risingToGo(anim, dt);
  let posture = 'stand';
  if (e.sleeping) posture = 'sleep';
  else if (!st.moving && !e.scripted && !e.herdCtrl && !rising && (justWoke || restLie || (lying(anim.posture) && anim.hold < 6))) posture = 'lie';
  // (« couché ! » au spectacle : realSheepPose 'down', redemandé à chaque image du tour)
  if (anim.downFor > 0) {
    anim.downFor -= dt;
    if (!st.moving && !e.sleeping) posture = 'lie';
  }
  st.posture = posture;
  st.ruminate = posture === 'lie' && Math.sin(t * 0.13 + e.restSeed * 0.7) > -0.2;
  // Gestes : manger à la mangeoire, brouter au repos (au pré et dans l'enclos), téter (agneau près de sa mère), gambader.
  let action = null;
  const mother = lamb && e.state === 'mother' ? e.partner : null;
  const mAnim = mother?.model?.anim;
  e.nursing = null;
  st.nurseY = null;
  let nurseV = 0;
  if (e.state === 'eat') action = 'eat';
  else if (mother && !st.moving && !mother.sleeping && (mother.speed ?? 0) < 0.1 && (!mAnim || (mAnim.posture === 'stand' && !mAnim.trans))
    && Math.hypot(mother.position.x - e.root.position.x, mother.position.z - e.root.position.z) < 1.6 * Math.max(0.6, mother.scale ?? 1)) {
    // (il se glisse à côté de sa mère, la tête sous son ventre, la bouche à la mamelle — avant, il « tétait » à un mètre
    // d'elle ; il y va au pas, sabots posés, et elle reste debout et tranquille tant qu'il tète)
    action = 'nurse';
    e.nursing = mother;
    mother.nursedFor = 1.5;
    if (mother.state === 'idle' || mother.state === 'walk') {
      mother.state = 'idle';
      mother.timer = Math.max(mother.timer ?? 0, 3);
    }
    nurseSideOf(e, mother);
    const want = lambNurseSpot(e, mother, _nv);
    const p = e.root.position;
    const teat = lambTeatPoint(e, mother, _nt);
    const m = anim.mouthW;
    if (teat && m && Math.hypot(_nv.x - p.x, _nv.z - p.z) < 0.6) _nv.set(p.x + teat.x - m.x, 0, p.z + teat.z - m.z);
    st.nurseY = teat ? teat.y : null;
    const dx = clamp((_nv.x - p.x) * Math.min(1, dt * 2), -dt * 0.45, dt * 0.45);
    const dz = clamp((_nv.z - p.z) * Math.min(1, dt * 2), -dt * 0.45, dt * 0.45);
    p.x += dx;
    p.z += dz;
    nurseV = Math.hypot(dx, dz) / Math.max(1e-4, dt);
    let diff = want - e.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    e.heading += diff * Math.min(1, dt * 3);
    e.root.rotation.y = e.heading;
  } else if (idle && (lamb || e.stage === 'young') && Math.sin(t * 0.37 + e.restSeed * 1.3) > 0.82) action = 'play';
  else if (idle && !isAlert(e) && (isGrazingOn(e) || Math.sin(t * 0.3 + (e.phase ?? 0)) > 0.0)) action = 'graze';
  st.action = action;
  st.grazeWalk = isGrazeStepping(e);
  // (en se glissant à sa place pour téter, il marche : sabots posés, pas glissés)
  if (nurseV > 0.06) {
    st.moving = true;
    st.v = Math.max(st.v, nurseV / Math.max(0.15, scale));
  }
  st.play = (lamb || e.stage === 'young') && st.moving && !e.herdCtrl && Math.sin(t * 0.5 + e.restSeed) > 0.3;
  // Bêler : quand il se fait entendre (AnimalEntity.speak).
  st.bleat = e.spokeAt !== undefined && e.spokeAt !== anim.spokeSeen;
  anim.spokeSeen = e.spokeAt;
  // Regard : le joueur proche, dans le repère du mouton.
  st.look = null;
  // (ou la copine qu'il renifle)
  const friend = e.state === 'groom' && e.partner ? e.partner.position : null;
  const isSeen = isWatching(e, dt);
  if (friend || isSeen) {
    _iv.copy(e.root.matrixWorld).invert();
    st.look = (st.lookV ??= V()).copy(friend ?? e.playerAt);
    st.look.setY(st.look.y + (friend ? 0.6 : 1.1)).applyMatrix4(_iv);
  }
  if (anim.noLockFor > 0) anim.noLockFor -= dt;
  st.noLock = !!e.scripted || anim.noLockFor > 0;
  anim.update(dt, st);
  e.gait = anim.gait === 'run' ? 2 : anim.gait === 'trot' ? 1 : 0;
  e.headDown = action === 'graze' || action === 'eat' ? 1 : 0;
  e.lie = lying(anim.posture) ? 1 : 0;
}
