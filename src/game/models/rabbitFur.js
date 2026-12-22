// Poil des lapins réalistes (rabbitReal.js) en couches (furShells.js, comme les chats et les chiens) : un duvet dense
// et doux, plus court sur le museau, autour des yeux, sur les oreilles et au bout des pattes ; velours ras et serré
// du rex ; poil long de l'angora et crinière du tête de lion (la poussée de la race, attribut cmpFur, allonge les
// brins), sous les cartes de mèches qui frangent la silhouette ; pompon de la queue plus touffu.

import { buildFurShells } from './furShells.js';

/** Poil long : B.fur au moins (m). */
const LONG_FUR = 0.01;

/**
 * Poil d'un lapin en couches d'après son gabarit (rabbitLook.js rabbitBuild) : { n (couches en qualité haute), len
 * (m : corps, part de la poussée du poil long, pompon, 0), cell (brins par m), bend, style }. Pure (testée en node).
 */
export function rabbitFurPlan(B) {
  const fur = B.fur ?? 0;
  const kit = !!B.kit;
  let plan;
  if ((B.velvet ?? 0) > 0) {
    // (rex : velours ras, brins très serrés et droits, bouts clairs — une peluche rase)
    plan = { n: 2, len: [0.0022, 0, 0.002, 0], cell: 1100, bend: [0, 0, 0, 0], style: [0.06, 0.14, 0] };
  } else if (fur >= LONG_FUR || (B.mane ?? 0) > 0.01) {
    plan = { n: 4, len: [fur >= LONG_FUR ? 0.0055 : 0.0032, 0.3, 0.004, 0], cell: 600, bend: [0, -0.3, -0.5, 0.45], style: [0.12, 0.06, 0] };
  } else {
    plan = { n: 3, len: [0.003, 0, 0.0035, 0], cell: 820, bend: [0, -0.3, -0.9, 0.1], style: [0.1, 0.08, 0] };
  }
  // (lapereau : un duvet plus court et plus fin)
  if (kit) {
    plan.len[0] *= 0.85;
    plan.cell *= 1.1;
  }
  return plan;
}

// Longueur du poil à chaque sommet (m) : corps (cShellLen.x) plus court au museau, autour des yeux, sur les oreilles
// (rien sur le globe : des brins clairs dépassaient dans l'œil) et au bout des pattes ; part de la poussée du poil long de la race (y, attribut cmpFur) ; pompon (z) ; coupe du salon.
const RABBIT_LEN_V = /* glsl */ `
  float shNose = distance(cmpRest, cNose.xyz) / max(0.01, cNose.w);
  float shEye = length(vec3(abs(cmpRest.x - cMisc.x) - cEye.x, cmpRest.y - cEye.y, cmpRest.z - cEye.z));
  len = cShellLen.x * (1.0 - 0.6 * cmpPart.x) * smoothstep(0.25, 0.85, shNose) * smoothstep(0.0105, 0.019, shEye);
  len += cShellLen.y * max(cmpFur, 0.0) + cShellLen.z * cmpPart.y;
  len *= cShellCut * smoothstep(0.004, 0.012, cmpRest.y);`;

// Truffe (sphères gardées) et yeux peints du bélier (rayon cKeepOpt.z) : pas de poil.
const RABBIT_KEEP_F = /* glsl */ `
  for (int i = 0; i < 4; i++) {
    vec4 s = cKeepS[i];
    if (s.w > 0.0) shCov *= smoothstep(s.w * 0.6, s.w * 1.15, distance(vCmpPos, s.xyz));
  }
  if (cKeepOpt.z > 0.0) {
    float shE = length(vec3(abs(vCmpPos.x - cMisc.x) - cEye.x, vCmpPos.y - cEye.y, vCmpPos.z - cEye.z)) / cKeepOpt.z;
    shCov *= smoothstep(1.1, 1.5, shE);
  }`;

/**
 * Couches de poil d'un lapin (furShells.js buildFurShells) : geo (pelage réduit), coatMat, uniforms (robe, repères et
 * makeFurUniforms(plan)), plan (rabbitFurPlan), make (maillage lié au squelette), parent, hb.
 */
export function makeRabbitShells(o) {
  return buildFurShells({ ...o, len: RABBIT_LEN_V, keep: RABBIT_KEEP_F, head: 'uniform vec4 cMisc;', key: 'rabbit-shell-v1' });
}
