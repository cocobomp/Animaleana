// L'eau calme d'un bassin (lavoir, abreuvoirs, fontaine, rizières, geyser, auge des soins) : on voit le fond et les parois de
// près, le ciel et les alentours en rasant. Le ciel est celui du moment (scene.environment) ; les alentours, une petite photo
// ronde prise une fois du bord de l'eau (waterPhotos.js) ; sur ordinateur, la plus proche a un vrai miroir (planarWater.js).
// Un seul programme pour toutes : tout est dans ses réglages. Les effets fins éteints (gfx.fine à 0), il reste une eau de
// couleur unie.

import * as THREE from 'three';

import { CAUSTIC_LIGHT, causticMap, causticSun } from './caustics.js';
import { gfx } from './gfx.js';
import { glassLight } from './models/windowGlass.js';
import { waterNormalTexture } from './textures.js';
import { WATER_PHOTOS, waterPhoto } from './waterPhotos.js';

const NOWHERE = { up: 0, box: [[-300, -40, -300], [300, 220, 300]] }; // (m : sans photo, tout est loin)
// Un bassin de pierre ordinaire (voir stillWater).
const POOL = {
  color: 0x2b474c, opacity: 1, at: [0, 0, 0], turn: 0, half: [1, 1], round: 0, depth: 0.4, floor: 0x5f5a4d, wall: 0x857e6f,
  murk: [1, 0.42, 0.42], ripple: [0.7, 0.05], lines: [0, 0], photo: null, clock: gfx.time,
};
const ROUGHNESS = 0.05;
const SKY_SHARE = 0.75; // (le ciel qui éclaire le monde est plus clair que celui qu'on voit)
const NOON = [0.5, 0.64, 0.78]; // (l'horizon à midi, quand les photos sont prises : glassLight.low)

/** seen : les eaux dessinées à la dernière image (matière -> objet), pour le vrai miroir ; null s'il n'y en a pas. */
export const waterWatch = { seen: null };

const STIR = 1.6; // (de combien une ride déplace le vrai reflet)

const vec3 = (a) => new THREE.Vector3(...a);

const VERTEX_HEAD = `#include <common>
uniform vec3 uAt;
uniform float uTurn;
varying vec3 vWater, vFrom, vSeen;
varying vec2 vAlong;`;

// vWater : dans l'eau, depuis son milieu et dans le sens de ses bords ; vAlong : le sens de sa longueur dans le monde ;
// vFrom : dans le monde, depuis son milieu ; vSeen : depuis la caméra.
const VERTEX = `#include <begin_vertex>
{
  vec3 off = (position - uAt) * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec2 turn = vec2(cos(uTurn), sin(uTurn));
  vWater = vec3(turn.x * off.x - turn.y * off.z, off.y, turn.y * off.x + turn.x * off.z);
  vAlong = normalize((modelMatrix * vec4(turn.x, 0.0, -turn.y, 0.0)).xz);
  vec3 here = (modelMatrix * vec4(position, 1.0)).xyz;
  vFrom = here - (modelMatrix * vec4(uAt, 1.0)).xyz;
  vSeen = here - cameraPosition;
}`;

const FRAGMENT_HEAD = `#include <common>
uniform sampler2D tRipple, tPhoto, tCa, tPlane;
uniform mat4 uPlane;
uniform vec4 uBasin, uRipple;
uniform vec3 uFloor, uWall, uMurk, uBoxMin, uBoxMax, gLow;
uniform float gTime, uFine, uCaSun, uEye, uPlanar;
varying vec3 vWater, vFrom, vSeen;
varying vec2 vAlong;
vec3 wUp;
vec4 wPhoto;
float wShine;
${CAUSTIC_LIGHT}
// Distance au bord (m, négative dans l'eau) d'un bassin aux coins arrondis : uBasin = demi-côtés, arrondi, profondeur.
float shore(vec2 p) {
  vec2 q = abs(p) - uBasin.xy + uBasin.z;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uBasin.z;
}
// Le fond, ou la paroi que le regard touche avant lui ; plus il traverse d'eau, plus elle garde de lumière.
vec3 underWater(vec3 seen) {
  vec3 ray = refract(seen, wUp, 0.75);
  vec3 dir = vec3(dot(ray.xz, vAlong), min(ray.y, -0.05), dot(ray.xz, vec2(-vAlong.y, vAlong.x)));
  float here = max(-shore(vWater.xz), 0.0);
  float beyond = shore(vWater.xz - dir.xz * uBasin.w / dir.y);
  float share = beyond > 0.0 ? here / (here + beyond) : 1.0;
  float path = uBasin.w * share / -dir.y;
  vec2 hit = vWater.xz + dir.xz * path;
  float lines = causticLight(hit * uRipple.z, gTime) * uRipple.w - 0.3 * step(0.01, uRipple.w);
  vec3 stone = mix(uFloor * (1.0 + uCaSun * lines), uWall, smoothstep(0.0, 0.03, beyond));
  return stone * mix(0.55, 1.0, smoothstep(0.0, 0.14, abs(beyond))) * exp(-path * uMurk);
}
// La photo ronde : l'horizon sur son bord, le ciel (transparent) au milieu. Les murs sont à leur place, pas à l'infini.
// Prise à midi, elle prend la clarté de l'heure.
vec4 around(vec3 back) {
  vec3 reach = max((uBoxMax - vFrom) / back, (uBoxMin - vFrom) / back);
  vec3 to = normalize(vFrom + back * min(min(reach.x, reach.y), reach.z) - vec3(0.0, uEye, 0.0));
  vec4 photo = texture2D(tPhoto, to.xz / (1.0 + max(to.y, 0.0)) * 0.5 + 0.5);
  return photo * vec4(sqrt(clamp(gLow / vec3(${NOON.map((v) => v.toFixed(2)).join(', ')}), 0.0, 1.4)), 1.0);
}`;

const COLOR = `#include <color_fragment>
wUp = vec3(0.0, 1.0, 0.0);
if (uFine > 0.0) {
  vec2 at = vWater.xz * uRipple.x;
  vec2 slope = texture2D(tRipple, at + gTime * vec2(0.021, 0.013)).xy + texture2D(tRipple, at.yx * 1.7 + 0.37 - gTime * vec2(0.012, 0.019)).yx - 1.0;
  wUp = normalize(vec3(slope.x * uRipple.y, 1.0, slope.y * uRipple.y));
  vec3 seen = normalize(vSeen);
  // Transparente de face, miroir en rasant ; un peu plus que la vraie eau, sinon un bassin a l'air vide de loin.
  wShine = 0.02 + 0.98 * pow(1.0 - clamp(-dot(seen, wUp), 0.0, 1.0), 3.2);
  vec3 back = reflect(seen, wUp);
  back.y = abs(back.y) + 0.01;
  wPhoto = around(back);
  if (uPlanar > 0.0) { // (les vivants, devant la photo)
    vec4 at = uPlane * vec4(vSeen + cameraPosition + vec3(slope.x, 0.0, slope.y) * uRipple.y * ${STIR}, 1.0);
    vec4 alive = texture2D(tPlane, at.xy / at.w) * uPlanar;
    wPhoto = alive + wPhoto * (1.0 - alive.a);
  }
  float rim = 1.0 - smoothstep(0.0, 0.025, -shore(vWater.xz));
  diffuseColor.rgb = mix(diffuseColor.rgb, underWater(seen) + 0.3 * rim * gLow, uFine);
  diffuseColor.a = mix(diffuseColor.a, 1.0, wShine * uFine);
}`;

const NORMAL = `#include <normal_fragment_maps>
if (uFine > 0.0) normal = normalize((viewMatrix * vec4(wUp, 0.0)).xyz);`;

// Le ciel du moment prend toute la place que la photo lui laisse.
const SKY = `#include <lights_fragment_end>
if (uFine > 0.0) reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, ${SKY_SHARE} * radiance * wShine * (1.0 - wPhoto.a), uFine);`;

// (la photo est déjà en couleurs d'écran : elle se mêle après la courbe, avant la brume)
const AROUND = `#include <colorspace_fragment>
if (uFine > 0.0) {
  float shown = uFine * wShine;
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - shown * wPhoto.a) + shown * wPhoto.rgb;
}`;

const PATCHES = [['common', FRAGMENT_HEAD], ['color_fragment', COLOR], ['normal_fragment_maps', NORMAL], ['lights_fragment_end', SKY], ['colorspace_fragment', AROUND]];

/** Les réglages du programme, pour ce bassin. */
function basinUniforms({ at, turn, half, round, depth, floor, wall, murk, ripple, lines, photo, clock }) {
  const { up, box } = WATER_PHOTOS[photo] ?? NOWHERE;
  return {
    uAt: { value: vec3(at) }, uTurn: { value: turn },
    uBasin: { value: new THREE.Vector4(...half, round, depth) },
    uFloor: { value: new THREE.Color(floor) }, uWall: { value: new THREE.Color(wall) }, uMurk: { value: vec3(murk) },
    uRipple: { value: new THREE.Vector4(...ripple, ...lines) },
    uBoxMin: { value: vec3(box[0]) }, uBoxMax: { value: vec3(box[1]) }, uEye: { value: up },
    tPlane: { value: null }, uPlane: { value: new THREE.Matrix4() }, uPlanar: { value: 0 },
    tPhoto: waterPhoto(photo), tRipple: { value: waterNormalTexture() }, tCa: { value: causticMap() },
    gTime: gfx.calm ? { value: 0 } : clock, gLow: glassLight.low, uFine: gfx.fine, uCaSun: causticSun,
  };
}

/** Pose une eau dans un lot d'objets réunis (MeshBatch) : son milieu et son tour dans ce lot. */
export function placeWater(water, at, turn) {
  water.userData.basin.uAt.value.set(...at);
  water.userData.basin.uTurn.value = turn;
}

/**
 * La matière d'une eau calme, posée à plat (y vers le haut). color : sa couleur unie, sans les effets ; half : ses demi-côtés
 * (m) ; round : l'arrondi de ses coins (son rayon, pour un rond) ; depth : jusqu'au fond ; floor, wall : ses pierres ; murk :
 * ce que l'eau garde de lumière, par mètre ; ripple : [rides par mètre, force] ; lines : [images par mètre, force] des lignes
 * de lumière ; photo : les alentours (waterPhotos.js), ou null : le ciel seul ; at, turn : son milieu et son tour dans l'objet ;
 * opacity : moins de 1 quand un vrai fond se voit au travers ; clock : { value }, les secondes (l'horloge du jeu, sinon).
 */
export function stillWater(look) {
  const o = { ...POOL, ...look };
  const water = new THREE.MeshStandardMaterial({ color: o.color, roughness: ROUGHNESS, transparent: o.opacity < 1, opacity: o.opacity });
  const uniforms = basinUniforms(o);
  water.userData.basin = uniforms;
  water.userData.waterPhoto = o.photo;
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX);
    for (const [chunk, code] of PATCHES) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, code);
  };
  water.customProgramCacheKey = () => 'still-water';
  water.onBeforeRender = (_renderer, _scene, _camera, _geometry, mesh) => waterWatch.seen?.set(water, mesh);
  return water;
}
