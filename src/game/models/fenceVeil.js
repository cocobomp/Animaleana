// 🎥 Une clôture entre la caméra et elle s'efface, comme un mur (seeThrough.js) : seulement le bout qui la cache, ou qui
// est collé à l'objectif. Sa matière le calcule seule, à la trame : ni dessin ni matière en plus, et son ombre reste
// entière. À la première personne, en photo, vue d'en haut ou dans une vignette : rien ne s'efface.

import * as THREE from 'three';

const LENS = { gone: 2.6, whole: 2.8 }; // (m) de l'objectif : effacée, entière
const ROOM = 0.35; // (m) : la place libre autour d'elle (ou d'elle et de son cheval), en plus de sa demi-hauteur
const EDGE = 0.1; // (m) : … et le bord, en fondu (court : arrêtée, on n'en voit presque pas la trame)
const BEFORE = { part: 0.6, opens: 0.4 }; // la clôture juste devant elle reste : à moins de cette part de la place, puis le trou s'ouvre (m)

const NOBODY = new THREE.Vector4(0, 0, 0, 0);
const seen = new THREE.Vector4(); // (xyz : son milieu ; w : la place à dégager autour)
let view = null;

/** Ce que la caméra regarde : world et player, ou rien (toutes les clôtures redeviennent entières). */
export function veilFencesBefore(world, player) {
  view = world ? { world, player } : null;
}

/** Pour un dessin de cette scène : elle, ou personne (une vignette, une autre vue). */
function whoIsIn(scene) {
  if (!view?.world.watched || view.world.scene !== scene) return NOBODY;
  const { position, eyeHeight } = view.player;
  return seen.set(position.x, position.y + eyeHeight / 2, position.z, eyeHeight / 2 + ROOM);
}

const glsl = (n) => n.toFixed(2);

// (vViewPosition va du bois à l'objectif ; toLens, d'elle à l'objectif ; aside : l'écart au regard, ramené à sa distance)
const FRAGMENT = `#include <clipping_planes_fragment>
if (veiled.w > 0.0) {
  vec3 toLens = -(viewMatrix * vec4(veiled.xyz, 1.0)).xyz;
  float far = length(toLens);
  float along = dot(vViewPosition, toLens) / far;
  float aside = length(vViewPosition - toLens * along / far) * far / max(along, 0.1);
  float open = smoothstep(0.0, ${glsl(BEFORE.opens)}, far - along - veiled.w * ${glsl(BEFORE.part)});
  float room = mix(-${glsl(EDGE)}, veiled.w, open);
  float shown = min(smoothstep(room, room + ${glsl(EDGE)}, aside), smoothstep(${glsl(LENS.gone)}, ${glsl(LENS.whole)}, length(vViewPosition)));
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= shown) discard;
}`;

/** Greffe l'effacement sur une matière qui ne sert qu'à des clôtures. */
export function veilFence(m) {
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey;
  const veiled = { value: NOBODY };
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.uniforms.veiled = veiled;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 veiled;')
      .replace('#include <clipping_planes_fragment>', FRAGMENT);
  };
  m.customProgramCacheKey = () => `${beforeKey.call(m)}-veiled`;
  m.onBeforeRender = (_renderer, scene) => { veiled.value = whoIsIn(scene); };
  return m;
}
