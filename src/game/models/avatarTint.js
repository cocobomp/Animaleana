// Teinture des ados (avatarTeen.js) : chaque pixel du GLB est un détail neutre (plis, mailles, mèches) et un masque dit
// de quelle région il vient (tools/personnage-reel/ado.py) ; la couleur choisie multiplie ce détail. Rien n'est
// recalculé sur le processeur : changer une couleur ne change que des uniformes, et une seule texture sert à tout.
// Masque (rangé dans la texture d'occlusion du GLB) : corps R haut, V bas, B chaussures ; tête et mèches R cheveux, V
// brillance (tête : avatarSkin.js) ;
// rien : peau ; R et B ensemble : inchangé (yeux, dents, tee-shirt blanc sous une veste).
// aZone (avatarOutfit.js) : x bras et poitrine (ce que couvre un manteau), y jambe, z main (sur la tête : écart au milieu), w hauteur au repos / ZONE_HEIGHT.
import * as THREE from 'three';

import { CLOTH_AROUND, CLOTH_DARK, CLOTH_HEAD, CLOTH_LIGHT, CLOTH_NORMAL, CLOTH_ROUGHNESS, clothUniforms } from './avatarCloth.js';
import { HAIR_SKY } from './avatarHairCards.js';
import { RIDING, WESTERN, WINTER } from './avatarTeen.js';
import { SKIN_FINISH, SKIN_HEAD, SKIN_ROUGHNESS, SKIN_NORMAL, skinLights } from './avatarSkin.js';

/** Hauteur (m) qui vaut 1 dans aZone.w. */
export const ZONE_HEIGHT = 2;
/** Haut des bottes d'équitation (m, au repos) : juste sous le genou. */
export const BOOT_TOP = 0.385;

const WHITE = new THREE.Color(1, 1, 1);
const SKIN_RELIEF = 0.75;
// Peau choisie plus claire que celle d'origine : les reflets peints d'une peau foncée, multipliés, devenaient blancs.
const SKIN_SOFT = 0.75;
const luminance = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// Une couleur choisie est un peu assombrie : au soleil, le vêtement retrouve ainsi la couleur de sa pastille.
const CHOSEN = 0.72;
const QUILT = 0.062; // hauteur d'un boudin de la doudoune (m)
const PLAID = 0.056; // côté d'un carreau de la chemise western (m)

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D tintMask;
uniform vec3 tintR, tintG, tintB, tintSkin, tintBoot, tintGlove;
uniform vec4 tintSwitch; // x manches longues, y bottes, z gants, w doudoune
uniform float tintPlaid; // chemise à carreaux
uniform vec3 tintLight, tintDark; // ses raies
uniform float tintGain;
uniform vec3 tintCloth; // couleur du haut, pour l'encolure (la poitrine est dans la matière de la tête)
uniform float tintNeck;
uniform float tintSoft; // pantalon lisse (culotte) : délavures et plis du jean estompés
uniform float tintSkinSoft; // peau éclaircie : contrastes de la texture d'origine estompés
varying vec4 vZone;
varying vec3 vRest; // place au repos (m), pour que les carreaux suivent le tissu
float tintLeather = 0.0;
float tintQuilt = 0.0;
${SKIN_HEAD}${CLOTH_HEAD}`;

const FRAGMENT_COLOR = /* glsl */ `
{
  vec3 m = texture2D(tintMask, vMapUv).rgb;
  float keep = min(m.r, m.b);
  // (mèches : au bord de la zone gardée — les cils —, le masque à moitié mêlé laissait un trait blanc)
  keep *= mix(1.0, step(0.95, keep), skinHair);
  float r = mix(m.r - keep, 1.0 - keep, skinHair);
  float b = (m.b - keep) * (1.0 - skinHair);
  float g = m.g * (1.0 - skinHead);
  float s = max(0.0, 1.0 - r - g - b - keep);
  float y = vZone.w * ${ZONE_HEIGHT.toFixed(1)};
  float sleeve = tintSwitch.x * step(0.5, vZone.x) * (s + keep);
  float glove = tintSwitch.z * smoothstep(0.45, 0.6, vZone.z);
  float boot = tintSwitch.y * step(0.5, vZone.y) * smoothstep(${(BOOT_TOP + 0.003).toFixed(3)}, ${(BOOT_TOP - 0.003).toFixed(3)}, y);
  vec3 detail = diffuseColor.rgb / tintGain;
  vec3 tint = tintR * r + tintG * g + tintB * b + tintSkin * s + vec3(keep);
  tint = mix(tint, tintR, sleeve);
  tint = mix(tint, tintGlove, glove);
  tint = mix(tint, tintBoot, boot);
  // Encolure ronde : plus haute sur les côtés.
  float neck = tintNeck + 2.2 * vZone.z * vZone.z;
  float collar = step(0.5, tintNeck) * step(1.19, y) * step(0.5, vZone.x) * s * smoothstep(neck + 0.002, neck - 0.002, y);
  tint = mix(tint, tintCloth, collar);
  // Étoffe (avatarCloth.js) : pas la peau, ni les cheveux, ni le cuir.
  clothK = max(max(r * (1.0 - skinHead) * (1.0 - skinHair), g), max(sleeve, collar)) * (1.0 - max(glove, boot));
  detail = mix(detail, clothDetail(detail, ${CLOTH_AROUND}, vMapUv, ${CLOTH_DARK}, g), clothK);
  detail = mix(detail, vec3(1.0), max(0.75 * max(max(boot, sleeve), collar), max(tintSoft * g, tintSkinSoft * s)));
  detail *= 1.0 - 0.25 * collar * smoothstep(0.0025, 0.0, abs(y - neck + 0.012));
  // Revers de la botte : une couture sombre sous le bord.
  detail *= 1.0 - 0.45 * boot * smoothstep(0.004, 0.0, abs(y - ${(BOOT_TOP - 0.022).toFixed(3)}));
  tintLeather = boot;
  float cloth = max(r, sleeve) * (1.0 - glove) * tintSwitch.w;
  if (cloth > 0.0) {
    float k = fract(y / ${QUILT.toFixed(3)});
    float seam = min(k, 1.0 - k);
    detail = mix(detail, vec3(1.0), 0.7 * cloth);
    detail *= 1.0 - 0.34 * cloth * smoothstep(0.2, 0.0, seam);
    tintQuilt = cloth * (k - 0.5) * 2.0;
  }
  // Chemise à carreaux : de larges bandes sombres croisées et une fine raie claire, sur la face que l'on regarde.
  float shirt = max(r, sleeve) * (1.0 - glove) * tintPlaid;
  if (shirt > 0.0) {
    vec3 side = abs(cross(dFdx(vRest), dFdy(vRest)));
    vec2 p = vec2(side.x > side.z ? vRest.z : vRest.x, vRest.y) / ${PLAID.toFixed(3)};
    vec2 blur = max(fwidth(p), vec2(0.02));
    vec2 k = abs(fract(p) - 0.5);
    vec2 band = 1.0 - smoothstep(vec2(0.2) - blur, vec2(0.2) + blur, k);
    vec2 line = 1.0 - smoothstep(vec2(0.025), vec2(0.025) + blur, abs(k - 0.36));
    float near = 1.0 - smoothstep(0.25, 0.7, max(blur.x, blur.y));
    vec3 cloth2 = mix(tint, tintDark, 0.42 * (band.x + band.y) * mix(0.8, 1.0, near));
    cloth2 = mix(cloth2, tintLight, 0.6 * max(line.x, line.y) * near);
    tint = mix(tint, cloth2, shirt);
    detail = mix(detail, vec3(1.0), 0.45 * shirt);
  }
  diffuseColor.rgb = detail * (tint + clothLift(tint, max(clothK, 0.6 * max(skinHair, skinHead) * r)));
${SKIN_FINISH}
}
`;

function patch(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aZone;\nattribute vec3 aRest;\nvarying vec4 vZone;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = aZone;\nvRest = aRest;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_HEAD}`)
      .replace('#include <lights_physical_pars_fragment>', skinLights())
      .replace('#include <map_fragment>', `#include <map_fragment>${FRAGMENT_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, tintLeather);\nroughnessFactor = mix(roughnessFactor, 0.6, abs(tintQuilt));${CLOTH_ROUGHNESS}${SKIN_ROUGHNESS}`)
      // Boudins : la normale s'incline vers le haut en haut du boudin, vers le bas en bas.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(normal + normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * tintQuilt * 0.55);${CLOTH_NORMAL}${SKIN_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${CLOTH_LIGHT}${HAIR_SKY}`);
  };
  material.customProgramCacheKey = () => 'avatarTint-cloth';
}

const chosen = (hex) => new THREE.Color(hex).multiplyScalar(CHOSEN);
const mean = (rgb) => (rgb ? new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace) : WHITE.clone());

/** Matière d'un ado à partir de celle du GLB. part : 'body', 'head' ou 'hair' ; tint : scene.extras.rbx.tint. */
export function tintMaterial(source, part, tint) {
  const m = source.clone();
  const mask = source.aoMap;
  m.aoMap = null;
  m.metalness = 0;
  // Peau d'ado : le grain et les rides de la carte d'origine, adoucis.
  if (part === 'head') m.normalScale.multiplyScalar(SKIN_RELIEF);
  for (const t of [m.map, m.normalMap, mask]) if (t) t.userData.shared = true;
  const uniforms = { ...clothUniforms(), tintMask: { value: mask }, skinHead: { value: part === 'head' ? 1 : 0 }, skinHair: { value: part === 'hair' ? 1 : 0 }, tintGain: { value: tint.gain }, tintSoft: { value: 0 }, tintSkinSoft: { value: 0 }, tintNeck: { value: 0 }, tintSwitch: { value: new THREE.Vector4(0, 0, 0, 0) }, tintPlaid: { value: 0 } };
  for (const k of ['tintR', 'tintG', 'tintB', 'tintSkin', 'tintBoot', 'tintGlove', 'tintCloth', 'tintLight', 'tintDark']) uniforms[k] = { value: new THREE.Color() };
  patch(m, uniforms);
  m.userData.tint = { uniforms, part };
  return m;
}

/** Le jean garde ses délavures ; teint dans une autre couleur, il se calme ; la culotte est presque unie. */
function softness(style, isRiding) {
  if (isRiding) return 0.75;
  return style.bottom === null ? 0 : 0.4;
}

/** Part des contrastes de la peau à estomper (0 : peau d'origine, ou choisie plus foncée). */
export function skinSoftness(hex, origin) {
  if (hex === null) return 0;
  return SKIN_SOFT * Math.max(0, 1 - luminance(origin) / luminance(chosen(hex)));
}

/** Le haut choisi (null : celui d'origine) ; la chemise western est rouge tant qu'on n'en a pas choisi une autre. */
const topOf = (style) => style.top ?? (style.outfit === 'western' ? WESTERN.top : null);

/** Couleurs du corps habillé : u, ses uniformes ; pick(couleur, région) ; skin : la peau des mains. */
function tintBody(u, style, { pick, skin }) {
  const riding = style.outfit === 'riding';
  const winter = style.outfit === 'winter';
  const western = style.outfit === 'western';
  u.tintR.value.copy(pick(topOf(style), 'top'));
  u.tintG.value.copy(riding && style.bottom === null ? chosen(RIDING.bottom) : pick(style.bottom, 'bottom'));
  u.tintSoft.value = softness(style, riding);
  u.tintB.value.copy(pick(style.shoes, 'shoes'));
  u.tintSkin.value.copy(skin);
  u.tintBoot.value.set(style.shoes ?? (western ? WESTERN : RIDING).boots);
  u.tintGlove.value.set(winter ? WINTER.gloves : RIDING.gloves);
  u.tintPlaid.value = western ? 1 : 0;
  u.tintLight.value.copy(chosen(WESTERN.light));
  u.tintDark.value.copy(chosen(WESTERN.dark));
  u.tintSwitch.value.set(winter || western ? 1 : 0, riding || western ? 1 : 0, riding || winter ? 1 : 0, winter ? 1 : 0);
}

/** Applique les couleurs et la tenue (teenStyle) aux matières d'un ado ; sans recompiler ni recharger quoi que ce soit. */
export function applyTint(materials, style, tint) {
  const headSkin = mean(tint.head.skin);
  const headHair = mean(tint.head.hair);
  const top = topOf(style);
  for (const m of new Set(Object.values(materials))) {
    const info = m.userData.tint;
    if (!info) continue;
    const u = info.uniforms;
    const avg = tint[info.part === 'hair' ? 'opacity' : info.part] ?? {};
    const pick = (hex, key) => (hex === null ? mean(avg[key]) : chosen(hex));
    // Peau et cheveux choisis : même écart entre la tête, les mains et les mèches qu'à l'origine.
    const shifted = (hex, key, ref) => {
      const c = mean(avg[key]);
      if (hex === null) return c;
      const t = chosen(hex);
      return c.setRGB((c.r * t.r) / ref.r, (c.g * t.g) / ref.g, (c.b * t.b) / ref.b, THREE.LinearSRGBColorSpace);
    };
    u.tintNeck.value = style.neckline;
    u.tintSkinSoft.value = skinSoftness(style.skin, headSkin);
    u.tintCloth.value.copy(top === null ? mean(tint.body.top) : chosen(top));
    if (info.part === 'body') {
      tintBody(u, style, { pick, skin: shifted(style.skin, 'skin', headSkin) });
    } else {
      u.tintR.value.copy(shifted(style.hair, 'hair', headHair));
      u.tintSkin.value.copy(shifted(style.skin, avg.skin ? 'skin' : 'none', headSkin));
      u.tintG.value.copy(WHITE);
      u.tintB.value.copy(WHITE);
    }
  }
}
