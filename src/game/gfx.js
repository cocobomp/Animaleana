import * as THREE from 'three';

// Réglages graphiques partagés par tous les modèles 3D.
// quality : 'high' (ordinateur) ou 'low' (téléphone) — fixé par Game au démarrage.
// time : horloge commune des shaders animés (herbe, eau, fourrure) ; wind : force du vent ;
// wet : sol mouillé après la pluie (0 à 1).
// texScale : taille des textures peintes du pelage (1 en jeu ; 0,5 pour les vignettes 3D, voir withTexScale).
// msaa : le rendu du jeu a l'anticrénelage (Game : qualité haute, ou basse sur un écran fin) — les crins
// adoucissent alors leurs bords (alphaToCoverage) au lieu de marches d'escalier.
// skyRim, horseFill : lumière du ciel pour le satiné et le liseré de la robe des chevaux (horseCoat.js), et
// petit éclairage d'appoint du soir et de la nuit (0 à midi) ; mis à jour par World.updateSky.

export const gfx = {
  quality: 'high',
  time: { value: 0 },
  wind: { value: 1 },
  wet: { value: 0 },
  fine: { value: 1 }, // effets fins de la lumière et des matières (0 à 1, fineEffects.js) : éteints quand l'appareil peine
  snow: { value: 0 }, // ❄️ neige tombée ou givre sur l'herbe (0 à 1, src/game/seasonGround.js)
  snowTop: { value: 0 }, // ❄️ neige sur les toits, branches et rochers (snowCap.js) : gfx.snow, ou 1 dans un lieu enneigé
  winterCoat: { value: 0 }, // poil d'hiver des animaux (0 à 1) : plus long et plus mat, fixé par World.build selon la saison
  texScale: 1,
  msaa: false,
  skyRim: { value: [0.28, 0.36, 0.5] },
  horseFill: { value: 0 },
  screenStretch: 1, // (écran bridé à 30 images par seconde pour économiser la batterie : 2, frameCadence.js)
  // « Moins d'animations » demandé au système (prefers-reduced-motion) : petits gestes de vie (nez qui frémit…) adoucis
  calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
};

/**
 * Tons de l'image, partagés par tous les rendus (jeu, scènes de soin, aperçu de l'avatar, vignettes) : Khronos PBR
 * Neutral garde la teinte et la saturation des couleurs (ACES ternissait les robes rousses et l'herbe). three.js
 * multiplie l'exposition d'ACES par 1/0,6, pas celle de Neutral : à exposition égale, Neutral rend les tons moyens
 * plus sombres (gris 18 % : 0,14 contre 0,21). TONE_EXPOSURE rend au jeu sa luminosité d'avant (mesurée sur une scène
 * de soin et sur la ferme), sans baisser les lumières.
 */
export const TONE_MAPPING = THREE.NeutralToneMapping;
export const TONE_EXPOSURE = 1.25;

// Étalonnage de l'image de la ferme, dans la courbe de tons elle-même (rien à payer en plus, même sur téléphone) :
// un peu de contraste, des ombres à peine froides et des lumières chaudes ; les couleurs déjà très vives sont retenues
// (les ombres sur la neige devenaient bleu électrique), les ternes gardent leur vigueur. Les verts vifs (herbe et feuillages
// au soleil) tirent vers l'olive, comme sur une photo : moins saturés (green), plus jaunes (olive), à peine plus sombres
// (deep) ; dans l'ombre, ils gardent leur couleur. Les scènes de soin, les vignettes et l'aperçu de l'avatar gardent la courbe neutre.
const GRADE = { contrast: 0.18, saturation: 1.12, tame: 0.3, blue: 0.2, green: 0.2, olive: 0.3, deep: 0.07, shade: [0.975, 0.995, 1.04], lit: [1.02, 1.0, 0.975] };
const FARM_EXPOSURE = 1.06;
// La courbe de Neutral, qui commence bien plus tôt à retenir les clairs (elle : 0,76). En plein soleil, un cheval blanc,
// un mur ou le sable reçoivent plus de deux fois ce que l'écran peut montrer : ils finissaient en aplats blancs.
const FARM_SHOULDER = 0.45;
const DESATURATE = 0.15; // (celle de Neutral : ce qui éblouit pâlit)
const glsl3 = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(', ')})`;
const glsl = (v) => v.toFixed(3);
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float gLow = min( color.r, min( color.g, color.b ) );
  color -= gLow < 0.08 ? gLow - 6.25 * gLow * gLow : 0.04;
  float gPeak = max( color.r, max( color.g, color.b ) );
  if ( gPeak > ${glsl(FARM_SHOULDER)} ) {
    float gOver = gPeak - ${glsl(FARM_SHOULDER)};
    float gKept = ${glsl(FARM_SHOULDER)} + ${glsl(1 - FARM_SHOULDER)} * gOver / ( gOver + ${glsl(1 - FARM_SHOULDER)} );
    color *= gKept / gPeak;
    color = mix( color, vec3( gKept ), 1.0 - 1.0 / ( ${glsl(DESATURATE)} * ( gPeak - gKept ) + 1.0 ) );
  }
  float gL = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  float gMax = max( color.r, max( color.g, color.b ) );
  float gSat = ( gMax - min( color.r, min( color.g, color.b ) ) ) / max( gMax, 1e-4 );
  // (le bleu, celui de la lumière du ciel dans les ombres, est retenu plus que les autres couleurs)
  float gBlue = clamp( ( color.b - max( color.r, color.g ) ) / max( gMax, 1e-4 ) * 4.0, 0.0, 1.0 );
  float gGreen = smoothstep( 0.3, 0.8, ( color.g - max( color.r, color.b ) ) / max( gMax, 1e-4 ) ) * smoothstep( 0.02, 0.2, gL );
  color.r += ${glsl(GRADE.olive)} * gGreen * ( color.g - color.r );
  color = max( vec3( 0.0 ), mix( vec3( gL ), color, ${GRADE.saturation.toFixed(2)} - ${GRADE.tame.toFixed(2)} * gSat * gSat - ${GRADE.blue.toFixed(2)} * gBlue - ${GRADE.green.toFixed(2)} * gGreen ) );
  color *= 1.0 - ${glsl(GRADE.deep)} * gGreen;
  color *= mix( ${glsl3(GRADE.shade)}, ${glsl3(GRADE.lit)}, smoothstep( 0.0, 0.5, gL ) );
  vec3 g = sqrt( min( color, vec3( 1.0 ) ) );
  g = mix( g, g * g * ( 3.0 - 2.0 * g ), ${GRADE.contrast.toFixed(2)} );
  return g * g;
}`,
);

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/**
 * La même courbe que CustomToneMapping, calculée ici : ce que l'écran montre d'une couleur linéaire de la ferme (color,
 * remplacée et rendue). La brume, que three.js pose après les tons, prend ainsi la couleur exacte de l'horizon.
 */
export function farmTone(color) {
  let c = color.toArray().map((v) => v * TONE_EXPOSURE * FARM_EXPOSURE);
  const least = Math.min(...c);
  c = c.map((v) => v - (least < 0.08 ? least - 6.25 * least * least : 0.04));
  const peak = Math.max(...c);
  if (peak > FARM_SHOULDER) {
    const kept = FARM_SHOULDER + ((1 - FARM_SHOULDER) * (peak - FARM_SHOULDER)) / (peak + 1 - 2 * FARM_SHOULDER);
    const pale = 1 - 1 / (DESATURATE * (peak - kept) + 1);
    c = c.map((v) => ((v * kept) / peak) * (1 - pale) + kept * pale);
  }
  const light = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const most = Math.max(...c, 1e-4);
  const sat = (most - Math.min(...c)) / most;
  const blue = clamp01(((c[2] - Math.max(c[0], c[1])) / most) * 4);
  const green = smooth(0.3, 0.8, (c[1] - Math.max(c[0], c[2])) / most) * smooth(0.02, 0.2, light);
  c[0] += GRADE.olive * green * (c[1] - c[0]);
  const vivid = GRADE.saturation - GRADE.tame * sat * sat - GRADE.blue * blue - GRADE.green * green;
  const lit = smooth(0, 0.5, light);
  c = c.map((v, i) => {
    const tint = GRADE.shade[i] + (GRADE.lit[i] - GRADE.shade[i]) * lit;
    const g = Math.sqrt(clamp01(Math.max(0, light + (v - light) * vivid) * (1 - GRADE.deep * green) * tint));
    return (g + (g * g * (3 - 2 * g) - g) * GRADE.contrast) ** 2;
  });
  return color.setRGB(...c);
}

/** Les tons de la ferme : la courbe neutre, qui retient mieux les clairs, étalonnée. */
export function applyFarmTones(renderer) {
  applyToneMapping(renderer, FARM_EXPOSURE);
  renderer.toneMapping = THREE.CustomToneMapping;
}

/** Règle les tons d'un rendu (exposure : multiplie l'exposition commune). */
export function applyToneMapping(renderer, exposure = 1) {
  renderer.toneMapping = TONE_MAPPING;
  renderer.toneMappingExposure = TONE_EXPOSURE * exposure;
}

/**
 * Fabrique pendant fn() avec des pelages peints plus petits (×s) : les vignettes 3D (≈ 200 px) n'ont pas
 * besoin de la finesse du jeu, et peindre un pelage est le plus long de la fabrication d'un chat ou d'un chien.
 */
export function withTexScale(s, fn) {
  const was = gfx.texScale;
  gfx.texScale = s;
  try {
    return fn();
  } finally {
    gfx.texScale = was;
  }
}

/** Côté d'une texture peinte : base × texScale (puissance de deux, au moins 32 px). */
export const texSize = (base) => Math.max(32, Math.round(base * gfx.texScale));

export const isHigh = () => gfx.quality === 'high';

/**
 * Matière à couverture par l'alpha (alphaToCoverage) qui n'écrit pas son alpha dans l'image : l'alpha décide quels
 * échantillons elle couvre, mais la toile du jeu a un canal alpha — au bord des mèches, un alpha < 1 la rendait
 * transparente et le fond de la page passait au travers en points clairs. Mélange sans effet sur la couleur, alpha
 * d'avant gardé. Renvoie m.
 */
export function keepFrameAlpha(m) {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.ZeroFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

const keepsFrameAlpha = (m) => m.blending === THREE.CustomBlending && m.blendSrcAlpha === THREE.ZeroFactor;

/**
 * Photo sur fond transparent (vignettes, fiches) : aucun alpha n'y est posé d'avance, une matière de keepFrameAlpha y
 * serait invisible. Le temps de la photo, ses bords sont découpés net, comme sur téléphone, et elle écrit un alpha plein.
 * Renvoie de quoi la remettre comme avant (l'objet photographié peut être celui du jeu).
 */
export function writeAlpha(object) {
  const soft = new Set();
  object.traverse((o) => [o.material].flat().forEach((m) => m && keepsFrameAlpha(m) && soft.add(m)));
  soft.forEach((m) => Object.assign(m, { blending: THREE.NormalBlending, alphaToCoverage: false, needsUpdate: true }));
  return () => soft.forEach((m) => Object.assign(keepFrameAlpha(m), { alphaToCoverage: true, needsUpdate: true }));
}
