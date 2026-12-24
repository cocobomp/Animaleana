// Les nuages de beau temps : de vrais cumulus (cloudAtlas.js), posés en rangées sur la voûte du ciel, petits et serrés à
// l'horizon, grands au-dessus de la tête. Ils dérivent avec le vent, s'éclairent du côté du soleil, s'ourlent de lumière
// à contre-jour et se fondent dans la brume de l'horizon. Un seul objet, dessiné au fond de la scène, juste après le
// ciel. Sous la pluie et la neige, le ciel couvert de skyShader.js les remplace.

import * as THREE from 'three';

import { mulberry32 } from '../sim/rng.js';
import { CLOUD_SHEET, CLOUDS } from './cloudAtlas.js';
import { SKY_TONES_FRAGMENT } from './gfx.js';
import { HAZE_FALL } from './skyShader.js';
import { loadTexture } from './textureAssets.js';
import { terrainDetail } from './textures.js';

/** Ordre de dessin parmi les choses transparentes : après les étoiles et la lune, avant tout le reste. */
export const STARS_ORDER = -12;
const CLOUDS_ORDER = -11;

const SEED = 20;
const RAD = Math.PI / 180;
const FADE_IN = 1.2; // (s) la planche arrive en retard (réseau lent) : les nuages apparaissent en douceur
const DAY_TURN = 2.4; // (rad) chaque jour, le ciel commence par d'autres nuages

/**
 * Les rangées, de l'horizon au zénith : combien de nuages, leur hauteur et leur largeur (degrés), leur vitesse
 * (degrés par minute), et lesquels.
 */
const ROWS = [
  { count: 12, height: [4, 8], width: [15, 30], speed: 2.2, kinds: ['bank', 'peaks', 'rise', 'isle', 'tuft', 'wing', 'hook'] },
  { count: 9, height: [12, 21], width: [20, 38], speed: 3.6, kinds: ['hook', 'crown', 'tower', 'isle', 'bell', 'puff', 'giant', 'tuft'] },
  { count: 6, height: [30, 55], width: [44, 72], speed: 5, kinds: ['giant', 'flock', 'wing', 'crown', 'lace', 'tower'] },
];

/** Grand nuage : demi-largeur (tangente) où il commence à l'être, où il l'est tout à fait. */
const BIG = ['0.2', '0.33'];

const between = ([low, high], t) => low + (high - low) * t;

/** Un nuage de la rangée : { place, cell, turn }, les réglages lus par le dessin. */
function cloudOf(row, i, rng) {
  const cloud = CLOUDS[row.kinds[(i + Math.floor(rng() * 2)) % row.kinds.length]];
  const height = between(row.height, rng()) * RAD;
  const half = Math.tan((between(row.width, rng()) * RAD) / 2);
  const heading = ((i + (rng() - 0.5) * 0.9) / row.count) * Math.PI * 2;
  // (l'ordre d'apparition : chaque rangée se remplit d'un bout à l'autre du ciel, sans trou d'un côté)
  const rank = ((i * 0.618) % 1) * 0.92;
  const flip = rng() < 0.5 ? 1 : -1;
  return {
    place: [heading, height + half * cloud.ratio * 0.5, half, half * cloud.ratio],
    cell: [cloud.u, 1 - cloud.v - cloud.h, cloud.w, cloud.h],
    turn: [rank, flip, (row.speed * RAD) / 60, cloud.side * flip],
  };
}

function skyGeometry() {
  const rng = mulberry32(SEED);
  const clouds = ROWS.flatMap((row) => Array.from({ length: row.count }, (_, i) => cloudOf(row, i, rng)));
  // (les plus hauts d'abord : ceux de l'horizon, plus loin, passent derrière)
  clouds.sort((a, b) => a.place[1] - b.place[1]);
  const plane = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.instanceCount = clouds.length;
  for (const [name, key] of [['aPlace', 'place'], ['aCell', 'cell'], ['aTurn', 'turn']]) {
    geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(clouds.flatMap((c) => c[key])), 4));
  }
  return geo;
}

const VERTEX = `
attribute vec4 aPlace; // cap, hauteur (rad), demi-largeur et demi-hauteur (tangentes)
attribute vec4 aCell; // sa place sur la planche
attribute vec4 aTurn; // rang d'apparition, miroir (1 ou -1), vitesse (rad/s), côté éclairé sur la photo
uniform float cloudTime;
uniform float cloudTurn;
uniform float cloudCrowd;
uniform vec3 sunPosition;
varying vec2 vCell;
varying vec2 vAt;
varying vec2 vGrain;
varying vec3 vDir;
varying vec4 vSun;
varying float vShow;
varying float vBig;
void main() {
  vShow = smoothstep(aTurn.x, aTurn.x + 0.08, cloudCrowd);
  if (vShow <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float heading = aPlace.x + cloudTurn + cloudTime * aTurn.z;
  float low = cos(aPlace.y);
  vec3 axis = vec3(low * sin(heading), sin(aPlace.y), low * cos(heading));
  vec3 right = vec3(-cos(heading), 0.0, sin(heading));
  vec3 upward = cross(right, axis);
  vec3 sun = normalize(sunPosition);
  vAt = position.xy;
  vBig = smoothstep(${BIG[0]}, ${BIG[1]}, aPlace.z);
  vGrain = position.xy * aPlace.zw * 2.6 + aPlace.xy;
  vCell = aCell.xy + aCell.zw * vec2(0.5 + 0.5 * position.x * aTurn.y, 0.5 + 0.5 * position.y);
  vDir = axis + right * position.x * aPlace.z + upward * position.y * aPlace.w;
  vSun = vec4(dot(sun, right), dot(sun, upward), dot(sun, axis), aTurn.w);
  // (au fond de la scène : les collines et les arbres passent devant)
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * vDir * 1000.0, 1.0)).xyww;
}`;

const FRAGMENT = `
uniform sampler2D cloudMap;
uniform sampler2D cloudGrain;
uniform float cloudIn;
uniform vec3 cloudLit;
uniform vec3 cloudShade;
uniform vec3 hazeColor;
uniform float hazeAmount;
uniform float hazeFall;
uniform vec3 sunPosition;
varying vec2 vCell;
varying vec2 vAt;
varying vec2 vGrain;
varying vec3 vDir;
varying vec4 vSun;
varying float vShow;
varying float vBig;
void main() {
  vec4 photo = texture2D(cloudMap, vCell);
  if (photo.a < 0.01) discard;
  vec3 dir = normalize(vDir);
  // (de près, la photo est floue : un grain fin rend au bord ses petites boules et au dessus son relief)
  vec4 fine = texture2D(cloudGrain, vGrain);
  float grain = (fine.r + fine.g) - 1.0;
  // (les plus grands, au-dessus de la tête : ce grain les découpait en dents de scie. Leur bord s'effiloche, et de grosses
  // bosses leur rendent un ventre)
  vec4 wide = texture2D(cloudGrain, vGrain * 0.21 + 0.37);
  float swell = (wide.r + wide.g - 1.0) * vBig;
  float ragged = (grain * mix(3.2, 1.2, vBig) + swell * 2.6) * photo.a * (1.0 - photo.a);
  float body = smoothstep(mix(0.14, 0.05, vBig), mix(0.8, 1.0, vBig), photo.a + ragged);
  float alpha = body * vShow * cloudIn * smoothstep(0.0, 0.05, dir.y);
  // Le côté du soleil : on retire celui de la photo, on ajoute celui de l'heure ; de face, tout s'éclaire.
  float lean = dot(vAt, vSun.xy) * 0.3 - vAt.x * vSun.w * 0.2 - vSun.z * 0.12;
  float thick = (photo.a * photo.a - 0.45) * 0.3 * vBig;
  float light = clamp((photo.r - 0.5) * mix(0.95, 1.3, vBig) + 0.515 + lean - thick + grain * mix(0.22, 0.12, vBig) + swell * 0.7, 0.0, 1.0);
  vec3 color = mix(cloudShade, cloudLit, light);
  // À contre-jour : le cœur s'assombrit, le bord s'allume.
  float atSun = pow(max(dot(dir, normalize(sunPosition)), 0.0), 10.0);
  color = mix(color, cloudShade, atSun * photo.a * 0.35) + cloudLit * atSun * (1.0 - photo.a * 0.75) * 0.9;
  // La brume de l'horizon, comme celle du ciel (skyShader.js).
  float high = clamp(dir.y, 0.0, 1.0);
  float band = exp(-high * sqrt(high) * hazeFall);
  color = mix(color, hazeColor, max(hazeAmount * pow(1.0 - high, 3.0), band));
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Les nuages du ciel sky (les réglages du ciel peint, skyShader.js ; dans les soins : care/skyClouds.js) :
 * { mesh, startDay(day), update(dt) }. isFading : ils apparaissent en douceur (update à chaque image) ; hasSkyTones : la
 * courbe de couleurs du ciel de la ferme (gfx.js), et non celle de la scène.
 */
export function createClouds(sky, { isFading = true, hasSkyTones = false } = {}) {
  const material = new THREE.ShaderMaterial({
    name: 'Nuages',
    vertexShader: VERTEX,
    fragmentShader: hasSkyTones ? FRAGMENT.replace('#include <tonemapping_fragment>', SKY_TONES_FRAGMENT) : FRAGMENT,
    defines: hasSkyTones ? { SKY_TONES: '' } : {},
    uniforms: {
      cloudMap: { value: null },
      cloudGrain: { value: typeof document === 'undefined' ? null : terrainDetail() },
      cloudIn: { value: isFading ? 0 : 1 },
      cloudTurn: { value: 0 },
      hazeFall: sky.hazeFall ?? { value: HAZE_FALL.dull },
      ...Object.fromEntries(['cloudTime', 'cloudCrowd', 'cloudLit', 'cloudShade', 'hazeColor', 'hazeAmount', 'sunPosition'].map((k) => [k, sky[k]])),
    },
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(skyGeometry(), material);
  Object.assign(mesh, { name: 'nuages', frustumCulled: false, renderOrder: CLOUDS_ORDER, visible: false });
  loadTexture(CLOUD_SHEET, { srgb: true }).then((tex) => {
    if (!tex) return;
    material.uniforms.cloudMap.value = tex;
    mesh.visible = true;
  });
  return {
    mesh,
    startDay(day) {
      material.uniforms.cloudTurn.value = (day * DAY_TURN) % (Math.PI * 2);
    },
    update(dt) {
      const { cloudIn } = material.uniforms;
      if (mesh.visible && cloudIn.value < 1) cloudIn.value = Math.min(1, cloudIn.value + dt / FADE_IN);
    },
  };
}
