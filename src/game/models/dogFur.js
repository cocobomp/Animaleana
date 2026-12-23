// Poil des chiens réalistes (dogReal.js) en couches (furShells.js, comme les chats) : longueur, densité et sens du
// poil selon la race. Le volume du poil long est déjà dans la forme (dogReal.js deformDog, B.fur) ; les couches y
// ajoutent les brins : un halo de poils sur la silhouette, une robe qui accroche la lumière de près.
//
// Poil ras (labrador, dalmatien, boxer…) : quelques millimètres, très dense, deux couches (un velours) ; mi-long
// (berger allemand, husky…) ; long (golden, bouvier bernois, samoyède…) : plus long, des mèches qui retombent, plus de
// couches ; collerette, franges (dessous du ventre, arrière des pattes) et panache de la queue selon la race ; frisé
// (caniche, labradoodle, lagotto) : des brins groupés en bouclettes, qui ne retombent pas ; soyeux (yorkshire) : longs
// et couchés. Face, tour des yeux, bas des pattes et coussinets : poil court ou aucun.

import { coatFeatures } from './dogFeatures.js';
import { buildFurShells } from './furShells.js';

/** Poil ras : B.fur au plus (m). */
const SMOOTH_FUR = 0.002;
/** Poil long : B.fur au moins (m). */
const LONG_FUR = 0.012;
/** Longueur des brins au plus (m, chien de taille 1). */
const MAX_LEN = 0.016;

/**
 * Poil d'un chien en couches d'après son gabarit (dogLook.js dogBuild) : { n (couches en qualité haute), len (m :
 * corps, collerette, queue, franges), cell (brins par m), bend (sens du poil au repos, retombée), style (teinte,
 * reflet, mèches) }. Pure (testée en node).
 */
export function dogFurPlan(B) {
  const fur = B.fur ?? 0;
  const curly = (B.curly ?? 0) > 0;
  const silky = (B.silky ?? 0) > 0;
  let body;
  let n;
  if (fur <= SMOOTH_FUR) {
    body = 0.0028;
    n = 2;
  } else if (fur < LONG_FUR) {
    body = 0.004 + fur * 0.45;
    n = 3;
  } else {
    body = Math.min(MAX_LEN, 0.006 + fur * 0.4);
    n = fur >= 0.02 ? 5 : 4;
  }
  if (curly) body = Math.min(body, 0.009);
  const puppy = !!B.puppy;
  // (chiot : un duvet plus doux et plus court)
  if (puppy) body *= 0.8;
  const ruff = Math.max(0, B.ruff ?? 0) * 0.006;
  const tail = Math.max(0, (B.tailFur ?? 1) - 1) * 0.012 + (B.tail === 'plume' || B.tail === 'brush' ? 0.004 : 0);
  const feather = Math.max(0, B.feather ?? 0) * (silky ? 0.008 : 0.006);
  let cell = 560;
  if (fur <= SMOOTH_FUR) cell = 720;
  else if (body > 0.008) cell = 430;
  if (curly) cell = 380;
  // (couché vers l'arrière : dressé, il faisait un duvet de peluche)
  let bend = [0, -0.55, -1.4, 0.25];
  if (curly) bend = [0, 0, 0, 0.05];
  else if (silky) bend = [0, -0.5, -0.6, 0.7];
  else if (fur <= SMOOTH_FUR) bend = [0, -0.4, -1.2, 0];
  return {
    n,
    len: [body, ruff, tail, feather],
    cell,
    bend,
    style: [0.14, curly ? 0.02 : 0.08, curly ? 2.6 : 0],
  };
}

// Longueur du poil à chaque sommet (m) : corps (cShellLen.x) plus court sur le museau, autour des yeux, sur les
// oreilles et au bas des pattes ; collerette (y), queue (z), franges du dessous et de l'arrière des pattes (w) ; rien
// sur les coussinets ni sur les mèches modelées du yorkshire ; pompons du caniche montrés ou non ; coupe du salon
// (cShellCut) ; couché sous un collier porté.
const DOG_LEN_V = /* glsl */ `
  float shTrunk = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.z) * (1.0 - cmpPart.x);
  float shU = (cmpRest.z - cLand.x) / max(0.05, cLand.y - cLand.x);
  float shH = (cmpRest.y - cLand.z) / max(0.05, cLand.w - cLand.z);
  float shMuz = cmpPart.z * (1.0 - cmpPart.x) * smoothstep(cEye.z - 0.015, cEye.z + 0.025, cmpRest.z);
  float shEye = length(vec3(abs(cmpRest.x - cMisc.x) - cEye.x, cmpRest.y - cEye.y, cmpRest.z - cEye.z));
  len = cShellLen.x * (1.0 - 0.7 * shMuz) * (1.0 - 0.45 * cmpPart.x) * smoothstep(0.012, 0.03, shEye);
  float shLow = cmpPart.w * (1.0 - smoothstep(cEye.w * 0.3, cEye.w * 0.75, cmpRest.y));
  len *= 1.0 - 0.6 * shLow;
  float shRuff = (1.0 - cmpPart.w) * (1.0 - cmpPart.y) * (1.0 - cmpPart.x) * smoothstep(0.85, 1.05, shU)
    * (1.0 - smoothstep(cHead.z - 0.02, cHead.z + 0.05, cmpRest.z));
  float shUnder = shTrunk * (1.0 - smoothstep(0.05, 0.45, shH)) + cmpPart.w * (1.0 - shLow) * 0.6;
  len += cShellLen.y * shRuff + cShellLen.z * cmpPart.y + cShellLen.w * shUnder;
  len *= cShellCut * smoothstep(0.012, 0.035, cmpRest.y);
  if (cmpPom > 0.0) len *= cPom;
  if (cCollarR.w > 0.0) {
    float shD = dot(position - cCollarC, cCollarN);
    len *= 1.0 - 0.9 * (1.0 - smoothstep(cCollarR.z, cCollarR.z * 2.4, abs(shD)));
  }`;

// Truffe (sphères gardées) et yeux (premier rectangle de texture gardé) : pas de poil.
const DOG_KEEP_F = /* glsl */ `
  for (int i = 0; i < 4; i++) {
    vec4 s = cKeepS[i];
    if (s.w > 0.0) shCov *= smoothstep(s.w * 0.6, s.w * 1.15, distance(vCmpPos, s.xyz));
  }
  #ifdef USE_MAP
  vec4 shR = cKeepUv[0];
  if (shR.z > shR.x && vMapUv.x >= shR.x && vMapUv.x <= shR.z && vMapUv.y >= shR.y && vMapUv.y <= shR.w) shCov = 0.0;
  #endif`;

/**
 * Couches de poil d'un chien (furShells.js buildFurShells) : geo (pelage réduit), coatMat, uniforms (robe, repères et
 * makeFurUniforms(plan)), plan (dogFurPlan), make (maillage lié au squelette), parent, hb.
 */
export function makeDogShells(o) {
  const shells = buildFurShells({ ...o, len: DOG_LEN_V, keep: DOG_KEEP_F, key: 'dog-shell', define: 'DOG_SHELL' });
  // (un programme par jeu de détails de robe, comme la peau : dogFeatures.js)
  const keyed = (mat) => {
    mat.customProgramCacheKey = () => `dog-shell-v7|${coatFeatures(o.uniforms)}`;
    return mat;
  };
  const { material } = shells;
  shells.material = (k) => keyed(material(k));
  for (const m of shells.meshes) keyed(m.material);
  return shells;
}
