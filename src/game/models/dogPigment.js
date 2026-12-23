// Pigment et brin du pelage des chiens réalistes (shader de dogCoat.js). Relevé sur des photos de race : une robe
// « unie » ne l'est jamais — dos, dessus de la tête et haut de la queue plus foncés, ventre, gorge, fesses, intérieur et
// bas des pattes bien plus clairs, teinte qui varie par plages — et le poil ne brille pas comme un vernis : il renvoie
// une bande de lumière en travers du sens où il est couché, et sa lisière se perd dans les pointes.
import { darkGlossF } from './darkFur.js';

const glslFloat = (x) => x.toFixed(3);

/** Saturation gardée selon la clarté de la robe : la mélanine du poil n'est jamais vive (roux, feu, doré). */
export const COAT_CHROMA = { dark: 0.62, light: 0.7 };
/** Force des plages claires (dessous) et foncées (dos) d'une robe fauve, dorée ou rousse. */
export const COUNTER_SHADE = { pale: 0.62, dark: 0.34 };
/** Reflet de la matière sèche rapporté à celui d'une surface lisse. */
const DRY_SPECULAR = 0.35;
/** Bande de lumière en travers des poils. */
const HAIR_GLOSS = 0.55;
/** Lisière éclaircie par les pointes des poils. */
const EDGE_FUZZ = 0.3;

/**
 * cmpNature : robe peinte → robe nuancée. p, part : comme cmpCoat ; h : hauteur sur le tronc (0 ventre, 1 dos) ; edge :
 * bruit des bords ; hz : place sur la tête (0 crâne, 1 truffe).
 */
export const PIGMENT_F = /* glsl */ `
vec3 cmpNature(vec3 c, vec3 p, vec4 part, float h, float edge, float hz) {
  float ear = part.x;
  float tail = part.y;
  float head = part.z * (1.0 - ear);
  float legs = part.w;
  float body = (1.0 - part.z) * (1.0 - tail);
  float trunk = body * (1.0 - legs);
  float ax = abs(p.x - cMisc.x);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // (vers un gris brun chaud, pas un gris neutre : les roux viraient au rose)
  c = mix(l * mix(vec3(1.03, 1.0, 0.95), vec3(1.16, 0.98, 0.74), smoothstep(0.015, 0.08, l)), c, mix(${glslFloat(COAT_CHROMA.dark)}, ${glslFloat(COAT_CHROMA.light)}, smoothstep(0.12, 0.4, l)));
  float soft = edge * 1.6;
  // ---- plages claires : ventre, gorge et poitrail, arrière des cuisses, intérieur et bas des pattes, joues, babines
  float belly = trunk * (1.0 - smoothstep(0.02, 0.5, h + soft));
  float throat = body * smoothstep(cLand.y - 0.02, cLand.y + 0.08, p.z) * (1.0 - smoothstep(0.25, 0.75, h + soft));
  float breech = body * (1.0 - smoothstep(cLand.x - 0.1, cLand.x - 0.035, p.z + soft * 0.12)) * smoothstep(cEye.w * 0.7, cEye.w * 1.1, p.y);
  float legX = abs(cFeet[0].x - cMisc.x);
  float inner = legs * (1.0 - smoothstep(legX * 0.75, legX * 1.1, ax));
  float low = legs * (1.0 - smoothstep(cEye.w * 0.3, cEye.w * 1.15, p.y + soft * 0.1));
  float jaw = head * (1.0 - smoothstep(cEye.y - 0.05, cEye.y - 0.005, p.y + soft * 0.05));
  float tip = tail * 0.35;
  float pale = clamp(max(max(belly, throat * 0.75), max(max(breech * 0.95, inner), max(low * 0.7, max(jaw * 0.6, tip)))), 0.0, 1.0);
  // ---- plages foncées : dos, dessus de l'encolure, crâne, oreilles
  float back = body * smoothstep(0.5, 1.0, h + soft) * (1.0 - legs * 0.5);
  float crown = head * smoothstep(cEye.y + 0.005, cEye.y + 0.05, p.y) * (1.0 - smoothstep(0.45, 0.65, hz));
  float dark = clamp(max(back, max(crown * 0.55, ear * 0.75)), 0.0, 1.0);
  // (robes noires : presque unies ; blanches : à peine crème sur le dos)
  float tint = smoothstep(0.025, 0.12, l) * (1.0 - 0.75 * smoothstep(0.62, 0.85, l));
  // (éclaircie vers le fauve puis la crème : un roux éclairci tel quel donnait une peau rose ; feux des robes noires : à peine)
  vec3 creamy = mix(l * 1.7 * vec3(1.4, 0.95, 0.52) + 0.01, vec3(0.80, 0.70, 0.55), 0.12 + 0.5 * smoothstep(0.12, 0.5, l));
  c = mix(c, creamy, pale * tint * (1.0 - 0.6 * cPoints) * ${glslFloat(COUNTER_SHADE.pale)});
  c *= 1.0 - dark * tint * ${glslFloat(COUNTER_SHADE.dark)} * vec3(0.8, 1.0, 1.15);
  // ---- plages de teinte : quelques centimètres, plus rousses ici, plus grises là
  vec3 q = CMP_ROT * (p + cSeed) * vec3(9.0, 9.0, 5.0);
#ifdef DOG_SHELL
  float v = edge * 0.8;
#else
  float v = (cmpNoise(q) - 0.5) * 0.8 + edge * 0.4;
#endif
  c *= 1.0 + v * mix(vec3(0.1), vec3(0.3, 0.38, 0.46), tint);
  return c;
}`;

/** Sens du poil (rest) ramené à l'écran, lisière et reflet : à placer une fois la normale connue. */
export const HAIR_LIGHT_F = /* glsl */ `
if (cOn > 0.5 && cRole > 0.5) {
  float hairK = (1.0 - max(cmpEyeK, max(cmpNoseK, cmpToeK))) * (1.0 - 0.85 * cWet);
  float graze = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  // (mèches : la normale penche avec elles, tant qu'elles font plus de quelques pixels)
  float sh = cmpStrand * cmpStrandH;
  vec2 sd = clamp(vec2(dFdx(sh), dFdy(sh)), -0.0012, 0.0012);
  vec3 kx = dFdx(-vViewPosition);
  vec3 ky = dFdy(-vViewPosition);
  vec3 k1 = cross(ky, normal);
  vec3 k2 = cross(normal, kx);
  float kd = dot(kx, k1);
  normal = normalize(abs(kd) * normal - sign(kd) * hairK * (sd.x * k1 + sd.y * k2));
  diffuseColor.rgb += (diffuseColor.rgb * 0.8 + 0.018) * graze * graze * hairK * ${glslFloat(EDGE_FUZZ)} * (1.0 - cWorn);
  cmpHairK = hairK;
}`;

export const HAIR_SPECULAR_F = /* glsl */ `
material.specularColor *= mix(1.0, ${glslFloat(DRY_SPECULAR)}, cmpHairK);
material.specularF90 *= mix(1.0, ${glslFloat(DRY_SPECULAR)}, cmpHairK);`;

export const HAIR_GLOSS_F = /* glsl */ `
#ifndef DOG_SHELL
if (cmpHairK > 0.0) {
  // (tangente : pas d'écran a, b qui avancent le long du poil sur la position de repos, reportés dans la vue)
  vec3 px = dFdx(vCmpPos);
  vec3 py = dFdy(vCmpPos);
  float xx = dot(px, px);
  float yy = dot(py, py);
  float xy = dot(px, py);
  float hx = dot(px, cmpHairDir);
  float hy = dot(py, cmpHairDir);
  float inv = 1.0 / max(1e-16, xx * yy - xy * xy);
  vec3 T = dFdx(-vViewPosition) * ((hx * yy - hy * xy) * inv) + dFdy(-vViewPosition) * ((hy * xx - hx * xy) * inv);
  T = normalize(T - normal * dot(T, normal) + normal * cmpStrand * 0.5 + 1e-6);
#if NUM_DIR_LIGHTS > 0
  vec3 H = normalize(directionalLights[0].direction + normalize(vViewPosition));
  float th = dot(T, H);
  float band = pow(max(0.0, 1.0 - th * th), 14.0);
  // (poil frisé : pas de sens commun, à peine de bande ; robe blanche : elle brûlerait)
  band *= (1.0 - 0.85 * max(cCurl.x, cCurl.z)) * (1.0 - 0.6 * smoothstep(0.4, 0.8, diffuseColor.g));
  // (éclairée et ombrée comme la robe, dont elle prend la couleur, un peu blanchie)
  vec3 lit = reflectedLight.directDiffuse;
  reflectedLight.directDiffuse += (lit * 0.7 + dot(lit, vec3(0.333)) * 0.3) * band * (0.7 + cmpStrand * 1.6) * cmpHairK * ${glslFloat(HAIR_GLOSS)};
#endif
  float cmpDark = furDark(diffuseColor.rgb) * cmpHairK;
  ${darkGlossF({ dark: 'cmpDark', along: 'T', strand: '(1.0 + cmpStrand * 1.2)' })}
}
#endif`;
