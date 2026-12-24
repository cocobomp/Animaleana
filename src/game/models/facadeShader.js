// Le dessin des façades (facade.js), dans le repère du monde : la photo posée « en boîte », les nuances, les coulures et
// la mousse de la patine (bld-patine.webp : une seule image, lue une ou deux fois par pixel), la terre éclaboussée au
// pied des murs, et l'ombre douce cuite dans les sommets (attribut wallShade : wallShade.js ; absent, il vaut zéro). Le
// relief, la brillance et la pluie : facadeSurface.js.

import * as THREE from 'three';

import { OFF_GROUND } from '../groundShade.js';
import { calmSurface, paintSurface, reliefAnchor, reliefSurface, roughSurface, surfaceHead, surfaceUniforms } from './facadeSurface.js';
import { shadeBounce } from './shadeBounce.js';

const PATINA_SIZE = 6; // (m) : une répétition de la patine
const FINE = 6.6; // la même, lue plus serré : le bord des lichens
// L'ombre cuite : part retirée à la couleur (elle reste au soleil, comme la crasse des recoins) et à la lumière d'ambiance.
const SHADE = { color: 0.36, ambient: 0.9 };

const VERTEX_HEAD = `#include <common>
attribute vec4 wallShade;
varying vec3 vFacadePos;
varying vec3 vFacadeN;
varying vec3 vWall;`;

const VERTEX_WORLD = `#include <worldpos_vertex>
{
  vec4 fw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fw = instanceMatrix * fw;
  #endif
  fw = modelMatrix * fw;
  vFacadePos = fw.xyz;
  vFacadeN = normalize(mat3(modelMatrix) * objectNormal);
  vWall = wallShade.xyz;
}`;

const FRAGMENT_HEAD = `#include <common>
uniform vec2 facadeTile;
uniform vec3 facadeMean;
uniform float facadeBase;
uniform float facadeFade;
uniform vec2 facadeSpan;
uniform sampler2D facadePatina;
varying vec3 vFacadePos;
varying vec3 vFacadeN;
varying vec3 vWall;
vec2 fUv;
vec2 fGx;
vec2 fGy;
vec3 fT;
vec3 fB;
const vec3 F_LUMA = vec3(0.2126, 0.7152, 0.0722);
float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

const f = (v) => v.toFixed(3);
const vec = (v) => `vec3(${v.map(f).join(', ')})`;

/** Les axes de la face (fUv en mètres) ; un toit : le haut de l'image vers le faîte, de chaque côté. */
const axes = (isRoof) => `
  vec3 an = abs(vFacadeN);
  if (an.y > an.x && an.y > an.z) {
    vec2 fUp2 = ${isRoof ? 'vec2(vFacadeN.x < 0.0 ? 1.0 : -1.0, vFacadeN.z < 0.0 ? 1.0 : -1.0)' : 'vec2(1.0)'};
    fUv = vec2(vFacadePos.x, vFacadePos.z * fUp2.y); fT = vec3(1.0, 0.0, 0.0); fB = vec3(0.0, 0.0, fUp2.y);
    // (pente du toit : les rangs suivent la gouttière)
    if (an.x > an.z) { fUv = vec2(vFacadePos.z, vFacadePos.x * fUp2.x); fT = vec3(0.0, 0.0, 1.0); fB = vec3(fUp2.x, 0.0, 0.0); }
  } else if (an.x > an.z) {
    fUv = vec2(vFacadePos.z * sign(vFacadeN.x), vFacadePos.y); fT = vec3(0.0, 0.0, sign(vFacadeN.x)); fB = vec3(0.0, 1.0, 0.0);
  } else {
    fUv = vec2(-vFacadePos.x * sign(vFacadeN.z), vFacadePos.y); fT = vec3(-sign(vFacadeN.z), 0.0, 0.0); fB = vec3(0.0, 1.0, 0.0);
  }
  vec2 fAt = fUv;`;

/** Le fil du bois : celui de la matière (rotate) ou, pour une boiserie (isGrained), celui de chaque planche. */
function turn({ rotate, isGrained }) {
  if (rotate) return 'fUv = fUv.yx;';
  return isGrained ? 'if (vWall.z > 0.5) fUv = fUv.yx;' : '';
}

/** La photo, divisée par sa couleur moyenne : la matière prend en moyenne la couleur demandée. */
const photo = ({ courses, chroma }) => `
  fUv *= facadeTile;
  // (dérivées prises avant le décalage des rangs : pas de liseré flou au bord de chaque rang)
  fGx = dFdx(fUv);
  fGy = dFdy(fUv);
  ${courses?.slides ? `// (chaque rang glisse d'un nombre entier d'ardoises : le motif ne revient jamais)
  float fRow = floor((1.0 - fract(fUv.y)) * ${f(courses.rows)}) + floor(fUv.y) * 37.0;
  fUv.x += floor(fHash(vec2(fRow, 7.3)) * ${f(courses.cols)}) / ${f(courses.cols)};` : ''}
  vec4 fTex = textureGrad(map, fUv, fGx, fGy);
  float fLum = dot(fTex.rgb, F_LUMA) / dot(facadeMean, F_LUMA);
  diffuseColor.rgb *= ${chroma < 1 ? `mix(vec3(fLum), fTex.rgb / facadeMean, ${f(chroma)})` : 'fTex.rgb / facadeMean'};
  // Les nuances : les parties sombres sont aussi un peu plus chaudes.
  vec3 fPat = texture2D(facadePatina, fAt * ${f(1 / PATINA_SIZE)}).rgb;
  float fTone = fPat.r - 0.5;`;

/** Une boiserie : par bandes, dans le sens du fil, la peinture s'en est allée et le bois gris paraît (vWall.y : l'usure). */
const BARE = `
  float fPeel = texture2D(facadePatina, fUv * vec2(0.3, 1.1) + 0.2).r;
  float fBare = 0.85 * smoothstep(0.54, 0.63, fPeel * 0.7 + vWall.y * 0.3 + (1.0 - fLum) * 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.215, 0.165) * (0.35 + 0.65 * fLum), fBare);`;

/** Un enduit ou un bardage : par plaques, là où l'eau passe et en bas, la couleur est passée (facadeFade) et le dessous paraît. */
const wornPaint = ({ under }) => `
  float fWorn = fPat.b * (0.3 + 0.7 * max(vWall.y, smoothstep(1.9, 0.5, fUp))) * facadeFade * fSeen;
  diffuseColor.rgb = mix(diffuseColor.rgb, ${vec(under)} * (0.3 + 0.7 * fLum), fWorn);`;

/** Un mur : la terre éclaboussée au pied, les coulures de pluie, la mousse du côté qui ne voit pas le soleil (+Z). */
const wallWear = ({ grime, reach, moss, worn }) => `
  float fUp = vFacadePos.y - facadeBase;
  float fSeen = step(-10.0, fUp) * step(fUp, 30.0);${worn ? wornPaint(worn) : ''}
  float fMud = smoothstep(0.5, 0.06, fUp * ${f(1 / reach)} + fTone * 0.7) + 0.4 * smoothstep(1.35, 0.1, fUp * ${f(1 / reach)} + fTone * 1.6);
  float fRun = fPat.g * mix(0.14, 1.0, vWall.y);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.46, 0.44, 0.41), min(1.0, fRun * 1.25) * ${f(grime)} * fSeen);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.34, 0.25), min(1.0, fMud) * ${f(grime)} * fSeen);
  float fNorth = 0.3 + 0.7 * smoothstep(-0.2, 0.6, vFacadeN.z);
  float fMoss = fPat.b * smoothstep(1.0, 0.1, fUp * ${f(1 / reach)}) * fNorth * ${f(moss)} * fSeen;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.115, 0.05) * (0.6 + 0.4 * fLum), fMoss);`;

/** Un toit : des croûtes de lichen pâle, de la mousse dans les joints (surtout en bas), le faîte plus propre. */
const roofWear = ({ lichen, moss }) => `
  float fHigh = facadeSpan.y > facadeSpan.x ? clamp((vFacadePos.y - facadeSpan.x) / (facadeSpan.y - facadeSpan.x), 0.0, 1.0) : 0.5;
  vec3 fFine = texture2D(facadePatina, fAt * ${f(FINE / PATINA_SIZE)} + 0.37).rgb;
  float fCrust = smoothstep(0.7, 0.92, fPat.b * 0.36 + fFine.b * 0.36 + fFine.r * 0.42) * ${f(lichen)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.27, 0.2) * (0.4 + 0.6 * fLum), fCrust);
  // (la mousse tient aux places sombres, donc humides, et le lichen aux claires)
  float fDamp = smoothstep(0.62, 0.3, fPat.r + fHigh * 0.3 - (1.0 - fLum) * 0.24);
  float fMoss = fDamp * (0.35 + 0.65 * smoothstep(1.0, 0.45, fLum)) * ${f(moss)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.085, 0.032) * (0.6 + 0.6 * fFine.r), fMoss);`;

/** Le morceau du fragment qui remplace <map_fragment>. */
const paint = (o) => `{${axes(o.isRoof)}
  ${turn(o)}${photo(o)}
  diffuseColor.rgb *= vec3(1.0) + fTone * ${vec(o.nuance)};${o.isGrained ? BARE : ''}
  ${o.grime > 0 ? wallWear(o) : ''}${o.isRoof ? roofWear(o) : ''}
  diffuseColor.rgb *= 1.0 - ${f(SHADE.color)} * vWall.x;${paintSurface(o)}
}`;

/**
 * Pose le dessin sur le programme sh d'une MeshStandardMaterial. o : { base, span (uniformes : pied du mur, gouttière et
 * faîte du toit), tile, mean, patina (texture), rotate, isGrained, isRoof, courses, chroma, nuance, grime, reach, worn,
 * isFaded, moss, lichen, relief (texture ou null), force, isPacked (la brillance est dans le bleu du relief), rain
 * (uniforme : l'eau reçue) }.
 */
export function drawFacade(sh, o) {
  Object.assign(sh.uniforms, {
    facadeBase: o.base,
    facadeFade: { value: o.isFaded && o.worn ? o.worn.amount : 0 },
    facadeSpan: o.span,
    facadeTile: { value: new THREE.Vector2(1 / o.tile[0], 1 / o.tile[1]) },
    facadeMean: { value: new THREE.Vector3(...o.mean) },
    facadePatina: { value: o.patina },
    ...surfaceUniforms(o),
  });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', VERTEX_HEAD)
    .replace('#include <worldpos_vertex>', VERTEX_WORLD);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', FRAGMENT_HEAD + surfaceHead(o))
    .replace('#include <lights_fragment_end>', shadeBounce('smoothstep(0.75, 0.35, abs(vFacadeN.y))', `(1.0 - ${f(SHADE.ambient)} * vWall.x)`) + calmSurface(o))
    .replace('#include <map_fragment>', paint(o))
    .replace('#include <roughnessmap_fragment>', roughSurface(o));
  if (o.relief) sh.fragmentShader = sh.fragmentShader.replace(reliefAnchor(o), reliefAnchor(o) + reliefSurface(o));
  // (un toit voit tout le ciel : l'ombre bleue et sombre du sol au pied d'un mur n'est pas pour lui)
  if (o.isRoof) sh.fragmentShader = OFF_GROUND + sh.fragmentShader;
}
