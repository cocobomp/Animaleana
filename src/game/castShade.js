// La matière des ombres au sol des téléphones (castBlobs.js) : chaque point du sol regarde vers le soleil et compte ce que
// les capsules du corps lui cachent. L'ombre est nette sous les pieds et de plus en plus floue pour ce qui est haut.
// Dans la même boucle, il regarde aussi le ciel au-dessus de lui : tout près des pieds et sous le ventre, le corps en cache
// une part, et le sol s'assombrit (le contact). C'est ce qui pose un animal au sol sous la pluie, à l'ombre ou la nuit.

import * as THREE from 'three';

import { MAX_PARTS } from './castParts.js';
import { gfx } from './gfx.js';

// Flou du bord (m) : au sol, et en plus par mètre jusqu'à ce qui fait l'ombre.
export const SOFT = { ground: 0.018, perMetre: 0.055 };
// Une jambe cache surtout le ciel par le bas : on la regarde à cette hauteur, en part de la distance à son pied.
const LOOK_UP = 0.7;
// Le contact s'arrête à cette part du ciel cachée, puis au bord de sa place (en part de sa demi-largeur) : sans cela, le sol
// clair, sous la brume, montrait un tapis sombre aux coins ronds.
const FAINT = 0.1;
const EDGE = 0.4;
const f = (v) => v.toFixed(4);

const HEAD = `#include <common>
precision highp usampler2D;
uniform usampler2D castData;
uniform vec3 upInSun;
uniform float sunShare;
uniform float uFine;
flat in int vCast;
flat in vec2 vShare;
flat in vec2 vRoom;
in vec3 vSun;
in vec2 vSpot;
float skyBehind(vec3 a, vec3 ab, vec2 radius) {
  float long2 = max(dot(ab, ab), 1e-5);
  float rise = ${f(LOOK_UP)} * length(a + ab) + radius.y;
  float k = clamp((rise * dot(ab, upInSun) - dot(a, ab)) / long2, 0.0, 1.0);
  vec3 d = a + ab * k;
  float r = mix(radius.x, radius.y, k);
  float away = max(length(d), r);
  return max(dot(d, upInSun), 0.0) * r * min(away, r + 0.5 * sqrt(long2)) / (away * away * away);
}
vec2 bodyShade(float contact) {
  vec2 open = vec2(1.0);
  for (int i = 0; i < ${MAX_PARTS}; i++) {
    uvec4 part = texelFetch(castData, ivec2(i, vCast), 0);
    vec2 radius = unpackHalf2x16(part.z);
    if (radius.x > 0.0) {
      vec2 up = unpackHalf2x16(part.w);
      vec3 a = vec3(unpackHalf2x16(part.x), up.x) - vSun;
      vec3 ab = vec3(unpackHalf2x16(part.y), up.y) - vSun - a;
      float k = clamp(-dot(a.xy, ab.xy) / max(dot(ab.xy, ab.xy), 1e-5), 0.0, 1.0);
      float soft = ${f(SOFT.ground)} + ${f(SOFT.perMetre)} * max(a.z + ab.z * k, 0.0);
      float r = mix(radius.x, radius.y, k);
      open.x *= smoothstep(r - soft, r + soft, length(a.xy + ab.xy * k));
      if (contact > 0.0) open.y *= 1.0 - skyBehind(a, ab, radius);
    }
  }
  return vec2(1.0 - open.x, max(0.0, 1.0 - ${f(FAINT)} - open.y) / ${f(1 - FAINT)});
}`;

// (across et along : les deux directions du sol où se mesure la place du contact, castBlobs.js)
const PLACE = `#include <begin_vertex>
vCast = gl_InstanceID;
vShare = castShare;
vRoom = castRoom.zw;
vec3 castAway = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz - castAt;
vSun = castAway * sunFrame;
vec2 across = sunFrame[0].xz;
vSpot = vec2(dot(castAway.xz, across), dot(castAway.xz, vec2(-across.y, across.x))) - castRoom.xy;`;

// La lumière du sol, sans le corps : le soleil (sunShare, là où il arrive) et le ciel (le reste). hid : ce qu'il en manque.
const SHADE = `
  float inSun = 1.0;
  #if NUM_DIR_LIGHT_SHADOWS > 0
    float depth = directionalLightShadows[ 0 ].shadowIntensity;
    inSun = clamp( ( getShadowMask() - 1.0 + depth ) / max( depth, 0.01 ), 0.0, 1.0 );
  #endif
  vec2 toEdge = vRoom - abs( vSpot );
  float contact = uFine * vShare.y * smoothstep( 0.0, ${f(EDGE)} * min( vRoom.x, vRoom.y ), min( toEdge.x, toEdge.y ) );
  vec2 hid = bodyShade( contact ) * vec2( vShare.x, contact );
  vec2 light = vec2( sunShare * inSun, 1.0 - sunShare );
  gl_FragColor = vec4( color * ( 1.0 - hid.y ), dot( light, hid ) / ( light.x + light.y ) );`;

const shade = (uniforms) => (sh) => {
  Object.assign(sh.uniforms, uniforms, { uFine: gfx.fine });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
uniform mat3 sunFrame;
attribute vec3 castAt;
attribute vec2 castShare;
attribute vec4 castRoom;
flat out int vCast;
flat out vec2 vShare;
flat out vec2 vRoom;
out vec3 vSun;
out vec2 vSpot;`)
    .replace('#include <begin_vertex>', PLACE);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', HEAD)
    .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', SHADE);
};

/**
 * uniforms : castData (texture des capsules, une ligne par corps), sunFrame (repère du soleil, en colonnes), upInSun (le
 * haut du monde dans ce repère) et sunShare (part du soleil dans la lumière du sol, 0 à 1). Sa couleur : castBlobs.js.
 */
export function castMaterial(uniforms) {
  const material = new THREE.ShadowMaterial({
    depthWrite: false, fog: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = shade(uniforms);
  material.customProgramCacheKey = () => 'cast-shade-v2';
  return material;
}
