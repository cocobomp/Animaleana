// La pierre d'un rocher : gris de granit moucheté, fissures et lichen, mousse sur le dessus. L'image du kit, vert sombre
// et lisse, n'en garde que ses clairs et ses creux. Se greffe sur une MeshStandardMaterial instanciée, avant la neige
// (snowCap.js).

// Taches par mètre : les grandes nuances, les fissures, le lichen, le grain, puis le grain fin qu'on ne voit que de près.
const SCALE = { broad: 1.4, crack: 2.3, lichen: 5.5, grain: 26, fine: 90 };
// Gris de la pierre, lichen et mousse (linéaire).
const STONE = 'vec3(0.42, 0.4, 0.37)';
const LICHEN = 'vec3(0.54, 0.53, 0.42)';
const MOSS = 'vec3(0.105, 0.135, 0.045)';

const NOISE = `
varying vec3 vRockAt;
varying float vRockUp;
float rockHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.103, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float rockNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(1.0, 0.0);
  vec4 low = vec4(rockHash(i), rockHash(i + e.xyy), rockHash(i + e.yxy), rockHash(i + e.xxy));
  vec4 high = vec4(rockHash(i + e.yyx), rockHash(i + e.xyx), rockHash(i + e.yxx), rockHash(i + 1.0));
  vec4 mid = mix(low, high, f.z);
  vec2 row = mix(mid.xz, mid.yw, f.x);
  return mix(row.x, row.y, f.y);
}`;

const FACE = `
{
  // (l'image du kit : ses creux et ses arêtes seulement)
  float relief = clamp(dot(diffuseColor.rgb, vec3(0.45, 0.2, 0.9)) * 5.0, 0.7, 1.15);
  float broad = rockNoise(vRockAt * ${SCALE.broad.toFixed(1)});
  float spots = rockNoise(vRockAt * ${SCALE.lichen.toFixed(1)} + 9.0);
  float grain = rockNoise(vRockAt * ${SCALE.grain.toFixed(1)});
  float closeUp = clamp(1.2 - 45.0 * length(fwidth(vRockAt)), 0.0, 1.0);
  float fine = mix(0.5, rockNoise(vRockAt * ${SCALE.fine.toFixed(1)}), closeUp);
  float crack = smoothstep(0.0, 0.05, abs(rockNoise(vRockAt * ${SCALE.crack.toFixed(1)} + 4.0) - 0.5) + 0.05 * (1.0 - closeUp));
  vec3 stone = ${STONE} * (0.72 + 0.4 * broad) * (0.75 + 0.28 * grain + 0.22 * fine) * (0.6 + 0.4 * crack);
  stone = mix(stone, ${LICHEN}, 0.55 * smoothstep(0.6, 0.72, spots * 0.8 + broad * 0.25));
  float moss = smoothstep(0.62, 0.86, 0.5 * vRockUp + 0.42 * broad + 0.24 * spots);
  diffuseColor.rgb = mix(stone * relief, ${MOSS} * (0.7 + 0.6 * grain), moss * 0.75);
}`;

/** Donne à material la pierre d'un vrai rocher. */
export function rockFace(material) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockAt;\nvarying float vRockUp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vRockAt = (instanceMatrix * vec4(position, 1.0)).xyz;
#else
  vRockAt = position;
#endif
vRockUp = normal.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${FACE}`);
  };
  material.customProgramCacheKey = () => 'rocher';
  return material;
}
