// L'ombre du sol, cuite (téléphone). Chaque fois que la carte d'ombre de la ferme est refaite (farmShadows.js), le terrain
// est dessiné une fois, vu du soleil, avec le soin qu'une image ne peut pas se payer : en chaque point, on cherche à quelle
// distance se trouve ce qui lui cache le soleil, puis on lit la carte sur un rond d'autant plus large. L'ombre d'un mur est
// nette à son pied et s'adoucit vers le faîte du toit.
// Ensuite, tout ce qui touche le sol (le pré, le sable, les brins) lit cette image une seule fois, au lieu de quatre lectures
// de la carte : plus doux, et moins cher. Ce qui est plus haut garde la carte.

import * as THREE from 'three';

const SIZE = 1024;
/** Demi-largeur (m) du bord d'une ombre : au plus près, puis par mètre jusqu'à ce qui la fait, et au plus. */
const SOFT = { least: 0.04, perMetre: 0.03, most: 0.32 };
// Lectures par point : pour trouver ce qui fait l'ombre, puis pour l'ombre.
const TAPS = { search: 10, shade: 16 };
// (m, le long du rayon) Plus près que cela, rien ne fait d'ombre au sol ; pour la recherche : un pas de la carte grossière.
const NEAREST = { shade: 0.05, search: 0.9 };
// (m) L'ombre à hauteur de brin d'herbe : ce qui est plus bas (un pas de porte, une bordure) n'en fait pas là-haut.
const BLADE = 0.22;
/** Hauteur du sol dans l'image (m) : ± span autour de celle du joueur, elle-même arrondie à step près. */
const LEVEL = { span: 4, step: 0.5 };
/** Où l'ombre du sol laisse la place à celle à hauteur de brin, puis à la carte (m au-dessus du sol). */
const REACH = { ground: [0.05, 0.12], blade: [0.35, 0.5] };
/** L'image, dans les matières (un tableau : three.js recopie les autres textures à chaque matière). */
const NAME = 'groundShade';
const f = (v) => v.toFixed(4);

const VERTEX = `
varying vec4 vAt;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vAt = vec4(gl_Position.xyz * 0.5 + 0.5, (modelMatrix * vec4(position, 1.0)).y);
}`;

const FRAGMENT = `
uniform sampler2D tFar; // (la carte, grossière : 256 pas de profondeur)
uniform highp sampler2DShadow tShadow;
uniform vec2 uMetre; // (un mètre, en parts de la carte)
uniform vec3 uBias; // (parts de profondeur) : au sol, à hauteur de brin, pour la recherche
uniform float uRange; // (m)
uniform float uLevel; // (m)
varying vec4 vAt;
vec2 disc(int i, float n, float turn) {
  float a = float(i) * 2.39996 + turn;
  return sqrt((float(i) + 0.5) / n) * vec2(cos(a), sin(a)) * uMetre;
}
void main() {
  float turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  float away = 0.0;
  float found = 0.0;
  for (int i = 0; i < ${TAPS.search}; i++) {
    float z = texture2D(tFar, vAt.xy + disc(i, ${f(TAPS.search)}, turn) * ${f(SOFT.most)}).r * 0.99609;
    float hides = step(z, vAt.z - uBias.z);
    away += (vAt.z - z) * hides;
    found += hides;
  }
  float wide = clamp(${f(SOFT.least)} + ${f(SOFT.perMetre)} * uRange * away / max(found, 1.0), ${f(SOFT.least)}, ${f(SOFT.most)});
  vec2 lit = vec2(0.0);
  for (int i = 0; i < ${TAPS.shade}; i++) {
    vec2 at = vAt.xy + disc(i, ${f(TAPS.shade)}, turn) * wide;
    lit += vec2(texture(tShadow, vec3(at, vAt.z - uBias.x)), texture(tShadow, vec3(at, vAt.z - uBias.y)));
  }
  lit /= ${f(TAPS.shade)};
  gl_FragColor = vec4(lit.x, (vAt.w - uLevel) / ${f(LEVEL.span * 2)} + 0.5, lit.y, uLevel / ${f(LEVEL.step * 255)} + 0.50196);
}`;

/** Déclare l'image cuite dans les matières de la ferme (GLSL). */
export const GROUND_SHADE_HEAD = `uniform sampler2D ${NAME}[ 1 ];`;

/**
 * GLSL : remplace la lecture de la carte (taps, qui remplit shadow) par celle de l'image cuite, pour ce qui est couché au
 * ras du sol. shadowCoord : la place dans la carte.
 */
export const readGroundShade = (taps) => `
      float gsMap = 1.0;
      #if defined( STANDARD ) && ! defined( FLAT_SHADED )
        if ( dot( normalize( vNormal ), viewMatrix[ 1 ].xyz ) > 0.5 ) {
          vec4 cooked = textureLod( ${NAME}[ 0 ], shadowCoord.xy, 0.0 );
          float gsLevel = floor( cooked.a * 255.0 - 127.5 ) * ${f(LEVEL.step)} + ( cooked.g - 0.5 ) * ${f(LEVEL.span * 2)};
          float gsAbove = cameraPosition.y - dot( viewMatrix[ 1 ].xyz, vViewPosition ) - gsLevel;
          shadow = mix( cooked.r, cooked.b, smoothstep( ${f(REACH.ground[0])}, ${f(REACH.ground[1])}, gsAbove ) );
          gsMap = smoothstep( ${f(REACH.blade[0])}, ${f(REACH.blade[1])}, gsAbove );
        }
      #endif
      if ( gsMap > 0.0 ) {
        float gsCooked = shadow;
        ${taps}
        shadow = mix( gsCooked, shadow, gsMap );
      }`;

/** Les matières de three.js qui reçoivent des ombres trouvent l'image cuite (texture) en se compilant. */
function shareWithMaterials(texture) {
  for (const name of ['lambert', 'phong', 'standard', 'physical', 'toon', 'shadow']) THREE.ShaderLib[name].uniforms[NAME] = { value: [texture] };
}

export class GroundShade {
  /** renderer : celui de la ferme ; map : la carte d'ombre, { coarse } sa couleur et { depth } sa profondeur, comparée. */
  constructor(renderer, { coarse, depth }) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false });
    this.target.texture.name = 'ombre-du-sol';
    renderer.initRenderTarget?.(this.target);
    shareWithMaterials(this.target.texture);
    const [uMetre, uBias] = [new THREE.Vector2(), new THREE.Vector3()];
    this.material = new THREE.ShaderMaterial({
      name: 'Ombre du sol',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { tFar: { value: coarse }, tShadow: { value: depth }, uMetre: { value: uMetre }, uBias: { value: uBias }, uRange: { value: 1 }, uLevel: { value: 0 } },
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
  }

  /** Cuit l'ombre du terrain ground (Mesh) sous la lumière sun, dont la carte vient d'être dessinée. */
  cook(ground, sun) {
    if (!ground) return;
    const { renderer, mesh } = this;
    const { camera } = sun.shadow;
    const u = this.material.uniforms;
    const range = camera.far - camera.near;
    const height = (sun.position.y - sun.target.position.y) / sun.position.distanceTo(sun.target.position);
    mesh.geometry = ground.geometry;
    mesh.matrix.copy(ground.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
    u.uMetre.value.set(1 / (camera.right - camera.left), 1 / (camera.top - camera.bottom));
    u.uBias.value.set(NEAREST.shade, NEAREST.shade + BLADE / Math.max(height, 0.15), NEAREST.search).divideScalar(range);
    u.uRange.value = range;
    u.uLevel.value = Math.round(sun.target.position.y / LEVEL.step) * LEVEL.step;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(was);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
