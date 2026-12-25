// Mèches des ados (cartes transparentes du GLB) : bords fondus et reflet le long des cheveux.
// - Deux passes : le cœur des mèches, opaque (il écrit la profondeur) ; puis leur frange, mêlée à ce qu'il y a derrière.
//   Un seuil seul découpait les mèches en marches d'escalier ; mêlées sans profondeur, les cartes se traversaient.
// - Reflet : une bande claire en travers des cheveux (Kajiya-Kay), qui tourne avec la tête et se casse en mèches, au lieu
//   de la plaque grise d'une surface lisse.
import * as THREE from 'three';

/** Couverture à partir de laquelle un pixel est dans le cœur opaque de la mèche. */
const CORE = 0.5;
/** Couverture en dessous de laquelle rien n'est dessiné. */
const FAINT = 0.03;
/** Part de lumière perdue entre les cheveux, au sommet du crâne. */
const CROWN_SHADE = 0.45;
/** Bord de la peau à contre-jour (rouge, vert, bleu). */
const SKIN_RIM = 'vec3(0.26, 0.11, 0.07)';

/** Couleurs et éclairage : tangente des cheveux (posée après la normale) et reflet, dans l'éclairage direct. */
export const HAIR_LIGHT_PARS = /* glsl */ `
vec3 hairTangent = vec3(0.0);
float hairStrand = 1.0; // clarté du cheveu dans sa mèche : le reflet suit les cheveux peints
vec3 hairShine(vec3 n, vec3 v, vec3 l, vec3 base) {
  vec3 h = normalize(l + v);
  float t1 = dot(normalize(hairTangent + n * 0.12), h);
  float t2 = dot(normalize(hairTangent - n * 0.1), h);
  float fine = pow(max(0.0, 1.0 - t1 * t1), 60.0);
  float wide = pow(max(0.0, 1.0 - t2 * t2), 14.0);
  float lit = smoothstep(-0.1, 0.5, dot(n, l));
  // (le reflet garde la couleur des cheveux : presque blanc, il faisait sur le crâne une plaque de peau nue)
  return ((vec3(0.0065, 0.0055, 0.0045) + base * 0.12) * fine + base * 0.1 * wide) * lit * min(1.5, hairStrand);
}
`;

/** Après la normale : les cheveux tombent — du sommet du crâne vers l'arrière, puis vers le bas. */
export const HAIR_TANGENT = /* glsl */ `
if (skinHairK > 0.01) {
  vec3 hairDown = (viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz;
  vec3 along = hairDown - normal * dot(hairDown, normal);
  hairTangent = normalize(along + vec3(1e-4));
  // (en haut du crâne, les cheveux se font de l'ombre entre eux ; éclairés comme une peau lisse, ils faisaient une calvitie)
  diffuseColor.rgb *= 1.0 - ${CROWN_SHADE.toFixed(2)} * skinHead * skinHairK * smoothstep(0.1, 0.9, -dot(normal, hairDown));
}`;

/**
 * Après l'éclairage : le reflet du ciel, un anneau doux en haut du crâne et sur l'arrondi d'une queue de cheval, cassé en
 * mèches. Il se voit de partout, même dos au soleil (clothSky : la lumière du ciel, avatarCloth.js).
 */
export const HAIR_SKY = /* glsl */ `
if (skinHairK > 0.01) {
  vec3 hairUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float along = dot(hairTangent, normalize(hairUp + normalize(vViewPosition)));
  float ring = pow(max(0.0, 1.0 - along * along), 16.0) * smoothstep(-0.2, 0.7, dot(normal, hairUp));
  reflectedLight.indirectSpecular += skinHairK * 0.6 * ring * hairStrand * hairStrand * softSky(0.1) * (vec3(0.015) + diffuseColor.rgb);
}
#if NUM_DIR_LIGHTS > 0
if (uFine * skinHead > 0.0) {
  // Peau et cheveux du crâne face à un soleil bas (pas les mèches : vues par la tranche, elles faisaient un trait clair).
  vec3 rimTint = ${SKIN_RIM} * skinAmount + (vec3(0.02) + diffuseColor.rgb) * skinHairK;
  reflectedLight.directDiffuse += directLight.color * rimTint * (uFine * backRim(nonPerturbedNormal, normalize(vViewPosition), directLight.direction));
}
#endif`;

/**
 * Prépare la matière des mèches (cœur opaque) et renvoie celle de leur frange, à dessiner sur la même géométrie. Les
 * uniformes de teinte sont communs : changer de couleur change les deux.
 */
export function softHairEdge(hair) {
  hair.alphaTest = CORE;
  hair.alphaToCoverage = false;
  const edge = hair.clone();
  edge.userData = {};
  edge.alphaTest = FAINT;
  edge.transparent = true;
  edge.depthWrite = false;
  edge.depthFunc = THREE.LessDepth; // (rien là où le cœur est déjà dessiné)
  const compile = hair.onBeforeCompile;
  edge.onBeforeCompile = (shader, renderer) => {
    compile.call(hair, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
  diffuseColor.a = smoothstep(0.0, ${CORE.toFixed(2)}, diffuseColor.a);`);
  };
  edge.customProgramCacheKey = () => `${hair.customProgramCacheKey()}-edge`;
  return edge;
}

/** Frange des mèches de mesh : même géométrie, mêmes os. */
export function hairEdgeMesh(mesh, material) {
  const edge = new THREE.SkinnedMesh(mesh.geometry, material);
  edge.name = `${mesh.name}Edge`;
  edge.bindMode = mesh.bindMode;
  edge.bind(mesh.skeleton, mesh.bindMatrix);
  edge.castShadow = false;
  edge.receiveShadow = true;
  edge.frustumCulled = false;
  edge.boundingSphere = mesh.boundingSphere;
  edge.renderOrder = 1;
  edge.position.copy(mesh.position);
  edge.quaternion.copy(mesh.quaternion);
  edge.scale.copy(mesh.scale);
  return edge;
}
