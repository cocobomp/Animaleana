// Les deux programmes de la robe de loin (farBody.js), tirés de celui de la robe elle-même : ce qu'une espèce ou un autre
// module y change (lumière, brume, ombres…) vaut donc aussi de loin.
//
// - La robe calculée apprend à se peindre à plat (addPainting) : le même programme, déjà compilé, pose chaque point de peau
//   à sa place dans l'image (ses uv) et s'arrête avant la lumière. Rien de plus à compiler, rien de changé à l'écran.
// - La robe lue (addReading) : entre le début du programme et la lumière, tout le calcul de la robe laisse place à
//   quelques lectures d'image. Les sommets (gonflement du poil, ventre, tonte) et la lumière de l'espèce restent les siens.

import * as THREE from 'three';

import { FAR_KINDS } from './farBodyKinds.js';
import { MIDDLE } from './farBodyPack.js';

/** Ce que l'on peint : rien (l'image ordinaire), la couleur, le relief et la rugosité, ou ce que l'espèce garde. */
export const LAYER = { none: 0, color: 1, relief: 2, kept: 3 };

/** Uniforme commun à toutes les robes : x la couche peinte (LAYER), y le sens (1, ou -1 pour les uv retournés). */
export const farPaint = { value: new THREE.Vector4(LAYER.none, 1, 0, 0) };

const START = '#include <logdepthbuf_fragment>';
const LIGHT = '#include <emissivemap_fragment>';

/** Relief : la normale, penchée dans le plan de la peau ; son repère suit u, le même pour peindre et pour lire. */
const LEAN = /* glsl */ `
vec3 farAxis(vec3 p, vec3 n, vec2 at) {
  vec3 qx = dFdx(p);
  vec3 qy = dFdy(p);
  vec3 rx = cross(qy, n);
  vec3 t = rx * dFdx(at.x) + cross(n, qx) * dFdy(at.x);
  float k = dot(t, t);
  return k > 0.0 ? t * inversesqrt(k) * sign(dot(qx, rx)) : vec3(0.0);
}`;

const placeOf = ({ place = 'uv' }) => place;
const placePars = (kind) => `${placeOf(kind) === 'uv' ? '' : `attribute vec2 ${placeOf(kind)};\n`}varying vec2 vFarUv;`;

// (les triangles retournés dans les uv se peignent à part, dans l'autre moitié de la feuille : la peau s'y voit toujours de
// face ; les pièces ajoutées d'un chien, farBodyPlaces.js, ne se peignent qu'à l'endroit : la couture qui les referme les
// traverse à l'envers)
const paintVertex = (kind) => /* glsl */ `
#include <fog_vertex>
vFarUv = ${placeOf(kind)};
if (farPaint.x > 0.5) {
  gl_Position = vec4(vFarUv.x * 2.0 - 1.0, (vFarUv.y - 1.0) * farPaint.y, 0.0, 1.0);
  ${kind.tall ? `if (farPaint.y < 0.0 && vFarUv.y > ${(1 / kind.tall).toFixed(4)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);` : ''}
}`;

const paintLayers = ({ keep }) => /* glsl */ `
if (farPaint.x > 0.5) {
  if (farPaint.x < 1.5) gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), 1.0);
  else if (farPaint.x < 2.5) {
    vec3 farN = normalize(vNormal);
    vec3 farT = farAxis(-vViewPosition, farN, vFarUv);
    gl_FragColor = vec4(${MIDDLE} + 0.5 * vec2(dot(normal, farT), dot(normal, cross(farN, farT))), clamp(roughnessFactor, 0.0, 1.0), 1.0);
  } else gl_FragColor = vec4(clamp(vec3(${keep.join(', ')}), 0.0, 1.0), 1.0);
  if (!gl_FrontFacing) gl_FragColor = vec4(0.0);
  return;
}`;

/** Distance (m) à laquelle une robe se peint, quand elle la lit elle-même : loin, sans plus rien de ce qui se voit de près. */
const FAR_AWAY = '1000.0';
/** Pas d'un point de l'écran sur la peau (m, en x et en y ensemble) là où la robe de loin se met : plus fin ne se voit pas. */
const FAR_STEP = 0.0068;
// Ce que la robe calculée tire de la vue, et qu'elle doit peindre comme si on la voyait de loin et de face. farSoon, de 0 à 1 :
// un peu avant de céder la place, elle prend déjà partout son air de loin (d'un triangle à l'autre, il ne venait pas au même
// moment).
const PAINTED_AS_FAR = [
  [/far = (smoothstep\([^;]+\));/, 'far = farPaint.x > 0.5 ? 1.0 : max(farSoon, $1);'],
  [/length\(fwidth\((vCmpPos|cmpF|sp|p|P)\)\)(?!,)/g, 'farWidth(length(fwidth($1)))'],
  ['vec3 fcSee = normalize(vViewPosition);', 'vec3 fcSee = farPaint.x > 0.5 ? normal : normalize(vViewPosition);'],
  ['float graze = 1.0 -', 'float graze = farPaint.x > 0.5 ? 0.0 : 1.0 -'],
  [/(smoothstep\( [\d.]+, [\d.]+, )vViewPosition\.z \)/, `$1( farPaint.x > 0.5 ? ${FAR_AWAY} : vViewPosition.z ) )`],
];
// (farWidth(w) : une largeur que la robe tire de l'écran, telle que de loin ; rest : la position de repos, en mètres)
const paintPars = ({ rest }) => /* glsl */ `
uniform vec4 farPaint;
uniform float farSoon;
varying vec2 vFarUv;
#define farWidth(w) ((w) * farWiden(${rest}))
float farWiden(vec3 rest) { return farPaint.x > 0.5 ? max(1.0, ${FAR_STEP} / max(1e-6, length(fwidth(rest)))) : 1.0; }
${LEAN}`;

const inFront = (source, line, code) => source.replace(line, `${code}\n${line}`);

/** Vrai si le programme d'une robe (sh) garde les repères dont on se sert ici. */
export const isKnownCoat = ({ vertexShader: v, fragmentShader: f }) => v.includes('#include <fog_vertex>') && f.indexOf(START) > 0 && f.indexOf(LIGHT) > f.indexOf(START);

/** Apprend à la robe calculée à se peindre à plat (sh : ce que three.js compile, après les retouches de l'espèce). */
export function addPainting(sh, species, farSoon) {
  const kind = FAR_KINDS[species];
  Object.assign(sh.uniforms, { farPaint, farSoon });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nuniform vec4 farPaint;\n${placePars(kind)}`)
    .replace('#include <fog_vertex>', paintVertex(kind));
  let f = sh.fragmentShader;
  for (const [from, to] of [...PAINTED_AS_FAR, ...(kind.painted ?? [])]) f = f.replace(from, to);
  sh.fragmentShader = inFront(f.replace('#include <common>', `#include <common>\n${paintPars(kind)}`), LIGHT, paintLayers(kind));
}

const READ_PARS = /* glsl */ `
uniform sampler2D farShade;
uniform sampler2D farLean;
uniform sampler2D farTint;
uniform sampler2D farKept;
varying vec2 vFarUv;
${LEAN}`;

/** Ce qui reste au moins de la normale de la peau dans celle du relief : elle ne se couche jamais tout à fait. */
const UPRIGHT = 0.05;
/** Les images se lisent un peu plus fines que la carte graphique ne le ferait : la robe calculée n'est pas adoucie non plus. */
const SHARP = -0.5;

// La couleur : sa clarté et sa teinte (en racine, comme une photo).
const readPaint = ({ read, sharp = SHARP }) => /* glsl */ `
vec4 farK = texture2D(farKept, vFarUv);
{
  float y = texture2D(farShade, vFarUv, ${sharp.toFixed(1)}).r;
  vec2 tint = texture2D(farTint, vFarUv).rg - ${MIDDLE};
  vec3 c = max(vec3(y - tint.y + tint.x, y + tint.y, y - tint.y - tint.x), 0.0);
  diffuseColor.rgb = c * c;
}
float roughnessFactor = farK.x;
float metalnessFactor = 0.0;
fcFar = 1.0;
fcBody.x = 1.0;
${read}
#include <normal_fragment_begin>
{
  vec3 farA = farAxis(-vViewPosition, normal, vFarUv);
  vec2 lean = (texture2D(farLean, vFarUv, ${sharp.toFixed(1)}).rg - ${MIDDLE}) * 2.0;
  normal = normalize(farA * lean.x + cross(normal, farA) * lean.y + normal * sqrt(max(${UPRIGHT}, 1.0 - dot(lean, lean))));
}`;

/** Les lignes de la robe calculée (cut) que la robe lue calcule encore, faute de pouvoir les peindre. */
const stillLive = (cut, { live = [] }) => live.map((line) => line.exec(cut)?.[0] ?? '').join('\n');

/** Fait du programme de la robe (sh, après les retouches de l'espèce) celui de la robe lue. maps : ses images. */
export function addReading(sh, species, maps) {
  const kind = FAR_KINDS[species];
  Object.assign(sh.uniforms, maps);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${placePars(kind)}`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>\nvFarUv = ${placeOf(kind)};`);
  const f = sh.fragmentShader;
  const [from, to] = [f.indexOf(START), f.indexOf(LIGHT)];
  const read = `${START}\n${readPaint(kind)}\n{\n${stillLive(f.slice(from, to), kind)}\n}\n`;
  sh.fragmentShader = `${f.slice(0, from)}${read}${f.slice(to)}`.replace('void main() {', `${READ_PARS}\nvoid main() {`);
}

/** Ce qui distingue deux programmes de robe lue : leurs sommets et leur lumière (le calcul de la robe n'y est plus). */
export function readingKey({ vertexShader, fragmentShader }) {
  const main = fragmentShader.slice(fragmentShader.indexOf('void main() {'));
  let h = 0;
  for (const c of `${vertexShader}|${main}`) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return h.toString(36);
}
