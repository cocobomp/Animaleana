// Battement de paupières des bêtes dont la tête n'a pas de paupière mobile (cheval, vache, mouton, chèvre, lapin). La
// paupière est peinte sur le globe par son shader : elle descend du haut, à la couleur de la peau, et le reflet du ciel
// s'éteint dessous. À la ferme, c'est ce petit clin de lumière qui dit que la bête est vivante. Chats et chiens ont déjà
// de vraies paupières (catReal.js, dogReal.js).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

/** Un battement (s) : la paupière tombe, se pose et remonte. */
const CLOSE = 0.07;
const HOLD = 0.05;
const OPEN = 0.13;
export const BLINK_TIME = CLOSE + HOLD + OPEN;
/** Attente entre deux battements (s), et part de battements doubles. */
const WAIT = [1.8, 6.5];
const TWICE = 0.22;
const TWICE_WAIT = 0.12;
/** Peau des paupières, mêlée à la robe pour cette part (le cheval a la peau sombre autour de l'œil, même blanc). */
const SKIN = 0x2f2723;
const SKIN_SHARE = 0.45;
export const HORSE_SKIN_SHARE = 0.8;

/** Tirages des battements, à part de ceux des déplacements. */
const chance = mulberry32(0xb11c);

const smooth = (k) => k * k * (3 - 2 * k);

/** Fermeture de la paupière (0 à 1) à t secondes du début d'un battement. */
export function lidShut(t) {
  if (t < 0 || t >= BLINK_TIME) return 0;
  if (t < CLOSE) return smooth(t / CLOSE);
  if (t < CLOSE + HOLD) return 1;
  return 1 - smooth((t - CLOSE - HOLD) / OPEN);
}

/** Hauteur du centre et rayon des yeux d'une géométrie (les deux globes, tête droite au repos). */
function eyeSpan(geo) {
  const p = geo.attributes.position;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < p.count; i++) {
    low = Math.min(low, p.getY(i));
    high = Math.max(high, p.getY(i));
  }
  return new THREE.Vector2((low + high) / 2, Math.max(1e-4, (high - low) / 2));
}

const LID_F = /* glsl */ `
float lidEdge = vLidY - mix(1.15, -1.15, eyeShut);
float lidOn = smoothstep(-0.06, 0.06, lidEdge) * LID_MASK;
// (bord de la paupière plus sombre : les cils)
diffuseColor.rgb = mix(diffuseColor.rgb, eyeLid * mix(0.4, 1.0, smoothstep(0.02, 0.4, lidEdge)), lidOn);`;

/**
 * Donne une paupière au matériau mat d'une paire de globes. coat : couleur de la robe autour de l'œil ; span : hauteur du
 * centre et rayon au repos (tirés de geo sinon) ; skin : part de peau nue ; mask : part du pixel qui est le globe (GLSL).
 * Renvoie mat.
 */
export function giveLid(mat, { coat, geo = null, span = null, skin = SKIN_SHARE, mask = '1.0' }) {
  const lid = {
    eyeShut: { value: 0 },
    eyeLid: { value: new THREE.Color(coat).lerp(new THREE.Color(SKIN), skin) },
    eyeSpan: { value: span ?? eyeSpan(geo) },
  };
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    compile.call(mat, sh, renderer);
    Object.assign(sh.uniforms, lid);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 eyeSpan;\nvarying float vLidY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLidY = (position.y - eyeSpan.x) / eyeSpan.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float eyeShut;\nuniform vec3 eyeLid;\nvarying float vLidY;')
      .replace('#include <roughnessmap_fragment>', `${LID_F.replace('LID_MASK', mask)}\n#include <roughnessmap_fragment>`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, totalDiffuse, lidOn);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => `${key}|paupiere`;
  mat.userData.lid = lid;
  return mat;
}

/** Paupière des yeux d'un modèle, ou null (chats, chiens, poules). */
function findLid(root) {
  let lid = null;
  root.traverse((o) => { lid ??= o.material?.userData?.lid ?? null; });
  return lid;
}

/** Fait battre les paupières de l'entité e, à son propre rythme. À appeler une fois par image. */
export function blinkEyes(e, dt, random = chance) {
  const md = e.model;
  if (!md) return;
  if (md.lid === undefined) Object.assign(md, { lid: findLid(md.root), blinkT: -random() * WAIT[1] });
  if (!md.lid || e.stage === 'baby') return;
  md.blinkT += dt;
  if (md.blinkT >= BLINK_TIME) md.blinkT = random() < TWICE ? -TWICE_WAIT : -(WAIT[0] + random() * (WAIT[1] - WAIT[0]));
  md.lid.eyeShut.value = e.sleeping ? 1 : lidShut(md.blinkT);
}
