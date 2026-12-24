// La lumière calculée aux sommets, pour ce qui est mat et trop petit pour en montrer davantage : un brin d'herbe large d'un
// pixel (nearGrass.js), une carte de feuilles (treeMaterial.js). Ce sont les morceaux de shader du reste du décor (soleil et
// lampes, ciel, ombre cuite et son bleu, pied des choses), lus à chaque coin au lieu de l'être à chaque pixel de chaque
// brin, de chaque feuille : la même image, pour deux à trois fois moins cher sur un téléphone.

import * as THREE from 'three';

/** La taille de la carte du ciel, que three.js ne dit qu'au shader de pixels (WebGLProgram : generateCubeUVSize). */
function skyMapSize(height) {
  if (!height) return '';
  const maxMip = Math.log2(height) - 2;
  return `#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH ${1 / (3 * Math.max(2 ** maxMip, 7 * 16))}
#define CUBEUV_TEXEL_HEIGHT ${1 / height}
#define CUBEUV_MAX_MIP ${maxMip.toFixed(1)}`;
}

/** La lecture des ombres, sans ce que le shader de sommets déclare déjà. */
const shadowReading = () => THREE.ShaderChunk.shadowmap_pars_fragment
  .replace(/varying vec4 \w+\[[^\]]*\];/g, '')
  .replace(/struct \w+ \{[^}]*\};/g, '')
  .replace(/uniform \w+LightShadow \w+\[[^\]]*\];/g, '');

/**
 * lightHere : ce que reçoit une surface mate de normale vNormal. sun et sky se multiplient par sa couleur ; sheen, le bleu
 * du ciel dans l'ombre (farmShadows.js), s'y ajoute.
 */
const head = (skyHeight) => `#include <shadowmap_pars_vertex>
${skyMapSize(skyHeight)}
#include <packing>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <lights_pars_begin>
${shadowReading()}
struct Matte {
  vec3 diffuseColor;
};
void matteSun(const in IncidentLight sun, const in vec3 at, const in vec3 up, const in vec3 toEye, const in vec3 clear, const in Matte matte, inout ReflectedLight light) {
  light.directDiffuse += saturate(dot(up, sun.direction)) * RECIPROCAL_PI * sun.color;
}
#define RE_Direct matteSun
#define RE_IndirectDiffuse
void lightHere(out vec3 sun, out vec3 sky, out vec3 sheen) {
  vec3 normal = vNormal;
  Matte material = Matte(vec3(RECIPROCAL_PI));
  ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  #include <lights_fragment_begin>
  #include <lights_fragment_maps>
  sun = reflectedLight.directDiffuse;
  sky = (irradiance + iblIrradiance) * material.diffuseColor;
  sheen = reflectedLight.directSpecular;
}`;

/** Éclaire aux sommets la MeshStandardMaterial que three.js prépare (sh). code : GLSL, ce qu'elle fait de sun, sky et sheen. */
export function lightAtVertices(sh, code) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <shadowmap_pars_vertex>', head(sh.envMapCubeUVHeight))
    .replace('#include <fog_vertex>', `#include <fog_vertex>
{
  vec3 sun, sky, sheen;
  lightHere(sun, sky, sheen);
  ${code}
}`);
}
