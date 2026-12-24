// Yeux du mouton et de la chèvre réalistes (sheepReal.js, goatReal.js) : deux vrais globes, à pupille horizontale, sous
// des paupières en relief. Avant, l'œil était une tache de la photo de la peau (45 pixels), grise ou cernée de blanc.
//
// La place, la direction du regard et le rayon viennent du GLB (eyeBall, écrit par tools/ruminants/tete/affiner.py, qui
// creuse aussi les orbites). La forme est faite ici, une fois par modèle, et l'iris est peint par le shader : aucune
// image, net même en gros plan. Le maillage est rigide, porté par l'os de la tête : il grandit avec elle (agneau).

import * as THREE from 'three';

import { giveLid } from './eyeBlink.js';
import { softenAlbedo } from './ruminantLook.js';

const TURNS = 14;
const GLOBE_RINGS = 4;
/** Globe découvert (rad, depuis l'axe du regard) : le reste est derrière les paupières. */
const GLOBE_OPEN = 1.35;
/** Fente des paupières (× rayon) : demi-largeur, demi-hauteur en haut et en bas. */
const SLIT = { half: 0.95, up: 0.46, down: 0.5 };
/** La tête s'évase vers le haut à l'endroit de l'œil : la peau recule sous lui et avance au-dessus. */
const FLARE = 0.42;
/**
 * Paupière, du bord de l'œil à la peau : agrandissement de la fente, hauteur sur le globe (× rayon, sur l'axe du
 * regard ; null : posée sur le globe), teinte (0 bord sombre et humide, 1 robe).
 */
const LID = [
  { grow: 1, over: 1.03, tint: 0 },
  { grow: 1.1, over: 1.13, tint: 0.3 },
  { grow: 1.34, over: 1.12, tint: 0.7 },
  { grow: 1.8, lift: 0.38, tint: 1 },
  { grow: 2.3, lift: -0.2, tint: 1 },
];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Géométrie des deux yeux dans le repère de l'animal ; eyeBall : [x, y, z, regard x, y, z, rayon] de l'œil gauche. */
export function ruminantEyeGeometry(eyeBall) {
  const [cx, cy, cz, lx, ly, lz, r] = eyeBall;
  const position = [];
  const normal = [];
  const local = [];
  const tint = [];
  const index = [];
  for (const side of [1, -1]) {
    const axis = V(lx * side, ly, lz).normalize();
    // (across : vers le nez pour les deux yeux ; la fente descend un peu vers le nez)
    const across = V(0, 1, 0).cross(axis).normalize().multiplyScalar(-side);
    const up = V(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
    across.applyAxisAngle(axis, -0.16 * side);
    up.applyAxisAngle(axis, -0.16 * side);
    const centre = V(cx * side, cy, cz);
    const add = (a, b, c, n, t) => {
      const p = centre.clone().addScaledVector(across, a * r).addScaledVector(up, b * r).addScaledVector(axis, c * r);
      const nn = across.clone().multiplyScalar(n[0]).addScaledVector(up, n[1]).addScaledVector(axis, n[2]).normalize();
      position.push(p.x, p.y, p.z);
      normal.push(nn.x, nn.y, nn.z);
      local.push(a, b, c);
      tint.push(t);
      return position.length / 3 - 1;
    };
    const face = (a, b, c) => index.push(...(side > 0 ? [a, c, b] : [a, b, c]));
    const band = (inner, outer) => {
      for (let k = 0; k < TURNS; k++) {
        const m = (k + 1) % TURNS;
        face(inner[k], outer[k], outer[m]);
        face(inner[k], outer[m], inner[m]);
      }
    };
    const angles = Array.from({ length: TURNS }, (_, k) => (k / TURNS) * Math.PI * 2);
    // Globe (tint −1).
    const top = add(0, 0, 1, [0, 0, 1], -1);
    let before = null;
    for (let ring = 1; ring <= GLOBE_RINGS; ring++) {
      const open = (GLOBE_OPEN * ring) / GLOBE_RINGS;
      const row = angles.map((t) => {
        const d = [Math.cos(t) * Math.sin(open), Math.sin(t) * Math.sin(open), Math.cos(open)];
        return add(...d, d, -1);
      });
      if (before) band(before, row);
      else for (let k = 0; k < TURNS; k++) face(top, row[k], row[(k + 1) % TURNS]);
      before = row;
    }
    // Paupières.
    before = null;
    for (const { grow, over, lift, tint: t } of LID) {
      const row = angles.map((a) => {
        const x = Math.cos(a) * SLIT.half * grow;
        const y = Math.sin(a) * (Math.sin(a) > 0 ? SLIT.up : SLIT.down) * (grow > 1.5 ? grow * 1.15 : grow);
        const d2 = x * x + y * y;
        const z = lift === undefined ? Math.sqrt(Math.max(0.02, over * over - d2)) : lift + y * FLARE;
        // (la paupière est un bourrelet : sa normale s'ouvre vers l'extérieur)
        return add(x, y, z, [x * 0.7, y * 0.9, lift === undefined ? z : 1.1], t);
      });
      if (before) band(before, row);
      before = row;
    }
  }
  const geo = new THREE.BufferGeometry();
  const put = (name, data, size) => geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  put('position', position, 3);
  put('normal', normal, 3);
  put('eyeLocal', local, 3);
  put('eyeTint', tint, 1);
  geo.setIndex(index);
  geo.userData.shared = true;
  return geo;
}

const EYE_FRAG = /* glsl */ `
float eGlobe = 1.0 - step(-0.5, vEyeTint);
{
  float rho = length(vEyeLocal.xy);
  float turn = atan(vEyeLocal.y, vEyeLocal.x);
  // iris ambre : stries rayonnées, bord sombre ; pupille horizontale à coins ronds ; blanc de l'œil brun, à peine visible
  float ray = 0.5 + 0.25 * sin(turn * 23.0 + sin(turn * 7.0) * 2.0) + 0.25 * sin(turn * 41.0 + 1.7);
  vec3 iris = mix(eIris * 0.62, eIris * 1.25, ray * smoothstep(0.9, 0.35, rho));
  iris *= mix(1.0, 0.25, smoothstep(0.62, 0.8, rho));
  vec3 globe = mix(iris, vec3(0.09, 0.06, 0.045), smoothstep(0.76, 0.86, rho));
  vec2 slot = max(abs(vEyeLocal.xy) - vec2(0.3, 0.035), 0.0);
  globe = mix(vec3(0.006, 0.006, 0.009), globe, smoothstep(0.1, 0.135, length(slot)));
  // ombre de la paupière du haut
  globe *= mix(0.35, 1.0, smoothstep(0.62, 0.2, vEyeLocal.y));
  vec3 lid = mix(eSkin, eCoat, smoothstep(0.25, 0.95, vEyeTint));
  diffuseColor.rgb = mix(lid, globe, eGlobe);
  // reflet du ciel, haut placé ; de loin, jamais plus petit qu'un pixel (sinon un point noir dans la tête)
  float px = min(0.42, 0.6 * max(length(dFdx(vEyeLocal.xy)), length(dFdy(vEyeLocal.xy))));
  float glint = 1.0 - smoothstep(max(0.07, px * 0.6), max(0.13, px * 1.5), length(vEyeLocal.xy - vec2(0.2, 0.27)));
  totalEmissiveRadiance += vec3(0.75) * glint * eGlobe;
}`;

/** Matière des yeux : coat (couleur de la robe autour de l'œil), iris. */
export function ruminantEyeMaterial(coat, iris = 0xa8854a) {
  const c = new THREE.Color(coat);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // (bord des paupières : peau nue, sombre ; brun rosé sur une face blanche)
  const skin = c.clone().multiplyScalar(0.35).lerp(new THREE.Color(0x4a332b), 0.3 + 0.5 * Math.min(1, lum * 1.4));
  const uniforms = { eCoat: { value: softenAlbedo(c) }, eSkin: { value: skin }, eIris: { value: new THREE.Color(iris) } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, name: 'ruminant_eye' });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 eyeLocal;\nattribute float eyeTint;\nvarying vec3 vEyeLocal;\nvarying float vEyeTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeLocal = eyeLocal;\nvEyeTint = eyeTint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 eCoat;\nuniform vec3 eSkin;\nuniform vec3 eIris;\nvarying vec3 vEyeLocal;\nvarying float vEyeTint;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${EYE_FRAG}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.35, 0.85, smoothstep(0.0, 0.4, vEyeTint)), 0.12, eGlobe);');
  };
  mat.customProgramCacheKey = () => 'ruminant-eye-v2';
  mat.userData.eyeUniforms = uniforms;
  return mat;
}

/**
 * Pose les yeux sur l'os de la tête : shape garde la géométrie (partagée par gabarit), rise est la hauteur dont les
 * membres de la race montent la tête. null si le GLB ne donne pas de globe.
 */
export function addRuminantEyes({ eyeBall, shape, headBone, headInverse, coat, iris }) {
  if (!eyeBall) return null;
  shape.eyeGeo ??= ruminantEyeGeometry([eyeBall[0], eyeBall[1] + shape.rise, ...eyeBall.slice(2)]);
  const span = new THREE.Vector2(eyeBall[1] + shape.rise, eyeBall[6]);
  const eyes = new THREE.Mesh(shape.eyeGeo, giveLid(ruminantEyeMaterial(coat, iris), { coat, span, mask: 'eGlobe' }));
  eyes.name = 'ruminant_eyes';
  eyes.receiveShadow = false;
  headInverse.decompose(eyes.position, eyes.quaternion, eyes.scale);
  headBone.add(eyes);
  return eyes;
}
