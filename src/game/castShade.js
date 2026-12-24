// La matière des ombres au sol des téléphones (castBlobs.js) : chaque point du sol regarde vers le soleil et compte ce que
// les capsules du corps lui cachent. L'ombre est nette sous les pieds et de plus en plus floue pour ce qui est haut.

import * as THREE from 'three';

import { MAX_PARTS } from './castParts.js';

// Flou du bord (m) : au sol, et en plus par mètre jusqu'à ce qui fait l'ombre.
export const SOFT = { ground: 0.018, perMetre: 0.055 };
const f = (v) => v.toFixed(4);

const HEAD = `#include <common>
precision highp usampler2D;
uniform usampler2D castData;
flat in int vCast;
in vec3 vSun;
float castShade() {
  float open = 1.0;
  for (int i = 0; i < ${MAX_PARTS}; i++) {
    uvec4 part = texelFetch(castData, ivec2(i, vCast), 0);
    vec2 radius = unpackHalf2x16(part.z);
    if (radius.x <= 0.0) break;
    vec2 a = unpackHalf2x16(part.x) - vSun.xy;
    vec2 ab = unpackHalf2x16(part.y) - vSun.xy - a;
    float k = clamp(-dot(a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
    vec2 up = unpackHalf2x16(part.w);
    float soft = ${f(SOFT.ground)} + ${f(SOFT.perMetre)} * max(mix(up.x, up.y, k) - vSun.z, 0.0);
    float r = mix(radius.x, radius.y, k);
    open *= smoothstep(r - soft, r + soft, length(a + ab * k));
  }
  return 1.0 - open;
}`;

const shade = (uniforms) => (sh) => {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
uniform mat3 sunFrame;
attribute vec3 castAt;
flat out int vCast;
out vec3 vSun;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vCast = gl_InstanceID;
vSun = ((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz - castAt) * sunFrame;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', HEAD)
    .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
  float inSun = 1.0;
  #if NUM_DIR_LIGHT_SHADOWS > 0
    float depth = directionalLightShadows[ 0 ].shadowIntensity;
    inSun = clamp( ( getShadowMask() - 1.0 + depth ) / max( depth, 0.01 ), 0.0, 1.0 );
  #endif
  gl_FragColor = vec4( color, opacity * castShade() * inSun );`);
};

/** uniforms : castData (texture des capsules, une ligne par corps) et sunFrame (repère du soleil, en colonnes). */
export function castMaterial(uniforms) {
  const material = new THREE.ShadowMaterial({
    color: 0x1c2738, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = shade(uniforms);
  material.customProgramCacheKey = () => 'cast-shade';
  return material;
}
