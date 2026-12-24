// Les vraies marques d'un animal (src/sim/ownMarks.js), peintes sur son pelage : une petite boucle ajoutée au programme de
// chaque robe, par-dessus son dessin. Chaque marque est un ellipsoïde posé sur la peau au repos (markZones.js) : elle suit
// l'animal quand il bouge, et le bord se casse en mèches. Un animal sans marque n'a pas ce code dans son programme
// (coatTrim.js), ou n'y passe pas.

import * as THREE from 'three';

import { MAX_MARKS, cleanMarks } from '../../sim/ownMarks.js';
import { GATES, markShape } from './markZones.js';

/** Assez pour demander le programme qui sait peindre des marques, trop peu pour en peindre une (l'écran où on les pose). */
const READY = 0.5;
/** Une marque plus petite que le tronc divisé par ce nombre a des mèches à sa taille. */
const SMALL = 4;

const vectors = () => Array.from({ length: MAX_MARKS }, () => new THREE.Vector4());

export const makeMarkUniforms = () => ({
  mMarks: { value: 0 }, // combien
  mAt: { value: vectors() }, // milieu ; w : partie du corps (GATES), négatif si la marque est des deux côtés
  mBy: { value: vectors() }, // 1 / demi-axes ; w : inclinaison de profil (sinus)
  mTint: { value: vectors() }, // couleur
  mBody: { value: new THREE.Vector3(0, 1, 0) }, // milieu du corps (x), longueur du tronc, milieu du tronc (z)
});

/** Clarté d'une couleur (0 à 1) : en dessous, elle est assombrie autant que sa robe l'éclaircit ; au-dessus, laissée. */
const PALE = [0.2, 0.55];

/** Couleur d'une marque, ramenée à ce que cette robe en montrera (tone : 1, telle quelle). */
function paint(color, tone, out) {
  const c = new THREE.Color(color);
  const light = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  c.multiplyScalar(THREE.MathUtils.lerp(tone, 1, THREE.MathUtils.smoothstep(light, ...PALE)));
  out.set(c.r, c.g, c.b, 1);
}

/**
 * Pose les marques d'une apparence. readSkin() : la peau mesurée (measureSkin), lue seulement s'il y en a. tone : une robe
 * qui éclaircit ses couleurs (mesuré : lapin, chèvre, mouton) les reçoit d'autant plus foncées.
 */
export function setMarks(u, look, readSkin, tone = 1) {
  const marks = cleanMarks(look?.marks);
  u.mMarks.value = look?.marks ? READY : 0;
  if (!marks.length) return;
  const skin = readSkin();
  const shapes = marks.map((mark) => ({ ...markShape(skin, mark), color: mark.color })).filter((s) => s.at);
  u.mBody.value.set(skin.midX, skin.length, skin.midZ);
  shapes.forEach(({ at, r, lean, gate, isMirrored, color }, i) => {
    u.mAt.value[i].set(at[0], at[1], at[2], isMirrored ? -gate : gate);
    u.mBy.value[i].set(1 / r[0], 1 / r[1], 1 / r[2], lean);
    paint(color, tone, u.mTint.value[i]);
  });
  u.mMarks.value = shapes.length || READY;
}

/** L'animal sait changer de marques sans être refait : model.setMarks(look) (il a été construit avec une liste, même vide). */
export function giveMarks(model, uniforms, readSkin, tone) {
  model.markSkin = readSkin;
  model.setMarks = (look) => {
    setMarks(uniforms, look, readSkin, tone);
    model.cards?.repaint();
  };
}

/**
 * ownMarks(position de repos, appartenance [oreille, queue, tête, membres]) → les marques (rgb, déjà pesées) et ce qui reste
 * de la robe entre elles (w).
 */
export const OWN_MARKS_F = /* glsl */ `
uniform float mMarks;
uniform vec4 mAt[${MAX_MARKS}];
uniform vec4 mBy[${MAX_MARKS}];
uniform vec4 mTint[${MAX_MARKS}];
uniform vec3 mBody;
float markHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float markNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(markHash(i), markHash(i + e.yxx), f.x), mix(markHash(i + e.xyx), markHash(i + e.yyx), f.x), f.y),
             mix(mix(markHash(i + e.xxy), markHash(i + e.yxy), f.x), mix(markHash(i + e.xyy), markHash(i + e.yyy), f.x), f.y), f.z);
}
vec4 ownMarks(vec3 p, vec4 part) {
  vec4 own = vec4(0.0, 0.0, 0.0, 1.0);
  // (deux vec4, pas un tableau : les puces Mali, celles de beaucoup de téléphones Samsung, refusent un tableau écrit dans le
  // programme, et l'animal n'avait plus de corps ; tests/shaderArrays.test.js)
  vec4 gatesLow = vec4(1.0, part.x, part.y, part.z * (1.0 - part.x));
  vec4 gatesHigh = vec4(part.w, (1.0 - part.y) * (1.0 - part.z), max(part.x, part.z), 1.0);
  float x = p.x - mBody.x;
  // (bord irrégulier à trois échelles, en part du tronc : la forme, les mèches, les poils)
  vec3 g = p / mBody.y;
  float tuft = markNoise(g * 34.0 + 5.0) - 0.5;
  float rag = (markNoise(g * 9.0) - 0.5) * 0.1 + tuft * 0.045 + (markNoise(g * 130.0 + 9.0) - 0.5) * 0.02;
  for (int i = 0; i < int(mMarks); i++) {
    int gateAt = int(abs(mAt[i].w) + 0.5);
    float gate = smoothstep(0.3, 0.6, (gateAt < 4 ? gatesLow[gateAt] : gatesHigh[gateAt - 4]) + tuft * 0.25);
    vec3 q = vec3(mAt[i].w < 0.0 ? abs(x) : x, p.yz);
    // (un membre : le sien seulement)
    if (gateAt == ${GATES.leg}) gate *= step(0.0, q.x * mAt[i].x) * step(0.0, (q.z - mBody.z) * (mAt[i].z - mBody.z));
    if (gate <= 0.0) continue;
    q -= mAt[i].xyz;
    float lean = mBy[i].w;
    float flatK = sqrt(1.0 - lean * lean);
    vec3 by = mBy[i].xyz;
    q = vec3(q.x, q.y * flatK - q.z * lean, q.z * flatK + q.y * lean) * by;
    // (distance au bord, positive dedans ; une petite marque a de petites mèches)
    float d = length(q);
    float inside = (1.0 - d) * max(d, 1e-3) / max(1e-4, length(q * by));
    float grain = min(mBody.y, ${SMALL.toFixed(1)} / max(by.x, max(by.y, by.z)));
    own = mix(own, vec4(mTint[i].rgb, 0.0), gate * smoothstep(-0.01 * grain, 0.01 * grain, inside + rag * grain));
  }
  return own;
}`;

/** À placer dans une robe, juste après son dessin. colors : ses couleurs à cet endroit ; part : son vec4 d'appartenance. */
export const ownMarksCall = (colors, rest, part) => `if (mMarks > 0.0) {
    vec4 own = ownMarks(${rest}, ${part});
    ${[colors].flat().map((c) => `${c} = ${c} * own.w + own.rgb;`).join('\n    ')}
  }`;
